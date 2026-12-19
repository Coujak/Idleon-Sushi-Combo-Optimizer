import {shapes,routeReplay,splitForecast} from "./perfecto-strategy.mjs?v=1.53.1";
// Perfecto Planner presentation. Only actionable target/protection controls remain.
// The optimizer chooses its own final copy count and prepared arrangement.
import {sushiTierIconPath} from "./sushi-reference.mjs?v=1.16.6";
import {PLANNER_SUBTABS,PLANNER_TAB_KEY,readSubtab,rememberSubtab} from "./navigation-preferences.mjs?v=1.0.0";
import {numberText} from "./lab-model.mjs?v=1.19.13";
import {availablePerfectoTargets,getPerfectoPlanner,perfectoKnowledgeMilestones} from "./perfecto-planner.mjs?v=1.53.1";
import {perfectoRecipeStages,perfectoFinalMergeIndex,perfectoRecipeIntegrity} from "./perfecto-recipe-guide.mjs?v=1.23.0";
import {createPerfectoInPlaceReplay} from "./perfecto-in-place-replay.mjs?v=1.53.1";
import {perfectoWindAnimationFrames} from "./perfecto-wind-animation.mjs?v=1.31.0";

const $=id=>document.getElementById(id);
const node=(tag,css="",value)=>{
 const element=document.createElement(tag);
 if(css)element.className=css;
 if(value!==undefined&&value!==null)element.textContent=String(value);
 return element;
};
const display=value=>Number.isFinite(value)?numberText(value):"—";
const percent=value=>{
 if(!Number.isFinite(value))return "—";
 if(value<=0)return "0%";
 const p=value*100;
 return (p>=.01?p.toFixed(2):Number(p.toPrecision(3)).toString())+"%";
};
const numAttempts=value=>Number.isFinite(value)&&value!==null?display(value):"—";
function perfectoPreparationSteps(result){
 const {plan,search,target}=result;
 const proof=search?.certificate;
 const steps=[];
 const offset=result.cook.guaranteed;
 if(!result.profile.unlocked)return ["Unlock Pepper before using this plan."];
 if(search.frames)return [search.frames.length>1?"Start from the imported board. Follow the numbered actions and wait for each Wind cascade before dragging again.":"This route found no extra copies. Keep the current board or compare Maximum.",
 "Cooking uses a representative sequence of bonus rolls. Reimport if your results differ."];
 if(target<=offset)return ["The guaranteed cooking bonus skips this tier. Keep existing copies."];
 if(result.cook.extra>0)steps.push("This recipe assumes the guaranteed result. Set extra-tier rolls aside or reuse them in the next stage. Reimport if the layout changes.");
 if(plan.protected){
  steps.push("Keep all "+plan.protected+" existing sushi above T"+target+
   ". The target preparation must not consume them.");
 }
 if(proof){
  steps.push("Keep at least "+proof.workspaceSlots+
   " unlocked cells available while building each target copy. "+
   "Completed target sushi can then be parked outside the working area.");
  steps.push("Select T"+(proof.startingTier-offset)+" for T"+proof.startingTier+" ingredients (each cook costs "+
   display(search.sourceCost)+" Fuel). Producing "+
   proof.finalCopies+" new T"+target+" sushi uses a baseline of "+proof.cooksExact+
   " cooks and "+proof.mergesExact+" merges; existing target sushi are preserved.");
  if(proof.startingTier<target){
   if(proof.windStages?.length){
    steps.push("This certified recipe uses Heat of the East Wind. Prepare three equal-tier sushi in a contiguous workspace for each Wind stage. Merge left into middle (Wind upgrades the right), then right into middle. Other stages use ordinary two-to-one merges. Repeat for each target copy; no Salt luck is assumed.");
   }else{
    steps.push("Combine equal-tier sushi using regular two-to-one merges, working up from T"+
     proof.startingTier+" to T"+target+
     ". Repeat for each copy. This recipe does not rely on Wind or Salt luck.");
   }
  }
  if(proof.supportingCount){
   if(proof.supportingMode==="cascade"){
    const wind=proof.supportingCascade;
    steps.push("Long Heat of the East Wind cascade: prepare "+
     wind.ingredientTiers.length+" arranged sushi, merge two T"+
     wind.triggerTier+" triggers and upgrade "+wind.windChainLength+
     " descending sushi in one activation. Shift the upgraded chain west "+
     "and cook the final T"+(wind.finalCookTier-offset)+
     ". Estimated supporting Fuel savings: "+display(wind.fuelSavingPercent)+
     "% versus separate construction; no Salt Shakers are assumed.");
   }else if(proof.supportingMode==="direct-source"){
    steps.push("Once all target copies are complete, you can directly cook T"+
     (proof.startingTier-offset)+" into the "+proof.supportingCount+
     " leftover cells. These are optional filler, not ingredients required for Perfecto.");
   }else{
    steps.push("After building the targets, use the released workspace to make "+
     proof.supportingCount+" supporting sushi, highest tier first (T"+
     proof.supportingHighest+" down to T"+proof.supportingLowest+
     "). These do not improve your immediate Pepper odds.");
   }
   if(proof.directCookReserveCount>0){
    steps.push("Leave "+proof.directCookReserveCount+" extra T"+
     proof.directCookReserveTier+" sushi in the remaining positions. "+
     "They are directly cookable merge material for your next construction, "+
     "not a requirement for the current Pepper chance.");
   }
  }
 }else if(search?.reason==="direct-cooking"){
  steps.push("Cook T1 directly in the available unlocked spaces. No merges are necessary.");
 }else{
  steps.push("Prepare the non-protected sushi shown in the final board. "+
   "This is a simulated candidate using valid merge/Wind actions, "+
   "but an exact step-by-step construction sequence is not available.");
 }
 steps.push("Arrange the final sushi to match the board above. Put the "+
  "highest tiers on available Hot, Cold or Milktoast plates where possible.");
 steps.push("Once the target copies are ready, activate Pepper one use at a time. "+
  "Stop as soon as T"+target+" becomes Perfecto.");
 return steps;
}
export function initializePerfectoUI(getSave){
 let plannerTab=readSubtab(PLANNER_TAB_KEY,PLANNER_SUBTABS,"combo"),tierChoice="auto";
 let accountPlan=null,benchmarkPlan=null,hoveredPosition=null,pinnedPosition=null;
 const benchmarkToggle=$("perfectoShowBenchmark");
 const comparisonStatus=$("perfectoComparePosition");
 const comparisonWrap=document.querySelector(".perfecto-board-comparison");
 const infoTrigger=$("perfectoMilestoneInfo");
 const infoBox=infoTrigger.closest(".perfecto-milestone-info");
 const closeMilestoneInfo=()=>{
  infoBox.classList.remove("is-open");
  infoTrigger.setAttribute("aria-expanded","false");
 };
 infoTrigger.addEventListener("click",()=>{
  const opened=infoBox.classList.toggle("is-open");
  infoTrigger.setAttribute("aria-expanded",String(opened));
 });
 document.addEventListener("pointerdown",event=>{
  if(!infoBox.contains(event.target))closeMilestoneInfo();
 });
 document.addEventListener("keydown",event=>{
  if(event.key==="Escape")closeMilestoneInfo();
 });
 const targetSelect=$("perfectoTarget");
 const cookTierInput=$("perfectoCookTier");
 const summary=$("perfectoTargetSummary");
 const mode=$("ppMode"),grid=$("ppGrid"),shape=$("ppShape");
 shapes.forEach((name,i)=>shape.append(new Option(name,String(i))));
 shape.value="9";
 for(const input of [mode,grid])input.addEventListener("change",render);
 function advice(r){
  const f=r.profile,pc=x=>Number(x.toFixed(3))+"%",under=!f.confirmed;
  text("ppDaily",!f.unlocked?"Locked":f.daily==null?"Unknown":"+"+f.daily+" / day");
  text("ppTime",!f.unlocked||r.supply.days==null?"No daily projection":display(r.supply.days)+" daily resets on average after preparation, including stored Pepper");
  text("ppMarginal",r.marginal==null?"—":display(r.marginal)+" Pepper");
  text("ppAny",f.unlocked?percent(r.anyStack):"Locked");
  text("ppBreakdown","Bottomless "+pc(f.bottom)+(f.doubled?" (doubled)":"")+" + Knowledge "+pc(f.knowledge)+" + Shakin’ It Lv "+f.level+" ("+(shapes[f.shape]||"no shape")+") "+pc(f.research)+" = "+pc(f.raw)+" before the cap. "+(grid.value===""?"Using a minimum 1× global grid multiplier. Enter your actual multiplier for finer estimates.":"Using your entered grid multiplier."));
  text("ppAdvice",f.doubled&&f.withoutDoubler>=60?"You can move this Doubler. Without it you still have "+pc(f.withoutDoubler)+" before the 60% cap."+(f.withoutDoubler-f.research>=60?" Even without Research, "+pc(f.withoutDoubler-f.research)+" is enough.":""):f.free>=.6?"At the cap. No stronger shape is needed.":under?"Free-use and stored odds are lower bounds until you confirm the global grid multiplier.":"A stronger shape can help only up to 60%.");
  shape.onchange=()=>{
   const gain=f.shapeGain[Number(shape.value)];
   text("ppShapeResult",!f.level?"Unlock Shakin’ It to benefit from coverage.":gain<0?"Switching would cost "+Number((-gain).toFixed(3))+" percentage points.":gain>0?"If available, this shape adds "+Number(gain.toFixed(3))+" percentage points after the cap. Compare what you would lose elsewhere. Daily uses stay the same.":"This change adds no free-use chance.");
  };
  shape.onchange();
  $("ppMissing").replaceChildren(...r.other.map(x=>node("p","","T"+x.tier+" · "+x.n+" copies · "+percent(x.chance)+" per activation · "+percent(x.stack)+" with stored Pepper")));
  const peers=r.other.filter(x=>x.tier!==r.target),focus=r.other.find(x=>x.tier===r.target);
  const second=$("ppSecond"),split=$("ppSplit");
  $("ppMix").hidden=!peers.length||!focus||!r.plan.additionalCopies;
  second.replaceChildren(...peers.map(x=>new Option("T"+x.tier,x.tier)));
  split.max=r.plan.additionalCopies;split.value=Math.floor(r.plan.additionalCopies/2);
  const updateSplit=()=>{
   const peer=peers.find(x=>x.tier===Number(second.value));
   if(!peer||!focus)return;
   const v=splitForecast(focus,peer,split.value,r.profile,r.preparation.pepperAvailable);
   text("ppSplitResult",v.first+" × T"+r.target+" ("+percent(v.a)+") · "+v.second+" × T"+peer.tier+" ("+percent(v.b)+") · Either "+percent(v.any)+" · Both "+percent(v.both));
  };
  second.onchange=split.oninput=updateSplit;updateSplit();
  const a=r.search,bonus=r.cook;
  const baseline=a.frames?a.hours:Math.max((a.purchased*2+Number(a.certificate?.mergesExact||0)*1.5)/3600,Math.max(0,(a.certificate?.estimatedFuel||0)-r.economy.currentFuel)/Math.max(1,r.economy.generationPerHour));
  text("ppEffort",display(baseline)+" hr");
  text("ppEffortNote",display(a.purchased)+" baseline cooks · 2 s per cook, 1.5 s per merge, plus any fuel wait. Excludes optional filler and moves.");
  const basis=a.frames?(r.strategy==="quick"?"Quick checks up to 100 actions from your save.":"Balanced chose the imported route."):
   (r.strategy==="balanced"?"Balanced compares the imported route with staged recipes using prep time plus expected daily resets.":"Maximum favors the largest certified copy count.");
  const request=a.sourceTier-bonus.guaranteed;
  text("ppRoute",basis+" "+(a.frames?"Keeps other unfinished tiers. ":"Staged layout. Base counts assume no extra rolls. "+(r.strategy==="maximum"?"Lower tiers may be replaced. ":""))+
    (request>0?"Select T"+request+" for T"+a.sourceTier+(bonus.extra>0?" with a "+percent(bonus.extra)+" chance of T"+(a.sourceTier+1):"")+". ":"")+
    "Wait for Wind to finish before the next drag. Reimport if bonus rolls or blue fireplaces change the board.");
 }
 function setPlannerTab(target){
  if(!PLANNER_SUBTABS.includes(target))return;
  plannerTab=target;
  rememberSubtab(PLANNER_TAB_KEY,target,PLANNER_SUBTABS);
  $("solver").classList.toggle("hidden",plannerTab!=="combo");
  $("perfectoPlanner").classList.toggle("hidden",plannerTab!=="perfecto");
  $("perfectoPlanner").setAttribute("aria-hidden",String(plannerTab!=="perfecto"));
  $("knowledgePlanner").classList.toggle("hidden",plannerTab!=="knowledge");
  $("knowledgePlanner").setAttribute("aria-hidden",String(plannerTab!=="knowledge"));
  for(const choice of document.querySelectorAll("[data-planner-target]")){
   const selected=choice.dataset.plannerTarget===plannerTab;
   choice.setAttribute("aria-selected",String(selected));
   choice.tabIndex=selected?0:-1;
  }
  for(const card of document.querySelectorAll("[data-planner-card]")){
   const selected=card.dataset.plannerCard===plannerTab;
   card.classList.toggle("is-active",selected);
   card.setAttribute("aria-pressed",String(selected));
  }
  if(plannerTab==="perfecto")render();
 }
 for(const card of document.querySelectorAll("[data-planner-card]")){
  card.addEventListener("click",()=>{
   const target=card.dataset.plannerCard;
   setPlannerTab(target);
   const panelId={combo:"solver",perfecto:"perfectoPlanner",
    knowledge:"knowledgePlanner"}[target];
   if(panelId)$(panelId)?.scrollIntoView({behavior:"smooth",block:"start"});
  });
 }
 for(const button of document.querySelectorAll("[data-planner-target]")){
  button.addEventListener("click",()=>setPlannerTab(button.dataset.plannerTarget));
  button.addEventListener("keydown",event=>{
   if(event.key!=="ArrowLeft"&&event.key!=="ArrowRight")return;
   event.preventDefault();
   const index=PLANNER_SUBTABS.indexOf(plannerTab);
   const next=PLANNER_SUBTABS[(index+(event.key==="ArrowRight"?1:PLANNER_SUBTABS.length-1))%PLANNER_SUBTABS.length];
   document.querySelector('[data-planner-target="'+next+'"]').focus();
   setPlannerTab(next);
  });
 }
 targetSelect.addEventListener("change",()=>{tierChoice=targetSelect.value;render();});
 cookTierInput?.addEventListener("change",render);
 $("perfectoResetTarget").addEventListener("click",()=>{tierChoice="auto";render();});
 function text(id,value){$(id).textContent=value;}
 function sushiIcon(tier,css){
  const img=node("img",css);
  img.src=sushiTierIconPath(tier);
  img.alt="";img.loading="lazy";img.onerror=()=>img.remove();
  return img;
 }
 function renderBoard(result,plan=result.plan,hostId="perfectoBoard"){
  const box=$(hostId);
  box.replaceChildren();
  if(!plan){
   box.append(node("p","hint","Import an account save to see a recommended board."));
   return;
  }
  for(const cell of plan.board){
   const div=node("div","perfecto-tile perfecto-"+cell.role);
   div.dataset.position=String(cell.index);
   div.dataset.tier=String(cell.preparedTier>=0?cell.preparedTier+1:0);
   if(cell.slot>=0)div.classList.add("slot-"+cell.slot);
   else div.classList.add("locked");
   if(cell.preparedTier!==null&&cell.preparedTier>=0){
    const tier=cell.preparedTier+1;
    div.append(sushiIcon(tier,"perfecto-tile-icon"),
     node("span","perfecto-tile-tier","T"+tier));
   }else if(cell.slot>=0)div.append(node("span","perfecto-tile-empty","·"));
   const before=cell.tile>=0?"T"+(cell.tile+1):"Empty";
   const after=cell.preparedTier>=0?"T"+(cell.preparedTier+1):"Empty";
   const slotLabel=["Regular","Hot","Cold","Milktoast"][cell.slot]??"Locked";
   div.title="Position "+(cell.index+1)+" · "+slotLabel+" slot · "+
    before+" → "+after+" · "+cell.role;
   if(cell.newCopy)div.classList.add("perfecto-new-copy");
   box.append(div);
  }
 }

 // The same position is highlighted in both *final* boards. Hover temporarily,
 // or click to pin the comparison until clicked again.
 function cellLabel(cell){
  return !cell||cell.slot<0?"Locked":cell.preparedTier>=0?
   "T"+(cell.preparedTier+1):"Empty";
 }
 function highlightComparison(){
  const index=hoveredPosition??pinnedPosition;
  for(const host of [$("perfectoBoard"),$("perfectoMaxBoard")]){
   for(const tile of host.querySelectorAll(".perfecto-tile")){
    tile.classList.toggle("perfecto-tile-matched",
     index!==null&&Number(tile.dataset.position)===index);
   }
  }
  if(index===null){
   comparisonStatus.textContent=benchmarkToggle.checked?
    "Hover or select a board cell to compare its position.":
    "Hover a cell to inspect its position. Enable the benchmark to compare.";
   return;
  }
  const shownTier=hostId=>{
   const tile=$(hostId).querySelector('.perfecto-tile[data-position="'+index+'"]');
   const value=Number(tile?.dataset.tier);
   if(!tile)return null;
   if(tile.classList.contains("locked"))return "Locked";
   return value>0?"T"+value:"Empty";
  };
  const current=shownTier("perfectoBoard")??cellLabel(accountPlan?.board?.[index]);
  const benchmark=shownTier("perfectoMaxBoard")??cellLabel(benchmarkPlan?.board?.[index]);
  comparisonStatus.textContent="Position "+(index+1)+" · Account: "+current+
   (benchmarkToggle.checked?" · T46: "+benchmark:"")+
   (pinnedPosition===index?" · Selected":"");
 }
 function setComparisonVisibility(){
  const visible=benchmarkToggle.checked;
  comparisonWrap.classList.toggle("is-benchmark-hidden",!visible);
  $("perfectoScenarioDifference").classList.toggle("hidden",!visible);
  highlightComparison();
 }
 benchmarkToggle.addEventListener("change",setComparisonVisibility);
 for(const id of ["perfectoBoard","perfectoMaxBoard"]){
  const board=$(id);
  board.tabIndex=0;
  board.setAttribute("aria-describedby","perfectoComparePosition");
  const getPosition=event=>{
   const tile=event.target.closest?.(".perfecto-tile");
   return tile&&board.contains(tile)?Number(tile.dataset.position):null;
  };
  board.addEventListener("mouseover",event=>{
   const position=getPosition(event);
   if(position===null)return;
   if(hoveredPosition!==position){hoveredPosition=position;highlightComparison();}
  });
  board.addEventListener("mouseleave",()=>{
   hoveredPosition=null;highlightComparison();
  });
  board.addEventListener("click",event=>{
   const position=getPosition(event);
   if(position===null)return;
   pinnedPosition=pinnedPosition===position?null:position;
   highlightComparison();
  });
  board.addEventListener("keydown",event=>{
   const jumps={ArrowLeft:-1,ArrowRight:1,ArrowUp:-15,ArrowDown:15};
   if(Object.hasOwn(jumps,event.key)){
    event.preventDefault();
    const initial=hoveredPosition??pinnedPosition??0;
    pinnedPosition=Math.max(0,Math.min(119,initial+jumps[event.key]));
    hoveredPosition=null;highlightComparison();
   }else if(event.key==="Escape"){
    pinnedPosition=null;hoveredPosition=null;highlightComparison();
   }
  });
 }
 // Recipe stages are a compact, recursively repeated construction pattern.
 // A full individual-merge replay is not available from the proof certificate.
 function bindRecipeNavigator(prefix){
  const section=$(prefix+"RecipeNavigator");
  const state={stages:[],index:0,offset:0};
  function show(){
   if(!state.stages.length){section.classList.add("hidden");return;}
   section.classList.remove("hidden");
   const stage=state.stages[state.index];
   text(prefix+"RecipeCount","Stage "+(state.index+1)+" of "+state.stages.length);
   text(prefix+"RecipeStage","T"+stage.from+
    (stage.direct?" · Direct cook":" → T"+stage.to));
   const visual=$(prefix+"RecipeVisual");
   const pieces=Array.from({length:stage.ingredients},()=>node("span",
    "perfecto-recipe-ingredient","T"+stage.from));
   visual.replaceChildren(...pieces,node("span","perfecto-recipe-arrow",
    stage.direct?"Direct cook":"→"),
    node("span","perfecto-recipe-product","T"+stage.to));
   visual.classList.toggle("uses-wind",stage.wind);
   const instructions=stage.direct?
    "Select T"+(stage.from-state.offset)+" for T"+stage.from+". No merges are needed for this tier.":
    stage.wind?
    "Prepare three T"+stage.from+" sushi together. Merge left into middle: "+
    "the merge makes T"+(stage.from+1)+" and Wind upgrades the right sushi. "+
    "Then merge the right sushi into the middle to produce T"+stage.to+".":
    "Prepare two T"+stage.from+" sushi. Merge right into left to produce T"+
    stage.to+". Rebuild the ingredients as often as later stages require.";
   text(prefix+"RecipeDescription",instructions);
   $(prefix+"RecipePrev").disabled=state.index===0;
   $(prefix+"RecipeNext").disabled=state.index===state.stages.length-1;
   $(prefix+"RecipeFinal").disabled=
    state.index>=perfectoFinalMergeIndex(state.stages);
   $(prefix+"RecipeStart").disabled=state.index===0;
  }
  $(prefix+"RecipePrev").addEventListener("click",()=>{
   state.index=Math.max(0,state.index-1);show();
  });
  $(prefix+"RecipeNext").addEventListener("click",()=>{
   state.index=Math.min(state.stages.length-1,state.index+1);show();
  });
  $(prefix+"RecipeFinal").addEventListener("click",()=>{
   state.index=perfectoFinalMergeIndex(state.stages);show();
  });
  $(prefix+"RecipeStart").addEventListener("click",()=>{
   state.index=0;show();
  });
  return (search,target)=>{
   const proof=search?.certificate;
   state.offset=search?.offset??0;
   const check=proof?perfectoRecipeIntegrity(proof,search.sourceTier,target):null;
   state.stages=check&&!check.valid?[]:
    perfectoRecipeStages(proof,search?.sourceTier,
     search?.reason==="direct-cooking"?target:null);
   state.index=0;show();
   return check;
  };
 }
 const accountRecipe=bindRecipeNavigator("perfecto");
 const maximumRecipe=bindRecipeNavigator("perfectoMax");
 // This replay uses the exact contiguous supporting staircase AND the
 // adjacent target position on the recommended board. Never erase any other
 // target sushi, and never display an extra fictitious unlocked workspace.
 function bindBoardReplay(prefix,boardId){
  const state={replay:null,plan:null,result:null,target:null,step:-1};
  const btn=id=>$(prefix+"Replay"+id);
  let cascadeTimer=null,cascadeToken=0,cascadeFrame=null;
  const cancelCascade=()=>{
   cascadeToken++;
   if(cascadeTimer!==null)clearTimeout(cascadeTimer);
   cascadeTimer=null;cascadeFrame=null;
  };
  // Cascades are one merge in the simulator. Animate the Wind upgrade
  // snapshots automatically WITHOUT advancing the walkthrough step number.
  function goToStep(next,{animate=false}={}){
   cancelCascade();
   const replay=state.replay;
   if(!replay?.available)return;
   state.step=Math.max(0,Math.min(replay.totalSteps,Number(next)||0));
   if(animate&&state.step>0){
    const current=replay.getFrame(state.step);
    const previous=replay.getFrame(state.step-1);
    const frames=perfectoWindAnimationFrames(previous.board,current.event);
    if(frames.length){
     const token=cascadeToken;
     let cursor=0;
     const play=()=>{
      if(token!==cascadeToken)return;
      if(cursor>=frames.length){
       cascadeFrame=null;cascadeTimer=null;paint();return;
      }
      cascadeFrame=frames[cursor++];
      paint();
      cascadeTimer=setTimeout(play,cursor===1?160:135);
     };
     play();return;
    }
   }
   paint();
  }
  function paint(){
   const {replay,plan,result,target,step}=state;
   if(!replay?.available||!plan)return;
   const actualFrame=step>=0?replay.getFrame(step):null;
   const frame=cascadeFrame&&actualFrame?
    {...actualFrame,board:cascadeFrame.board}:actualFrame;
   const event=actualFrame?.event??null;
   if(step<0)renderBoard(result,plan,boardId);
   else{
    renderBoard(result,{...plan,board:plan.board.map((cell,i)=>{
     if(cell.slot<0)return cell;
     const tier=Number(frame.board[i]??0);
     return {...cell,preparedTier:tier>0?tier-1:-1,
      role:tier===target?"target":tier>target?"protected":
       tier>0?"ingredient":"empty",newCopy:false};
    })},boardId);
    const host=$(boardId);
    const mark=(pos,cls)=>{
     if(!Number.isInteger(pos)||pos<0||pos>=120)return;
     host.querySelector('.perfecto-tile[data-position="'+pos+'"]')
      ?.classList.add(cls);
    };
    // The highlighted positions are precisely the red-line support sushi
    // and the single T62 indicated by the arrow in the proposed layout.
    for(const pos of replay.supportPositions)mark(pos,"perfecto-replay-workspace");
    if(frame.board[replay.targetPosition]===0)
     mark(replay.targetPosition,"perfecto-replay-missing");
    if(event){
     if(event.kind==="merge"||event.kind==="move"){
      mark(event.src,"perfecto-replay-from");
      mark(event.dst,"perfecto-replay-to");
     }else if(Number.isInteger(event.at))mark(event.at,"perfecto-replay-to");
     if(cascadeFrame){
      mark(cascadeFrame.at,"perfecto-replay-wind-live");
     }else for(const extra of event.events??[])
      if(extra.kind==="wind")mark(extra.at,"perfecto-replay-wind");
    }
   }
   const done=step===replay.totalSteps;
   text(prefix+"ReplayStatus",cascadeFrame?
    "Heat of the East Wind · Automatic cascade ("+
    cascadeFrame.windIndex+"/"+cascadeFrame.windTotal+")":
    step<0?"Final recommended board":
    step===0&&replay.imported?"Imported board":step===0?"Construction area empty · Final T"+target+" missing":
    replay.imported?(done?"Imported route complete":"Imported route · T"+target):done?"Final T"+target+" and supporting staircase completed":
    step<replay.finalFillIndex?"Building the last T"+target:
    "Rebuilding the supporting staircase");
   if(step<0)text(prefix+"ReplayProgress",
    display(replay.totalSteps)+" validated steps");
   else{
    const filled=Array.from(frame.board).filter((tier,i)=>
     replay.slots[i]>=0&&tier>0).length;
    text(prefix+"ReplayProgress",display(step)+" / "+display(replay.totalSteps)+
     " · "+filled+" / "+replay.slots.filter(x=>x>=0).length+
     " filled on recommended board");
   }
   let action=step<0&&replay.imported?"Start on your imported board.":step<0?
    "Start with the supporting sushi and final T"+target+
    " cleared, then construct them on the same board.":
    frame.description??"";
   if(event?.kind==="cook")action+=" · Select T"+(event.request??event.tier-result.cook.guaranteed)+" for T"+event.tier+
    " at position "+(event.at+1)+".";
   else if(event?.kind==="prepared")action+=" · Place previously prepared T"+
    event.tier+" at position "+(event.at+1)+".";
   else if(event?.kind==="move")action+=" · Move T"+event.tier+
    " from position "+(event.src+1)+" to "+(event.dst+1)+".";
   else if(event?.kind==="merge"){
    action+=" · Merge position "+(event.src+1)+" into "+(event.dst+1)+".";
    const effects=event.events?.filter(e=>e.kind==="wind")??[];
    if(effects.length)action+=" Heat of the East Wind upgrades "+
     effects.map(e=>"position "+(e.at+1)+" to T"+e.tier).join(", ")+".";
   }
   if(cascadeFrame){
    action=cascadeFrame.phase==="merge"?
     "Merge completed. Heat of the East Wind is activating automatically.":
     "Heat of the East Wind automatically upgrades position "+
     (cascadeFrame.at+1)+" to T"+cascadeFrame.tier+" ("+
     cascadeFrame.windIndex+"/"+cascadeFrame.windTotal+
     "). No additional Next click is required.";
   }
   text(prefix+"ReplayAction",done&&!cascadeFrame&&!replay.imported?
    "Completed: the last T"+target+" is in position "+(replay.targetPosition+1)+
    ", all supporting sushi are restored, and every other target stayed in place.":
    action);
   const nextStage=btn("Cycle");
   nextStage.classList.remove("hidden");
   nextStage.disabled=step<0||step>=replay.finalFillIndex||!!cascadeFrame;
   btn("Start").disabled=step===0&&!cascadeFrame;
   btn("Prev").disabled=step<=0;
   btn("Next").disabled=step<0||done||!!cascadeFrame;
   btn("Final").disabled=step<0||step>=replay.lastMergesIndex||!!cascadeFrame;
   btn("Cascade").disabled=step<0||replay.windCascadeIndex===null||
    step>=replay.windCascadeIndex||!!cascadeFrame;
   btn("Fill").disabled=step<0||done||!!cascadeFrame;
   btn("Done").disabled=step<0;
   highlightComparison();
  }
  btn("Start").addEventListener("click",()=>goToStep(0));
  btn("Prev").addEventListener("click",()=>goToStep(state.step-1));
  btn("Next").addEventListener("click",()=>goToStep(state.step+1,{animate:true}));
  btn("Cycle").addEventListener("click",()=>{
   if(!state.replay?.available)return;
   goToStep(state.replay.nextMilestone(state.step),{animate:true});
  });
  btn("Final").addEventListener("click",()=>{
   goToStep(state.replay?.lastMergesIndex??0,{animate:true});
  });
  btn("Cascade").addEventListener("click",()=>{
   const at=state.replay?.windCascadeIndex;
   if(at===null||at===undefined)return;
   goToStep(Math.max(0,at-1));
  });
  btn("Fill").addEventListener("click",()=>{
   goToStep(state.replay?.totalSteps??0);
  });
  btn("Done").addEventListener("click",()=>{
   cancelCascade();state.step=-1;paint();
  });
  return (saved,result,plan,search,target)=>{
   cancelCascade();
   state.result=result;state.plan=plan;state.target=target;state.step=-1;
   state.replay=search.frames?routeReplay(search,target):createPerfectoInPlaceReplay(saved,search,plan,target);
   const replay=state.replay,ready=replay.available;
   const cookLimit=ready?replay.maxCookTier-result.cook.guaranteed:
    (search?.cookedSourceTier??search?.sourceTier??null);
   btn("Cycle").textContent="Next tier milestone";
   btn("Fill").textContent="Finish board";
   text(prefix+"ReplayStatus",ready?
    "In-place final T"+target+" · "+(replay.partial?
     "Prepared T"+replay.sourceTier+" checkpoint":"Using ingredients from T"+replay.sourceTier):
    "Replay unavailable");
   text(prefix+"ReplayProgress",ready?display(replay.totalSteps)+" steps":"—");
   text(prefix+"ReplayAction",ready?
    "Clear the "+replay.supportPositions.length+" supporting sushi and the adjacent "+
    "T"+target+", then follow verified moves in those exact board positions.":
    "This construction cannot be validated for T"+cookLimit+": "+replay.reason);
   if(search.frames){
    text(prefix+"ReplayStatus",ready?"Imported board · "+replay.totalSteps+" actions":"Imported board");
    text(prefix+"ReplayAction",ready?"Start from your saved Sushi layout.":"No further actions recommended by this route.");
    text(prefix+"ReplayLimit","Modeled cooking rolls. Reimport after any deviation.");
    for(const id of ["Start","Prev","Next","Cycle","Final","Cascade","Fill","Done"])btn(id).disabled=!ready||id!=="Start";
    return replay;
   }
   const wind=search?.certificate?.supportingCascade;
   text(prefix+"ReplayLimit",ready?
    "IN-PLACE WALKTHROUGH · Highest directly cookable T"+cookLimit+
    (replay.partial?" · Starts from pre-prepared T"+replay.sourceTier+
     " ingredients; earlier cooking and merging must be completed separately.":
     " · Select T"+(replay.sourceTier-result.cook.guaranteed)+" for T"+replay.sourceTier+".")+" Positions "+
    (replay.workspacePositions[0]+1)+"–"+
    (replay.workspacePositions.at(-1)+1)+" ("+
    replay.requiredSlots+" cells) are used. All other T"+target+
    " copies remain unchanged. "+
    (replay.strategy==="recycled-wind"?
     "RECYCLING VERIFIED · Repeatedly select T"+(replay.sourceTier-result.cook.guaranteed)+
     ", merge and reuse the Wind staircase until T"+target+
     " is constructed. The final staircase is then restored. "+
     display(replay.totalCooks)+" legal cooks, "+
     display(replay.totalMerges)+" merges, "+
     display(replay.totalMoves)+" moves. ":
     replay.recyclingNeeds!==null&&replay.recyclingNeeds>replay.requiredSlots?
     "The larger recycled demonstration needs "+
     replay.recyclingNeeds+" slots; the certified compact method is used instead. ":"")+
    (wind?"A longer Wind cascade rebuilds the supporting staircase near the end. ":"")+
    "This begins from a prepared near-final board, not your imported save. "+
    "No Salt Shakers are assumed.":
    "No unverified or oversized workspace will be displayed.");
   for(const id of ["Start","Prev","Next","Cycle","Final","Cascade","Fill","Done"])
    btn(id).disabled=!ready||id!=="Start";
   return replay;
  };
 }
 const accountBoardReplay=bindBoardReplay("perfecto","perfectoBoard");
 const maximumBoardReplay=bindBoardReplay("perfectoMax","perfectoMaxBoard");
 function renderBonuses(result){
  const host=$("perfectoBonusCards");host.replaceChildren();
  for(const k of result.bonus.rows){
   const item=node("div","perfecto-bonus-item");
   item.append(sushiIcon(k.tier,"perfecto-bonus-icon"));
   const info=node("div","perfecto-bonus-copy");
   info.append(node("strong","","T"+k.tier+" · "+k.name),
    node("span","",k.discovered?
     "Knowledge Lv "+display(k.level)+(k.perfecto?" · Perfecto":" · Not Perfecto"):
     "Not discovered"),
    node("span","perfecto-bonus-value",
     k.discovered?"+"+display(k.bonus)+"% to Perfecto chance":"No active bonus"));
   item.append(info);host.append(item);
  }
  text("perfectoBonusTotal",display(result.bonus.knowledgeMultiplier)+"×");
 }
 function renderKnowledgeTheory(result){
  const host=$("perfectoTheoryMilestones");host.replaceChildren();
  const milestone=perfectoKnowledgeMilestones(result.bonus.rows,result.target,result.plan?.copies??0);
  if(!milestone.available){
   text("perfectoTheoryLevels","Both T50 and T54 are required.");
   text("perfectoTheoryBonus",milestone.reason);
   for(const tier of [50,54]){
    text("perfectoTheoryT"+tier+"Current","—");
    text("perfectoTheoryT"+tier+"Next","—");
    text("perfectoTheoryT"+tier+"Delta","—");
   }
   for(const id of ["perfectoTheoryBefore","perfectoTheoryAfter","perfectoTheoryGain"])text(id,"—");
   return;
  }
  const first=milestone.rows[0];
  const byTier=tier=>milestone.currentLevels.find(x=>x.tier===tier);
  const nextTier=tier=>first.levels.find(x=>x.tier===tier);
  text("perfectoTheoryLevels","T50 Lv "+byTier(50).level+" → "+nextTier(50).level+
   " · T54 Lv "+byTier(54).level+" → "+nextTier(54).level);
  for(const tier of [50,54]){
   const current=byTier(tier).level,goal=nextTier(tier).level;
   const remaining=Math.max(0,goal-current);
   text("perfectoTheoryT"+tier+"Current",display(current));
   text("perfectoTheoryT"+tier+"Next",display(goal));
   text("perfectoTheoryT"+tier+"Delta","+"+display(remaining)+
    (remaining===1?" level":" levels"));
  }
  text("perfectoTheoryBonus","Combined Knowledge bonus: +"+display(milestone.currentBonus)+
   "% → +"+display(first.combinedBonus)+"%. Both tiers use their current Perfecto multipliers.");
  text("perfectoTheoryBefore",percent(milestone.currentChance));
  text("perfectoTheoryAfter",percent(first.chance));
  const relative=milestone.currentChance>0?
   100*(first.chance/milestone.currentChance-1):null;
  text("perfectoTheoryGain",relative!==null?
   "+"+display(relative)+"% relative":"—");
  function deltaText(chance){
   const relativeGain=milestone.currentChance>0?
    100*(chance/milestone.currentChance-1):null;
   return relativeGain===null?"—":"+"+display(relativeGain)+"%";
  }
  for(const entry of milestone.rows){
   const tr=node("tr");
   if(entry===first)tr.classList.add("is-next");
   const t50=entry.levels.find(x=>x.tier===50);
   const t54=entry.levels.find(x=>x.tier===54);
   for(const value of ["Lv "+t50.level,"Lv "+t54.level,
    "+"+display(entry.combinedBonus)+"%",percent(entry.chance),
    deltaText(entry.chance)]){
    tr.append(node("td","",value));
   }
   host.append(tr);
  }
 }
 function render(){
  if(plannerTab!=="perfecto")return;
  const saved=getSave();
  const available=availablePerfectoTargets(saved);
  const auto=targetSelect.querySelector('option[value="auto"]');
  const next=available[0]?.tier??null;
  auto.textContent=next?"Auto · next missing tier (T"+next+")":
   "Auto · no missing discovered tiers";
  for(const option of [...targetSelect.options].slice(1))option.remove();
  for(const k of available){
   const option=document.createElement("option");
   option.value=String(k.tier);option.textContent="T"+k.tier+" · "+k.name;
   targetSelect.append(option);
  }
  if(tierChoice!=="auto"&&!available.some(k=>k.tier===Number(tierChoice))){
   tierChoice="auto";
  }
  targetSelect.value=tierChoice;
  const cookTierValue=cookTierInput?.value.trim()??"";
  const parsedCookTier=Number(cookTierValue);
  const validCookTier=cookTierValue!==""&&Number.isInteger(parsedCookTier)&&
   parsedCookTier>=1&&parsedCookTier<=46;
  const cookTier=validCookTier?parsedCookTier:null;
  const invalidCookTier=cookTierValue!==""&&!validCookTier;
  cookTierInput?.setAttribute("aria-invalid",String(invalidCookTier));
  text("perfectoCookTierHint",invalidCookTier?
   "Choose a whole-number tier from T1 to T46. The JSON estimate is used until corrected.":
   validCookTier?"Using confirmed T"+cookTier+" as the account's highest cooking tier; the walkthrough will respect it.":
   "Optional: correct the estimated direct-cooking limit. Leave empty to use JSON.");
  const result=getPerfectoPlanner(saved,{tier:tierChoice,cookTier,strategy:mode.value,gridMultiplier:Number(grid.value)});
  text("perfectoHeaderTarget",result.target?"CURRENT TARGET · T"+result.target:
   "No active Perfecto target");
  renderBonuses(result);
  const ready=!!result.target&&!!result.plan;
  $("perfectoCalculator").classList.toggle("hidden",!ready);
  $("perfectoNoData").classList.toggle("hidden",ready);
  if(!ready){
   accountPlan=null;benchmarkPlan=null;hoveredPosition=null;pinnedPosition=null;
   highlightComparison();
   $("perfectoRecipeNavigator").classList.add("hidden");
   $("perfectoReplayControls").classList.add("hidden");
   $("perfectoMaxReplayControls").classList.add("hidden");
   $("perfectoMaxRecipeNavigator").classList.add("hidden");
   text("perfectoNoData",result.reason==="complete"?
    "All discovered sushi are Perfecto. Import an updated save after discovering more.":
    "Import your game save JSON on Overview to plan your Perfecto board.");
   return;
  }
  advice(result);
  renderKnowledgeTheory(result);
  $("perfectoReplayControls").classList.remove("hidden");
  $("perfectoMaxReplayControls").classList.remove("hidden");
  const p=result.plan;
  const account=result.comparisons.account;
  const maximum=result.comparisons.maximum;
  accountPlan=p;benchmarkPlan=maximum.plan;
  hoveredPosition=null;pinnedPosition=null;
  const accountCheck=accountRecipe(account.search,result.target);
  maximumRecipe(maximum.search,result.target);
  text("perfectoAccountScenario",p.copies+" target copies · "+percent(account.chance)+" per Pepper");
  text("perfectoMaximumScenario",(maximum.plan?.copies??0)+
   " target copies · "+percent(maximum.chance)+" per Pepper");
  function scenarioFuel(comparison){
   const econ=comparison.economy;
   const source=comparison.search?.sourceTier;
   const optionalFuel=Number(econ?.totalFuel)-Number(econ?.targetFuel);
   if(comparison.search.frames)return comparison.search.purchased+" cooks · "+comparison.search.mergers+" merges · "+display(comparison.search.spent)+" Fuel";
   return "Select "+(source>result.cook.guaranteed?"T"+(source-result.cook.guaranteed):"—")+
    " · Base fuel "+display(econ?.targetFuel)+
    (Number.isFinite(optionalFuel)&&optionalFuel>0?
     " · Optional filler: "+display(optionalFuel)+" Fuel":"");
  }
  text("perfectoAccountFuel",scenarioFuel(account));
  text("perfectoMaximumFuel",scenarioFuel(maximum));
  text("perfectoScenarioDifference",
   "Benchmark difference: "+result.comparisons.copyDifference+
   " target copies · "+result.comparisons.percentagePointGain.toFixed(4)+
   " percentage points per Pepper. The benchmark assumes T46 direct cooking and is not your current account.");
  text("perfectoAccountBoardTag",
   cookTier!==null?"Confirmed T"+cookTier+" cooking tier":"Estimated from imported JSON");
  text("perfectoMaximumBoardTag","T46 directly cookable · hypothetical");
  const maxP=maximum.plan;
  text("perfectoMaximumSummary",maxP?
   maxP.copies+" target copies · "+maxP.protected+" protected higher-tier sushi · "+
   maxP.unlocked+" unlocked slots":"No constructible benchmark board");
  const maximumGuide=$("perfectoMaxPreparationSteps");
  maximumGuide.replaceChildren(...(maxP?
   perfectoPreparationSteps({...result,plan:maxP,search:maximum.search}):
   ["No benchmark preparation available."]).map(step=>node("li","",step)));
  renderBoard(result,maxP,"perfectoMaxBoard");
  maximumBoardReplay(saved,result,maxP,maximum.search,result.target);
  summary.replaceChildren(sushiIcon(result.target,"perfecto-target-icon"),
   node("span","","T"+result.target+" · "+result.current.name+
    (result.current.perfecto?" · Perfecto":" · Not Perfecto")));
  text("perfectoSingleChance",percent(result.singleChance));
  text("perfectoCurrentChance",percent(result.currentChance));
  text("perfectoCurrentOddsRatio",result.currentChance>0?
   "1 in "+display(1/result.currentChance):"No target copies yet");
  text("perfectoPlanChance",percent(result.planChance));
  text("perfectoPlanOddsRatio",result.planChance>0?
   "1 in "+display(1/result.planChance):"No target copies yet");
  text("perfectoCurrentCopies",p.currentCopies+" on board");
  text("perfectoPlanCopies",p.copies+" copies");
  text("perfectoExpectedActivations",numAttempts(result.expectedActivations));
  const delta=result.improvement;
  text("perfectoImprovement",delta.fromZero?"From no chance to "+percent(result.planChance):
   !delta.improvement?"Already at recommended target-copy odds":
   (delta.ratio??1).toLocaleString("en-US",{maximumFractionDigits:2})+
   "× chance per Pepper use");
  text("perfectoImprovementDetail",delta.fromZero?
   "You currently have no T"+result.target+" sushi on the board. "+
   "Preparing "+p.copies+" copies makes a Pepper attempt possible.":
   !delta.improvement?
   "The recommended board does not improve your per-activation Perfecto odds. "+
   "It may still be useful for arranging your sushi.":
   "Current "+percent(result.currentChance)+" → optimized "+
   percent(result.planChance)+" (+"+
   delta.percentagePointGain.toLocaleString("en-US",{maximumFractionDigits:4})+
   " percentage points). Estimated attempts until success: "+
   numAttempts(delta.currentAttempts)+" → "+
   numAttempts(delta.optimizedAttempts)+".");
  text("perfectoCopyCount",p.copies+" target copies found");
  const proof=result.search?.certificate;
  const bonusSlots=p.board.filter(cell=>cell.slot>=1&&cell.slot<=3);
  const bonusTargets=bonusSlots.filter(cell=>cell.role==="target").length;
  const bonusProtected=bonusSlots.filter(cell=>cell.role==="protected").length;
  text("perfectoPreparationSummary",
   p.copies+" target copies · "+p.additionalCopies+" newly produced in the simulation · "+
   (proof?.supportingCount?proof.supportingCount+" supporting sushi · ":"")+
   (proof?.directCookReserveCount?proof.directCookReserveCount+" spare T"+
    proof.directCookReserveTier+" for future merges · ":"")+
   p.protected+" protected higher-tier sushi · "+p.unlocked+" unlocked slots"+
   (bonusSlots.length?" · Special plates: "+bonusProtected+
    " protected high-tier, "+bonusTargets+" target sushi":""));
  text("perfectoProtectedCount",p.protected+" higher-tier sushi preserved");
  const list=$("perfectoPreparationSteps");
  list.replaceChildren(...perfectoPreparationSteps(result).map(step=>node("li","",step)));
  text("perfectoModelNote",result.search.frames?"Imported board simulation. Actual tier rolls can vary.":proof?
   accountCheck&&!accountCheck.valid?
   "Recipe counts did not pass internal consistency checks. Do not rely on this preparation estimate.":
   "Recursive "+(proof.windStages?.length?"Wind-assisted":"merge-only")+
   " construction recipe. The walkthrough demonstrates the last target copy using a "+
   "prepared staging board; it does not replay preparation from your imported save. "+
   "This is not a proven global optimum.":
   result.search?.reason==="direct-cooking"?
   "Direct cooking layout. The slot arrangement can be changed as needed.":
   "Heuristic recipe from "+p.searchAttempts+" evaluated search variants, with "+
   display(p.estimatedManualMerges)+" simulated merges and "+
   display(p.windUpgrades)+" Wind upgrades. This is not an exact move-by-move "+
   "build guide or a proven global maximum.");
  for(const milestone of result.milestones)
   text("perfectoConfidence"+Math.round(milestone.confidence*100),
    numAttempts(milestone.attempts));
  const pepper=result.preparation.pepperAvailable;
  text("perfectoPepperUses",display(pepper));
  text("perfectoKnownFreeChance",(result.freeUse.atCap?"":"≥ ")+
   percent(result.freeUse.knownChance));
  text("perfectoExpectedSpentUpper",numAttempts(result.freeUse.expectedConsumedUpperBound));
  text("perfectoStoredChance",result.profile.unlocked?percent(result.pepperStackChance):"Locked");
  text("perfectoStoredChanceHint",
   pepper===0?"No Pepper available yet.":
   "Includes repeat free uses until success or all "+display(pepper)+" charges are spent.");
  const tip=$("perfectoRecommendation");
  tip.className="perfecto-recommendation perfecto-status-"+result.recommendation.state;
  text("perfectoActionTitle",result.recommendation.title);
  text("perfectoActionText",result.recommendation.text);
  const currentCopies=result.plan?.currentCopies??0;
  const targetCopies=result.plan?.copies??0;
  const state=result.recommendation.state;
  text("perfectoActionProgress",
    state==="completed"?"Perfecto achieved":
    "BOARD PROGRESS · "+display(currentCopies)+" / "+display(targetCopies)+" target copies");
  text("perfectoActionNext",
    state==="ready"?"NEXT: ACTIVATE PEPPER":
    state==="empty"?"NEXT: COLLECT PEPPER":
    state==="completed"?"NEXT: CHOOSE ANOTHER TARGET":
    state==="blocked"?"NEXT: REVIEW AVAILABLE SLOTS":
    "NEXT: BUILD THE OPTIMIZED BOARD");
  renderBoard(result,p,"perfectoBoard");
  accountBoardReplay(saved,result,p,account.search,result.target);
  setComparisonVisibility();
 }
 setPlannerTab(plannerTab);
 return {refresh:render,activateTab:setPlannerTab};
}
