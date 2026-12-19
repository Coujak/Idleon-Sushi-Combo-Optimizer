import {test,afterEach} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {initializeKnowledgeLevelingUI} from "../src/knowledge-leveling-ui.mjs";
import {goalEstimate} from "../src/knowledge-phase-guide.mjs";
import {knowledgeXpRequirement} from "../src/lab-model.mjs";

// Real worker, isolated message queue. Never feed personal save data into tests.
const messages=[];
globalThis.self={postMessage:m=>messages.push(m)};
await import("../src/knowledge-cycle-worker.mjs");
const run=globalThis.self.onmessage;

function fixture(level=5){
 const slots=Array(120).fill(-1),tiles=Array(120).fill(-1),fires=Array(15).fill(3);
 slots.fill(0,0,15);tiles[14]=63;
 const upgrades=Array(46).fill(0);
 upgrades[6]=5;
 for(const id of [13,26,29,37])upgrades[id]=1;
 const sushi=[tiles,slots,upgrades,fires,[100,0,0,0],Array(64).fill(0),Array(64).fill(0),Array(64).fill(level)];
 return {slots,tiles,fires,sushi};
}
function calculate(save=fixture(),options={}){
 messages.length=0;
 run({data:{save,options:{targetTier:2,fuelGeneration:1e9,fuelCapacity:10000,
  secondsPerCook:2,secondsPerMerge:1.5,...options}}});
 const last=messages.at(-1);
 assert.equal(last.ok,true,last.error);
 return last.result;
}
const result=calculate();
test("A partial T2 board is extended until the next level",()=>{
 assert.equal(result.completed,true,result.reason);
 assert.ok(result.goalXp>=result.levelGoal.required);
 assert.equal(goalEstimate(result).needed,result.targetCreated);
 assert.equal(result.guide.counts[2],result.targetCreated);
});
test("Creating T2 from an imported board preserves its original T64",()=>{
 assert.equal(result.guide.phases[0].kind,"imported");
 assert.equal(result.guide.phases.at(-1).kind,"end");
 assert.equal(result.finalBoard[14],64);
 assert.ok(result.guide.phases.every(p=>p.board[14]===64));
});
test("A long run counts every chunk, including beyond 64 refills",()=>{
 const s=fixture(14),before=structuredClone(s);
 const p=calculate(s);
 assert.ok(p.roundsCompleted>64,p.roundsCompleted);
 assert.equal(p.completed,true,p.previewReason);
 assert.ok(p.goalXp>=knowledgeXpRequirement(14));
 assert.equal(p.targetCreated,p.guide.counts[2]);
 assert.equal(p.refillFuelSafety.session.actions,p.cooks+p.merges+p.moves);
 assert.equal(p.steps,undefined);
 assert.ok(messages.some(m=>m.progress&&m.phase==="goal"));
 assert.deepEqual(s,before);
});
test("Imported EXP reduces work without treating the next level as already earned",()=>{
 const save=fixture();save.sushi[6][1]=knowledgeXpRequirement(5)-1;
 const p=calculate(save);
 assert.equal(p.completed,true);
 assert.ok(p.targetCreated<result.targetCreated);
 assert.ok(p.goalXp>=p.levelGoal.required);
});
test("No Lithium means no all-pink forecast",()=>{
 const s=fixture();s.sushi[2][26]=0;
 const plan=calculate(s);
 assert.equal(plan.available,false);assert.match(plan.reason,/Lithium/);
});

