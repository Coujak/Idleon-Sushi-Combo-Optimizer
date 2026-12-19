import {progressRows} from "./knowledge-progress-view.mjs?v=1";
// Knowledge EXP cycle optimizer UI. The imported save is never mutated.
// The account-dependent search only runs on an explicit Build button click.
import {getKnowledgeRows,numberText,projectKnowledgeLevelProgress} from "./lab-model.mjs?v=1.19.15";
import {sushiTierIconPath} from "./sushi-reference.mjs?v=1.16.6";
import {parseGameQuantity} from "./progression-calibration.mjs?v=1.17.1";
import {normalizeKnowledgeCycleOptions}
 from "./knowledge-cycle-optimizer.mjs?v=1.55.4";
import {goalEstimate} from "./knowledge-phase-guide.mjs?v=1";
const $=id=>document.getElementById(id);
const createKnowledgeWorker=()=>new Worker(new URL("./knowledge-cycle-worker.mjs?v=1.55.4",
 import.meta.url),{type:"module"});
const elem=(tag,cls="",value)=>{
 const node=document.createElement(tag);
 if(cls)node.className=cls;
 if(value!==null&&value!==undefined)node.textContent=String(value);
 return node;
};
const compact=n=>Number.isFinite(n)?numberText(n):"—";
const rate=n=>n===null||n===undefined?"—":compact(n);
const finite=x=>typeof x==="number"&&Number.isFinite(x);
const formatHours=n=>{
 if(n===null||n===undefined||!finite(n)||n<0)return "Unavailable";
 if(n===0)return "Ready";
 if(n<1)return Math.max(1,Math.round(n*60))+" min";
 if(n<48)return compact(n)+" hr";
 return compact(n/24)+" days";
};
const preferenceKey="idleon-sushi-knowledge-cycle-v1";
const showNames=[{key:"knowledgePlanCookSeconds",field:"secondsPerCook"},
 {key:"knowledgePlanMergeSeconds",field:"secondsPerMerge"},
];
const quantityInput=id=>{
 const raw=$(id).value.trim();
 if(!raw)return null;
 try{
  const value=parseGameQuantity(raw);
  return finite(value)&&value>0?value:null;
 }catch{return null;}
};
export function initializeKnowledgeLevelingUI(getSave){
 const target=$("knowledgePlanTarget");
 const build=$("knowledgePlanRun"),cancelButton=$("knowledgePlanCancel");
 const status=$("knowledgePlanStatus");
 const loadBox=$("knowledgePlanLoading"),loadBar=$("knowledgePlanLoadingBar");
 const loadText=$("knowledgePlanLoadingText"),showZero=$("knowledgePlanShowZero");
 const summary=$("knowledgePlanFeatured"),replay=$("knowledgePlanRotation");
 const passiveBox=$("knowledgePlanPassive"),passiveToggle=$("knowledgePlanProtectPassive");


 let result=null,worker=null;
 const activeExpDisplays=new Map();
 let state={mode:"focused",targetTier:null};
 try{
  const old=JSON.parse(window.localStorage.getItem(preferenceKey)||"null");
  state={...normalizeKnowledgeCycleOptions(old),preservePassive:old?.preservePassive===true};
 }catch{state={...normalizeKnowledgeCycleOptions(),preservePassive:false};}
 state.mode="focused";state.useCurrentBoard=true;
 passiveToggle.checked=state.preservePassive;
 const persist=()=>{
  try{window.localStorage.setItem(preferenceKey,JSON.stringify({
   mode:"focused",targetTier:state.targetTier,
   useCurrentBoard:true,
   preservePassive:passiveToggle.checked
  }));}catch{/* Browser-local settings are optional. */}
 };
 const hideProgress=()=>{
  loadBox?.classList.add("hidden");
  if(loadBar){loadBar.max=100;loadBar.value=0;}
 };
 const beginProgress=message=>{
  if(!loadBox||!loadBar||!loadText)return;
  loadBox.classList.remove("hidden");
  loadBar.removeAttribute("value"); // Indeterminate until worker sends total
  loadText.textContent=message;
 };
 const updateProgress=(completed,total,unit="candidates")=>{
  if(!loadBar||!loadText||!loadBox||!Number.isFinite(total)||total<=0)return;
  const done=Math.max(0,Math.min(total,Number(completed)||0));
  loadBox.classList.remove("hidden");
  loadBar.max=total;loadBar.value=done;
  loadText.textContent=done+" / "+total+" "+unit+" · "+
   Math.round(done/total*100)+"%";
 };
 const stopSearch=()=>{
  worker?.terminate();worker=null;
  cancelButton.classList.add("hidden");

  hideProgress();
  build.disabled=!getSave();
 };

 const release=()=>{
  stopSearch();result=null;activeExpDisplays.clear();
  for(const box of [summary,replay,passiveBox])box.classList.add("hidden");
  for(const box of [summary,passiveBox,$("knowledgePlanLevelRows"),$("knowledgeGuide")])box.replaceChildren();
 };
 function updateTargets(){
  const candidates=getKnowledgeRows(getSave()).filter(x=>x.discovered);
  const old=Number(state.targetTier??2);
  target.replaceChildren();
  for(const tier of candidates)target.append(new Option(
   "T"+tier.tier+" · "+tier.name,String(tier.tier)));
  state.targetTier=candidates.some(x=>x.tier===old)?old:candidates[0]?.tier??null;
  if(state.targetTier!==null)target.value=String(state.targetTier);
  $("knowledgePlanStrategyDetail").textContent=state.targetTier?
   "Start from the imported board · T"+state.targetTier+" → Knowledge Lv "+
    (candidates.find(x=>x.tier===state.targetTier).level+1):"Import a board to select a tier.";
 }
 function calibration(){
  const options={
   mode:"focused",
   targetTier:state.targetTier,
   useCurrentBoard:true,
   preservePassive:passiveToggle.checked,
   fuelGeneration:quantityInput("knowledgePlanFuelRate"),
   fuelCapacity:quantityInput("knowledgePlanFuelCap"),
   expPerCreation:quantityInput("knowledgePlanXpPerCreation"),
  };
  for(const {key,field} of showNames)options[field]=Number($(key).value);
  return options;
 }
 function metric(label,value){
  const card=elem("div","lab-kp-stat");
  card.append(elem("small","",label),elem("strong","",value));return card;
 }
 function addNote(parent,text,cls="hint"){
  parent.append(elem("p",cls,text));
 }
 const number=n=>n==null?"Unknown":n.toLocaleString("en-US");
 function goalText(p){
  const {needed,fills,uniform}=goalEstimate(p);
  const label=(needed===null?"Count pending":(!uniform&&!p.completed?"≈ ":"")+number(needed)+" T"+p.targetTier+
   (needed===1?" creation":" creations"))+" ["+(fills===null||p.blocked?"fills unknown":
    (fills?"~":"")+number(fills)+(fills===1?" refill round":" refill rounds"))+"]";
  return {label,needed};
 }
 const pos=i=>"R"+(Math.floor(i/15)+1)+"C"+(i%15+1);
 function renderSummary(p){
  const {row,rate:gain}=goalEstimate(p);
  const {label}=goalText(p);
  summary.replaceChildren();summary.classList.remove("hidden");
  const heading=elem("div","lab-kp-headline");
  heading.append(elem("h3","","T"+row.tier+" · "+row.name+" · Lv "+row.level+" → "+(row.level+1)),
   elem("strong","kg-goal",label));
  const grid=elem("div","lab-kp-stats lab-kp-primary-stats");
  const fill=p.guide.phases.find(x=>x.kind==="fill");
  const tiers=[...new Set(fill?.actions.map(a=>a.request)??[])];
  const cook=tiers.length>1?"T"+Math.min(...tiers)+"–T"+Math.max(...tiers):tiers.length?"T"+tiers[0]:"Merge only";
  grid.append(metric("Cook",cook),metric("EXP remaining",number(Math.ceil(row.remaining))),
   metric("EXP per creation",gain?number(+gain.toFixed(2)):"Unknown"),
   metric("Active time · est.",p.completed?formatHours(p.cycleSeconds/3600):
    p.blocked?"Unavailable":formatHours(row.activeExpPerHour>0?row.remaining/row.activeExpPerHour:null)));
  summary.append(heading,grid);
  if(p.completed)addNote(summary,"Level reached in the simulation. Each refill round uses only the slots available at that point. Actual rolls may vary.");
  if(!p.completed)addNote(summary,(p.previewReason?p.previewReason+" ":"")+"Partial simulation · "+number(p.targetCreated)+" target creations in "+
   p.roundsCompleted+" fills. "+(p.blocked?"No further legal refill was found.":p.targetCreated?
    "Fill and time estimates use this sample.":"No target creation yet. The required count assumes pink fireplaces."),"lab-kp-warning");
  if(p.pinkFireplaces?.requiresPinkActivation)addNote(summary,"Switch columns "+
   p.pinkFireplaces.switchToPink.map(i=>i+1).join(", ")+" to pink Lithium first.","lab-kp-warning");
  const fuel=elem("details","kg-details");
  fuel.append(elem("summary","","Fuel and EXP calculations"),
   elem("p","hint",number(p.cooks)+" cooks · "+number(p.merges)+" merges · "+number(p.windEvents)+" Wind upgrades · "+
    compact(p.fuelPerCycle)+" Fuel used in the simulation. Capacity "+compact(p.estimatedFuelCapacity)+
    " · Generation "+compact(p.estimatedFuelGeneration)+"/hr."),
   elem("p","hint","Base "+compact(p.creationXp.base)+" × 3rd Degree Searing "+compact(p.creationXp.thirdMultiplier)+
    " × Knowledge "+compact(p.creationXp.knowledgeMultiplier)+" × pink fireplace "+compact(p.creationXp.pinkMultiplier)+
    ". Passive EXP is separate from the active creation goal."));
  const session=p.refillFuelSafety?.session;
  if(session?.possible){
   fuel.append(elem("p","hint","Full walkthrough · "+session.stalls+" fuel stops · "+
    compact(session.remaining)+" Fuel left. Uses the imported starting balance and estimated average regeneration."));
   if(session.wait>0)addNote(summary,"Estimated Fuel wait across all refills · "+
    formatHours(session.wait/3600)+" · first shortage at action "+session.first,"lab-kp-warning");
  }
  summary.append(fuel);
  if(!p.fuelSafePreparation)addNote(summary,"First fill with a half-tank budget (separate estimate) · "+
   formatHours(p.refillFuelSafety.estimatedWaitSeconds/3600),"lab-kp-warning");
 }
 function renderGuide(p){
  const host=$("knowledgeGuide");
  const {phases}=p.guide;
  const fill=phases.find(x=>x.kind==="fill");
  const simple=fill&&fill.actions.every(a=>a.request+p.guaranteedCookBonus===p.targetTier);
  host.replaceChildren();
  const first=phases[1];
  const intro=elem("p","kg-lead");
  const action=a=>a.move?"Move T"+a.tier+" from "+pos(a.src)+" to "+pos(a.dst):
   "Merge T"+a.tier+" from "+pos(a.src)+" into "+pos(a.dst)+" → T"+a.result+
   (a.wind.length?" · Wind "+a.wind.map(pos).join(", "):"");
  const recipe=fill?[...new Set(fill.actions.map(a=>a.request))]:[];
  const directions=recipe.length===1?"Cook T"+recipe[0]+" in the free slots.":
   fill?"Follow the numbered cooking layout.":"Use the existing pairs.";
  intro.textContent=(first.kind==="prepare"||first.kind==="harvest"?action(first.actions[0])+". ":"")+
   directions+" "+(simple?"Keep T"+p.targetTier+" copies until you need space. ":"")+
   (p.roundsCompleted>1?"Merge to free slots and refill until the level is ready. ":"")+
   (p.levelGoal.extraChance>0?Number(p.levelGoal.extraChance.toFixed(2))+
    "% chance of an extra tier. Match the actual pairs on your board.":"");
  const panel=elem("details","kg-details");
  panel.open=!simple;
  const nav=elem("div","kg-nav");
  nav.setAttribute("role","group");nav.setAttribute("aria-label","Board examples");
  const description=elem("p","kg-caption");
  description.setAttribute("aria-live","polite");
  const grid=elem("div","kg-map");
  const wrap=elem("div","kg-scroll");wrap.append(grid);
  const legend=elem("div","kg-legend");
  for(const [key,label] of [["fill","Cook requested tier"],["merge","A → B"],["wind","East Wind"],["keep","Keep"],["target","Target"],["locked","Locked"]])
   legend.append(elem("span","kg-"+key,label));
  const more=elem("details","kg-details");
  const buttons=[];
  function choose(q){
   buttons.forEach((b,i)=>b.setAttribute("aria-pressed",String(phases[i]===q)));
   const first=q.actions[0],requests=new Map(q.actions.map(a=>[a.at,a.request]));
   const keep=new Set(q.protectedIndices);
   description.textContent=q.kind==="imported"?"Your imported board · "+q.board.filter(Boolean).length+" occupied slots. Existing copies give no new creation EXP.":
    q.kind==="fill"?q.actions.length+" cooks in this fill. Green numbers show the tier to select before cooking bonuses.":
    q.kind==="end"?p.completed?"Projected level-up board. Open Knowledge in game to apply the level.":"Last simulated board. Reimport after playing to update the estimate.":
    action(first)+". "+(q.kind==="harvest"?"Consolidate pairs to make room for another fill.":"Follow A → B only when your board matches.");
   grid.replaceChildren();
   for(let i=0;i<120;i++){
    const t=q.board[i],cook=requests.get(i);
    const mark=first?.src===i?"A":first?.dst===i?"B":"";
    const kind=p.layout.slots[i]<0?"locked":mark?"merge":first?.wind.includes(i)?"wind":cook?"fill":keep.has(i)?"keep":t===p.targetTier?"target":"plain";
    const tile=elem("div","kg-cell kg-"+kind);
    const name=pos(i)+" · "+(cook?"Cook T"+cook:t?"T"+t:kind==="locked"?"Locked":"Empty")+
     (mark?" · "+mark:"")+(keep.has(i)?" · Keep":"");
    tile.title=name;tile.setAttribute("aria-label",name);
    if(t){
     const img=elem("img");img.src=sushiTierIconPath(t);img.alt="";img.onerror=()=>img.remove();tile.append(img);
    }
    if(cook||t)tile.append(elem("b","",cook?"T"+cook:String(t)));
    if(mark||keep.has(i))tile.append(elem("small","",mark||"◆"));
    grid.append(tile);
   }
   more.replaceChildren();more.open=false;
   more.hidden=!first||q.kind==="fill";
   if(!more.hidden){
    const list=elem("ol");
    for(const a of q.actions)list.append(elem("li","",action(a)));
    more.append(elem("summary","","Example merge and movement order · "+q.actions.length+" actions"),list);
   }
  }
  for(const q of phases){
   const b=elem("button","button secondary",q.name);
   b.type="button";b.addEventListener("click",()=>choose(q));buttons.push(b);nav.append(b);
  }
  panel.append(elem("summary","",simple?"Show board examples":"Board examples and merge order"),nav,description,wrap,legend,more);
  host.append(intro,panel);
  choose(first);
 }
  function renderPassive(p){
  const model=p.passive;
  passiveBox.replaceChildren();
  passiveBox.classList.remove("hidden");
  const block=elem("details","lab-kp-passive-panel");
  block.append(elem("summary","","Passive EXP · Plate setup"),
   elem("p","hint","Imported EXP/day uses your actual Sushi, Plates and fireplaces. "+
    "The suggested EXP/day assumes "+p.fireChoice+" fireplaces and the proposed Plate placement. "+
    "Only Sushi and Plates already on the board are used; the layout is a manual guide, never an automatic change."));
  const cards=elem("div","lab-kp-passive-stats");
  for(const [label,value] of [
   ["Imported passive coverage",model.imported.covered+" / 64 tiers"],
   ["Suggested passive coverage",model.recommended.covered+" / 64 tiers"],
   ["Current EXP/day",compact(model.imported.totalDaily)],
   ["Suggested EXP/day",compact(model.recommended.totalDaily)]
  ])cards.append(metric(label,value));
  if(p.mode==="focused"){
   cards.append(metric("T"+p.targetTier+" · imported passive/day",
    compact(model.imported.expPerDay[p.targetTier])),
   metric("T"+p.targetTier+" · suggested passive/day",
    compact(model.recommended.expPerDay[p.targetTier])));
  }
  block.append(cards);
  const occupancy=elem("div","lab-kp-passive-assignments");
  const formatAssignments=(indices)=>indices.length?
   indices.map(i=>"T"+p.importedBoard[i]+
    " (R"+(Math.floor(i/15)+1)+"C"+(i%15+1)+")").join(" · "):
   "No occupied sources available";
  occupancy.append(
   elem("p","","Cold Plates: "+formatAssignments(model.coldPositions)),
   elem("p","","Milktoast Plates: "+formatAssignments(model.milktoastPositions)));
  block.append(occupancy);
  if(model.needAnotherT64)addNote(block,
   "A single T64 on Cold covers T1–T63, but T64 itself still needs Milktoast. "+
   "A second T64 is required to cover all 64 tiers this way. No extra T64 has been assumed.",
   "lab-kp-warning");
  if(!model.allTargetsCorrect)addNote(block,
   "Some suggested plate positions could not be assigned by pairwise swaps. "+
   "Treat the preview as a partial setup, not a confirmed arrangement.",
   "lab-kp-warning");
  if(p.mode==="focused"&&!p.importedBoard.includes(p.targetTier))addNote(block,
   "T"+p.targetTier+" is discovered but not currently on the board. "+
   "The Focused rotation must create a copy before it can be parked on a Milktoast Plate.",
   "lab-kp-note");
  const boardTitle=elem("div","lab-kp-passive-board-heading");
  boardTitle.append(elem("strong","","Suggested plate positions · after manual setup"),
   elem("span","",model.plateSwaps.length+" plate swaps suggested"));
  block.append(boardTitle);
  const grid=elem("div","lab-kp-passive-board");
  const slots=model.recommendedSlots;
  for(let i=0;i<120;i++){
   const type=slots[i]??-1,tier=p.importedBoard[i]??0;
   const tile=elem("div","lab-kp-passive-tile slot-"+type);
   if(type<0)tile.classList.add("locked");
   if(type!==p.layout.slots[i])tile.classList.add("changed");
   tile.title="R"+(Math.floor(i/15)+1)+"C"+(i%15+1)+
    " · "+(tier?"T"+tier:"Empty")+" · "+
    (type===2?"Cold":type===3?"Milktoast":type===1?"Hot":
     type===0?"Regular":"Locked")+
    (type!==p.layout.slots[i]?" · plate position suggested":"");
   if(tier){
    const icon=elem("img");
    icon.src=sushiTierIconPath(tier);icon.alt="";icon.loading="lazy";
    icon.onerror=()=>icon.remove();
    tile.append(icon,elem("strong","",String(tier)));
   }
   grid.append(tile);
  }
  const wrap=elem("div","lab-kp-passive-board-wrap");
  wrap.append(grid);block.append(wrap);
  addNote(block,"Use Movement Mittens to rearrange plates before following this "+
   "suggested setup. The active guide still starts from your "+
   "IMPORTED plate/Sushi layout and does not assume these plate changes "+
   "have happened. Estimated EXP/day excludes unknown modifiers.");
  passiveBox.append(block);
 }
 function showProgress(p){
  const rows=$("knowledgePlanLevelRows");
  rows.replaceChildren();
  activeExpDisplays.clear();
  const filters={target:p.targetTier,query:searchInput.value,sort:sortInput.value,showZero:showZero.checked};
  const visible=progressRows(p.perTier,filters);
  const hidden=filters.showZero?0:progressRows(p.perTier,{...filters,showZero:true}).length-visible.length;
  $("knowledgePlanLevelCount").textContent=visible.length+" of "+p.perTier.length+" tiers"+
   (hidden?" · "+hidden+" with zero active EXP hidden":"");
  const empty=$("knowledgePlanLevelEmpty");
  empty.classList.toggle("hidden",visible.length>0);
  empty.textContent=hidden?"No active EXP for these tiers. Turn on “Show tiers with zero active EXP” to see their passive rates.":"No matching tier. Try a tier number or part of the sushi name.";
  for(const entry of visible){
   const tr=elem("tr");
   if(p.mode==="focused"&&entry.tier===p.targetTier)
    tr.classList.add("is-target");
   const name=elem("td","lab-kp-tier");
   const nameContent=elem("div","lab-kp-tier-content");
   const img=elem("img");
   img.src=sushiTierIconPath(entry.tier);img.alt="";img.loading="lazy";
   img.onerror=()=>img.remove();
   nameContent.append(img,elem("span","","T"+entry.tier+" · "+entry.name));
   name.append(nameContent);
   const passiveOnly=!(entry.expPerCycle>0)&&entry.passiveExpPerDay>0;
   if(entry.tier===p.targetTier)name.append(elem("small","kg-tag","Focus"));
   if(passiveOnly)name.append(elem("small","kg-tag kg-passive","Passive only"));
   const active=elem("td","lab-kp-active-gain-cell");
   const activeContent=elem("div","lab-kp-active-content");
   const activeHeading=elem("div","lab-kp-active-heading");
   const gained=elem("span","lab-kp-exp-value is-empty","0");
   const levelStatus=elem("small","lab-kp-tier-level-status hidden");
   const expBadges=elem("span","lab-kp-exp-badges");
   expBadges.append(gained,levelStatus);
   const created=elem("small","lab-kp-creation-count","0 creations");
   activeHeading.append(expBadges,created);
   activeContent.append(activeHeading);
   // Green is saved Knowledge EXP; blue is projected active EXP.
   let expBar=null,projected=null,initialPct=0,percent=null;
   if(Number.isFinite(entry.xp)&&Number.isFinite(entry.xpReq)&&entry.xpReq>0){
    initialPct=Math.max(0,Math.min(100,entry.xp/entry.xpReq*100));
    const progressWrap=elem("div","lab-kp-tier-exp");

    const label=elem("small","lab-kp-tier-exp-current",
     "Current Lv "+entry.level+" · "+compact(entry.xp)+
     " / "+compact(entry.xpReq)+" EXP");
    percent=elem("b","kg-pct",initialPct.toFixed(1)+"%");
    label.append(percent);
    expBar=elem("div","lab-kp-tier-exp-bar");
    expBar.setAttribute("role","progressbar");
    expBar.setAttribute("aria-label","Projected Knowledge EXP for T"+entry.tier);
    expBar.setAttribute("aria-valuemin","0");
    expBar.setAttribute("aria-valuemax","100");
    expBar.setAttribute("aria-valuenow",String(Math.round(initialPct*10)/10));
    const saved=elem("span","lab-kp-tier-exp-saved");
    saved.style.width=initialPct+"%";
    projected=elem("span","lab-kp-tier-exp-new");
    projected.style.width="0%";
    expBar.append(saved,projected);
    progressWrap.append(label,expBar);
    activeContent.append(progressWrap);
   }
   let focusGoal=null;
   if(entry.tier===p.targetTier){
    focusGoal=elem("strong","lab-kp-tier-exp-current",goalText(p).label);
    focusGoal.style.color="#63e4bb";
    focusGoal.style.whiteSpace="normal";
    activeContent.append(focusGoal);
   }
   active.append(activeContent);
   active.title="Projected active gain for the simulated fills";
   activeExpDisplays.set(entry.tier,{gained,created,expBar,projected,
    levelStatus,focusGoal,percent,
    initialPct,xpReq:entry.xpReq,xp:entry.xp,level:entry.level});
   const totalRate=elem("td","kg-rate",rate(entry.expPerHour));
   if(entry.passiveExpPerDay>0)totalRate.append(elem("small","kg-sub",compact(entry.passiveExpPerDay/24)+" passive/hr"));
   totalRate.title="Estimated active EXP/hr plus modeled passive EXP/hr";
   const nextLevel=elem("td","kg-eta",formatHours(entry.etaHours));
   if(Number.isFinite(entry.remaining))nextLevel.append(elem("small","kg-sub",compact(entry.remaining)+" EXP left"));
   nextLevel.title="Estimated using active and passive EXP rates";
   tr.append(name,active,totalRate,nextLevel);
   rows.append(tr);
  }
  // Project simulated gains while keeping the save bar unchanged.
  for(const [tier,display] of activeExpDisplays){
   const exp=p.expByTier[tier]??0,creations=p.guide.counts[tier];
   display.gained.textContent=exp>0?"+"+compact(exp):"0 active EXP";
   display.gained.classList.toggle("is-empty",exp===0);
   display.created.textContent=creations?
    number(creations)+" creation"+(creations===1?"":"s")+
    " · avg "+compact(exp/creations)+" EXP each":"";
   if(display.expBar&&display.projected){
    const projection=projectKnowledgeLevelProgress(display.level,display.xp,exp);
    if(!projection)continue;
    const leveled=projection.levelUps>0;
    // Keep exactly one bar: after crossing the next-level threshold it
    // remains at 100% while the +X Lv. badge shows total levels earned.
    const additional=leveled?100-display.initialPct:
     Math.max(0,Math.min(100-display.initialPct,
      (projection.projectedPercent??display.initialPct)-display.initialPct));
    display.projected.style.width=additional+"%";
    display.percent.textContent=display.initialPct.toFixed(1)+"% → "+
     (leveled?"100%":Math.min(99.9,display.initialPct+additional).toFixed(1)+"%");
    display.expBar.setAttribute("aria-valuenow",
     String(Math.round((display.initialPct+additional)*10)/10));
    display.levelStatus.classList.toggle("hidden",!leveled);
    if(leveled){
     display.levelStatus.textContent="+"+projection.levelUps+" Lv.";
     display.levelStatus.title="Imported Lv "+display.level+
      " → projected Lv "+projection.projectedLevel+
      " · "+compact(projection.projectedXp)+" / "+
      (projection.projectedRequired===null?"unknown":
       compact(projection.projectedRequired))+" EXP carried into the projected level";
    }
    display.expBar.title="Imported Lv "+display.level+": "+
     compact(display.xp)+" / "+compact(display.xpReq)+" EXP · "+
     "active gain +"+compact(exp)+" EXP"+
     (leveled?" · projected Lv "+projection.projectedLevel+
      " with "+compact(projection.projectedXp)+" overflow EXP":"");
   }
  }
 }
 const searchInput=$("kgSearch"),sortInput=$("kgSort");
 const redraw=()=>{if(result)showProgress(result);};
 const resetFilters=()=>{
  searchInput.value="";sortInput.value="gain";showZero.checked=false;
  redraw();
 };
 searchInput.addEventListener("input",redraw);
 sortInput.addEventListener("change",redraw);
 showZero.addEventListener("change",redraw);
 $("kgReset").addEventListener("click",resetFilters);
 const clearAndPrompt=()=>{
  release();updateTargets();
  build.disabled=!getSave();
  status.textContent=getSave()?
   "Select a tier to plan its next level from the imported board.":
   "Import a Sushi Station save in Overview before optimizing.";

 };
 passiveToggle.addEventListener("change",()=>{
  state.preservePassive=passiveToggle.checked;persist();clearAndPrompt();
 });
 target.addEventListener("change",()=>{
  state.targetTier=Number(target.value);persist();clearAndPrompt();
 });
 build.addEventListener("click",()=>{
  release();
  const save=getSave();
  if(!save)return;
  build.disabled=true;cancelButton.classList.remove("hidden");
  beginProgress("Planning from your imported board…");
  status.textContent="Searching for the next Knowledge level…";
  try{
   const search=createKnowledgeWorker();
   worker=search;
   search.onmessage=event=>{
    if(worker!==search)return; // A new search replaced this one.
    const msg=event.data;
    if(msg?.progress){
     if(msg.phase==="goal"){
      loadBar.max=100;loadBar.value=Math.min(100,100*msg.xp/msg.required);
      loadText.textContent=number(msg.count)+" target creations · "+loadBar.value.toFixed(1)+"% of level EXP";
     }
     if(msg.phase==="search")updateProgress(msg.completed,msg.total);
     return;
    }
    stopSearch();
    if(!msg?.ok){
     status.textContent="Unable to complete this cycle: "+(msg?.error??"Unknown search error");
     return;
    }
    const plan=msg.result;
    if(!plan.available){status.textContent=plan.reason;return;}

    result=plan;
    renderSummary(plan);resetFilters();renderGuide(plan);renderPassive(plan);
    replay.classList.remove("hidden");
    status.textContent=plan.completed?"Plan ready · T"+plan.targetTier+" reaches Lv "+(goalEstimate(plan).row.level+1):"Estimated from "+plan.roundsCompleted+" fills";
   };
   search.onerror=event=>{
    if(worker!==search)return;
    stopSearch();
    status.textContent="The Knowledge search worker failed. Refresh and retry the optimization.";
   };
   search.postMessage({save,options:calibration()});
  }catch(error){
   stopSearch();
   status.textContent="Knowledge optimizer unavailable in this browser: "+
    (error?.message??String(error));
  }
 });

 cancelButton.addEventListener("click",()=>{stopSearch();status.textContent="Calculation canceled.";});
 for(const key of [...showNames.map(x=>x.key),"knowledgePlanFuelRate","knowledgePlanFuelCap","knowledgePlanXpPerCreation"])
  $(key).addEventListener("change",clearAndPrompt);
 clearAndPrompt();
 return {refresh:clearAndPrompt};
}
