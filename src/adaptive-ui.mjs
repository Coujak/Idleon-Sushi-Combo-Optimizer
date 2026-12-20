import {researchContext,loadResearchHistory,rememberEvaluatedBoards,rememberBestCandidate} from "./research-memory.mjs?v=7";
import {compatible} from "./adaptive-search.mjs";
export const classicMode=typeof location!=="undefined"&&new URLSearchParams(location.search).has("classic");
const $=id=>document.getElementById(id);
const fmt=x=>x==null?"—":x.toLocaleString("en-US");
export function readBudget(){
 const mode=$("adaptiveBudget").value;
 if(mode!=="custom")return {ms:{fast:10000,mid:60000,slow:300000}[mode]};
 const value=Number($("adaptiveAmount").value),byBoard=$("adaptiveUnit").value==="boards";
 const max=byBoard?100000:3600;
 if(!Number.isSafeInteger(value)||value<1||value>max)throw Error("Choose a whole number between 1 and "+fmt(max)+".");
 return byBoard?{boards:value}:{ms:value*1000};
}
export function setupBudgets(){
 const update=()=>{
  $("adaptiveExtra").classList.toggle("hidden",$("adaptiveBudget").value!=="custom");
  $("adaptiveAmount").max=$("adaptiveUnit").value==="boards"?"100000":"3600";
 };
 $("adaptiveBudget").onchange=$("adaptiveUnit").onchange=update;
 update();
}
export async function adaptiveRun(settings,savedOnly,controller,update){
 const {signal}=controller;
 const legacy=researchContext({...settings,execution:settings});
 const context=legacy.replace("combo-search-v6","combo-search-adaptive1");
 const [history,prior]=await Promise.all([loadResearchHistory(context),loadResearchHistory(legacy)]);
 signal.throwIfAborted();
 let previous=compatible(history.best,settings)?history.best:null;
 if(compatible(prior.best,settings)&&(!previous||prior.best.search.score>previous.search.score))
  previous=prior.best;
 let winner=previous,run=null,keys=[];
 if(savedOnly&&!previous)throw Error("No verified adaptive result for these settings yet.");
 const budget=savedOnly?null:readBudget();
 const stats=()=>{
  $("researchSavedBest").textContent=fmt(winner?.search.score);
  $("researchRunBest").textContent=fmt(run?.score);
  $("researchRunCount").textContent=fmt(keys.length);
  $("researchSkipped").textContent=fmt(history.seen.size);
  $("researchLifetime").textContent=fmt(history.seen.size+keys.length);
  $("researchImprovement").textContent=previous&&winner?"+"+fmt(winner.search.score-previous.search.score):"—";
 };
 stats();
 if(!savedOnly){
  const worker=new Worker(new URL("./adaptive-worker.mjs",import.meta.url),{type:"module"});
  let stop;
  try{
   await new Promise((resolve,reject)=>{
    stop=()=>controller.keepBestRequested&&winner?resolve():reject(new DOMException("Cancelled","AbortError"));
    signal.addEventListener("abort",stop,{once:true});
    worker.onerror=e=>reject(Error(e.message||"Could not start the adaptive worker."));
    worker.onmessage=({data})=>{
     if(data.error){reject(Error(data.error));return;}
     run=data;
     if(data.best)winner=data.best;
     keys.push(...data.keys);
     update(winner?.search.score);
     stats();
     $("optimizerProgressBar").value=data.progress;
     $("optimizerProgressText").textContent=fmt(data.tested)+" boards · "+fmt(data.trials)+" sequences · "+
      (budget.boards?fmt(budget.boards)+" board budget":Math.ceil(Math.max(0,budget.ms-data.elapsed)/1000)+"s left");
     if(data.done)resolve();
    };
    worker.postMessage({settings,previous,seen:[...history.seen],budget});
   });
  }finally{
   signal.removeEventListener("abort",stop);worker.terminate();
  }
 }
 if(!winner||!compatible(winner,settings))throw Error("No valid merge sequence found. Check your tier and timing settings.");
 if(winner!==history.best)await rememberBestCandidate(context,winner);
 for(let i=0;i<keys.length;i+=500)
  await rememberEvaluatedBoards(keys.slice(i,i+500).map(key=>({context,key})));
 const note=(run?.exhausted?"No further distinct boards found. ":"")+
  (previous&&previous.search.score===winner.search.score?"Retained the previous best. ":"")+
  fmt(keys.length)+" new boards · "+fmt(run?.trials??0)+" sequences · "+
  (history.persistent?"History saved in this browser.":"Session history only.");
 $("researchHistoryStatus").textContent=note;
 return {solution:{...winner,testedCandidates:keys.length},previous,note};
}
