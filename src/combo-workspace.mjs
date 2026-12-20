import {preparationGroups,scoreBreakdown} from "./combo-qol.mjs?v=1.18.6";
const $=id=>document.getElementById(id);
function el(tag,cls="",text=""){
 const e=document.createElement(tag);
 e.className=cls;e.textContent=text;
 return e;
}
function button(label,run){
 const b=el("button","button secondary",label);
 b.type="button";b.addEventListener("click",run);return b;
}
const show=(e,yes)=>e.classList.toggle("hidden",!yes);

export function setupComboModes(reset,classic=false){
 const settings=$("cmSettings"),base=$("baseTier"),strategy=$("optimizerMode");
 const editor=$("customEditor"),archive=$("foundConfigurationsPanel");
 const prompts={
  optimize:"Choose how long to search. Each run keeps your strongest verified result for these settings.",
  experiments:"Choose a saved experiment to replay or practice.",
  custom:"Arrange your sushi, then search for a merge sequence on that exact board."
 };
 let lastBase=base.value,lastMode=strategy.value,mode;
 const choose=next=>{
  if(mode===next)return;
  if(mode)reset();
  if(mode==="optimize"){lastBase=base.value;lastMode=strategy.value;}
  mode=next;
  const custom=mode==="custom",opt=mode==="optimize";
  $("cmHint").textContent=classic&&opt?"Classic search for comparison.":prompts[next];
  for(const b of $("cmModes").children)b.setAttribute("aria-pressed",String(b.dataset.cm===next));
  show(archive,mode==="experiments");
  if(mode==="experiments")archive.after($("cmAdvanced"));
  else settings.append($("cmAdvanced"));
  $("cmAdvanced").classList.toggle("cm-fold",mode==="experiments");
  show(settings,opt||custom);
  show($("cmResearch"),opt);
  show(strategy.closest("label"),opt&&classic);
  show($("adaptiveControls"),opt&&!classic);
  show(document.querySelector("#cmResearch .mode-comparison"),classic);
  show(base.closest("label"),opt);
  strategy.value=opt?lastMode:"simple";
  strategy.dispatchEvent(new Event("change"));
  base.value=custom?"custom":opt?lastBase:"0";
  base.dispatchEvent(new Event("change"));
  if(custom)settings.before(editor);
 };
 for(const b of $("cmModes").children)b.addEventListener("click",()=>choose(b.dataset.cm));
 choose("optimize");
}

export function comboStats({solution,timing,settled,best,name}){
 const host=$("cmStats"),score=solution.search.score;
 const info=scoreBreakdown(solution.search.moves);
 const fmt=n=>n.toLocaleString("en-US");
 const seconds=Math.round(timing.totalDuration);
 const diff=score-best;
 host.replaceChildren();
 for(const [key,value] of [
  ["Estimated score",fmt(score)],["Manual merges",fmt(info.manualMerges)],
  ["Wind upgrades",fmt(info.windUpgrades)],["Estimated time",Math.floor(seconds/60)+"m "+seconds%60+"s"]
 ]){
  const metric=el("div");metric.append(el("small","",key),el("strong","",value));host.append(metric);
 }
 host.append(el("p","hint",name+(Number.isFinite(best)&&best>0?" · In-game best "+fmt(best)+" · "+(diff>0?"+":"")+fmt(diff)+" points vs. best":"")));
 const warning=$("cmWarning");
 const notes=[];
 if(!timing.valid)notes.push("This route exceeds your combo timeout.");
 if(settled.firstDifference)notes.push("Waiting for Wind to finish changes step "+settled.firstDifference+
  (settled.blocked?" and blocks step "+settled.blocked:". The alternate score is "+fmt(settled.score))+
  ". Replay uses the original sequence.");
 warning.textContent=notes.join(" ");show(warning,notes.length>0);
}

export function tierChecklist(board,slots,tiles){
 const list=el("details","cm-fold");
 list.append(el("summary","","Preparation checklist by tier"));
 const grid=el("div","cm-checks");
 for(const group of preparationGroups(board,slots)){
  const label=el("label"),tick=el("input");tick.type="checkbox";
  const owned=tiles.filter(t=>t===group.tier-1).length;
  tick.checked=owned>=group.count;
  label.append(tick," T"+group.tier+" × "+group.count,el("small","",owned+" on board"));
  grid.append(label);
 }
 list.append(el("p","hint","Checked tiers have enough copies anywhere on your imported board. Adjust the list as you prepare."),grid);
 return list;
}

