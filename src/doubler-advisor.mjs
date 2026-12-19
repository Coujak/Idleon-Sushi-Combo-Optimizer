// Account-aware, single-focus Sushi Doubler advice.
// Each focus shows exactly the upgrades eligible for that effect category.
// Owned Doubler counts affect assignment actions, never the number of options.
import {getUpgradeRows,getSushiDoublerCounts,numberText} from "./lab-model.mjs?v=1.19.13";
import {getDoublerAccountImpact} from "./doubler-stat-impact.mjs?v=1.54.0";

export const DOUBLER_FOCUS_OPTIONS=[
 {value:"knowledge",label:"Knowledge EXP"},
 {value:"perfecto",label:"Perfecto hunting"},
 {value:"discount",label:"Cheaper upgrades"},
 {value:"bucks",label:"Bucks generation"},
 {value:"fuel",label:"Fuel generation"},
 {value:"capacity",label:"Fuel capacity"}
];

// These upgrades have different underlying effects. The ordering is a
// hand-curated preference inside their own category, not a common score.
const focusPriority={knowledge:[38,37],perfecto:[21],discount:[36]};
const explanations={
 38:"Doubles 3rd Degree Searing's level-scaled Knowledge EXP bonus from all sources.",
 37:"Doubles 2nd Degree Searing's bonus EXP when creating Sushi.",
 21:"Doubles Bottomless Shakers' free-use chance, creating more chances to use Pepper.",
 36:"Doubles Wholesale Pricing's upgrade discount. This makes buying more upgrade levels easier, but does not grant levels."
};

// Compare an upgrade's level-scaled effect without and with a Doubler.
// Most upgrades also have independent multipliers or special effects: these
// figures show only the directly doubled component, not an estimated total.
export function getDoublerValueComparison(upgrade){
 const level=Math.max(0,Number(upgrade?.level)||0);
 const perLevel=Math.max(0,Number(upgrade?.perLevel)||0);
 const base=level*perLevel;
 const boosted=base*2;
 const format=numberText;
 if(upgrade?.id===36){
  // Wholesale Pricing reduces prices by 1/(1+bonus/100), not by
  // subtracting the displayed bonus directly from the price.
  const reduction=value=>100*(1-1/(1+value/100));
  return {
   normal:format(reduction(base))+"%",
   doubled:format(reduction(boosted))+"%",
   label:"Cost reduction from Wholesale Pricing",
   note:"Actual reduction from this upgrade alone. Other discounts stack separately."
  };
 }
 if(upgrade?.id===40){
  // No Tax on Tips uses an additional factor, not a raw percent label.
  return {normal:"+"+format(base/100)+"×",doubled:"+"+format(boosted/100)+"×",
   label:"Extra Bucks multiplier factor",
   note:"This is the added multiplier component before other bonuses."};
 }
 if(upgrade?.id===37){
  // The game panel displays 1 + UpgradeQTY / 10, rather than +QTY EXP.
  return {normal:format(1+base/10)+" EXP",doubled:format(1+boosted/10)+" EXP",
   label:"Base Knowledge EXP per created Sushi",
   note:"Before global Knowledge EXP bonuses and other multipliers."};
 }
 const percent=String(upgrade?.description??"").includes("{%");
 const suffix=percent?"%":"";
 const label=upgrade?.id===37?"Extra EXP per created Sushi":
  upgrade?.id===38?"Knowledge EXP bonus":
  upgrade?.id===21?"Free Shaker-use chance":
  percent?"Level-scaled percentage bonus":"Level-scaled bonus";
 return {normal:"+"+format(base)+suffix,doubled:"+"+format(boosted)+suffix,
  label,note:"Level-scaled effect only; other game modifiers are not included."};
}

export const DOUBLER_SORT_OPTIONS=[
 {value:"best",label:"Best modeled gain"},
 {value:"current",label:"Already doubled first"},
 {value:"level",label:"Highest upgrade level"},
 {value:"shop",label:"Upgrade catalog order"}
];

