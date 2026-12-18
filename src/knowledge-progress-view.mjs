// Active gains alone decide default visibility. Retain hybrid rates for comparison.
export function progressRows(rows,{target,showZero=false,query="",sort="gain"}={}){
 const term=query.trim().toLowerCase();
 const tier=term.match(/^t?\s*(\d+)$/);
 const eta=r=>Number.isFinite(r.etaHours)?r.etaHours:Infinity;
 const compare={
  gain:(a,b)=>b.expPerCycle-a.expPerCycle,
  tier:(a,b)=>a.tier-b.tier,
  eta:(a,b)=>eta(a)-eta(b),
  remaining:(a,b)=>(a.remaining??Infinity)-(b.remaining??Infinity)
 }[sort]??((a,b)=>b.expPerCycle-a.expPerCycle);
 return rows.filter(r=>(showZero||r.expPerCycle>0)&&
   (tier?r.tier===Number(tier[1]):r.name.toLowerCase().includes(term)))
  .sort((a,b)=>Number(b.tier===target)-Number(a.tier===target)||
   compare(a,b)||a.tier-b.tier);
}