export function mountComboViews({root,panels,player,board,moves,finish}){
 const bar=el("div","cm-bar"),tabs=el("div","cm-tabs");
 const tools=el("div","cm-tools"),message=el("p","cm-feedback");
 message.setAttribute("role","status");

 let practicing=false,from=null,checkpoint=0;
 const mark=()=>{
  for(const [i,tile] of [...board.children].entries())tile.classList.toggle("cm-picked",from===i);
 };
 function prompt(){
  from=null;mark();
  message.textContent=player.step===moves.length?"Sequence complete. Restart to practice again.":"Select the source and destination, or drag between them.";
 }
 const practice=button("Practice",()=>{
  player.pause();finish();practicing=!practicing;
  practice.setAttribute("aria-pressed",String(practicing));
  board.classList.toggle("cm-practice",practicing);
  show(message,practicing);prompt();
 });
 practice.setAttribute("aria-pressed","false");
 const restart=button("Restart at 0",()=>{player.goTo(checkpoint);finish();prompt();});
 const save=button("Mark step",()=>{
  checkpoint=player.step;restart.textContent="Restart at "+checkpoint;
 });
 save.title="Remember this step until you open another result.";
 restart.title="Return to the last marked step.";
 const full=button("Fullscreen",async()=>{
  try{
   if(document.fullscreenElement===root)await document.exitFullscreen();
   else if(root.requestFullscreen)await root.requestFullscreen();
   else throw Error();
  }catch{root.classList.toggle("cm-expanded");}
  sync();
 });
 function sync(){
  full.textContent=document.fullscreenElement===root||root.classList.contains("cm-expanded")?"Exit fullscreen":"Fullscreen";
 }
 function esc(e){if(e.key==="Escape"){root.classList.remove("cm-expanded");sync();}}
 document.addEventListener("fullscreenchange",sync);document.addEventListener("keydown",esc);
 tools.append(practice,save,restart);
 const choose=index=>{
  player.pause();finish();
  panels.forEach((panel,i)=>{
   show(panel,i===index);
   tabs.children[i].setAttribute("aria-pressed",String(index===i));
  });
  show(tools,index===2);show(message,index===2&&practicing);
  if(practicing)prompt();
 };
 for(const [i,label] of ["Slot layout","Preparation","Merge sequence"].entries()){
  tabs.append(button(label,()=>choose(i)));
 }
 bar.append(tabs,full);
 root.prepend(bar,tools,message);
 choose(2);
 const position=target=>{
  const cell=target?.closest(".tile");
  return cell?.parentElement===board?[...board.children].indexOf(cell):-1;
 };
 function pick(i){
  const move=moves[player.step];if(!practicing||!move||i<0)return;
  player.pause();finish();
  if(from===null){
   if(i!==move.src){message.textContent="Try a different source for step "+(player.step+1)+".";return;}
   from=i;mark();message.textContent="Now choose the destination.";return;
  }
  const ok=from===move.src&&i===move.dst;
  from=null;mark();
  if(!ok){message.textContent="That destination doesn't match. Try this step again.";return;}
  player.goTo(player.step+1);
  message.textContent=player.step===moves.length?"Sequence complete!":"Correct! Choose the next source.";
 }
 let start=-1;
 board.addEventListener("pointerdown",e=>{
  if(!practicing||!e.isPrimary)return;
  start=position(e.target);if(start<0)return;
  player.pause();finish();
  board.setPointerCapture(e.pointerId);e.preventDefault();
 });
 board.addEventListener("pointercancel",()=>{start=-1;});
 board.addEventListener("pointerup",e=>{
  if(start<0||!practicing||!e.isPrimary)return;
  const end=position(document.elementFromPoint(e.clientX,e.clientY)),src=start;start=-1;
  if(end<0)return;
  if(end!==src){from=null;pick(src);if(from===null)return;}
  pick(end);
 });
 return {
  step(){if(practicing)prompt();},
  dispose(){
   document.removeEventListener("fullscreenchange",sync);document.removeEventListener("keydown",esc);
   root.classList.remove("cm-expanded");
   if(document.fullscreenElement===root)document.exitFullscreen().catch(()=>{});
  }
 };
}
