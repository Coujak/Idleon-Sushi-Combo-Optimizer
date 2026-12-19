import {optimizeKnowledgeRotation,continueKnowledgeRotation} from "./knowledge-rotation-optimizer.mjs?v=1.0.26";
import {combineKnowledgeContinuation} from "./knowledge-rotation-extension.mjs?v=1.0.9";
import {buildPhaseGuide} from "./knowledge-phase-guide.mjs?v=1";
self.onmessage=event=>{
 try{
  const {save,options}=event.data;
  let result=optimizeKnowledgeRotation(save,{...options,mode:"focused",useCurrentBoard:true},
   progress=>self.postMessage({progress:true,...progress}));
  if(result.available){
   // Keep representative phases and aggregate every event. Only the final
   // board is needed to validate and start the next chunk.
   const guide=buildPhaseGuide(result);
   let stalled=0;
   while(!result.completed){
    const before=result.targetCreated;
    const next=continueKnowledgeRotation(save,{...result,slots:result.layout.slots},6);
    if(!next.available||(!next.rotation.rounds&&!next.rotation.completed)){
     result.blocked=true;
     result.haltReason=next.reason||next.rotation?.reason||"No legal refill";
     break;
    }
    const chunk=next.rotation;
    const part=buildPhaseGuide({steps:chunk.frames,targetTier:result.targetTier,completed:chunk.completed});
    for(let i=1;i<guide.counts.length;i++)guide.counts[i]+=part.counts[i];
    // Retain the first example of each action, including late target merges.
    const kinds=new Set(guide.phases.map(p=>p.kind));
    for(const phase of part.phases.slice(1,-1)){
     if(!kinds.has(phase.kind)&&phase.kind!=="prepare"){
      guide.phases.splice(-1,0,phase);
      kinds.add(phase.kind);
     }
    }
    guide.phases[guide.phases.length-1]=part.phases.at(-1);
    result.steps=[result.steps.at(-1)];
    result=combineKnowledgeContinuation(result,chunk,6);
    stalled=result.targetCreated===before?stalled+1:0;
    self.postMessage({progress:true,phase:"goal",count:result.targetCreated,
     xp:result.goalXp,required:result.levelGoal.required});
    if(!result.completed&&(stalled>=20||result.cooks+result.merges+result.moves>=200000)){
     result.previewReason=stalled>=20?"No target creations in the last 120 refill rounds.":
      "Very long goal. Showing the first 200,000 actions.";
     break;
    }
   }
   result.guide=guide;
   delete result.steps;
  }
  self.postMessage({ok:true,result});
 }catch(error){
  self.postMessage({ok:false,error:error?.message??String(error)});
 }
};

