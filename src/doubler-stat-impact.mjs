import {pepperProfile} from "./perfecto-strategy.mjs?v=1.54.0";
import {calculateKnowledgeCreationExp} from "./knowledge-creation-exp.mjs?v=1.0.2";
// Account-effect previews for a Sushi Doubler. Flip only the selected
// Spelunk[52] assignment in two shallow-copied scenarios; keep every other
// upgrade, board tile and modifier exactly as found in the imported save.
// A preview is a what-if, not proof that an extra Doubler is available.
import {getUpgradeRows,getKnowledgeRows,sushiUpgradeDiscounts} from "./lab-model.mjs?v=1.19.13";
import {progressionGoalMetric} from "./progression-goal-impact.mjs?v=1.17.1";
import {formatGameQuantity,parseGameQuantity} from "./progression-calibration.mjs?v=1.17.1";

const finite=v=>typeof v==="number"&&Number.isFinite(v);
const pct=v=>finite(v)?v.toLocaleString("en-US",{maximumFractionDigits:v<60&&v>59.99?6:2})+"%":"Unavailable";
const qualified=(value,suffix)=>finite(value)&&value>=0?
 formatGameQuantity(value)+suffix:"Unavailable";

function withDoubler(save,id,active){
 const spelunk=Array.isArray(save?.spelunk)?save.spelunk.slice():[];
 const existing=Array.isArray(spelunk[52])?spelunk[52].map(Number):[];
 // Do not remove any unrelated assignment, and do not invent one in the
 // player's actual data. Only copied what-if scenarios are modified.
 const other=existing.filter(x=>x!==id);
 spelunk[52]=active?[...other,id]:other;
 return {...save,spelunk};
}
function metric(save,goal,gridMultiplier){
 if(goal==="knowledge"){
  const fires=save.fires??save.sushi?.[3]??[];
  const lithiumUnlocked=Number(save.sushi?.[2]?.[26])>0;
  const xp=calculateKnowledgeCreationExp({upgradeRows:getUpgradeRows(save),
   knowledgeRows:getKnowledgeRows(save),lithiumUnlocked,sparks:save.sushi?.[4]?.[2]});
  const active=fires.filter((_,i)=>!save.slots?.length||save.slots.some((s,j)=>j%15===i&&s>=0));
  const pink=lithiumUnlocked&&active.length>0&&active.every(f=>f===3);
  const mixed=lithiumUnlocked&&!pink&&active.some(f=>f===3);
  const value=pink?xp.pink:xp.regular;
  return {value,pink:xp.pink,label:"Knowledge EXP per created Sushi"+(pink?" · pink":mixed?" · regular":""),
   display:qualified(value," EXP / Sushi"),estimated:true,
   note:"Partial model · 2nd Degree sets base EXP. 3rd Degree multiplies the Knowledge bonus."+
    (mixed?" Pink columns give "+qualified(xp.pink," EXP / Sushi")+" in this scenario.":pink?" Includes Lithium and fireplace strength.":"")+
    (Number(save.sushi?.[2]?.[13])>0?"":" Requires Seared Knowledge.")};
 }
 if(goal==="perfecto"){
  const profile=pepperProfile(save,getKnowledgeRows(save),getUpgradeRows(save),gridMultiplier);
  const value=100*profile.free;
  return {value,profile,label:"Free Shaker-use chance",display:pct(value),estimated:!profile.confirmed,
   note:"This is the chance of a free Shaker use, not the chance that a Sushi becomes Perfecto."};
 }
 const m=progressionGoalMetric(save,goal);
 return {value:m.value,label:m.label,display:m.display,estimated:m.estimated,note:m.note};
}
const units={
 bucks:" Bucks/hr",fuel:" Fuel/hr",capacity:" Fuel"
};
const names={
 bucks:"Bucks per hour",fuel:"Fuel generation per hour",capacity:"Maximum Fuel",
 discount:"Upgrade price discount",knowledge:"Knowledge EXP per created Sushi",
 perfecto:"Free Shaker-use chance"
};
const incidental={
 bucks:{
  35:"Quickpay Fee generates instant Bucks when Sushi are created; it does not increase passive Bucks/hr.",
  22:"Sasaphrax Saffron affects Shaker Bucks rewards, not passive Bucks/hr."
 },
 fuel:{
  20:"Shake N' Bake adds Fuel when a Shaker is used; it does not increase passive Fuel/hr."
 }
};
// Action-only effects must not be ranked as 0% benefit just because they
// don't alter the passive hourly number displayed by the advisor.
const actionOnly={
 bucks:new Set([22,35]),
 fuel:new Set([20])
};
const fmtGain=value=>formatGameQuantity(value);
function gainRanking(goal,upgrade,no,yes){
 if(upgrade.level<=0)return {gainScore:null,gainText:"Level this upgrade before doubling",gainRankable:false};
 if(actionOnly[goal]?.has(upgrade.id))return {
  gainScore:null,gainText:"Per-use benefit · not comparable by passive rate",gainRankable:false
 };
 if(!finite(no.value)||!finite(yes.value))return {
  gainScore:null,gainText:"No reliable modeled stat gain available",gainRankable:false
 };
 if(goal==="discount"){
  // Discounts multiply price factors. A gain of 10 percentage points in the
  // displayed discount is NOT the same as a 10% reduction of remaining cost.
  const before=Math.max(0,1-no.value/100);
  const after=Math.max(0,1-yes.value/100);
  if(before<=0)return {gainScore:0,gainText:"No further modeled price reduction",gainRankable:true};
  const savedPct=Math.max(0,(1-after/before)*100);
  return {gainScore:savedPct,gainText:"≈"+fmtGain(savedPct)+"% lower upgrade cost",gainRankable:true};
 }
 if(goal==="perfecto"){
  const points=Math.max(0,yes.value-no.value);
  if(no.value>=60)return {gainScore:0,gainText:"No gain · already at the 60% cap",gainRankable:true};
  if(yes.profile.raw>60)return {gainScore:points,gainText:"+"+fmtGain(points)+" percentage points · capped at 60%",gainRankable:true};
  return {gainScore:points,gainText:"+"+fmtGain(points)+" percentage points free-use chance",gainRankable:true};
 }
 if(no.value<=0){
  if(yes.value>0)return {gainScore:null,gainText:"Enables this stat · relative gain unavailable",gainRankable:false};
  return {gainScore:0,gainText:"No modeled increase in this stat",gainRankable:true};
 }
 const gain=Math.max(0,(yes.value/no.value-1)*100);
 return {gainScore:gain,gainText:"≈+"+fmtGain(gain)+"% "+names[goal],gainRankable:true};
}

