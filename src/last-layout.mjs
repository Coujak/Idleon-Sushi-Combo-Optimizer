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

const format="sushi-station-combo";
export function exportLayout(data){
 return JSON.stringify({format,version:1,data});
}
export function importLayout(text){
 const file=JSON.parse(text);
 if(file?.format!==format||file.version!==1)throw Error("Choose a Combo Meter layout JSON exported by Sushi Station Lab.");
 const d=file.data;
 const invalid=()=>{throw Error("Invalid combo layout.");};
 const pos=i=>Number.isInteger(i)&&i>=0&&i<120;
 const same=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
 const indices=a=>Array.isArray(a)&&a.length<=120&&a.every(pos)&&new Set(a).size===a.length;
 const row=a=>Array.isArray(a)&&a.length===120&&a.every(Number.isSafeInteger);
 if(!d||!row(d.slots)||!row(d.layout?.slots)||!row(d.tiles)||!row(d.layout.board)||
    d.slots.some((s,i)=>s< -1||s>3||d.tiles[i]< -1||(s<0&&d.tiles[i]!==-1))||
    d.slots.filter(s=>s>=0).length>100||!same([...d.slots].sort(),[...d.layout.slots].sort())||
    !Number.isSafeInteger(d.maxTier)||d.maxTier<1||!Number.isSafeInteger(d.cap)||d.cap<0||d.cap>d.maxTier||
    !Number.isInteger(d.chain)||d.chain<0||d.chain>25||
    ![d.moveTime,d.relocationTime,d.timeout].every(n=>Number.isFinite(n)&&n>0)||
    !Array.isArray(d.actions)||d.actions.length>2000||
    !d.actions.every(a=>Array.isArray(a)&&a.length===3&&pos(a[0])&&pos(a[1])&&typeof a[2]==="boolean")||
    !indices(d.checks)||d.checks.some(i=>i>=d.layout.board.filter(Boolean).length)||
    (d.boxes!==undefined&&(!Array.isArray(d.boxes)||d.boxes.length>240||d.boxes.some(v=>typeof v!=="boolean"))))invalid();
 const plan=d.plan;
 if(plan!=null){
  if(!indices(plan.reserve)||!Array.isArray(plan.swaps)||plan.swaps.length>plan.reserve.length||
     !same(d.layout.slots,d.slots)||!same(plan.reserve,d.slots.flatMap((s,i)=>s>=0?[i]:[]).slice(0,plan.reserve.length)))invalid();
  const after=d.tiles.slice(),masked=d.slots.slice();
  for(const {src,dst,tier} of plan.swaps){
   if(!pos(src)||!pos(dst)||d.slots[src]<0||plan.reserve.includes(src)||!plan.reserve.includes(dst)||
      after[src]<0||after[src]+1!==tier||after[src]===after[dst])invalid();
   [after[src],after[dst]]=[after[dst],after[src]];
  }
  for(const i of plan.reserve){
   if(after[i]<0||after[i]+1!==d.layout.board[i])invalid();
   masked[i]=-1;
  }
  if(!same(plan.masked,masked)||!same(plan.after,after))invalid();
  d.plan={reserve:plan.reserve,swaps:plan.swaps.map(({src,dst,tier})=>({src,dst,tier})),masked,after};
 }
 const sections=d.layout.strategySections;
 if(sections!=null){
  if(sections.protectedPosition!=null&&!pos(sections.protectedPosition))invalid();
  if(sections.enginePositions!=null&&!indices(sections.enginePositions))invalid();
  d.layout.strategySections={protectedPosition:sections.protectedPosition??null,enginePositions:sections.enginePositions};
 }
 for(const field of [d.strategy,d.optimizerModeLabel,d.layout.layoutName,d.layout.shape]){
  if(field!=null&&(typeof field!=="string"||field.length>500))invalid();
 }
 const verified=replaySnapshot(d);
 // Rebuild the snapshot from verified actions and keep only preparation progress.
 return {...snapshotLayout(verified),saved:d.saved,checks:d.checks,boxes:d.boxes};
}

export function setupLastLayout(render,dispose,busy){
 const $=id=>document.getElementById(id);
 const dialog=$("lastLayoutDialog"),results=$("solverResults"),steps=$("solverSteps");
 const buttons=[$("lastFromOverview"),$("lastFromPlanner")];
 const origin=results.parentElement;
 const imports=document.querySelectorAll("[data-layout-import]");
 const input=$("layoutFile"),download=$("exportLayout");
 let current=null,reuse=false;
 function read(){
  try{return JSON.parse(localStorage.getItem(lastLayoutKey));}catch{return null;}
 }
 function refresh(){
  for(const b of imports)b.disabled=busy();
  download.classList.toggle("hidden",!current);
  download.disabled=busy();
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
 function open(incoming=null){
  if(busy())return;
  const data=incoming??read();
  if(!data){refresh();return;}
  try{
   const state=replaySnapshot(data);
   reuse=!incoming&&current?.saved===data.saved&&!results.classList.contains("hidden");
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
   if(incoming)save(data);else refresh();
  }catch{
   if(dialog.open)dialog.close();
   else if(results.parentElement===dialog){origin.append(results);dispose();}
   window.alert("This layout could not be replayed. Run the optimizer to save a new layout.");
  }
 }
 for(const b of buttons)b.onclick=()=>open();
 for(const b of imports)b.onclick=()=>input.click();
 input.onchange=async()=>{
  const file=input.files?.[0];
  input.value="";
  if(!file||busy())return;
  if(file.size>512*1024){window.alert("Choose an exported combo layout under 512 KB.");return;}
  let data;
  try{data=importLayout(await file.text());}
  catch{window.alert("This file isn’t a valid Combo Meter layout. Choose a JSON file created with Export layout.");return;}
  if(busy())return;
  if(read()&&!window.confirm("Replace your last layout with this "+data.score.toLocaleString()+"-point layout?"))return;
  open(data);
 };
 download.onclick=()=>{
  if(!current||busy())return;
  const blob=new Blob([exportLayout(current)],{type:"application/json"});
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);
  link.download="Sushi-Combo-"+current.score+".json";
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 };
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