export function getDoublerPlacementPlan(save,goal="knowledge",{sort="best",gridMultiplier=null,readings={}}={}){
 if(!save)return null;
 // Each tag filters an independent category. Combine only the matching
 // upgrade lists; never turn this into a mixed-effect scoring category.
 const selected=Array.isArray(goal)?goal:[goal];
 const valid=DOUBLER_FOCUS_OPTIONS.map(option=>option.value);
 const goals=[...new Set(selected.filter(id=>valid.includes(id)))];
 if(!goals.length)return {ready:false,reason:"Add a category to see Doubler-eligible upgrades."};

 const counts=getSushiDoublerCounts(save);
 if(counts.used===null)return {ready:false,
  reason:"Doubler assignments are missing from this save. Import a full game save."};
 const categoryRank=u=>goals.findIndex(id=>u.goals.includes(id));
 const focusOrder=u=>{
  const category=goals[categoryRank(u)];
  return (focusPriority[category]??[]).indexOf(u.id);
 };
 // Score by the actual modeled effect of switching this single Doubler,
 // holding all other assignments fixed. A raw percentage on one upgrade
 // cannot be compared with an unrelated upgrade's raw bonus.
 const all=getUpgradeRows(save);
 const shaker=all.find(u=>u.id===21);
 const impacts=new Map();
 const impactFor=u=>{
  if(!impacts.has(u.id))impacts.set(u.id,getDoublerAccountImpact(save,u,{gridMultiplier,readings}));
  return impacts.get(u.id);
 };
 const shakerImpact=shaker?.doubled?impactFor(shaker):null;
 const release=shakerImpact?.cappedWithout?shakerImpact:null;
 const upgrades=all
  .filter(u=>u.doublerEligible&&u.maxLevel>0&&goals.some(id=>u.goals.includes(id)))
  .map(u=>{
   const impact=impactFor(u);
   return {...u,impact,gainScore:impact?.gainScore??null,
    gainText:impact?.gainText??"Gain unavailable",
    gainRankable:impact?.gainRankable===true};
  });
 const commonOrder=(a,b)=>
  Number(a.level<=0)-Number(b.level<=0)||
  Number(b.doubled)-Number(a.doubled)||
  b.level-a.level||a.shop-b.shop;
 const modeledOrder=(a,b)=>{
  const groupDiff=categoryRank(a)-categoryRank(b);
  if(groupDiff)return groupDiff;
  const zeroDiff=Number(a.level<=0)-Number(b.level<=0);
  if(zeroDiff)return zeroDiff;
  const unavailable=Number(b.gainRankable)-Number(a.gainRankable);
  if(unavailable)return unavailable;
  if(a.gainRankable&&b.gainRankable&&a.gainScore!==b.gainScore)
   return b.gainScore-a.gainScore;
  const ar=focusOrder(a),br=focusOrder(b);
  if(ar>=0||br>=0){
   if(ar<0)return 1;
   if(br<0)return -1;
   if(ar!==br)return ar-br;
  }
  return commonOrder(a,b);
 };
 // Placement guidance always uses modeled best-first order, even when the
 // user switches the DISPLAY to "already doubled" or "catalog order".
 const ranked=upgrades.slice().sort(modeledOrder);

 // An unknown total cannot be interpreted as zero free Doublers. Menagerie
 // totals that omit bundles/companions provide a guaranteed lower bound.
 let unusedGuaranteed=Number.isFinite(counts.available)?Math.max(0,counts.available):null;
 const prioritized=ranked.map(u=>{
  let status;
  if(u.level<=0)status="Level first";
  else if(u.impact?.cappedWithout)status=u.doubled?"Reassign":"Skip";
  else if(u.doubled)status="Keep";
  else if(unusedGuaranteed===null)status="Check availability";
  else if(unusedGuaranteed>0){status="Use available";unusedGuaranteed--;}
  else status=counts.exact?"Reassign needed":"Check / reassign";
  const reason=u.impact?.cappedWithout?
   (u.doubled?"Reassign this Doubler. Removing it keeps the full 60% free-use chance.":
    "Skip this upgrade. Your free-use chance is already capped without a Doubler."):
   explanations[u.id]??(
   "Doubling this upgrade increases its level-scaled effect. Compare its benefit "+
   "with your other placements before moving a Doubler."
  );
  return {...u,status,reason};
 });
 const choices=new Set(DOUBLER_SORT_OPTIONS.map(o=>o.value));
 const displaySort=choices.has(sort)?sort:"best";
 const recommendations=prioritized.slice();
 if(displaySort!=="best")recommendations.sort((a,b)=>{
  const groupDiff=categoryRank(a)-categoryRank(b);
  if(groupDiff)return groupDiff;
  if(displaySort==="current")return Number(b.doubled)-Number(a.doubled)||modeledOrder(a,b);
  if(displaySort==="level")return b.level-a.level||modeledOrder(a,b);
  return a.shop-b.shop||a.id-b.id;
 });
 // These are alternatives for the same assignment. Never count a placed
 // Doubler as available, and never compare unlike goals by raw percentages.
 const alternatives=[];
 if(release){
  for(const category of DOUBLER_FOCUS_OPTIONS){
   const candidates=all.filter(u=>u.doublerEligible&&!u.doubled&&u.level>0&&u.goals.includes(category.value))
    .map(u=>({upgrade:u,impact:impactFor(u)}))
    .filter(x=>x.impact?.gainRankable&&x.impact.gainScore>0)
    .sort((a,b)=>b.impact.gainScore-a.impact.gainScore);
   if(candidates.length)alternatives.push({...candidates[0],category});
  }
 }
 return {ready:true,goal,goals,sort:displaySort,counts,recommendations,release,alternatives,
  totalOptions:recommendations.length,
  actionable:recommendations.filter(u=>u.level>0&&u.status!=="Skip").length,
  changes:recommendations.filter(u=>u.status==="Use available").length,
  availabilityKnown:counts.available!==null};
}