// Minimal browser surface for testing event handling without a browser dependency.
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
class Element extends EventTarget {
 constructor(tag){super();this.tag=tag;}
 children=[];value="";checked=false;style={};dataset={};attrs={};text="";
 get textContent(){return this.text+this.children.map(x=>x.textContent??x).join("");}
 set textContent(v){this.text=String(v);this.children=[];}
 append(...nodes){this.children.push(...nodes);}
 replaceChildren(...nodes){this.text="";this.children=nodes;}
 setAttribute(k,v){this.attrs[k]=String(v);}
 removeAttribute(k){delete this.attrs[k];}
 classes=new Set();
 set className(s){this.classes=new Set(s.split(" "));}
 classList={add:s=>this.classes.add(s),remove:s=>this.classes.delete(s),
  contains:s=>this.classes.has(s),toggle:(s,on)=>on?this.classes.add(s):this.classes.delete(s)};
 fire(type){this.dispatchEvent(new Event(type));}
}
afterEach(()=>{for(const k of ["window","document","Option","Worker"])delete globalThis[k];});
function mount(save=fixture(),prefs={}){
 const fields={},workers=[];
 for(const [,id] of html.matchAll(/\bid="([^"]+)"/g))fields[id]=new Element(id);
 const get=id=>{assert.ok(fields[id],"Missing element "+id);return fields[id];};
 globalThis.document={getElementById:get,createElement:t=>new Element(t)};
 globalThis.window={localStorage:{getItem:()=>JSON.stringify(prefs),setItem:(_,s)=>Object.assign(prefs,JSON.parse(s))}};
 globalThis.Option=class extends Element{constructor(label,v){super("option");this.textContent=label;this.value=v;}};
 globalThis.Worker=class{
  constructor(url,opts){this.url=url;this.opts=opts;workers.push(this);}
  terminate(){this.stopped=true;}
  postMessage(data){this.data=data;}
  send(data){this.onmessage({data});}
 };
 const ui=initializeKnowledgeLevelingUI(()=>save);
 const build=()=>{get("knowledgePlanRun").fire("click");return workers.at(-1);};
 const finish=()=>build().send({ok:true,result});
 return {get,workers,build,finish,ui,prefs};
}
test("No imported save disables planning",()=>{
 const {get,build,workers}=mount(null);build();
 assert.equal(get("knowledgePlanRun").disabled,true);assert.equal(workers.length,0);
});
test("Only discovered targets are selectable and stale targets fall back",()=>{
 const save=fixture();save.sushi[5].fill(-1,3);
 const {get}=mount(save,{targetTier:59});
 assert.deepEqual(get("knowledgePlanTarget").children.map(o=>o.value),["1","2","3"]);
 assert.equal(get("knowledgePlanTarget").value,"1");
});
test("Old Balanced preferences migrate to current-board leveling",()=>{
 const {build}=mount(fixture(),{mode:"balanced",targetTier:2,useCurrentBoard:false});
 const w=build();
 assert.equal(w.opts.type,"module");assert.match(w.url.pathname,/knowledge-cycle-worker.mjs$/);
 assert.equal(w.data.options.mode,"focused");assert.equal(w.data.options.useCurrentBoard,true);
 assert.equal(w.data.options.preservePassive,false);
});
test("An explicit passive preference survives a fresh calculation",()=>{
 const {build,get,prefs}=mount();
 get("knowledgePlanProtectPassive").checked=true;
 get("knowledgePlanProtectPassive").fire("change");
 assert.ok(prefs.preservePassive);assert.ok(build().data.options.preservePassive);
});
test("Manual Fuel and EXP inputs go to the worker in game units",()=>{
 const {build,get}=mount();
 get("knowledgePlanFuelCap").value="2T";
 get("knowledgePlanFuelRate").value="3B";
 get("knowledgePlanXpPerCreation").value="120";
 const {options}=build().data;
 assert.equal(options.fuelCapacity,2e12);assert.equal(options.fuelGeneration,3e9);
 assert.equal(options.expPerCreation,120);
});
test("Worker progress uses target EXP and caps the bar at 100",()=>{
 const {get,build}=mount(),w=build();
 w.send({progress:true,phase:"goal",count:5,xp:20,required:80});
 assert.equal(get("knowledgePlanLoadingBar").value,25);
 w.send({progress:true,phase:"goal",count:22,xp:88,required:80});
 assert.equal(get("knowledgePlanLoadingBar").value,100);
});
test("Cancel terminates the search and ignores stale messages",()=>{
 const {get,build}=mount(),w=build();
 get("knowledgePlanCancel").fire("click");w.send({ok:true,result});
 assert.ok(w.stopped);assert.match(get("knowledgePlanStatus").textContent,/canceled/);
 assert.equal(get("knowledgePlanRun").disabled,false);
 assert.equal(get("knowledgePlanFeatured").children.length,0);
});
test("Completed results show a level, board phases and separate passive income",()=>{
 const {get,finish}=mount();finish();
 assert.match(get("knowledgePlanStatus").textContent,/T2 reaches Lv 6/);
 assert.match(get("knowledgePlanFeatured").textContent,/T2 creations?/);
 assert.match(get("knowledgeGuide").textContent,/Level up/);
 assert.match(get("knowledgePlanPassive").textContent,/Imported passive coverage/);
});

