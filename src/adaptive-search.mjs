// Generate every board from the account's limits. Historical experiments stay separate.
import {createV6Search} from "./v6-search.mjs";
import {simulateMerge,validateComboReplay} from "./optimizer-core.mjs";
import {checkSettledReplay} from "./settled-replay.mjs";

const clamp=(v,low,high)=>Math.max(low,Math.min(high,v));
const positionsOf=slots=>slots.flatMap((s,i)=>s>=0?[i]:[]);
const better=(a,b)=>!b||a.search.score>b.search.score||
 (a.search.score===b.search.score&&a.search.remaining<b.search.remaining);
export function compatible(candidate,settings){
 try{
  const {slots,maxTier,chain,cap,protectHighest,selectedBase}=settings;
  const {board,search}=candidate;
  const anchor=protectHighest?slots.findIndex(s=>s>=0):null;
  if(board.length!==slots.length||candidate.slots.length!==slots.length||
     !slots.every((s,i)=>candidate.slots[i]===s&&Number.isInteger(board[i])&&
       (s<0?board[i]===0:i===anchor?board[i]===Math.max(64,maxTier):
        board[i]>=(selectedBase||1)&&board[i]<maxTier)))return false;
  let elapsed=0;
  for(const m of search.moves){
   if(m.kind==="move"&&!settings.movementMittens)return false;
   elapsed+=m.kind==="move"?settings.relocationTime:settings.mergeTime;
   if(elapsed>=settings.timeout||m.src===anchor||m.dst===anchor||m.events.some(e=>e.at===anchor))return false;
   if(m.kind!=="move")elapsed=0;
  }
  const checked=validateComboReplay(board,search.moves,cap,chain,slots,maxTier);
  return checked.merges>0&&checked.score===search.score&&checked.board.every((v,i)=>v===search.board[i])&&
    !checkSettledReplay(board,search.moves,cap,chain,slots,maxTier).firstDifference;
 }catch{return false;}
}

// Favor a pair that can be merged again immediately. Use different tie-breaks
// from the randomized sequence search so weak early trial scores can recover.
function cascade(board,settings,positions){
 const {cap,chain,maxTier}=settings;
 let current=board,score=0;
 const moves=[];
 for(;;){
  const groups=new Map();
  for(const i of positions){
   const t=current[i];if(!t||t>=maxTier)continue;
   if(!groups.has(t))groups.set(t,[]);
   groups.get(t).push(i);
  }
  let choice=null,best=-Infinity;
  for(const indices of groups.values()){
   if(indices.length<2)continue;
   for(let j=0;j<indices.length;j++){
    const dst=indices[j];
    // All sources west of the destination trigger the same eastward chain.
    const src=j?indices[j-1]:indices[1];
    const m=simulateMerge(current,src,dst,cap,chain,maxTier);
    const value=(m.board[dst]===m.board[dst+1]&&m.board[dst]<maxTier?3000:0)
     +350*(m.events.length-1)+(src===dst-1?400:0)-Math.abs(src-dst)*.1;
    if(value>best){best=value;choice=m;}
   }
  }
  if(!choice)break;
  moves.push(choice);score+=choice.score;current=choice.board;
 }
 return {score,board:current,moves,remaining:current.filter(Boolean).length,strategy:"Repeated Wind chains"};
}

