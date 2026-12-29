// Reserve a prefix of playable plates. East Wind travels toward increasing
// indices, so no active merge can ever reach the reserve, even when settled.
export function planReserve(tiles,slots,selected,protectHighest,maxTier){
 if(!selected.size)return null;
 const positions=slots.flatMap((s,i)=>s>=0?[i]:[]);
 const keep=new Set(selected);
 for(const i of keep)if(!(slots[i]>=0&&tiles[i]>=0))throw Error("Choose occupied plates on your current board.");
 const top=Math.max(64,maxTier);
 let needsAnchor=protectHighest&&![...keep].some(i=>tiles[i]+1===top);
 // Reuse an existing protected top sushi instead of asking for another copy.
 if(needsAnchor){
  const i=positions.find(i=>tiles[i]+1===top);
  if(i!==undefined){keep.add(i);needsAnchor=false;}
 }
 const free=positions.length-keep.size-Number(needsAnchor);
 if(free<2)throw Error("Leave at least two plates for the combo after reserving the top tier.");
 const reserve=positions.slice(0,keep.size),masked=slots.slice(),after=tiles.slice();
 const outside=positions.slice(keep.size).filter(i=>keep.has(i));
 const swaps=[];
 // Equal tiers merge on contact. Count an identical copy in place instead.
 const open=reserve.filter(i=>!keep.has(i));
 for(const dst of open){
  const same=outside.findIndex(src=>tiles[src]===tiles[dst]);
  if(same>=0){outside.splice(same,1);keep.add(dst);}
 }
 for(const dst of open){
  if(keep.has(dst))continue;
  const src=outside.shift();
  swaps.push({src,dst,tier:tiles[src]+1});
  [after[src],after[dst]]=[after[dst],after[src]];
 }
 for(const i of reserve)masked[i]=-1;
 return {reserve,masked,after,swaps,needsAnchor,free,slots};
}

export function restoreReserve(candidate,plan){
 if(!plan)return candidate;
 const {reserve,after,slots}=plan;
 const fill=board=>{
  const copy=board.slice();
  for(const i of reserve){
   if(copy[i]!==0)throw Error("A reserved plate was used by the optimizer.");
   copy[i]=after[i]+1;
  }
  return copy;
 };
 const {search}=candidate;
 const moves=search.moves.map(m=>{
  if(reserve.includes(m.src)||reserve.includes(m.dst)||m.events.some(e=>reserve.includes(e.at)))
   throw Error("A move would change preserved sushi.");
  return {...m,board:fill(m.board)};
 });
 return {...candidate,slots,board:fill(candidate.board),
  search:{...search,moves,board:fill(search.board),remaining:search.remaining+reserve.length}};
}

export function showReservePlan(root,plan){
 const heading=document.createElement("strong");
 heading.textContent="Set aside "+plan.reserve.length+" sushi before preparing the combo";
 const note=document.createElement("p");
 note.className="hint";
 note.textContent=plan.swaps.length?
  "Drag the sushi with MOVE off. Leave the marked pieces alone after these swaps.":
  "Your reserved tiers are already in place. Leave the marked pieces alone.";
 root.append(heading,note);
 if(!plan.swaps.length)return;
 const list=document.createElement("div");list.className="cm-checks reserve-swaps";
 const cell=i=>"R"+(1+Math.floor(i/15))+" C"+(1+i%15);
 for(const {src,dst,tier} of plan.swaps){
  const label=document.createElement("label"),tick=document.createElement("input");
  tick.type="checkbox";label.append(tick," T"+tier+" · "+cell(src)+" → "+cell(dst));list.append(label);
 }
 root.append(list);
}

export function setupReservePicker(drawSushi,resetResult){
 const $=id=>document.getElementById(id),dialog=$("reserveDialog"),grid=$("reserveBoard"),button=$("reserveButton");
 let current,selected=new Set(),draft;
 function summary(){
  button.textContent=selected.size?"🔒 "+selected.size+" preserved · Edit":"Preserve sushi";
 }
 function count(){
  $("reserveCount").textContent=draft.size+" selected";
  $("reserveClear").disabled=!draft.size;
 }
 button.onclick=()=>{
  if(!current)return;
  draft=new Set(selected);grid.replaceChildren();
  current.slots.forEach((slot,i)=>{
   const tier=current.tiles[i]+1,active=slot>=0&&tier>0;
   const cell=document.createElement(active?"button":"div");
   cell.className="tile "+(slot<0?"locked":"slot-"+slot)+(tier<1?" empty":"");
   if(active){
    cell.type="button";drawSushi(cell,tier);
    cell.title="Tier "+tier+" · Row "+(1+Math.floor(i/15))+", column "+(1+i%15);
    cell.setAttribute("aria-label",cell.title);
    cell.setAttribute("aria-pressed",String(draft.has(i)));
    cell.onclick=()=>{
     if(draft.has(i))draft.delete(i);else draft.add(i);
     cell.setAttribute("aria-pressed",String(draft.has(i)));count();
    };
   }
   grid.append(cell);
  });
  count();dialog.showModal();
 };
 $("reserveClear").onclick=()=>{
  draft.clear();grid.querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed","false"));count();
 };
 $("reserveApply").onclick=()=>{
  if(selected.size!==draft.size||[...draft].some(i=>!selected.has(i)))resetResult();
  selected=draft;summary();dialog.close();
 };
 $("reserveCancel").onclick=()=>dialog.close();
 dialog.addEventListener("keydown",e=>e.stopPropagation());
 button.disabled=true;
 return {
  reset(data){current=data;selected.clear();button.disabled=!data;summary();if(dialog.open)dialog.close();},
  get selected(){return selected;}
 };
}
