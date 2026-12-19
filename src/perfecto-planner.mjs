import {pepperProfile,pepperSupply,cookProfile,importedRoute} from "./perfecto-strategy.mjs?v=1.53.1";
// Perfecto probability and automatic buildable-board plan.
// This planner does not depend on the user's time, pace, or desired copy count.
import {getKnowledgeRows,getSushiSnapshot,getUpgradeRows} from "./lab-model.mjs?v=1.16.6";
import {estimateSushiFuelEconomy,sushiDirectCookFuel} from "./perfecto-fuel.mjs?v=1.53.1";
import {searchPerfectoBoard} from "./perfecto-wind-search.mjs?v=1.53.1";
export {sushiDirectCookFuel} from "./perfecto-fuel.mjs?v=1.53.1";

const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const finite=x=>Number.isFinite(Number(x))?Number(x):0;
const cache=new WeakMap();
export function perfectoSingleChance(tier,knowledgePct=0){
 const index=Number(tier)-1;
 if(!Number.isInteger(index)||index<0||index>=64)return 0;
 return clamp(.6*Math.pow(.81,index)/(1+index/8)*
   (1+Math.max(0,finite(knowledgePct))/100),0,1);
}
// Knowledge level scenarios use the same per-level bonuses as the imported
// account model. No XP earning or level-up timing is assumed.
export function perfectoKnowledgeScenario(rows,target,copies,proposedLevels={}){
 const relevant=(rows??[]).filter(k=>k?.tier===50||k?.tier===54);
 let existingBonus=0,futureBonus=0;
 const tiers=[];
 for(const row of relevant){
  const current=Math.max(0,Math.floor(finite(row.level)));
  const requested=Number(proposedLevels[row.tier]);
  const future=Number.isFinite(requested)?
   Math.max(current,Math.floor(requested)):current;
  const perLevel=row.discovered?Math.max(0,finite(row.nextLevelGain)):0;
  const before=row.discovered?Math.max(0,finite(row.bonus)):0;
  const after=before+(future-current)*perLevel;
  existingBonus+=before;futureBonus+=after;
  tiers.push({tier:row.tier,discovered:!!row.discovered,
   currentLevel:current,futureLevel:future,beforeBonus:before,
   afterBonus:after,bonusGain:after-before,perLevel});
 }
 const beforeSingle=perfectoSingleChance(target,existingBonus);
 const afterSingle=perfectoSingleChance(target,futureBonus);
 const beforeBoard=perfectoBoardChance(beforeSingle,copies);
 const afterBoard=perfectoBoardChance(afterSingle,copies);
 return {tiers,existingBonus,futureBonus,beforeSingle,afterSingle,
  beforeBoard,afterBoard,boardGainPercentagePoints:100*(afterBoard-beforeBoard),
  singleGainPercentagePoints:100*(afterSingle-beforeSingle),
  relativeBoardGain:beforeBoard>0?(afterBoard/beforeBoard-1)*100:null};
}
// Start with BOTH tiers at their next five-level milestone. Later rows show
// the next attainable milestone by relative levels gained since the import:
// T50 Lv32 / T54 Lv28 => 35/30, 35/35, 40/35, 40/40, ...
// Equal progress costs advance both tiers together. Existing Perfecto
// multipliers stay unchanged across the hypothetical scenarios.
export function perfectoKnowledgeMilestones(rows,target,copies,{step=5,count=10}={}){
 const relevant=[50,54].map(tier=>(rows??[]).find(x=>x.tier===tier));
 if(relevant.some(x=>!x?.discovered))
  return {available:false,reason:"Discover both T50 and T54 to compare their future Knowledge levels.",rows:[]};
 const actualStep=Number.isInteger(step)&&step>0?Math.min(step,25):5;
 const actualCount=Number.isInteger(count)?Math.min(25,Math.max(1,count)):10;
 const currentLevels=relevant.map(k=>({
  tier:k.tier,level:Math.max(0,Math.floor(finite(k.level))),perfecto:!!k.perfecto
 }));
 const currentBonus=relevant.reduce((sum,k)=>sum+Math.max(0,finite(k.bonus)),0);
 const currentChance=perfectoBoardChance(perfectoSingleChance(target,currentBonus),copies);
 const results=[];let previousChance=currentChance;
 const levels=currentLevels.map(k=>({
  tier:k.tier,level:(Math.floor(k.level/actualStep)+1)*actualStep
 }));
 for(let i=0;i<actualCount;i++){
  // After the first joint milestone, advance whichever tier reaches its next
  // multiple of five with the fewest cumulative levels gained from the save.
  if(i>0){
   const nextDistances=levels.map((k,j)=>
    (k.level+actualStep)-currentLevels[j].level);
   const nearest=Math.min(...nextDistances);
   for(let j=0;j<levels.length;j++)
    if(nextDistances[j]===nearest)levels[j].level+=actualStep;
  }
  const milestoneLevels=levels.map(k=>({...k}));
  const combinedBonus=relevant.reduce((sum,k,j)=>
   sum+Math.max(0,finite(k.nextLevelGain))*milestoneLevels[j].level,0);
  const chance=perfectoBoardChance(perfectoSingleChance(target,combinedBonus),copies);
  results.push({levels:milestoneLevels,combinedBonus,chance,
   differencePercentagePoints:100*(chance-currentChance),
   previousMilestoneGainPercentagePoints:100*(chance-previousChance)});
  previousChance=chance;
 }
 return {available:true,currentChance,currentBonus,rows:results,currentLevels,copies};
}