export function createAdaptiveSearch(settings,{previous=null,seen=[],seed=1}={}){
 const {slots,maxTier,cap,chain,selectedBase,protectHighest}=settings;
 const positions=positionsOf(slots),n=positions.length;
 const anchor=protectHighest?positions[0]:null,free=positions.slice(+!!protectHighest);
 const ceiling=maxTier-1,floor=selectedBase||1;
 if(free.length<2||floor>ceiling||settings.mergeTime>=settings.timeout)
  throw Error("Check your available slots, cooking tier and merge time.");
 const limit=clamp(cap,floor,ceiling);
 const memory=new Set(seen),pool=[],checked=[];
 let best=compatible(previous,settings)?previous:null,runBest=null,trials=0,round=0,stale=0;
 let state=(seed+memory.size*2654435761)>>>0||1;
 function rand(k){state^=state<<13;state^=state>>>17;state^=state<<5;return Math.floor((state>>>0)*k/4294967296);}
 if(best)pool.push(best);
 function pack(tiers,boundary,shape){
  const board=Array(slots.length).fill(0);
  if(protectHighest)board[anchor]=Math.max(64,maxTier);
  free.forEach((p,i)=>board[p]=clamp(tiers[i],floor,ceiling));
  const start=boundary+(protectHighest?1:0);
  return {board,slots,base:floor,adaptive:true,shape,workingTier:board[free[boundary]],
   layoutName:settings.layoutName,supplyCount:start,splitPercent:Math.round(start/n*100),
   strategySections:{protectedPosition:anchor,enginePositions:positions.slice(start)}};
 }
 function generate(i){
  const length=Math.max(2,Math.min(chain||2,limit-floor+1,free.length-1));
  const stages=Math.max(1,Math.round(.75*free.length/length));
  const family=i%10;
  if(family===9||limit===floor||!chain){
   const head=chain&&cap?limit:ceiling;
   const tiers=free.map((_,k)=>head-(i%2?Math.floor(k/2)%Math.min(6,head-floor+1):rand(head-floor+1)));
   tiers[1]=tiers[0];return pack(tiers,0,"Paired reserves");
  }
  if(family===8){
   return pack(free.map((_,k)=>limit-Math.max(0,k-1)%(limit-floor+1)),0,"Descending cascade");
  }
  const tight=family<5;
  if(!tight&&free.length>6){
   const count=1+rand(Math.floor(free.length*.48));
   const width=clamp(Math.round((free.length-count-1)/(1+rand(4))),2,length);
   const head=clamp(limit-rand(Math.max(1,Math.ceil(limit*.45))),floor+width-1,limit);
   const low=clamp(head-rand(Math.ceil(width*.45)),floor+width-1,limit);
   const tiers=Array.from({length:count},(_,k)=>limit-Math.floor((limit-low)*(k/count)**(.5+rand(4)*.5)));
   tiers.sort((a,b)=>b-a);
   tiers.push(head);
   for(let start=head;tiers.length<free.length;start=Math.max(floor+width-1,low-rand(4))){
    for(let j=0;j<width&&tiers.length<free.length;j++)tiers.push(start-j);
   }
   return pack(tiers,count,"Variable Wind sections");
  }
  const waves=clamp(stages,1,Math.max(1,Math.floor((free.length-1)/length)));
  const span=clamp(length,1,Math.floor((free.length-1)/waves));
  const count=free.length-waves*span-1;
  const head=clamp(limit-Math.round(span*.72)+rand(5),floor+span-1,limit);
  const gap=Math.max(1,Math.round(span*.24)+rand(5));
  const top=limit-rand(Math.min(5,limit-floor+1));
  const repeats=Math.min(Math.max(count-2,0),2*rand(3));
  const supply=Array(repeats).fill(top-2);
  while(supply.length<count-2)supply.push(top-(supply.length-repeats));
  if(count>=2)supply.push(head-gap+3);
  if(count>=1)supply.push(head-gap);
  const tiers=supply.sort((a,b)=>b-a).concat(head);
  for(let wave=0;wave<waves;wave++){
   const peak=Math.max(floor+span-1,head-(wave?gap+wave-1:0));
   for(let k=0;k<span;k++)tiers.push(peak-k);
  }
  return pack(tiers,count,waves+" Wind sections");
 }
 function evolve(){
  const parent=pool[rand(Math.min(6,pool.length))],other=pool[rand(pool.length)];
  const board=parent.board.slice(),supply=Math.max(1,(parent.supplyCount||1)-(protectHighest?1:0));
  const edit=()=>free[rand(rand(4)?clamp(supply,1,free.length):free.length)];
  if(parent!==other&&rand(4)===0){
   const cut=rand(free.length);
   for(const pos of free.slice(cut))board[pos]=other.board[pos];
  }else if(rand(4)===0){
   const a=edit(),b=edit();[board[a],board[b]]=[board[b],board[a]];
  }else{
   for(let j=1+rand(3);j>0;j--){
    const a=edit();board[a]=clamp(board[a]+(rand(2)?1:-1)*(1+rand(3)),floor,ceiling);
   }
  }
  return {...parent,board,shape:"Refined "+parent.supplyCount+"-slot supply"};
 }
 function retain(candidate){
  if(pool.length===16&&!better(candidate,pool.at(-1)))return;
  const search=candidate.search;
  const check=checkSettledReplay(candidate.board,search.moves,cap,chain,slots,maxTier);
  if(check.firstDifference){
   const moves=search.moves.slice(0,check.firstDifference-1);
   while(moves.at(-1)?.kind==="move")moves.pop();
   if(!moves.length)return;
   const board=moves.at(-1).board;
   candidate={...candidate,search:{...search,board,moves,remaining:board.filter(Boolean).length,
    score:moves.reduce((sum,m)=>sum+m.score,0)}};
  }
  if(!compatible(candidate,settings))return;
  if(better(candidate,best))best=candidate;
  if(better(candidate,runBest))runBest=candidate;
  const index=pool.findIndex(x=>x.board.every((v,i)=>v===candidate.board[i]));
  if(index>=0){
   if(!better(candidate,pool[index]))return;
   pool.splice(index,1);
  }
  pool.push(candidate);
  pool.sort((a,b)=>b.search.score-a.search.score);pool.length=Math.min(16,pool.length);
 }
 const engine=(c,s)=>createV6Search(c.board,slots,{...settings,protectedPosition:anchor},c.search,s);
 function step(){
  if(round%6===5&&pool.length){
   const c=pool[rand(Math.min(pool.length,4))];
   retain({...c,search:engine(c,rand(2147483647)).step(16)});trials+=16;
  }
  let c,key;
  for(let k=0;k<40;k++){
   c=pool.length&&round%3===2&&k<20?evolve():generate(round+k);
   key=c.board.join(",");
   if(!memory.has(key))break;
   c=null;
  }
  round++;
  if(!c){stale++;return;}
  stale=0;memory.add(key);checked.push(key);
  const greedy=cascade(c.board,settings,free);
  retain({...c,search:greedy});
  const fresh=engine(c,1).step(4);
  retain({...c,search:fresh});trials+=5;
 }
 return {step,get best(){return best;},get runBest(){return runBest;},checked,
  get trials(){return trials;},get exhausted(){return stale>=8;}};
}
