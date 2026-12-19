import {goals,plannedLoadout,reviewAccount} from "./account-review.mjs?v=1.55.4";
import {numberText} from "./lab-model.mjs?v=1.19.15";

const item=(tag,text,cls)=>{
 const e=document.createElement(tag);
 if(text!=null)e.textContent=text;
 if(cls)e.className=cls;
 return e;
};
const round=n=>Number(n.toFixed(3));
function button(label,run){
 const b=item("button",label);
 b.type="button";b.addEventListener("click",run);
 return b;
}
function detail(title){
 const box=item("details",null,"account-box");
 box.append(item("summary",title));
 return box;
}
function line(root,label,value){
 const row=item("div",null,"account-line");
 row.append(item("span",label),item("strong",value));
 root.append(row);
}
const historyKey="sushi.manual.snapshots.v1";
function history(box,snapshot){
 const view=item("div"),controls=item("div",null,"account-actions");
 const labels={levels:"Total Knowledge",perfectos:"Perfectos",bucks:"Modeled Bucks/hr",fuel:"Modeled Fuel/hr",combo:"Best Combo"};
 const load=()=>JSON.parse(localStorage.getItem(historyKey)||"[]");
 function show(){
  view.replaceChildren();
  let data;
  try{data=load();if(!Array.isArray(data))throw Error();}
  catch{view.append(item("p","Snapshot storage unavailable."));return;}
  if(!data.length){view.append(item("p","Save a baseline to compare with your next import.","hint"));return;}
  const select=item("select");
  select.setAttribute("aria-label","Compare with saved snapshot");
  for(const row of data)select.add(new Option(new Date(row.at).toLocaleString(),String(row.at)));
  const grid=item("div");
  const compare=()=>{
   const prior=data[select.selectedIndex];
   grid.replaceChildren();
   for(const [key,name] of Object.entries(labels)){
    const a=prior[key],b=snapshot[key];
    line(grid,name,Number.isFinite(a)&&Number.isFinite(b)?
     numberText(a)+" → "+numberText(b)+" ("+(b>a?"+":"")+numberText(b-a)+")":"Unavailable");
   }
  };
  select.addEventListener("change",compare);
  view.append(select,grid);compare();
 }
 const update=clear=>{
  try{
   if(clear){
    if(!confirm("Delete all Sushi snapshots saved in this browser?"))return;
    localStorage.removeItem(historyKey);
   }else localStorage.setItem(historyKey,JSON.stringify([{...snapshot,at:Date.now()},...load()].slice(0,30)));
   show();
  }catch{view.replaceChildren(item("p","Browser storage unavailable."));}
 };
 controls.append(button("Save snapshot",()=>update(false)),button("Clear history",()=>update(true)));
 box.append(item("p","Stores only the last 30 sets of summary numbers in this browser. Use one account per history.","hint"),controls,view);
 show();
}
export function renderAccount(save,open,production){
 const host=document.getElementById("accountReview");
 if(!host)return;
 host.replaceChildren();host.hidden=!save;
 if(!save)return;
 const {free,bonus,income,snapshot}=reviewAccount(save,production);
 const x=save.sushiCurrencyExternal,d=x?.details;
 const top=item("div",null,"account-actions");
 top.append(item("strong","Account check"),button("Review Doublers",()=>open("doubler")),button("Plan upgrades",()=>open("advisor")));
 host.append(top);
 if(free.doubled&&free.withoutDoubler>=60)host.append(item("p","Reassign Bottomless Shakers. You reach the 60% cap without doubling it.","account-alert"));
 const math=detail("Account bonuses and calculations");
 line(math,"Free Shaker uses",round(free.bottom)+"% upgrade + "+round(free.knowledge)+"% Knowledge + "+round(free.research)+"% Research → "+round(free.free*100)+"%"+(free.confirmed?"":" (minimum)"));
 line(math,"Bonus cook tier",round((bonus.guaranteed+bonus.extra)*100)+"%");
 line(math,"Event Shop fuel capacity",x?.eventShop66==null?"Unknown":x.eventShop66?"×10":"×1");
 if(d){
  const rank=d.arcadeLv===102?"Omega":d.arcadeLv===101?"Super":"Lv. "+d.arcadeLv;
  line(math,"Arcade · "+rank, "×"+d.arcadeFactor+" shop · ×"+d.reindeerFactor+" Reindeer → +"+round(x.arcadeSushi)+"%");
  if(d.arcadeLv===102)line(math,"Guppy contribution to Omega",d.petBonuses.guppy?"+"+d.petBonuses.guppy+" above ×6":"None detected");
  if(d.petBonuses.reindeer===1.5)math.append(item("p","Upgraded Reindeer needs verification. The installed Arcade formula checks for the base pet value only.","hint"));
  line(math,"Glausse Pancakes",x.hasPancakeLevel?"Lv. "+d.pancakeLevel+" · +"+x.oreMunchSushi+"%":"Unknown");
  if(!x.complete||!x.hasPancakeLevel||x.eventShop66==null)math.append(item("p","Partial import. Missing bonuses are excluded.","hint"));
 }
 if(income.factors){
  line(math,"Board with slots and fireplaces",numberText(income.boardBase));
  const names={BonV:"Bundle V",BanJ:"Bundle J",event45:"Event Shop",sailing39:"Sailing",grid189:"Research",oreMunch:"Ore Munch",arcade:"Arcade",atom:"Atom",minehead:"Minehead",button:"Button",combo:"Combo",discovery:"Discovered Sushi",surcharge:"Surcharges and Superbit",knowledge:"Knowledge",tips:"Tips",wage:"Wage and Tier Vision",overtuned:"Overtuned Fuel"};
  for(const [key,v] of Object.entries(income.factors))line(math,names[key]??key,"×"+numberText(v));
  line(math,"Modeled Bucks/hr",numberText(income.value));
 }
 const snapshots=detail("Progress snapshots");
 snapshots.addEventListener("toggle",()=>{if(snapshots.open&&!snapshots.dataset.ready){snapshots.dataset.ready="1";history(snapshots,snapshot);}});
 host.append(math,snapshots);
}
export function renderLoadout(save){
 const host=document.getElementById("loadoutPlan");
 if(!host)return;
 host.replaceChildren();host.hidden=!save;
 if(!save)return;
 const box=detail("Compare a full Doubler loadout"),select=item("select"),custom=item("div",null,"account-weights"),output=item("div");
 select.setAttribute("aria-label","Loadout focus");
 for(const [key,label] of Object.entries({balanced:"Balanced",...goals,custom:"Custom weights"}))select.add(new Option(label,key));
 const fields={};
 for(const [key,label] of Object.entries(goals)){
  const wrap=item("label",label+" "),input=item("input");
  input.type="number";input.min="0";input.max="100";input.value="1";
  wrap.append(input);fields[key]=input;custom.append(wrap);
 }
 const lock=item("input"),label=item("label"," Keep current per-use Doublers");
 lock.type="checkbox";lock.checked=true;label.prepend(lock);
 custom.hidden=true;
 const run=()=>{
  custom.hidden=select.value!=="custom";
  const weights={};
  for(const [goal,input] of Object.entries(fields))weights[goal]=select.value==="custom"?
   Math.max(0,Math.min(100,Number(input.value)||0)):Number(select.value==="balanced"||select.value===goal);
  output.replaceChildren();
  if(!Object.values(weights).some(Boolean)){output.append(item("p","Choose at least one positive weight."));return;}
  const plan=plannedLoadout(save,weights,lock.checked);
  if(!plan){output.append(item("p","Import a save with valid Doubler assignments."));return;}
  output.append(item("p",(plan.exact?"Owned":"Confirmed minimum")+" · "+plan.budget+" Doublers · "+plan.unused+" unassigned in this preview."));
  for(const [key,title] of [["remove","Remove"],["add","Assign"],["keep","Keep"]])
   line(output,title,plan[key].map(u=>u.name).join(", ")||"—");
  for(const {goal,before,after} of plan.changes){
   if(!Number.isFinite(before)||!Number.isFinite(after))continue;
   const suffix=goal==="perfecto"?"%":goal==="discount"?"×":"";
   const format=v=>numberText(v)+suffix;
   line(output,goals[goal],format(before)+" → "+format(after));
  }
  output.append(item("p","Preview only. Balanced gives equal weight to proportional gains. Knowledge uses regular columns. Free Shaker uses are weighted by expected uses per charge. Per-use rewards are excluded.","hint"));
 };
 select.addEventListener("change",run);lock.addEventListener("change",run);custom.addEventListener("change",run);
 box.addEventListener("toggle",()=>{if(box.open)run();});
 box.append(select,label,custom,output);host.append(box);
}