export function perfectoBoardChance(singleChance,copies){
 const p=clamp(finite(singleChance),0,1);
 const n=Math.max(0,Math.floor(finite(copies)));
 if(n===0||p===0)return 0;
 if(p===1)return 1;
 return clamp(-Math.expm1(n*Math.log1p(-p)),0,1);
}
export function perfectoAttemptsForConfidence(chance,confidence){
 const q=clamp(finite(chance),0,1),goal=Number(confidence);
 if(!(goal>0&&goal<1)||q===0)return null;
 if(q===1)return 1;
 const n=Math.ceil(Math.log1p(-goal)/Math.log1p(-q));
 return Number.isFinite(n)?Math.max(1,n):null;
}
// Compare the exact same per-activation Perfecto model before/after
// preparation. A free shaker refund changes charge consumption, not odds.
export function perfectoOddsImprovement(currentChance,optimizedChance){
 const before=clamp(finite(currentChance),0,1);
 const after=clamp(finite(optimizedChance),0,1);
 const currentAttempts=before>0?1/before:null;
 const optimizedAttempts=after>0?1/after:null;
 return {
  before,after,
  ratio:before>0?after/before:null,
  percentagePointGain:(after-before)*100,
  currentAttempts,optimizedAttempts,
  savedAttempts:currentAttempts!==null&&optimizedAttempts!==null?
   Math.max(0,currentAttempts-optimizedAttempts):null,
  improvement:after>before,
  fromZero:before===0&&after>0
 };
}

