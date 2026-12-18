// Keep only representative decisions. Capture each board BEFORE its actions.
// A refill starts at the first cook, never at an arbitrary action count.
export function buildPhaseGuide(plan){
 const {steps,targetTier}=plan;
 const phases=[],counts=Array(65).fill(0);
 const snapshot=i=>({board:steps[i].board,protectedIndices:steps[i].protectedIndices??[]});
 phases.push({...snapshot(0),name:"Imported",kind:"imported",actions:[]});
 let firstCook=-1,firstHarvest=-1,firstMerge=-1,firstTarget=-1;
 for(let i=1;i<steps.length;i++){
  const f=steps[i];
  if(f.kind==="cook"&&firstCook<0)firstCook=i;
  if(Number.isInteger(f.src)&&f.kind!=="move"){
   if(f.phase==="harvest"&&firstHarvest<0)firstHarvest=i;
   if(firstCook>=0&&firstMerge<0&&f.phase!=="harvest")firstMerge=i;
  }
  for(const event of f.events??[]){
   if(!["cook","merge","wind"].includes(event.kind))continue;
   counts[event.tier]++;
   if(event.tier===targetTier&&firstTarget<0)firstTarget=i;
  }
 }
 const addGroup=(start,kind,name)=>{
  if(start<1)return;
  const actions=[];
  for(let i=start;i<steps.length;i++){
   const f=steps[i];
   if(kind==="fill"?f.kind!=="cook":!Number.isInteger(f.src)||f.phase!==steps[start].phase)break;
   actions.push({src:f.src,dst:f.dst,at:f.at,request:f.requestedTier,
    tier:f.kind==="cook"?f.requestedTier:steps[i-1].board[f.src],
    result:f.board[f.dst??f.at],move:f.kind==="move",
    wind:(f.events??[]).filter(e=>e.kind==="wind").map(e=>e.at)});
  }
  if(actions.length)phases.push({...snapshot(start-1),kind,name,actions,start});
 };
 const firstAction=steps.findIndex(f=>Number.isInteger(f.src)||f.kind==="cook");
 if(firstAction>0&&firstAction!==firstCook&&firstAction!==firstHarvest)
  addGroup(firstAction,"prepare","Prepare");
 addGroup(firstCook,"fill","Fill");
 addGroup(firstMerge,"merge","Merge");
 addGroup(firstHarvest,"harvest","Harvest");
 if(firstTarget>0&&steps[firstTarget].kind!=="cook"&&
    !phases.some(p=>p.start===firstTarget))addGroup(firstTarget,"target","Create T"+targetTier);
 const refill=steps.findIndex((f,i)=>i>firstCook&&steps[i-1]?.kind==="refill"&&f.kind==="cook");
 phases.sort((a,b)=>(a.start??0)-(b.start??0));
 if(refill>0&&refill>(phases.at(-1).start??0))addGroup(refill,"fill","Repeat");
 phases.push({...snapshot(steps.length-1),kind:"end",name:plan.completed?"Level up":"Review",actions:[]});
 return {phases,counts};
}

export function goalEstimate(p){
 const row=p.perTier.find(r=>r.tier===p.targetTier);
 const uniform=p.proposedFires.every((f,i)=>f===3||!p.layout.slots.some((v,j)=>j%15===i&&v>=0));
 const rate=uniform?p.creationXp.pink:p.targetCreated?row.expPerCycle/p.targetCreated:null;
 const needed=p.completed?p.targetCreated:rate?Math.ceil(Math.max(0,row.xpReq-row.xp)/rate):null;
 const fills=p.completed?p.roundsCompleted:p.targetCreated&&p.roundsCompleted?
  Math.ceil(needed*p.roundsCompleted/p.targetCreated):null;
 return {row,rate,needed,fills,uniform};
}
