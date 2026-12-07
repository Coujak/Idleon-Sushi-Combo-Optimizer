// V6-inspired full-sequence search. No historical boards or action lists.
// Fast screening and deep refinement share the same legal move generator.
import {simulateMerge,simulateRelocation,validateComboReplay} from "./optimizer-core.mjs";

export const V6_BUDGETS=Object.freeze({
 simple:{screen:1,finalists:1,trials:100,mutations:0},
 optimizer1:{screen:2,finalists:3,trials:500,mutations:6},
 optimizer2:{screen:2,finalists:5,trials:2000,mutations:12},
 optimizer3:{screen:3,finalists:10,trials:5000,mutations:24},
 optimizer4:{screen:3,finalists:20,trials:10000,mutations:48}
});
export function v6Budget(mode,custom={}){
 if(mode==="optimizer5")return {...V6_BUDGETS.optimizer2,
  finalists:custom.finalists??10,trials:custom.trials??5000,mutations:Math.min(100,(custom.finalists??10)*3)};
 return V6_BUDGETS[mode]??V6_BUDGETS.optimizer1;
}
function rngFor(board,seed){
 let x=(seed>>>0)||1;
 for(const t of board)x=Math.imul(x^t,16777619)>>>0;
 if(!x)x=1;
 return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return ((x>>>0)+.5)/4294967296;};
}
const pick=(a,r)=>a[Math.floor(r()*a.length)];
const gumbel=r=>-Math.log(-Math.log(r()));
function better(a,b){
 return !b||a.score>b.score||(a.score===b.score&&a.remaining<b.remaining);
}
export function createV6Search(start,slots,settings={},baseline=null,seed=1){
 const cap=Math.max(0,settings.cap??0),chain=Math.min(25,Math.max(0,settings.chain??25));
 const maxTier=settings.maxTier??64,protectedPosition=settings.protectedPosition??null;
 const unlocked=slots.map((v,i)=>v>=0?i:-1).filter(i=>i>=0);
 const allowed=new Set(unlocked),random=rngFor(start,seed);
 const timeout=settings.timeout??5.5,mergeTime=settings.mergeTime??1.5,relocationTime=settings.relocationTime??.6;
 const allowMoves=Boolean(settings.movementMittens)&&mergeTime+2*relocationTime<timeout;
 const empty=()=>({board:start.slice(),score:0,actions:[]});
 function execute(state,s,d,kind){
  if(!allowed.has(s)||!allowed.has(d)||s===protectedPosition||d===protectedPosition)return false;
  const move=kind==="move"?simulateRelocation(state.board,s,d,slots,maxTier):
   simulateMerge(state.board,s,d,cap,chain,maxTier);
  if(!move||move.events.some(e=>!allowed.has(e.at)||e.at===protectedPosition))return false;
  state.board=move.board;state.score+=move.score;state.actions.push({src:s,dst:d,kind});return true;
 }
 function replay(actions){
  const state=empty(),moves=[];let elapsed=0;
  for(const a of actions){
   if(a.kind==="move"&&!settings.movementMittens)throw Error("Movement Mittens required.");
   elapsed+=a.kind==="move"?relocationTime:mergeTime;
   if(elapsed>=timeout)throw Error("V6 replay exceeds combo timeout.");
   if(a.kind!=="move")elapsed=0;
   if(!allowed.has(a.src)||!allowed.has(a.dst)||a.src===protectedPosition||a.dst===protectedPosition)
    throw Error("V6 replay touches a protected or locked slot.");
   const move=a.kind==="move"?simulateRelocation(state.board,a.src,a.dst,slots,maxTier):
    simulateMerge(state.board,a.src,a.dst,cap,chain,maxTier);
   if(!move||move.events.some(e=>!allowed.has(e.at)||e.at===protectedPosition))throw Error("Invalid V6 action.");
   moves.push(move);state.board=move.board;state.score+=move.score;
  }
  const checked=validateComboReplay(start,moves,cap,chain,slots,maxTier);
  if(checked.score!==state.score||checked.board.some((t,i)=>t!==state.board[i]))throw Error("V6 score verification failed.");
  return {board:state.board,score:state.score,moves,remaining:state.board.filter(t=>t>0).length,
   strategy:"V6 · full-sequence elite search",strategiesTested:trials};
 }
 // Matches the core simulator's first-target rule and exact descending Wind.
 // Final actions are always applied and checked by the core simulator.
 function potential(b,d){
  const t=b[d];let gain=Math.min(maxTier,t+1),u=0,prev=t;
  if(t<=cap&&t<maxTier)for(let j=d+1;j<b.length&&u<chain;j++){
   const x=b[j];
   if(!allowed.has(j)||j===protectedPosition||x<1||x>=maxTier||
     (j===d+1?x>t:x!==prev-1))break;
   gain+=x+1;u++;prev=x;
  }
  return {gain,u};
 }
 let trials=0,best=empty(),elites=[],bestResult=null;
 function retain(st){
  st.remaining=st.board.filter(t=>t>0).length;
  if(better(st,best)||!bestResult){best=st;bestResult=replay(st.actions);}
  const key=st.score+"|"+st.board.join(",");
  if(!elites.some(e=>e.key===key)){
   elites.push({...st,key});
   elites.sort((a,b)=>b.score-a.score||a.remaining-b.remaining);
   if(elites.length>30)elites.length=30;
  }
 }
 if(baseline?.moves){
  try{
   const actions=baseline.moves.map(m=>({src:m.src,dst:m.dst,kind:m.kind==="move"?"move":"merge"}));
   const verified=replay(actions);
   if(verified.score===baseline.score)retain({board:verified.board,score:verified.score,actions});
  }catch{/* A stale, infeasible or incompatible seed cannot be retained. */}
 }
 function runOne(){
  const st=empty();
  const index=trials++;
  if(elites.length&&index%10!==0){
   const elite=pick(elites,random),prefix=[0];
   elite.actions.forEach((a,i)=>{if(a.kind==="merge")prefix.push(i+1);});
   const n=pick(index%5===0?prefix.slice(0,Math.max(1,Math.ceil(prefix.length*.5))):prefix,random);
   for(let i=0;i<n;i++){const a=elite.actions[i];if(!execute(st,a.src,a.dst,a.kind))throw Error("V6 elite prefix invalid.");}
  }
  const weight=index===0?100:pick([60,100,120,160,220,300],random);
  const temp=index===0?0:pick([8,15,25,40,65,100,150],random);
  const sourcePenalty=pick([0,3,8,15,30],random),lowBias=pick([0,0,3,8,15,25],random);
  if(mergeTime>=timeout){retain(st);return;}
  for(let step=0;step<unlocked.length;step++){
   const b=st.board,groups=new Map(),pot=new Map();
   for(const p of unlocked){
    const t=b[p];if(!t||t>=maxTier||p===protectedPosition)continue;
    if(!groups.has(t))groups.set(t,[]);
    groups.get(t).push(p);pot.set(p,potential(b,p));
   }
   let option=null,value=-Infinity;
   function consider(s,d,g,u,source,displace=null){
    const v=g+weight*u-sourcePenalty*(pot.get(source)?.u??0)
      -(u>0&&u<chain?lowBias*b[source]:0)-(displace?80:0)+temp*gumbel(random);
    if(v>value){value=v;option={s,d,displace};}
   }
   for(const [t,positions] of groups)for(const d of positions)for(const s of positions){
    if(s===d)continue;
    // Both merge directions are legal. Westward merges score the merge only.
    const p=pot.get(d);
    consider(s,d,s<d?p.gain:t+1,s<d?p.u:0,s);
   }
   if(allowMoves&&chain>0){
    // Two-move displacement: preserve the blocking sushi in an empty
    // westward slot; move a matching supply sushi into the freed east slot.
    for(const d of unlocked){
     const t=b[d],sources=groups.get(t);
     if(!sources||t<Math.max(2,cap-13)||t>cap||!allowed.has(d+1)||
       d+1===protectedPosition||b[d+1]!==t-1||b[d+2]!==t-2||!allowed.has(d+2))continue;
     let tmp=-1;
     for(let i=d-1;i>=0;i--)if(allowed.has(i)&&i!==protectedPosition&&b[i]===0){tmp=i;break;}
     if(tmp<0)continue;
     // The Wind suffix does not depend on which matching western source is used.
     const copy=b.slice();copy[tmp]=b[d+1];copy[d+1]=t;
     const p=potential(copy,d+1);
     for(const s of sources)if(s<d)consider(d,d+1,p.gain,p.u,s,[d+1,tmp,s,d+1]);
    }
   }
   if(!option)break;
   if(option.displace){
    const [a,tmp,s,d]=option.displace;
    if(!execute(st,a,tmp,"move")||!execute(st,s,d,"move"))throw Error("V6 displacement invalid.");
   }
   if(!execute(st,option.s,option.d,"merge"))throw Error("V6 merge invalid.");
  }
  retain(st);
 }
 return {
  step(count=1){for(let i=0;i<count;i++)runOne();return this.best;},
  get trials(){return trials;},
  get best(){return bestResult?{...bestResult,strategiesTested:trials}:null;}
 };
}
export function screenV6Candidate(candidate,settings,count=2){
 const search=createV6Search(candidate.board,candidate.slots,{...settings,
  protectedPosition:candidate.strategySections?.protectedPosition??settings.protectedPosition??null});
 return {...candidate,search:search.step(count)};
}