export function getDoublerAccountImpact(save,upgrade,{readings={},gridMultiplier=null}={}){
 if(!save||!upgrade||!Array.isArray(save.spelunk?.[52]))return null;
 const id=upgrade.id;
 // If an upgrade ever maps to several categories, display the same category
 // selected in the advisor rather than comparing unrelated totals.
 const goal=upgrade.goals?.[0];
 if(!goal||!Object.prototype.hasOwnProperty.call(names,goal))return null;
 const no=metric(withDoubler(save,id,false),goal,gridMultiplier);
 const yes=metric(withDoubler(save,id,true),goal,gridMultiplier);
 const baseline=upgrade.doubled?yes:no;
 let without=no.display,withDoublerDisplay=yes.display;
 let basis=no.estimated||yes.estimated?"Modeled / partial":"Modeled";
 let label=goal==="knowledge"?no.label:names[goal];
 const measured=units[goal]?parseGameQuantity(readings?.[goal]):null;
 if(measured!==null&&finite(baseline.value)&&baseline.value>0&&
  finite(no.value)&&finite(yes.value)){
  const valueWithout=measured*(no.value/baseline.value);
  const valueWith=measured*(yes.value/baseline.value);
  without=qualified(valueWithout,units[goal]);
  withDoublerDisplay=qualified(valueWith,units[goal]);
  basis="Anchored to in-game reading · projected";
 }else if(goal==="bucks"&&!String(no.label).includes("Bucks generation / hour")){
  // The raw JSON lacks a usable board. A multiplier is not Bucks/hr.
  label="Known passive Bucks multiplier";
  basis="Partial multiplier · Bucks/hr unavailable";
 }
 const extra=incidental[goal]?.[id];
 let note=(extra?extra+" ":"")+(measured!==null&&units[goal]?
  "Scaled from your entered current in-game rate using the modeled relative change. Other bonuses may affect the real result.":
  no.note);
 let cappedWithout=false;
 if(goal==="perfecto"){
  const f=no.profile;
  cappedWithout=no.value>=60;
  basis=cappedWithout?"60% cap confirmed":no.estimated?"Minimum known chance":"Account chance";
  note+=" Without the Doubler, Bottomless contributes "+pct(f.bottom)+
   ", Knowledge "+pct(f.knowledge)+" and Shakin’ It "+pct(f.research)+
   ". Total before the cap is "+pct(f.raw)+" without and "+pct(yes.profile.raw)+" with.";
  if(!cappedWithout&&no.estimated)note+=" Unconfirmed grid bonuses can reduce the remaining gain.";
 }
 if(goal==="knowledge"&&no.label.includes("regular")){
  note="Regular column values above. Pink columns give "+qualified(no.pink," EXP / Sushi")+" without and "+qualified(yes.pink," EXP / Sushi")+" with the Doubler.";
 }
 const ranking=gainRanking(goal,upgrade,no,yes);
 return {goal,label,basis,cappedWithout,profile:no.profile,without,withDoubler:withDoublerDisplay,
  current:upgrade.doubled?withDoublerDisplay:without,note,
  currentSide:upgrade.doubled?"with":"without",...ranking};
}
