import {simulateMerge} from "./preparation-physics.mjs?v=1.53.1";
import {sushiDirectCookFuel} from "./perfecto-fuel.mjs?v=1.53.1";

export const shapes=["Purple Diamond","Blue Circle","Green Microsquare","Cyan Hexagon","Golden Rectangle","Orange Star","Maroon Triangle","White Moon","Pink Heart","Bat Symbol"];
const boosts=[25,15,50,20,20,35,25,30,35,60];
const cap=x=>Math.min(60,Math.max(0,x));
export function pepperProfile(save,rows,upgrades,gridMultiplier){
 const b=upgrades.find(x=>x.id===21);
 const bottom=b?.rawBonus??0;
 const knowledge=rows.filter(k=>k.category===5&&k.discovered).reduce((a,k)=>a+(k.bonus||0),0);
 const level=Math.min(2,Math.max(0,Number(save.research?.[0]?.[188])||0));
 const shape=Number(save.research?.[1]?.[188]??-1);
 const manual=Number.isFinite(Number(gridMultiplier))&&Number(gridMultiplier)>=1;
 const imported=Number(save.sushiCurrencyExternal?.researchAllmulti);
 const factor=manual?Number(gridMultiplier):Number.isFinite(imported)?Math.max(1,imported):1;
 const research=level*(1+(boosts[shape]||0)/100)*factor;
 const raw=bottom+knowledge+research,free=cap(raw)/100;
 const withoutDoubler=raw-(b?.doubled?bottom/2:0);
 const shapeGain=boosts.map(v=>cap(bottom+knowledge+level*(1+v/100)*factor)-cap(raw));
 return {bottom,knowledge,level,shape,research,raw,free,withoutDoubler,shapeGain,factor,manual,
  doubled:!!b?.doubled,confirmed:free>=.6||save.research?.[0]?.[188]===0||
   (save.research?.[1]?.[188]!=null&&level>0&&(manual||save.sushiCurrencyExternal?.complete===true&&imported>=1)),
  daily:save.research?.[0]?.[188]!=null?1+level:null,unlocked:Number(save.sushi?.[2]?.[18])>0};
}
// A failed free use returns to precisely the same state.
export function pepperSupply(p,free,stock,daily){
 const paid=p/(1-free*(1-p));
 const chance=n=>n>0&&paid>0?-Math.expm1(Math.floor(n)*Math.log1p(-paid)):0;
 const stack=chance(stock),perDay=chance(daily);
 return {stack,paid,days:perDay>0?(1-stack)/perDay:null};
}
export function cookProfile(rows,upgrades){
 const percent=(upgrades.find(x=>x.id===7)?.rawBonus||0)+rows.filter(k=>k.discovered&&k.category===2).reduce((n,x)=>n+(x.bonus||0),0);
 const guaranteed=Math.floor(percent/100);
 return {guaranteed,extra:(percent-100*guaranteed)/100};
}
// A bounded route starting on the real board. Record only the best prefix.
// Extra cook rolls use a deterministic cadence and never grant a free reroll.
export function importedRoute(save,target,economy,capWind,profile,strategy,price,keep){
 const slots=save.slots,unlock=i=>slots[i]>=0;
 let board=slots.map((s,i)=>s<0?0:Math.max(0,1+Number(save.tiles[i]??-1)));
 const frames=[{board,description:"Imported board"}];
 const count=()=>board.reduce((n,v)=>n+(v===target),0);
 const currentCopies=count(),protectedCount=board.filter(t=>t>target).length;
 let copies=currentCopies,cooks=0,merges=0,wind=0,fuel=0,best=null;
 const protectedTier=v=>v>=target||keep.has(v);
 let request=Math.min(economy.maxCookTier-profile.guaranteed,target-profile.guaranteed);
 while(request>0&&sushiDirectCookFuel(request)>economy.capacity)request--;
 const cost=request>0?sushiDirectCookFuel(request):0;
 const budget=strategy==="quick"?100:5000;
 function remember(){
  const hours=Math.max((cooks*2+merges*1.5+wind*.25)/3600,Math.max(0,fuel-economy.currentFuel)/Math.max(1,economy.generationPerHour));
  const score=strategy==="quick"?-copies:price(copies)+hours/24;
  if(!best||score<best.score)best={score,copies,cooks,merges,wind,fuel,length:frames.length,hours};
 }
 remember();
 for(let step=0;step<budget;step++){
  const empty=board.findIndex((v,i)=>unlock(i)&&!v);
  let choice=null;
  const seen=new Map();
  for(let i=0;i<board.length;i++){
   const v=board[i];
   if(!v||protectedTier(v))continue;
   if(!seen.has(v)){seen.set(v,i);continue}
   const prev=seen.get(v);seen.set(v,i);
   if(choice&&choice.tier>v)continue;
   for(const [src,dst] of [[prev,i],[i,prev]]){
    const action=simulateMerge(board,src,dst,capWind,25);
    if(!action||action.events.some(e=>!unlock(e.at)||protectedTier(board[e.at])))continue;
    if(!choice||v>choice.tier||action.events.length>choice.events.length)choice={...action,tier:v};
   }
  }
  let event;
  if(choice&&(choice.tier>=target-1||empty<0||request<1||choice.tier>=request+profile.guaranteed)){
   board=choice.board;merges++;wind+=choice.events.length-1;
   const {src,dst,events}=choice;event={kind:"merge",src,dst,events,tier:board[dst],board};
  }else if(empty>=0&&request>0){
   const extra=Math.round((cooks+1)*profile.extra)-Math.round(cooks*profile.extra);
   const tier=Math.min(64,request+profile.guaranteed+extra);
   board=board.slice();board[empty]=tier;cooks++;fuel+=cost;
   event={kind:"cook",at:empty,tier,request,events:[]};
  }else break;
  frames.push({event,board,description:"From your save"});
  if(event.tier===target||event.events.some(x=>x.tier===target)){
   copies=count();remember();
   if(strategy==="balanced"&&best.copies<copies)break;
  }
 }
 frames.length=best.length;
 return {board:frames.at(-1).board,slots,frames,currentCopies,protectedCount,windCap:capWind,
  targetCount:best.copies,sourceTier:request>0?request+profile.guaranteed:null,sourceCost:cost,
  purchased:best.cooks,mergers:best.merges,windUpgrades:best.wind,spent:best.fuel,hours:best.hours,
  strategy,score:best.score,reason:"imported",attempted:1};
}
export function routeReplay(run,target){
 const frames=run.frames,last=frames.length-1;
 if(!last)return {available:false,reason:"No further improvement in this route."};
 const milestones=frames.flatMap((f,i)=>f.event?.tier===target?[i]:[]);
 const wind=frames.reduce((best,f,i)=>(f.event?.events?.length||0)>(frames[best]?.event?.events?.length||1)?i:best,-1);
 return {available:true,imported:true,totalSteps:last,slots:run.slots,finalFillIndex:last,
  supportPositions:[],targetPosition:run.board.indexOf(target),lastMergesIndex:Math.max(0,frames.findLastIndex(f=>f.event?.kind==="merge")-1),
  windCascadeIndex:wind<0?null:wind,getFrame:i=>frames[i],nextMilestone:i=>milestones.find(j=>j>i)??last};
}

// Compare two allocations at fixed Knowledge. Both tiers share each use
// and each refund. Inclusion-exclusion avoids assuming independent stacks.
export function splitForecast(a,b,amount,profile,stock){
 const moved=Math.max(0,Math.min(a.n,Math.floor(Number(amount)||0)));
 const first=a.n-moved,second=b.n+moved;
 const pa=1-(1-a.single)**first,pb=1-(1-b.single)**second;
 const stack=p=>pepperSupply(p,profile.free,stock,profile.daily).stack;
 const any=stack(1-(1-pa)*(1-pb));
 return {first,second,any,both:Math.max(0,stack(pa)+stack(pb)-any),a:stack(pa),b:stack(pb)};
}
