// Conservative, scenario-scoped first-refill fuel safety.
// The user should not be asked to cook 100 T46 merely because each individual
// T46 technically fits within the Fuel cap.
// No invented current-Fuel balance: assume one precharged full tank and
// reserve half of it for later refills. If the imported current Fuel is known,
// show it separately rather than silently substituting it for capacity.
export function estimateKnowledgeRefillFuel(frames,{
 capacity,generationPerHour,startingFuel=null,secondsPerCook=2,reserveFraction=0.5
}={}){
 const max=Number(capacity),rate=Number(generationPerHour),seconds=Number(secondsPerCook);
 if(!(max>0)||!(rate>0)||!(seconds>0))throw Error("Invalid Fuel economy");
 const index=frames.findIndex(f=>f.kind==="refill");
 if(index<0)return {cooks:0,fuel:0,noWait:false,excessFuel:0,
  estimatedWaitSeconds:0,reason:"No refill found"};
 let count=0,fuel=0,highest=0,last=index;
 for(let i=index+1;i<frames.length&&frames[i].kind==="cook";i++){
  const f=frames[i];
  count++;
  last=i;
  fuel+=Number(f.cookFuel??0);
  highest=Math.max(highest,Number(f.requestedTier??0));
 }
 // Cap buffer: spend no more than half the storage tank plus the Fuel
 // generated naturally while performing these cooks. The spare half of the
 // tank is reserved; the result is a planning safety budget, not a true
 // simulation of minute-by-minute in-game regeneration.
 const reserve=Math.max(0,Math.min(1,Number(reserveFraction)));
 const hasBalance=startingFuel!==null&&startingFuel!==undefined&&
  Number.isFinite(Number(startingFuel));
 const balance=hasBalance?Math.max(0,Math.min(max,Number(startingFuel))):max;
 // Never assume a full tank when the imported JSON supplies a lower balance.
 const tankAllocation=Math.min(balance,max*reserve);
 const budget=tankAllocation+rate*count*seconds/3600;
 // The aggregate budget is not sufficient: a T46 might be affordable
 // overall while its FIRST cook starts with less Fuel than it requires.
 // Simulate every planned cook in order with cap-limited regeneration.
 let available=tankAllocation,wait=0,shortCooks=0;
 for(let i=index+1;i<frames.length&&frames[i].kind==="cook";i++){
  const cost=Number(frames[i].cookFuel??0);
  available=Math.min(max,available+rate*seconds/3600);
  if(cost>available){
   wait+=(cost-available)*3600/rate;
   available=0;
   shortCooks++;
  }else available-=cost;
 }
 const noWait=count>0&&wait<0.001;
 const excess=Math.max(0,fuel-budget);
 return {cooks:count,fuel,capacity:max,generationPerHour:rate,
  highestRequestedTier:highest,budget,noWait,
  excessFuel:excess,estimatedWaitSeconds:wait,
  waitingCooks:shortCooks,remainingFuel:available,
  refillIndex:index,preparedIndex:last,reserveFraction:reserve,
  startingFuel:balance,tankAllocation,
  reason:count===0?"No Sushi were cooked":noWait?
   "All first-fill cooks can be made without modeled Fuel waiting":
   shortCooks+" planned cooks would need additional Fuel generation"};
}

// One tank for the entire walkthrough. Only actual actions advance time.
// Charge at the start of each cook and discard regeneration above capacity.
export function sessionFuel(frames,{capacity,startingFuel,generationPerHour,secondsPerCook,secondsPerMerge}){
 let fuel=Math.min(capacity,Math.max(0,startingFuel??0)),wait=0,first=null,stalls=0,actions=0;
 const rate=generationPerHour/3600;
 for(const f of frames){
  let seconds=0;
  if(f.kind==="cook"){
   actions++;
   const cost=Number(f.cookFuel);
   if(!Number.isFinite(cost)||cost<0||cost>capacity||cost>fuel&&!(rate>0))
    return {possible:false,step:actions};
   if(cost>fuel){
    wait+=(cost-fuel)/rate;
    first??=actions;
    stalls++;
    fuel=cost;
   }
   fuel-=cost;
   seconds=secondsPerCook;
  }else if(f.src!=null&&f.dst!=null){
   actions++;
   seconds=secondsPerMerge+.25*(f.events?.filter(e=>e.kind==="wind").length??0);
  }
  fuel=Math.min(capacity,fuel+seconds*rate);
 }
 return {possible:true,wait,first,stalls,actions,remaining:fuel};
}