// The game caps free Shaker refund chance at 60%. The imported Sushi and
// Knowledge sources are known; other research-grid sources may increase it.
// Hence the estimate below is an upper bound, not a guaranteed cost.
export function perfectoKnownFreeUseEstimate(chance,knownRefundChance){
 const p=clamp(finite(chance),0,1);
 const free=clamp(finite(knownRefundChance),0,.6);
 return {
  knownChance:free,
  atCap:free>=.6,
  expectedConsumedUpperBound:p>0?(1-free)/p:null
 };
}
export function availablePerfectoTargets(save){
 if(!save)return [];
 return getKnowledgeRows(save).filter(k=>k.discovered&&!k.perfecto);
}
export function chooseNextPerfectoTier(save){
 return availablePerfectoTargets(save)[0]?.tier??null;
}
function getSearch(save,target,cookTierOverride=null,scenario="account"){
 let byTarget=cache.get(save);
 if(!byTarget){byTarget=new Map();cache.set(save,byTarget);}
 const selected=Number(cookTierOverride);
 const hasOverride=cookTierOverride!==null&&cookTierOverride!==""&&
  Number.isInteger(selected)&&selected>=1&&selected<=46;
 const key=String(target)+":"+scenario+":"+(hasOverride?selected:"auto");
 if(byTarget.has(key))return byTarget.get(key);
 // Only the account scenario can change its verified cookable limit. The
 // benchmark deliberately assumes a T46 unlock and enough capacity to cook it.
 const modeled=estimateSushiFuelEconomy(save);
 // User-confirmed cooking tiers can correct JSON estimates upward or downward.
 const effective=scenario==="account"&&hasOverride&&modeled?selected:null;
 const economy=modeled?(scenario==="maximum"?{
  ...modeled,maxCookTier:46,
  capacity:Math.max(modeled.capacity,sushiDirectCookFuel(Math.min(target,46))),
  hypotheticalCapacity:true
 }:effective!==null?{
  ...modeled,maxCookTier:effective,
  capacity:Math.max(modeled.capacity,sushiDirectCookFuel(effective)),
  observedCookTier:effective,modeledCapacity:modeled.capacity,
  correctedCapacity:modeled.capacity<sushiDirectCookFuel(effective)
 }:modeled):null;
 const cook=cookProfile(getKnowledgeRows(save),getUpgradeRows(save));
 if(economy){
  economy.requestLimit=economy.maxCookTier;
  economy.guaranteed=cook.guaranteed;
  economy.maxCookTier+=cook.guaranteed;
 }
 const run=searchPerfectoBoard(save,target,economy,{certifiedOnly:true,
  supportMode:"staircase"});
 run.offset=cook.guaranteed;
 const result={economy,run,cook,observedCookTier:effective,
  suggestedCookTier:modeled?.maxCookTier??null,scenario};
 byTarget.set(key,result);
 if(byTarget.size>35)byTarget.delete(byTarget.keys().next().value);
 return result;
}
function visualBoard(save,tier,run){
 if(!run)return null;
 const oldTiles=save.tiles??[],oldSlots=save.slots??[];
 let copies=0,replaced=0;
 const board=run.board.map((value,i)=>{
  const slot=Number(oldSlots[i]??-1);
  const tile=Number(oldTiles[i]??-1);
  if(slot<0)return {index:i,slot,tile,role:"locked",preparedTier:null};
  const preparedTier=value>0?value-1:-1;
  let role="empty";
  if(value===tier){
   role="target";copies++;
  }else if(value>tier)role="protected";
  else if(value>0)role="ingredient";
  if(preparedTier!==tile&&tile>=0)replaced++;
  return {index:i,slot,tile,role,preparedTier,
   newCopy:role==="target"&&tile!==tier-1};
 });
 return {
  board,unlocked:board.filter(x=>x.slot>=0).length,
  eligible:board.filter(x=>x.slot>=0&&x.role!=="protected").length,
  protected:board.filter(x=>x.role==="protected").length,
  currentCopies:run.currentCopies??0,copies,
  maxCopies:copies,minCopies:run.currentCopies??0,
  // A protected existing copy may be relocated to a bonus plate. Only
  // actual increases in target inventory are newly produced sushi.
  additionalCopies:Math.max(0,copies-(run.currentCopies??0)),replaced,
  purchasedCopies:run.purchased??0,estimatedManualMerges:run.mergers??0,
  windUpgrades:run.windUpgrades??0,
  scenario:run.recipe??null,searchAttempts:run.attempted??0,
  sourceTier:run.sourceTier??null,
  targetTier:tier,searchLimitReached:!!run.heuristic,
  changedPositions:board.filter(x=>x.newCopy).map(x=>x.index),
  positions:board.filter(x=>x.role==="target").map(x=>x.index)
 };
}
// Fuel-generation-equivalent preparation cost. This is NOT a duration
// forecast: it excludes cooking interactions, shaker luck, time spent at cap
// and other external fuel bonuses that aren't present in exported JSON.
export function perfectoPreparationEconomy(run,economy){
 const proof=run?.certificate;
 const sourceTier=run?.sourceTier??null;
 const cost=sushiDirectCookFuel(sourceTier-(economy?.guaranteed||0));
 const targetFuel=Number(run?.frames?run.spent:proof?.estimatedFuel);
 const supportFuel=Number(proof?.supportingFuel??0);
 const totalFuel=Number.isFinite(targetFuel)&&targetFuel>=0&&
  Number.isFinite(supportFuel)&&supportFuel>=0?targetFuel+supportFuel:null;
 const fuelRate=Number(economy?.generationPerHour);
 return {
  sourceTier,costPerCook:cost,
  maxDirectTier:economy?.requestLimit??economy?.maxCookTier??null,
  fuelCapacity:economy?.capacity??null,
  generationPerHour:Number.isFinite(fuelRate)&&fuelRate>0?fuelRate:null,
  totalFuel,
  generationHours:totalFuel!==null&&fuelRate>0?totalFuel/fuelRate:null,
  targetFuel:Number.isFinite(targetFuel)?targetFuel:null,
  cooksExact:proof?.cooksExact??null,
  windEventsExact:proof?.windEventsExact??null,
  workspaceSlots:proof?.workspaceSlots??null,
  hypothetical:!!economy?.hypotheticalCapacity,
  uncertainCapacity:!!economy?.excludesEventCapacityBonus
 };
}
export function perfectoBoardPlan(save,tier,options={}){
 return getPerfectoPlanner(save,{...options,tier}).plan??null;
}
export function getPerfectoPlanner(save,{tier=null,cookTier=null,strategy="maximum",gridMultiplier=null,protectMissing=true}={}){
 const knowledge=getKnowledgeRows(save);
 const next=chooseNextPerfectoTier(save);
 const requested=Number(tier);
 const target=Number.isInteger(requested)&&requested>=1&&requested<=64?requested:next;
 const rows=knowledge.filter(k=>k.tier===50||k.tier===54);
 const knownBonus=rows.reduce((sum,k)=>sum+(k.bonus??0),0);
 const bonus={rows,knowledgeBonus:knownBonus,knowledgeMultiplier:1+knownBonus/100};
 if(!save||!target)return {target:null,next,bonus,reason:save?"complete":"import"};
 const current=knowledge[target-1];
 if(!current?.discovered)return {target:null,next,bonus,reason:"undiscovered"};
 const account=getSearch(save,target,cookTier);
 const {economy,observedCookTier,suggestedCookTier,cook}=account;
 const upgrades=getUpgradeRows(save);
 const profile=pepperProfile(save,knowledge,upgrades,gridMultiplier);
 const snapshot=getSushiSnapshot(save);
 const pepperAvailable=Math.max(0,Math.floor(snapshot.shakers[1]??0));
 const singleChance=perfectoSingleChance(target,knownBonus);
 const price=n=>n?pepperSupply(perfectoBoardChance(singleChance,n),profile.free,pepperAvailable,profile.daily??1).days??Infinity:Infinity;
 const missing=availablePerfectoTargets(save);
 const keep=new Set(protectMissing?missing.filter(x=>x.tier!==target).map(x=>x.tier):[]);
 let run=account.run;
 if(strategy==="quick"||strategy==="balanced"){
  const route=importedRoute(save,target,economy,run.windCap,cook,strategy,price,keep);
  const proof=run.certificate;
  // Compare the imported route against each feasible recursive copy count.
  // Score in days: preparation effort plus expected remaining Pepper resets.
  let best=route.score,add=0;
  if(strategy==="balanced"&&proof&&
    !save.tiles.some(x=>keep.has(x+1)&&x+1<target)){
   const unit=Number(proof.cooksPerCopyExact);
   for(let i=1;i<=proof.finalCopies;i++){
    const seconds=i*(2*unit+1.5*(unit-1));
    const hours=Math.max(seconds/3600,
     Math.max(0,i*unit*run.sourceCost-economy.currentFuel)/Math.max(1,economy.generationPerHour));
    const score=price(i+run.currentCopies)+hours/24;
    if(score<best){best=score;add=i}
   }
  }
  if(!add)run=route;
  else if(add<proof.finalCopies){
   const board=run.board.slice();
   const anchor=proof.supportingSushi?.at(-1)?.position;
   let drop=proof.finalCopies-add;
   for(let j=board.length-1;j>=0&&drop;j--){
    if(j!==anchor&&board[j]===target&&save.tiles[j]!==target-1){board[j]=0;drop--}
   }
   if(!drop){
    const cert={...proof,finalCopies:add};
    for(const k of ["cooksExact","mergesExact","windEventsExact"]){
     cert[k]=String(BigInt(proof[k])/BigInt(proof.finalCopies)*BigInt(add));
    }
    cert.estimatedFuel=run.sourceCost*Number(cert.cooksExact);
    cert.generationHours=cert.estimatedFuel/economy.generationPerHour;
    run={...run,board,certificate:cert,targetCount:run.currentCopies+add,
     purchased:Number(cert.cooksExact),mergers:Number(cert.mergesExact),windUpgrades:Number(cert.windEventsExact)};
   }
  }
 }
 const {economy:maximumEconomy,run:maximumRun}=getSearch(save,target,null,"maximum");
 const plan=visualBoard(save,target,run);
 const maximumPlan=visualBoard(save,target,maximumRun);
 const currentChance=perfectoBoardChance(singleChance,plan?.currentCopies??0);
 const planChance=perfectoBoardChance(singleChance,plan?.copies??0);
 const maximumChance=perfectoBoardChance(singleChance,maximumPlan?.copies??0);
 const comparisons={
  account:{plan,search:run,chance:planChance,economy:perfectoPreparationEconomy(run,economy)},
  maximum:{plan:maximumPlan,search:maximumRun,chance:maximumChance,
   economy:perfectoPreparationEconomy(maximumRun,maximumEconomy)},
  copyDifference:(maximumPlan?.copies??0)-(plan?.copies??0),
  percentagePointGain:(maximumChance-planChance)*100
 };
 const expectedActivations=planChance>0?1/planChance:null;
 const improvement=perfectoOddsImprovement(currentChance,planChance);
 const freeUseEstimate=perfectoKnownFreeUseEstimate(planChance,profile.free);
 const supply=pepperSupply(planChance,profile.free,pepperAvailable,profile.daily);
 const pepperStackChance=supply.stack;
 const marginal=planChance>0&&plan.copies<plan.eligible?
  (1-profile.free)*(1/planChance-1/perfectoBoardChance(singleChance,plan.copies+1)):null;
 const other=missing.map(k=>{
  const n=run.board.filter(x=>x===k.tier).length;
  const chance=perfectoBoardChance(perfectoSingleChance(k.tier,knownBonus),n);
  return {tier:k.tier,n,single:perfectoSingleChance(k.tier,knownBonus),chance,stack:pepperSupply(chance,profile.free,pepperAvailable,profile.daily).stack};
 });
 const anyChance=1-other.reduce((v,r)=>v*(1-r.chance),1);
 const anyStack=pepperSupply(anyChance,profile.free,pepperAvailable,profile.daily).stack;
 let recommendation;
 if(current.perfecto)recommendation={state:"completed",title:"ALREADY PERFECTO — STOP",
  text:"This tier is already Perfecto. Save your Pepper for a different unfinished tier."};
 else if(!profile.unlocked)recommendation={state:"blocked",title:"Unlock Pepper first",text:"Buy the Pepper Shaker upgrade before attempting Perfectos."};
 else if(target<=cook.guaranteed&&!plan?.copies)recommendation={state:"blocked",title:"Cooking skips this tier",text:"Your guaranteed tier bonus makes this target unavailable by direct cooking. Keep any existing copies."};
 else if(!plan?.eligible)recommendation={state:"blocked",title:"NO AVAILABLE SLOTS — REVIEW YOUR BOARD",
  text:"All available positions are occupied by higher-tier sushi that must be preserved. Choose another unfinished tier or free up board space without sacrificing protected sushi."};
 else if(run.frames&&!plan?.copies)recommendation={state:"prepare",title:"No target reached on this route",text:"Try Maximum for a staged recipe, or free up working slots and reimport."};
 else if(!plan?.copies)recommendation={state:"prepare",title:"SAVE PEPPER — BUILD TARGET SUSHI FIRST",
  text:"The planner could not construct a target copy. Do not use Pepper for this tier until at least one target sushi is placed."};
 else if(plan.currentCopies<plan.copies)recommendation={state:"save",title:"SAVE PEPPER — PREPARE THE BOARD FIRST",
  text:"You have "+plan.currentCopies+" target copies now. The recommended board has "+plan.copies+
   ". Build the recommended copies before spending Pepper to improve the chance per use."};
 else if(pepperAvailable===0)recommendation={state:"empty",title:"BOARD READY — COLLECT PEPPER",
  text:"The current board has the recommended target count. Collect Pepper and use it one activation at a time."};
 else recommendation={state:"ready",title:"USE PEPPER NOW — ONE AT A TIME",
  text:"Your current board already has "+plan.currentCopies+" target copies, matching this route. Use Pepper now and stop as soon as this tier becomes Perfecto."};
 return {
  target,current,bonus,next,plan,snapshot,economy,search:run,profile,cook,supply,strategy,marginal,other,anyStack,
  comparisons,maximumPlan,maximumChance,
  observedCookTier,suggestedCookTier,
  singleChance,currentChance,planChance,expectedActivations,pepperStackChance,
  improvement,
  milestones:[.5,.9,.99].map(confidence=>({
   confidence,attempts:perfectoAttemptsForConfidence(planChance,confidence)})),
  freeUse:{...freeUseEstimate,knownFrom:["Bottomless Shakers","Sushi Knowledge","Shakin’ It"],
   researchNotIncluded:false},
  preparation:{pepperAvailable},
  recommendation,independenceAssumption:true,simulatedWind:true,
  ignoresSaltAndCookTierProcs:false
 };
}
