import {getUpgradeRows,getKnowledgeRows,getSushiDoublerCounts} from "./lab-model.mjs?v=1.19.15";
import {getSushiDashboardMetrics} from "./dashboard-metrics.mjs?v=1.55.4";
import {pepperProfile,cookProfile} from "./perfecto-strategy.mjs?v=1.54.0";
import {progressionGoalMetric} from "./progression-goal-impact.mjs?v=1.55.0";
import {getDoublerAccountImpact} from "./doubler-stat-impact.mjs?v=1.55.0";

export const goals={knowledge:"Knowledge EXP",bucks:"Bucks/hr",capacity:"Fuel capacity",fuel:"Fuel/hr",discount:"Buying power",perfecto:"Free Shaker uses"};
export function reviewAccount(save,production=getSushiDashboardMetrics(save)){
 const entries=getKnowledgeRows(save),upgrades=getUpgradeRows(save);
 const free=pepperProfile(save,entries,upgrades);
 const income=production.income;
 const bonus=cookProfile(entries,upgrades);
 return {free,bonus,income,
  snapshot:{at:Date.now(),levels:entries.reduce((n,r)=>n+(r.discovered?r.level||0:0),0),
   perfectos:entries.filter(r=>r.perfecto&&r.discovered).length,
   bucks:production.bucksRate,fuel:production.fuelRate,
   combo:save.sushi[4]?.[8]??null}};
}
function scenario(save,ids){
 const spelunk=save.spelunk.slice();
 spelunk[52]=ids;
 return {...save,spelunk};
}
// Weight logarithmic gains, so independent factors compound. Within each additive
// group the largest remaining bonus is always the next best marginal increase.
export function plannedLoadout(save,weights,protectActions=true){
 const counts=getSushiDoublerCounts(save);
 if(counts.used==null)return null;
 const budget=counts.exact?counts.owned:counts.used+(counts.available??0);
 const current=[...new Set(save.spelunk[52].map(Number))];
 if(current.length>budget||!Number.isSafeInteger(budget))return null;
 const rows=getUpgradeRows(save);
 const eligible=rows.filter(u=>u.doublerEligible&&u.level>0);
 const actions=[20,22,35];
 const picked=current.filter(id=>!eligible.some(u=>u.id===id)||
  (protectActions&&actions.includes(id)));
 const pool=eligible.filter(u=>!actions.includes(u.id)&&!picked.includes(u.id));
 const result=[];
 while(picked.length<budget){
  const state=scenario(save,picked);
  let best=null;
  for(const u of pool){
   const goal=u.goals[0],weight=Number(weights[goal]);
   if(!(weight>0)||picked.includes(u.id))continue;
   const impact=getDoublerAccountImpact(state,u);
   if(!impact?.gainRankable||!(impact.gainScore>0))continue;
   const gain=impact.gainScore/100;
   // Free uses change expected uses per charge by (1-p0)/(1-p1).
   const logGain=goal==="discount"?-Math.log1p(-gain):goal==="perfecto"?
    Math.log((1-impact.profile.free)/(1-impact.profile.free-gain)):Math.log1p(gain);
   const score=weight*logGain;
   if(!best||score>best.score+1e-12||Math.abs(score-best.score)<1e-12&&u.doubled&&!best.u.doubled)
    best={u,score};
  }
  if(!best)break;
  picked.push(best.u.id);
  result.push(best.u.id);
 }
 // Keep unaffected allocations when a single focus has no more candidates.
 for(const id of current){
  if(picked.length>=budget)break;
  if(!picked.includes(id)&&!(id===21&&getDoublerAccountImpact(save,rows.find(u=>u.id===21))?.cappedWithout))
   picked.push(id);
 }
 const proposed=scenario(save,picked);
 const changes=Object.keys(goals).map(goal=>{
  const value=s=>{
   const m=progressionGoalMetric(s,goal);
   return goal==="discount"?100/(100-m.value):m.value;
  };
  return {goal,before:value(save),after:value(proposed)};
 });
 return {budget,exact:counts.exact,picked,changes,order:result,unused:budget-picked.length,
  add:rows.filter(u=>!u.doubled&&picked.includes(u.id)),
  keep:rows.filter(u=>u.doubled&&picked.includes(u.id)),
  remove:rows.filter(u=>u.doubled&&!picked.includes(u.id))};
}
