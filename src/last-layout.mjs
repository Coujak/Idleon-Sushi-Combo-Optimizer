import {simulateMerge,simulateRelocation,validateComboReplay} from "./optimizer-core.mjs?v=1.55.0";

// Save one preparation and a compact action list, never the account export.
export const lastLayoutKey="sushi.combo.lastLayout.v1";
export function snapshotLayout(state){
 const {solution,cap,chain,maxTier,slots,tiles,plan,custom,protectTier64,movementMittens,
  timeout,moveTime,relocationTime,optimizerModeLabel}=state;
 const {board,layoutName,adaptive,shape,workingTier,strategySections,base,testedCandidates,search}=solution;
 return {saved:Date.now(),cap,chain,maxTier,slots,tiles,plan,custom,protectTier64,movementMittens,
  timeout,moveTime,relocationTime,optimizerModeLabel,
  layout:{board,slots:solution.slots??slots,layoutName,adaptive,shape,workingTier,strategySections,base,testedCandidates},
  score:search.score,strategy:search.strategy,
  actions:search.moves.map(m=>[m.src,m.dst,m.kind==="move"]),checks:[]};
}

export function replaySnapshot(data){
 const {layout,actions,cap,chain,maxTier,plan}=data;
 const validRow=row=>Array.isArray(row)&&row.length===120&&row.every(Number.isSafeInteger);
 if(![layout.board,layout.slots,data.slots,data.tiles].every(validRow)||
   !Number.isSafeInteger(maxTier)||maxTier<1||!Number.isFinite(data.saved)||
   ![cap,chain,data.timeout,data.moveTime,data.relocationTime].every(Number.isFinite)||
   !Array.isArray(actions)||actions.length>2000||
   layout.board.some((t,i)=>t<0||t>Math.max(maxTier,64)||(t>0&&layout.slots[i]<0)))
  throw Error("Invalid saved layout");
 let board=layout.board;
 const locked=new Set(plan?.reserve);
 const moves=actions.map(([src,dst,move])=>{
  const m=move?simulateRelocation(board,src,dst,layout.slots,maxTier):
   simulateMerge(board,src,dst,cap,chain,maxTier);
  if(!m||locked.has(src)||locked.has(dst)||m.events.some(e=>locked.has(e.at)))
   throw Error("Saved action is no longer valid");
  board=m.board;
  return m;
 });
 const verified=validateComboReplay(layout.board,moves,cap,chain,layout.slots,maxTier);
 if(verified.score!==data.score)throw Error("Saved score no longer matches");
 const solution={...layout,search:{moves,board,score:verified.score,strategy:data.strategy,
  remaining:board.filter(Boolean).length}};
 return {...data,solution,verified,optimizerModeLabel:"Last layout · "+new Date(data.saved).toLocaleString()};
}

export function setupLastLayout(render,dispose,busy){
 const $=id=>document.getElementById(id);
 const dialog=$("lastLayoutDialog"),results=$("solverResults"),steps=$("solverSteps");
 const buttons=[$("lastFromOverview"),$("lastFromPlanner")];
 const origin=results.parentElement;
 let current=null,reuse=false;
 function read(){
  try{return JSON.parse(localStorage.getItem(lastLayoutKey));}catch{return null;}
 }
 function refresh(){
  const data=read();
  for(const b of buttons){
   b.classList.toggle("hidden",!data||(!current&&!results.classList.contains("hidden")));
   b.disabled=busy();
   if(data)b.title="Last layout · "+new Date(data.saved).toLocaleString()+" · "+Number(data.score).toLocaleString()+" points";
  }
 }
 function save(data){
  try{localStorage.setItem(lastLayoutKey,JSON.stringify(data));}
  catch{
   $("cmWarning").textContent+=" Could not save this layout in this browser.";
   $("cmWarning").classList.remove("hidden");
  }
  refresh();
 }
 function prepTiles(){return [...steps.querySelectorAll(".cm-prep button.tile")];}
 function prepBoxes(){return [...steps.querySelectorAll('.cm-prep .cm-checks input[type="checkbox"]')];}
 function track(){
  if(!current||read()?.saved!==current.saved)return;
  current.checks=prepTiles().flatMap((tile,i)=>tile.getAttribute("aria-pressed")==="true"?[i]:[]);
  current.boxes=prepBoxes().map(box=>box.checked);
  save(current);
 }
 steps.addEventListener("click",e=>{
  if(e.target.closest(".cm-prep button.tile,.cm-prep .prep-actions button"))track();
 });
 steps.addEventListener("change",e=>{if(e.target.closest(".cm-prep .cm-checks"))track();});
 function open(){
  if(busy())return;
  const data=read();
  if(!data){refresh();return;}
  try{
   const state=replaySnapshot(data);
   reuse=current?.saved===data.saved&&!results.classList.contains("hidden");
   if(!reuse){
    dispose();
    render(state);
    const tiles=prepTiles();
    for(const i of data.checks??[])tiles[i]?.click();
    if(data.boxes)prepBoxes().forEach((box,i)=>box.checked=!!data.boxes[i]);
    current=data;
   }
   dialog.append(results);
   results.classList.remove("hidden");
   dialog.showModal();
   steps.querySelector(".cm-bar .cm-tabs").children[1].click();
   dialog.scrollTop=0;
  }catch{
   if(dialog.open)dialog.close();
   else if(results.parentElement===dialog){origin.append(results);dispose();}
   window.alert("This layout could not be replayed. Run the optimizer to save a new layout.");
  }
 }
 for(const b of buttons)b.onclick=open;
 dialog.addEventListener("close",()=>{
  if(reuse)steps.querySelector(".cm-bar .cm-tabs")?.children[1].click();
  else dispose();
  origin.append(results);
  reuse=false;
 });
 $("closeLastLayout").onclick=()=>dialog.close();
 $("removeLastLayout").onclick=()=>{
  if(!window.confirm("Remove the last layout from this browser? Your research history will stay."))return;
  try{localStorage.removeItem(lastLayoutKey);}catch{return;}
  current=null;dialog.close();refresh();
 };
 window.addEventListener("storage",e=>{if(!e.key||e.key===lastLayoutKey)refresh();});
 refresh();
 return {refresh,detach(){current=null;queueMicrotask(refresh);},remember(state){current=snapshotLayout(state);save(current);}};
}
