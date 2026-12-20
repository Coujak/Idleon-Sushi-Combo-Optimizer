import {estimateSushiFuelEconomy} from "./perfecto-fuel.mjs?v=1.55.0";
import {calculateKnowledgeFireplaceStrength} from "./knowledge-creation-exp.mjs?v=1.0.2";

const RATE_PER_DAY=86400;
const finiteNonnegative=value=>{
 if(value===null||value===undefined||value==="")return null;
 const n=Number(value);return Number.isFinite(n)&&n>=0?n:null;
};
export function sparkFireplaceBonus(sparks){
 const s=finiteNonnegative(sparks);
 if(s===null)return null;
 return calculateKnowledgeFireplaceStrength([],s).sparkBonus;
}
export function formatSparkBonusPoints(value){
 if(value===0)return "0";
 if(value>=.1)return value.toFixed(2);
 if(value>=.001)return value.toFixed(4);
 if(value>=.00001)return value.toFixed(5);
 return value.toExponential(2).replace(/e\+?/i,"E");
}

// Keep other colors intact. Removing the smallest Charcoal totals first
// minimizes lost Fuel. Restoring the largest Purple columns maximizes it.
export function fireplaceOverviewAdvice(save,credit=100){
 if(!save)return null;
 const heading="Potassium Advisor";
 const unavailable=summary=>({heading,summary});
 const {fires,tiles,sushi}=save;
 const unlock=finiteNonnegative(sushi?.[2]?.[25]);
 if(unlock===0)return unavailable("Potassium is not unlocked yet.");
 if(unlock===null)return unavailable("Potassium unlock data unavailable.");
 const sparkBalance=finiteNonnegative(sushi?.[4]?.[2]);
 if(sparkBalance===null)return unavailable("Spark data unavailable.");
 if(!Array.isArray(fires)||fires.length!==15||Array.from(fires).some(f=>!Number.isInteger(f)||f<0||f>4))
  return unavailable("Import all 15 fireplace colors to compare layouts.");
 const purple=fires.filter(f=>f===4).length;
 const sparkBonus=sparkFireplaceBonus(sparkBalance);
 const rate=Math.min(100,finiteNonnegative(credit)??100)/100;
 const project=count=>[1,7,30].map(days=>
  sparkFireplaceBonus(sparkBalance+count*RATE_PER_DAY*days*rate)-sparkBonus);
 const board=Array.isArray(tiles)&&tiles.length===120&&Array.from(tiles).every(Number.isInteger);
 const columns=board?fires.map((type,i)=>{
  let total=0;
  for(let j=i;j<120;j+=15)total+=Math.max(0,tiles[j]+1);
  return {type,i,total};
 }):[];
 const orange=columns.filter(c=>c.type===0).sort((a,b)=>a.total-b.total);
 const restore=columns.filter(c=>c.type===4).sort((a,b)=>b.total-a.total);
 const fuel=layout=>{
  if(!board||!Array.isArray(sushi[2])||sushi[2].length<26||!Array.isArray(sushi[7])||!Array.isArray(sushi[5]))return null;
  const e=estimateSushiFuelEconomy({...save,fires:layout});
  if(!(e.generationPerHour>0&&Number.isFinite(e.generationPerHour)))return null;
  return {capacity:e.capacity,hour:e.generationPerHour,seconds:!e.excludesEventCapacityBonus&&e.capacity>0?3600*e.capacity/e.generationPerHour:null};
 };
 const current=fuel(fires);
 const scenarios=[...new Set([1,5,10,15,...(purple?[purple]:[])])].sort((a,b)=>a-b).map(count=>{
  const diff=count-purple;
  const swaps=(diff>0?orange:restore).slice(0,Math.abs(diff));
  const row={count,gains:project(count),columns:swaps.map(c=>c.i+1)};
  if(swaps.length!==Math.abs(diff))return {...row,columns:[],blocked:true};
  const layout=fires.slice();
  for(const {i} of swaps)layout[i]=diff>0?4:0;
  const after=diff===0?current:fuel(layout);
  return {...row,fuel:after,change:after&&current?100*(after.hour/current.hour-1):null};
 });
 const full=current?.seconds!=null&&finiteNonnegative(sushi[4][0])>=current.capacity;
 const active=restore.length?"Restore column "+(restore[0].i+1)+" to Charcoal first if you need more Fuel.":
  orange.length?"Keep Charcoal while cooking if Fuel limits you.":"Use Charcoal if Fuel limits you.";
 const idle=!board?"Board data unavailable. Only Spark gains can be estimated.":
  purple===15?"All 15 fireplaces already generate Sparks.":
  orange.length?(full?"Fuel is full. ":"Once Fuel is full, ")+(full?"Try":"try")+" Purple in column "+(orange[0].i+1)+" first for the smallest Fuel loss.":
  "More Purple would replace Bucks, merge or Knowledge effects.";
 return {heading,sparkBalance,sparkBonus,purple,active,idle,current,scenarios,board,
  summary:Math.floor(sparkBalance).toLocaleString("en-US")+" Sparks · +"+sparkBonus.toFixed(3)+"% fireplace strength from Sparks · "+purple+"/15 Purple"};
}
