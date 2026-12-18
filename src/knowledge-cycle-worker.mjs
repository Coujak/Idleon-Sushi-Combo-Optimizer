import {optimizeKnowledgeRotation,continueKnowledgeRotation} from "./knowledge-rotation-optimizer.mjs?v=1.0.26";
import {combineKnowledgeContinuation} from "./knowledge-rotation-extension.mjs?v=1.0.9";
import {buildPhaseGuide} from "./knowledge-phase-guide.mjs?v=1";
self.onmessage=event=>{
 try{
  const {save,options}=event.data;
  let result=optimizeKnowledgeRotation(save,{...options,mode:"focused",useCurrentBoard:true},
   progress=>self.postMessage({progress:true,...progress}));
  if(result.available){
   // Stop at level-up or summarize a bounded sample for long goals.
   while(!result.completed&&result.steps.length<10000&&result.roundsCompleted<120){
    const next=continueKnowledgeRotation(save,{...result,slots:result.layout.slots},6);
    if(!next.available||(!next.rotation.rounds&&!next.rotation.completed)){
     result.blocked=true;
     break;
    }
    result=combineKnowledgeContinuation(result,next.rotation,6);
    self.postMessage({progress:true,phase:"goal",count:result.targetCreated});
   }
   result.guide=buildPhaseGuide(result);
   delete result.steps;
  }
  self.postMessage({ok:true,result});
 }catch(error){
  self.postMessage({ok:false,error:error?.message??String(error)});
 }
};
