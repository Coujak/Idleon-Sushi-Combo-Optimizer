// Continuous Sushi Knowledge rotations, sharing the Combo Meter merge and
// movement validator. The full imported board is the initial state.
// No Sushi is ever deleted or silently replaced between refills.
import {simulateMerge,simulateRelocation} from "./preparation-physics.mjs?v=1.53.1";
import {packSushiStaircase} from "./knowledge-staircase-packing.mjs?v=1.0.1";

const SIZE=120,COLS=15,MAX=64;
const blank=()=>Array(MAX+1).fill(0);
const count=(board,tier)=>board.reduce((n,t)=>n+(t===tier),0);
const occupied=(board)=>board.reduce((n,t)=>n+(t>0),0);
const unique=(arr)=>[...new Set(arr)];
const location=i=>"R"+(Math.floor(i/COLS)+1)+"C"+(i%COLS+1);
const remaining=(board,slots)=>board.flatMap((tier,i)=>slots[i]>=0&&tier>0?[{at:i,tier}]:[]);
const highest=board=>board.reduce((a,b)=>Math.max(a,b),0);

export function simulateContinuousKnowledgeRotation({
 startingBoard,slots,mode="balanced",targetTier=64,balancedEndTier=64,stackEndTier=false,requestedTier=1,
 guaranteedBonus=0,windCap=0,chain=0,expAt=()=>1,cookCost=()=>1,
 rounds=6,pattern="wind",recipeOffset=0,packingMode="simple",protectedIndices=[],
 protectFocusedMilktoast=true,startingContext="imported",
 coverageTiers=[],coverageMode="recover",roundOffset=0,
 startingTargetCreated=0,levelGoal=null,maximumActions=1800
}={}){
 if(!Array.isArray(startingBoard)||startingBoard.length!==SIZE||
   !Array.isArray(slots)||slots.length!==SIZE)throw Error("Knowledge rotation requires an 8×15 board");
 if(!Number.isInteger(requestedTier)||requestedTier<1||requestedTier>MAX)throw Error("Invalid starting Sushi tier");
 if(!Number.isInteger(targetTier)||targetTier<1||targetTier>MAX)throw Error("Invalid focused Sushi tier");
 if(!Number.isInteger(balancedEndTier)||balancedEndTier<1||balancedEndTier>MAX)
  throw Error("Invalid Balanced end tier");
 const slotsFree=slots.flatMap((v,i)=>v>=0?[i]:[]);
 if(slotsFree.length<2)return {valid:false,reason:"At least two unlocked slots are required"};
 const playable=new Set(slotsFree);
 const maxActions=Math.max(100,Math.min(20000,Math.floor(maximumActions)||1800));
 let board=startingBoard.slice();
 if(board.some((tier,i)=>tier<0||tier>MAX||!Number.isInteger(tier)||tier>0&&!playable.has(i)))
  throw Error("Imported board contains an invalid Sushi tier or locked position");
 const initial=board.slice();
 const bankEndTier=mode==="balanced"&&stackEndTier===true;
 const bankingTarget=mode==="focused"||bankEndTier;
 const protectedSet=new Set(protectedIndices);
 for(const index of protectedSet){
  if(!Number.isInteger(index)||!playable.has(index)||board[index]<1)
   throw Error("Protected passive Sushi must occupy an unlocked, filled plate");
 }
 // Always retain the last original T64 as the permanent board anchor.
 // An extra T64 can legally merge INTO it, never consume this one as source.
 const permanentT64Index=protectedIndices.find(i=>initial[i]===64)??
  initial.lastIndexOf(64);
 if(permanentT64Index>=0)protectedSet.add(permanentT64Index);
 const gains=blank(),frames=[];
 let cooks=0,merges=0,windEvents=0,moves=0,fuel=0,roundsDone=0,
  focusCompressed=0,haltReason="",completed=false;
 let activePhase=bankingTarget?"prepare":"balanced";
 let targetCreated=Math.max(0,Math.floor(Number(startingTargetCreated))||0),
  targetMergedInHarvest=0,peakTargetCopies=count(board,targetTier);
 const harvestBatches=[];
 const discoveredCoverage=Array.isArray(coverageTiers)&&coverageTiers.length?
  [...new Set(coverageTiers.filter(t=>Number.isInteger(t)&&t>=1&&t<=MAX))]:
  Array.from({length:MAX},(_,i)=>i+1);
 let balancedCycles=0;
 let totalXp=levelGoal?.xp??0;
 const expDelta=events=>{
  const out=blank();
  for(const event of events){
   if(!Number.isInteger(event.tier)||event.tier<1||event.tier>MAX||event.at<0||event.at>=SIZE)
    throw Error("Invalid Sushi EXP event");
   const value=Number(expAt(event.tier,event.at));
   if(!(value>=0)||!Number.isFinite(value))throw Error("Knowledge EXP cannot be calculated");
   // Preserve the gain on its individual result event. One East Wind
   // action can create several Sushi under different fireplace columns.
   event.knowledgeExp=value;
   out[event.tier]+=value;gains[event.tier]+=value;
   if(bankingTarget&&event.tier===targetTier){
    targetCreated++;
    totalXp+=value;
    if(levelGoal&&totalXp>=levelGoal.required){
     completed=true;
     haltReason="T"+targetTier+" has enough Knowledge EXP for the next level";
    }
   }
  }
  return out;
 };
 const record=(kind,title,detail,events=[],values=blank(),extras={})=>{
  if(bankingTarget)peakTargetCopies=Math.max(peakTargetCopies,count(board,targetTier));
  frames.push({kind,title,detail,board:board.slice(),events,gains:values,
   protectedIndices:[...protectedSet],phase:activePhase,
   targetCopies:bankingTarget?count(board,targetTier):null,
   targetCreated:bankingTarget?targetCreated:null,
   exp:values.reduce((a,b)=>a+b,0),...extras});
 };
 record("start",startingContext==="designed"?"Preparation design start":"Current Sushi board",
  startingContext==="designed"?
   "Designed preparation scenario, not the imported Sushi inventory. "+
   "Any needed cleanup of the current board must be done legally before this plan. "+
   "The original highest-tier anchor stays in its original position.":
   "This is the imported board; no Sushi were removed to make space.");
 const applyMerge=(src,dst,kind="merge")=>{
  const old=board;
  const action=simulateMerge(old,src,dst,windCap,chain,64);
  if(!action||protectedSet.has(src)||
   (protectedSet.has(dst)&&old[dst]!==64)||
   action.events.some(e=>!playable.has(e.at))||
   [...protectedSet].some(i=>action.board[i]!==old[i]))return false;
  board=action.board;
  if(mode==="focused"&&activePhase==="harvest"&&
   old[src]===targetTier&&old[dst]===targetTier)targetMergedInHarvest+=2;
  if(mode==="focused"&&protectFocusedMilktoast)
   for(const ev of action.events)
    if(ev.tier===targetTier&&slots[ev.at]===3)protectedSet.add(ev.at);
  const values=expDelta(action.events);
  merges++;windEvents+=action.events.length-1;
  record(kind,(activePhase==="harvest"?"Harvest · ":"")+"Merge T"+old[src]+" → T"+board[dst],
   location(src)+" → "+location(dst)+
   (action.events.length>1?" · "+(action.events.length-1)+" East Wind upgrades":""),
   action.events,values,{src,dst});
  if(mode==="balanced"&&!bankEndTier&&!completed&&action.events.some(event=>
   event.tier===balancedEndTier&&old[event.at]!==balancedEndTier)){
   completed=true;
   balancedCycles++;
   haltReason="New T"+balancedEndTier+" created — Balanced rotation complete";
  }
  return true;
 };
 const applyMove=(src,dst)=>{
  if(protectedSet.has(src)||protectedSet.has(dst))return false;
  const result=simulateRelocation(board,src,dst,slots,MAX);
  if(!result)return false;
  board=result.board;moves++;
  if(mode==="focused"&&protectFocusedMilktoast&&
    result.tier===targetTier&&slots[dst]===3)protectedSet.add(dst);
  record("move","Park T"+result.tier+" at the top",
   location(src)+" → "+location(dst)+" · move Sushi into an empty slot",
   [{kind:"move",at:dst,tier:result.tier}],blank(),{src,dst});
  return true;
 };
 const performCook=(at,tier)=>{
  if(!playable.has(at)||board[at]!==0)return false;
  // A reproducible example of the fractional +tier roll. Carry the
  // cumulative cook index across preview chunks to avoid rounding bias.
  const chance=(levelGoal?.extraChance??0)/100;
  const n=(levelGoal?.cooks??0)+cooks;
  const extra=Math.round((n+1)*chance)-Math.round(n*chance);
  const result=Math.min(MAX,tier+guaranteedBonus+extra);
  const cost=Number(cookCost(tier));
  if(!Number.isFinite(cost)||cost<0)return false;
  board[at]=result;fuel+=cost;cooks++;
  if(mode==="focused"&&protectFocusedMilktoast&&
    result===targetTier&&slots[at]===3)protectedSet.add(at);
  const event={kind:"cook",at,tier:result};
  record("cook","Cook T"+tier+(result===tier?"":" → T"+result),
   "Fill "+location(at)+" with a fresh Sushi", [event],expDelta([event]),
   {at,requestedTier:tier,cookFuel:cost});
  if(mode==="balanced"&&!bankEndTier&&!completed&&result===balancedEndTier){
   completed=true;balancedCycles++;
   haltReason="New T"+balancedEndTier+" created — Balanced rotation complete";
  }
  return true;
 };
 // A Balanced rotation ends on the FIRST NEW selected end-tier creation.
 // A pre-existing protected target tier does not count as a new creation.
 const focusCount=()=>count(board,targetTier);
 // Protect focused targets from consumption until the stockpile is full.
 const stashLimit=Math.max(2,slotsFree.length-2);
 const canConsolidateFocus=()=>slotsFree.length-occupied(board)<2||
  focusCount()>=stashLimit;
 function mergePass({compressFocus=false}={}){
  let performed=0;
  while(frames.length<maxActions&&!completed){
   const groups=new Map();
   board.forEach((tier,i)=>{
    if(tier>0&&!groups.has(tier))groups.set(tier,[]);
    if(tier>0)groups.get(tier).push(i);
   });
   let best=null,bestScore=-Infinity;
   const allowTarget=!bankingTarget||(compressFocus&&!bankEndTier);
   for(const [tier,positions] of groups){
    if(positions.length<2)continue;
    if(bankingTarget&&tier===targetTier&&!allowTarget)continue;
    const destinations=positions.length<=10?positions:
     unique([...positions.slice(0,5),...positions.slice(-5)]);
    for(const dst of destinations){
     const srcs=positions.filter(x=>x!==dst)
      .sort((a,b)=>Math.abs(a-dst)-Math.abs(b-dst));
     const srcList=unique([
      ...srcs.slice(0,2),
      ...srcs.filter(x=>x<dst).slice(0,1),
      ...srcs.filter(x=>x>dst).slice(0,1)
     ]);
     for(const src of srcList){
      if(src===permanentT64Index||protectedSet.has(src)||
       (protectedSet.has(dst)&&board[dst]!==64))continue;
      const action=simulateMerge(board,src,dst,windCap,chain,64);
      if(!action||action.events.some(e=>!playable.has(e.at))||
       [...protectedSet].some(i=>action.board[i]!==board[i]))continue;
      // Treat every stored target copy as banked during preparation.
      // Wind must not silently turn a banked T58 into a T59.
      if(bankingTarget&&activePhase==="prepare"&&
       board.some((v,i)=>v===targetTier&&action.board[i]!==v))continue;
      const events=action.events;
      const createsTarget=events.reduce((sum,e)=>sum+(e.tier===targetTier?1:0),0);
      const reach=events.reduce((sum,e)=>sum+
       (e.tier===targetTier?5:
       Math.min(e.tier,targetTier)/targetTier),0);
      const wind=events.length-1;
      const creates64=events.filter(x=>x.tier===64).length;
      const pairs=new Map();
      for(const t of action.board)if(t>0&&t<64)pairs.set(t,(pairs.get(t)??0)+1);
      const close=[...pairs.values()].reduce((sum,n)=>sum+Math.floor(n/2),0);
      let score=mode==="focused"?
       createsTarget*10000+reach*32+wind*5+close*.3:
       wind*23+creates64*18+events.length*5+close*.1+
        (bankEndTier?createsTarget*75:0);
      // A descending staircase should advance the highest survivors as well
      // as create long chains. Value the resulting tiers just as Combo does.
      if(mode==="balanced"&&packingMode==="descending")score+=action.score;
      if(mode==="focused"&&compressFocus&&tier===targetTier)
       score+=200+focusCount();
      if(mode==="balanced"&&!bankEndTier&&tier===balancedEndTier)score+=500;
      if(mode==="focused"&&tier>targetTier)score-=100;
      score-=Math.abs(src-dst)*.005;
      if(score>bestScore){bestScore=score;best={src,dst};}
     }
    }
   }
   if(!best)break;
   if(!applyMerge(best.src,best.dst))break;
   performed++;
   if(completed)break;
   if(compressFocus&&slotsFree.length-occupied(board)>=
    Math.min(10,Math.ceil(slotsFree.length*.15)))break;
  }
  return performed;
 }
 function parkLeftovers(){
  let repositioned=0;
  // Only reserve Milktoast in an explicitly selected passive layout.
  // Active rotations do not chase passive EXP/day.
  if(mode==="focused"&&protectFocusedMilktoast){
   const milkSlots=slotsFree.filter(i=>slots[i]===3&&
    !protectedSet.has(i)&&board[i]!==targetTier);
   for(const dst of milkSlots){
    if(frames.length+3>=maxActions)break;
    const src=slotsFree.find(i=>board[i]===targetTier&&i!==dst&&
     !protectedSet.has(i)&&slots[i]!==3);
    if(src===undefined)break;
    if(board[dst]!==0){
     if(board[dst]===MAX)continue;
     const buffer=slotsFree.find(i=>board[i]===0&&!protectedSet.has(i)&&
      i!==dst&&i!==src);
     if(buffer===undefined||!applyMove(dst,buffer))continue;
     repositioned++;
    }
    if(applyMove(src,dst))repositioned++;
   }
  }
  // Optional passive target stash; off by default.
  const milkstash=mode==="focused"&&protectFocusedMilktoast?slotsFree.filter(i=>
   slots[i]===3&&board[i]===targetTier):[];
  if(packingMode==="ascending"||packingMode==="descending"){
   const packing=packSushiStaircase(board,slots,packingMode,MAX,
    [...protectedSet,...milkstash]);
   for(const action of packing.actions){
    if(frames.length>=maxActions)break;
    if(!applyMove(action.src,action.dst))
     throw Error("Knowledge staircase move could not be replayed");
    repositioned++;
   }
   return repositioned;
  }
  const usable=slotsFree.slice().sort((a,b)=>a-b);
  const top=usable.slice(0,Math.min(22,Math.max(4,Math.floor(usable.length*.25))));
  const sources=usable.filter(i=>board[i]>0&&!top.includes(i)&&
   !protectedSet.has(i)&&!milkstash.includes(i))
   .sort((a,b)=>{
    if(mode==="focused"){
     const left=board[a]===targetTier,right=board[b]===targetTier;
     if(left!==right)return Number(right)-Number(left);
    }
    return board[b]-board[a]||a-b;
   });
  let parked=repositioned;
  for(const src of sources){
   if(frames.length>=maxActions)break;
   const target=top.find(i=>board[i]===0);
   if(target===undefined)break;
   if(applyMove(src,target))parked++;
  }
  return parked;
 }
 function fillRound(round){
  const available=slotsFree.filter(i=>board[i]===0).sort((a,b)=>a-b);
  if(available.length<1)return 0;
  const countBefore=available.length;
  // A full starter board is the foundation of Balanced, just like
  // Focused. On subsequent refills, cover missing discovered tiers
  // that can be cooked without exceeding the chosen safe base.
  const pending=mode==="balanced"&&!["t1Climb","t2Climb","rangeClimb"].includes(pattern)&&coverageMode==="recover"&&round>1?
   discoveredCoverage.filter(t=>gains[t]<=0&&t>guaranteedBonus&&
    t-guaranteedBonus<=requestedTier).slice(0,Math.floor(available.length/2)):[];
  record("refill","Refill "+round,
   "Carry forward "+occupied(board)+" existing Sushi; fill "+available.length+
   " empty slots without overwriting any."+
   (mode==="balanced"&&["t1Climb","t2Climb","rangeClimb"].includes(pattern)?
    " Fixed-tier climb: cook T"+(pattern==="t1Climb"?1:pattern==="t2Climb"?2:requestedTier)+" in every free slot and merge upward.":
    mode==="balanced"&&round===1?
    " Starter preparation: fill every available cell with the base Sushi.":
    pending.length?" Coverage recovery: "+pending.length+
     " previously missed cookable Knowledge tiers are prioritized.":""));
  let last=-2,segment=0,coverageUsed=0;
  for(const i of available){
   if(frames.length>=maxActions)break;
   if(i!==last+1)segment=0;
   const phase=segment+Math.max(0,Math.floor(Number(recipeOffset)||0));
   let tier=requestedTier;
   if(mode==="balanced"&&["t1Climb","t2Climb","rangeClimb"].includes(pattern)){
    tier=pattern==="t1Climb"?1:pattern==="t2Climb"?2:requestedTier;
   }else if(mode==="balanced"&&coverageUsed<pending.length*2){
    // Prepare pairs, not unique singletons; otherwise a packed board can
    // become permanently unmergeable even though it has plenty of EXP.
    tier=pending[Math.floor(coverageUsed++/2)]-guaranteedBonus;
   }else if(mode==="balanced"&&round===1){
    tier=requestedTier;
   }else if(pattern==="wind"){
    const offsets=[0,0,1,2,3,4,5,6];
    tier=Math.max(1,requestedTier-offsets[phase%offsets.length]);
   }else if(pattern==="longWind"){
    // Two starting copies and a descending 25-tier staircase make a
    // legitimate full-length East Wind trigger when the tier is high enough.
    const step=phase%27;
    tier=Math.max(1,requestedTier-(step<2?0:step-1));
   }else if(pattern==="paired"){
    tier=Math.max(1,requestedTier-(Math.floor(phase/2)%5));
   }else if(pattern==="spread"){
    tier=Math.max(1,requestedTier-(Math.floor(phase/3)%9));
   }else if(pattern==="widePairs"){
    tier=Math.max(1,requestedTier-(Math.floor(phase/2)%10));
   }
   if(!performCook(i,tier))break;
   segment++;last=i;
   if(completed)break;
  }
  return countBefore;
 }
 // Harvest is a distinct phase, not a greedily selected incidental merge.
 // Build the maximum available target stockpile before ever consuming T58
 // copies into T59. Merge only unprotected equal-tier pairs during harvest;
 // the source tier being consumed does NOT earn the target's EXP.
 function harvestFocus(reason){
  if(!bankingTarget||count(board,targetTier)<2)return false;
  const before=count(board,targetTier);
  const filledBefore=occupied(board);
  activePhase="harvest";
  record("stage","Harvest prepared T"+targetTier+" Sushi",
   before+" T"+targetTier+" copies prepared · "+reason+
   ". Consolidate pairs into higher tiers to recover space. "+
   "Merging T"+targetTier+" into T"+(Math.min(MAX,targetTier+1))+
   (targetTier===64?" (capped)":"")+" awards EXP to the RESULT tier.");
  let merged=0;
  for(let tier=targetTier;tier<=MAX&&!completed&&frames.length<maxActions;tier++){
   // Higher-tier products from lower-tier harvest merges can themselves pair.
   while(!completed&&frames.length<maxActions){
    const indices=slotsFree.filter(i=>board[i]===tier);
    const sources=indices.filter(i=>i!==permanentT64Index&&!protectedSet.has(i));
    let picked=null;
    for(const src of [...sources].reverse()){
     for(const dst of indices){
      if(src===dst||protectedSet.has(dst)&&tier!==64)continue;
      const candidate=simulateMerge(board,src,dst,windCap,chain,MAX);
      if(!candidate||candidate.events.some(e=>!playable.has(e.at))||
       [...protectedSet].some(i=>candidate.board[i]!==board[i]))continue;
      // Prefer non-cascading harvest merges: a T58+T58 creates T59
      // without upgrading unconsumed T58 copies through Wind.
      if(!picked||src>dst&&picked.src<picked.dst)
       picked={src,dst};
     }
    }
    if(!picked)break;
    if(!applyMerge(picked.src,picked.dst))throw Error("Harvest replay diverged");
    merged++;
   }
  }
  const after=count(board,targetTier);
  const reclaimed=filledBefore-occupied(board);
  focusCompressed+=Math.max(0,before-after);
  harvestBatches.push({before,after,merged,reclaimed,reason});
  if(!completed)record("stage","Harvest finished · "+reclaimed+" slots recovered",
   merged+" legal merges · "+after+" T"+targetTier+
   " copies remain (protected copies can remain banked). "+
   "Refill freed slots to begin another preparation.");
  activePhase="prepare";
  return merged>0;
 }
 if(mode==="focused"){
  record("stage","Prepare T"+targetTier+" copies",
   "Fill and merge lower tiers to create as many T"+targetTier+
   " Sushi as possible. Every created T"+targetTier+
   " earns its own Knowledge EXP; saved copies are not merged yet.");
  for(let wave=1;wave<=Math.max(1,Math.floor(rounds)||6);wave++){
   if(frames.length>=maxActions){haltReason="Replay action limit reached";break;}
   // Work on all non-target pairs first. A full target stockpile is harvested
   // only when no further cooking is possible in the current preparation.
   mergePass({compressFocus:false});
   if(completed)break;
   parkLeftovers();
   if(slotsFree.length===occupied(board)){
    if(count(board,targetTier)>=2)harvestFocus("Board full: no empty cooking slots");
    else {haltReason="Board full without a legal target harvest pair";break;}
   }
   if(slotsFree.length===occupied(board)){
    haltReason="No unlocked empty positions remain after legal harvest";break;
   }
   if(completed)break;
   fillRound(wave+roundOffset);
   roundsDone++;
   if(completed)break;
   mergePass({compressFocus:false});
   if(completed)break;
   parkLeftovers();
   // If the preparation has saturated, harvest only after all available
   // non-target merges and Wind cascades have finished.
   if(slotsFree.length===occupied(board)&&count(board,targetTier)>=2)
    harvestFocus("Prepared board saturated after refill "+(wave+roundOffset));
   if(completed)break;
  }
  if(!haltReason)haltReason=roundsDone>=rounds?
   "Preparation preview limit reached; banked Sushi carry forward":
   "Focused preparation stopped without an actionable refill";
 }else{
 // Balanced starts from a full, chosen starter-tier preparation; it
 // expands tier coverage through later refills, without reusing the
 // arbitrary imported Sushi inventory.
 for(let wave=1;wave<=Math.max(1,Math.floor(rounds)||6);wave++){
  if(frames.length>=maxActions){haltReason="Replay step limit reached";break;}
  record("wave","Merge and refill wave "+(wave+roundOffset),
   "Merge matching tiers and East Wind cascades, park survivors, and refill only empty slots.");
  mergePass({compressFocus:false});
  if(completed)break;
  if(mode==="focused"&&canConsolidateFocus()&&focusCount()>=2){
   const was=focusCount();
   mergePass({compressFocus:true});
   if(focusCount()<was)focusCompressed+=was-focusCount();
  }
  parkLeftovers();
  const empty=slotsFree.length-occupied(board);
  if(empty<1){
   // At saturation, allow target-to-target merges to free the board.
   if(mode==="focused"&&focusCount()>=2){
    const was=focusCount();
    mergePass({compressFocus:true});
    if(focusCount()<was)focusCompressed+=was-focusCount();
   }else if(bankEndTier&&count(board,targetTier)>=2){
    if(!harvestFocus("Balanced end-tier stockpile has filled the board")){
     haltReason="Cannot harvest banked end-tier Sushi safely";break;
    }
   }else{
    haltReason="No empty slots or legal pair merges remain";break;
   }
  }
  if(slotsFree.length===occupied(board)){
   haltReason="Board cannot be refilled without illegal deletion";break;
  }
  fillRound(wave+roundOffset);
  if(completed){roundsDone++;break;}
  mergePass({compressFocus:false});
  roundsDone++;
  if(completed)break;
  if(mode==="focused"&&canConsolidateFocus()&&focusCount()>=2){
   const before=focusCount();
   mergePass({compressFocus:true});
   if(focusCount()<before)focusCompressed+=before-focusCount();
  }
  parkLeftovers();
 }
 }
 if(!haltReason)haltReason=roundsDone>=rounds?
  "Reached the requested preview refill limit":
  completed?"Balanced rotation completed":"No further legal progress";
 const final=board.slice();
 // The new selected End-tier creation is the LAST replay action: never add
 // an extra progress frame after a completed Balanced rotation.
 if(!completed)record("partial",
  mode==="balanced"?"Balanced preview · T"+balancedEndTier+" not yet created":"Current rotation progress",
  haltReason+". All surviving Sushi remain on the board."+
  (mode==="balanced"?" This is a preview boundary, not a completed rotation.":""));
 const totalExp=gains.reduce((a,b)=>a+b,0);
 return {
  valid:true,frames,initialBoard:initial,finalBoard:final,
  mode,targetTier,balancedEndTier,stackEndTier:bankEndTier,requestedTier,rounds:roundsDone,completed,
  focusCopies:focusCount(),focusCompressed,
  targetCreated,targetMergedInHarvest,peakTargetCopies,
  harvestBatches,harvested:harvestBatches.length,
  targetExp:gains[targetTier],
  highestTier:highest(final),remaining:remaining(final,slots),
  active:occupied(final),cooks,merges,moves,windEvents,fuel,
  goalXp:totalXp,gains,totalExp,reason:haltReason,
  // This preview is a finite window; not all windows are steady-state.
  packingMode,recipeOffset,balancedCycles,
  coveredTiers:discoveredCoverage.filter(t=>gains[t]>0),
  uncoveredTiers:discoveredCoverage.filter(t=>gains[t]===0),
  protectedIndices:[...protectedSet],
  repeatable:completed&&mode==="balanced"&&!bankEndTier
 };
}
