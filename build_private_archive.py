#!/usr/bin/env python3
"""Merge private experiment archives locally. Requires cryptography. No network access."""
import getpass, hashlib, json, os, re, shutil, sys, tempfile
from pathlib import Path
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.exceptions import InvalidTag
AAD = b"Idleon Sushi private experiment archive v2"

def decrypt(e, password, version):
    if e.get("version") != version or e.get("algorithm") != "AES-256-GCM" or e.get("kdf") != "PBKDF2-SHA256":
        raise ValueError("Unsupported archive format.")
    it = e.get("iterations")
    if type(it) is not int or not 400000 <= it <= 1500000:
        raise ValueError("Invalid key derivation settings.")
    salt, iv = bytes.fromhex(e["salt"]), bytes.fromhex(e["iv"])
    if len(salt) != 16 or len(iv) != 12:
        raise ValueError("Invalid salt or IV.")
    key = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, it, 32)
    return json.loads(AESGCM(key).decrypt(iv, bytes.fromhex(e["ciphertext"]), AAD if version == 2 else None))

def main():
    root = Path(__file__).resolve().parent
    private = root / "private"
    if not private.is_dir():
        raise ValueError("Create private/ and place the recovered encrypted experiment JSON files there.")
    password = getpass.getpass("Experiment 14.0 passphrase (used for all files; not displayed): ")
    if not password:
        raise ValueError("Empty passphrase.")
    # If the individual Experiment 14 backup is present, verify the target
    # passphrase before accepting any alternate legacy passwords.
    original14 = private / "experiment14.enc.json"
    if original14.exists():
        try:
            decrypt(json.loads(original14.read_text(encoding="utf-8")), password, 1)
        except InvalidTag:
            raise ValueError("The entered passphrase does not unlock experiment14.enc.json. No files changed.")
    known_passwords = [password]
    def unlock_source(envelope, version, label):
        for candidate in known_passwords:
            try:
                result = decrypt(envelope, candidate, version)
                print(label + ": decrypted successfully.")
                return result
            except InvalidTag:
                pass
        print(label + ": none of the entered passphrases matched (or authentication failed).")
        while True:
            candidate = getpass.getpass("Original passphrase for " + label + " (blank to cancel safely): ")
            if not candidate:
                raise ValueError("Migration cancelled at " + label + ". No archive changes written.")
            try:
                result = decrypt(envelope, candidate, version)
                if candidate not in known_passwords:
                    known_passwords.append(candidate)
                print(label + ": decrypted successfully.")
                return result
            except InvalidTag:
                print(label + ": authentication failed. Try its original passphrase or cancel.")

    dest = private / "experiments.enc.json"
    entries = {}
    def add(n, p):
        if str(int(n)) != str(n) or int(n) < 14:
            raise ValueError("Invalid experiment number: " + str(n))
        n = str(n)
        if not isinstance(p, dict) or p.get("version") != 1 or len(p.get("board", [])) != 100 or not p.get("actions") or type(p.get("score")) is not int:
            raise ValueError("Invalid experiment payload: " + n)
        if p.get("experimentNumber", int(n)) != int(n):
            raise ValueError("Experiment identifier mismatch: " + n)
        p = dict(p, experimentNumber=int(n))
        if n in entries and entries[n] != p:
            raise ValueError("Conflicting data for Experiment " + n + "; originals untouched.")
        entries[n] = p
    if dest.exists():
        archive = json.loads(dest.read_text(encoding="utf-8"))
        if archive.get("version") == 2:
            plain = unlock_source(archive, 2, "Existing unified archive")
            if plain.get("version") != 2:
                raise ValueError("Invalid decrypted archive.")
            for n, p in plain["experiments"].items():
                add(n, p)
        elif archive.get("version") == 1 and isinstance(archive.get("experiments"), dict):
            for n, e in archive["experiments"].items():
                add(n, unlock_source(e, 1, "Experiment " + n + ".0 (existing archive)"))
        else:
            raise ValueError("Existing archive format unrecognized.")
    for path in sorted(private.glob("experiment*.enc.json")):
        match = re.fullmatch(r"experiment(\d+)\.enc\.json", path.name)
        if match:
            add(match.group(1), unlock_source(json.loads(path.read_text(encoding="utf-8")), 1, path.name))
    if not entries:
        raise ValueError("No experiments found in private/.")
    fingerprints = set()
    for n, p in entries.items():
        fp = json.dumps([p["board"], p["actions"], p["score"]], sort_keys=True, separators=(",", ":"))
        if fp in fingerprints:
            raise ValueError("Duplicate experiment data: " + n)
        fingerprints.add(fp)
    # Generate all encrypted files with independent random salts and IVs.
    # Verify the exact bytes on disk before touching the originals.
    def encrypt_payload(payload, version):
        salt, iv, it = os.urandom(16), os.urandom(12), 600000
        key = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, it, 32)
        plaintext = json.dumps(payload, separators=(",", ":")).encode()
        ciphertext = AESGCM(key).encrypt(iv, plaintext, AAD if version == 2 else None)
        return {"version": version, "algorithm": "AES-256-GCM", "kdf": "PBKDF2-SHA256",
                "iterations": it, "salt": salt.hex(), "iv": iv.hex(), "ciphertext": ciphertext.hex()}

    targets = {private / ("experiment" + n + ".enc.json"): (1, p) for n, p in entries.items()}
    targets[dest] = (2, {"version": 2, "experiments": entries})
    changed = {}
    # Preserve already-normalized files; do not rewrite them on every run.
    for target, (version, payload) in targets.items():
        if target.exists():
            try:
                if decrypt(json.loads(target.read_text(encoding="utf-8")), password, version) == payload:
                    continue
            except (InvalidTag, ValueError, KeyError, TypeError):
                pass
        changed[target] = (version, payload)

    if changed:
        with tempfile.TemporaryDirectory(prefix=".archive-stage-", dir=private) as staging:
            staged = {}
            for target, (version, payload) in changed.items():
                temp = Path(staging) / target.name
                temp.write_text(json.dumps(encrypt_payload(payload, version), indent=2) + "\n", encoding="utf-8")
                if decrypt(json.loads(temp.read_text(encoding="utf-8")), password, version) != payload:
                    raise ValueError("Round-trip verification failed for " + target.name + ". No originals changed.")
                staged[target] = temp
            # Preserve original encrypted files, including their original passwords.
            backup = Path(tempfile.mkdtemp(prefix="archive-backup-", dir=private))
            existing = set()
            for target in staged:
                if target.exists():
                    shutil.copy2(target, backup / target.name)
                    existing.add(target)
            replaced = []
            try:
                for target, temp in staged.items():
                    os.replace(temp, target)
                    replaced.append(target)
                for target, (version, payload) in targets.items():
                    if decrypt(json.loads(target.read_text(encoding="utf-8")), password, version) != payload:
                        raise ValueError("Final verification failed for " + target.name)
            except BaseException:
                failed = []
                for target in reversed(replaced):
                    try:
                        if target in existing:
                            restore = Path(staging) / (target.name + ".restore")
                            shutil.copy2(backup / target.name, restore)
                            os.replace(restore, target)
                        else:
                            target.unlink(missing_ok=True)
                    except OSError:
                        failed.append(target.name)
                if failed:
                    print("Automatic rollback incomplete for: " + ", ".join(failed), file=sys.stderr)
                print("Original encrypted backups: " + str(backup), file=sys.stderr)
                raise
            print("Original encrypted backups: " + str(backup))
    else:
        print("All files already use the selected passphrase; no files rewritten.")
    print("Global encrypted archive ready:", ", ".join(n + ".0" for n in sorted(entries, key=int)))
    print("All individual experiment files and the unified archive now use the selected passphrase.")
    print("The viewer validates each replay after unlocking.")
if __name__ == "__main__":
    try:
        main()
    except InvalidTag:
        sys.exit("Incorrect passphrase or damaged encrypted file. Check any rollback/backup message above.")
    except (ValueError, OSError, KeyError, TypeError) as e:
        sys.exit(str(e))
