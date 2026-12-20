import {createAdaptiveSearch} from "./adaptive-search.mjs";
self.onmessage=({data:{settings,previous,seen,budget}})=>{
 try{
  const engine=createAdaptiveSearch(settings,{previous,seen});
  const start=performance.now();
  let sent=0,last=null,next=0;
  for(;;){
   engine.step();
   const elapsed=performance.now()-start;
   const fraction=budget.boards?engine.checked.length/budget.boards:elapsed/budget.ms;
   const done=engine.exhausted||fraction>=1;
   if(done||elapsed>=next){
    const winner=engine.best;
    self.postMessage({done,exhausted:engine.exhausted,progress:Math.min(1,fraction),
     tested:engine.checked.length,keys:engine.checked.slice(sent),
     trials:engine.trials,elapsed,score:engine.runBest?.search.score,
     best:winner!==last?winner:null});
    last=winner;sent=engine.checked.length;next=elapsed+175;
   }
   if(done)break;
  }
 }catch(e){self.postMessage({error:e.message});}
};