function find(root,cls){
 return [root,...root.children.flatMap(x=>x instanceof Element?find(x,cls):[])]
  .filter(x=>x.classes.has(cls));
}
test("Changing tier during calculation discards the old target",()=>{
 const {get,build,prefs}=mount(),stale=build();
 const tier=get("knowledgePlanTarget");
 tier.value="3";tier.fire("change");
 assert.equal(stale.stopped,true);assert.equal(prefs.targetTier,3);
 const next=build();
 stale.send({ok:true,result});
 assert.equal(get("knowledgePlanRun").disabled,true);
 assert.equal(next.data.options.targetTier,3);
});
test("Refreshing a save invalidates an open search",()=>{
 const {build,ui,get}=mount(),old=build();
 ui.refresh();old.onerror();
 assert.equal(old.stopped,true);assert.match(get("knowledgePlanStatus").textContent,/Select a tier/);
});
test("A worker failure allows retry",()=>{
 const {build,get}=mount(),first=build();
 first.onerror();
 assert.equal(get("knowledgePlanRun").disabled,false);
 assert.match(get("knowledgePlanStatus").textContent,/failed/);
 build().send({ok:true,result});
 assert.match(get("knowledgePlanStatus").textContent,/ready/);
});
test("Worker calculation errors propagate without showing a false result",()=>{
 const {build,get}=mount();
 build().send({ok:false,error:"Fixture error"});
 assert.match(get("knowledgePlanStatus").textContent,/Fixture error/);
 assert.ok(get("knowledgePlanRotation").classList.contains("hidden"));
});
test("An unavailable tier shows its blocking condition",()=>{
 const {build,get}=mount();
 build().send({ok:true,result:{available:false,reason:"Missing upgrade"}});
 assert.equal(get("knowledgePlanStatus").textContent,"Missing upgrade");
 assert.ok(get("knowledgePlanCancel").classList.contains("hidden"));
});
test("Only the active worker can update progress after restart",()=>{
 const {get,build}=mount(),stale=build(),next=build();
 next.send({progress:true,phase:"search",completed:3,total:6});
 stale.send({progress:true,phase:"search",completed:5,total:6});
 assert.equal(get("knowledgePlanLoadingBar").value,3);
 assert.equal(get("knowledgePlanLoadingBar").max,6);
 assert.match(get("knowledgePlanLoadingText").textContent,/50%/);
 assert.equal(stale.stopped,true);
});
test("Invalid manual overrides fall back to account estimates",()=>{
 const {get,build}=mount();
 get("knowledgePlanFuelCap").value="-1";
 get("knowledgePlanFuelRate").value="invalid";
 get("knowledgePlanXpPerCreation").value="0";
 const o=build().data.options;
 assert.equal(o.fuelCapacity,null);assert.equal(o.fuelGeneration,null);assert.equal(o.expPerCreation,null);
});
test("Changing speed clears the outdated estimate",()=>{
 const {get,finish,build}=mount();finish();
 const speed=get("knowledgePlanCookSeconds");
 speed.value="3.5";speed.fire("change");
 assert.equal(get("knowledgeGuide").children.length,0);
 assert.equal(build().data.options.secondsPerCook,3.5);
});
test("A partial plan is never called a completed level",()=>{
 const {get,build}=mount();
 build().send({ok:true,result:{...result,completed:false,previewReason:"Preview limit"}});
 assert.match(get("knowledgePlanStatus").textContent,/Estimated/);
 assert.match(get("knowledgePlanFeatured").textContent,/Preview limit/);
});
test("Target row displays the worker creation count and earned level",()=>{
 const {get,finish}=mount();finish();
 const row=get("knowledgePlanLevelRows").children[0];
 assert.ok(row.classes.has("is-target"));assert.equal(row.children.length,4);
 assert.match(row.textContent,/T2 ·/);
 assert.equal(find(row,"lab-kp-creation-count")[0].textContent.split(" ")[0],String(result.targetCreated));
 assert.match(find(row,"lab-kp-tier-level-status")[0].textContent,/^\+1 Lv/);
});
test("The progress bar keeps saved EXP and new EXP in separate segments",()=>{
 const {get,finish}=mount();finish();
 const row=get("knowledgePlanLevelRows").children[0];
 const bars=find(row,"lab-kp-tier-exp-bar");
 assert.equal(bars.length,1);assert.equal(bars[0].attrs["aria-valuenow"],"100");
 assert.equal(find(row,"lab-kp-tier-exp-saved")[0].style.width,"0%");
 assert.equal(find(row,"lab-kp-tier-exp-new")[0].style.width,"100%");
});
test("Show zero reveals undisplayed tiers without rerunning the worker",()=>{
 const {get,finish,workers}=mount();finish();
 const rows=get("knowledgePlanLevelRows"),initial=rows.children.length;
 const show=get("knowledgePlanShowZero");show.checked=true;show.fire("change");
 assert.ok(rows.children.length>initial);assert.equal(rows.children.length,result.perTier.length);
 assert.equal(workers.length,1);
});
test("Tier search and reset keep the completed plan",()=>{
 const {get,finish}=mount();finish();
 const field=get("kgSearch");field.value="T2";field.fire("input");
 assert.equal(get("knowledgePlanLevelRows").children.length,1);
 field.value="no such Sushi";field.fire("input");
 assert.equal(get("knowledgePlanLevelRows").children.length,0);
 get("kgReset").fire("click");
 assert.equal(field.value,"");assert.ok(get("knowledgePlanLevelRows").children.length);
});
test("Changing table sort keeps the focus first",()=>{
 const {get,finish}=mount();finish();
 const field=get("kgSort");
 for(const sort of ["tier","remaining","eta","gain"]){
  field.value=sort;field.fire("change");
  assert.ok(get("knowledgePlanLevelRows").children[0].classes.has("is-target"));
 }
});
test("Board examples preserve all 120 cells and locked positions",()=>{
 const {get,finish}=mount();finish();
 const guide=get("knowledgeGuide");
 assert.equal(find(guide,"kg-cell").length,120);
 assert.equal(find(guide,"kg-cell").filter(c=>c.classes.has("kg-locked")).length,105);
});
test("End board navigation returns to the original imported layout",()=>{
 const {get,finish}=mount();finish();
 const guide=get("knowledgeGuide"),buttons=find(guide,"kg-nav")[0].children;
 buttons.at(-1).fire("click");
 assert.match(find(guide,"kg-caption")[0].textContent,/Projected level-up/);
 buttons[0].fire("click");
 assert.equal(buttons.at(-1).attrs["aria-pressed"],"false");
 assert.match(find(guide,"kg-caption")[0].textContent,/imported board/);
 assert.match(find(guide,"kg-cell")[14].title,/T64/);
});
test("The full walkthrough reports fuel stalls independently of the first fill",()=>{
 const {get,build}=mount();
 build().send({ok:true,result:{...result,refillFuelSafety:{session:{possible:true,wait:120,stalls:2,first:21,remaining:7}}}});
 assert.match(get("knowledgePlanFeatured").textContent,/2 fuel stops/);
 assert.match(get("knowledgePlanFeatured").textContent,/first shortage at action 21/);
});
test("Target copies already on the board are not credited as creations",()=>{
 const s=fixture();s.tiles[0]=1;s.tiles[1]=1;
 const plan=calculate(s);
 assert.equal(plan.guide.counts[2],plan.targetCreated);
 assert.ok(Math.abs(plan.targetExp-plan.targetCreated*plan.creationXp.pink)<1e-7);
});
test("A tier-up bonus changes the requested cook, not the target",()=>{
 const s=fixture();s.sushi[2][7]=100;
 const p=calculate(s);
 assert.equal(p.targetTier,2);
 assert.equal(p.completed,true);
 assert.ok(p.guide.phases.find(q=>q.kind==="fill").actions.some(a=>a.request===1));
});
test("Missing save cannot produce a level-up board",()=>{
 const p=calculate(null);
 assert.equal(p.available,false);assert.ok(p.reason);
});
