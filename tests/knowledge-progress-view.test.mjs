import test from "node:test";
import assert from "node:assert/strict";
import {progressRows} from "../src/knowledge-progress-view.mjs";
const rows=[
 {tier:1,name:"Fish Eggs",expPerCycle:0,passiveExpPerDay:938,etaHours:55},
 {tier:10,name:"Onigiri",expPerCycle:50,etaHours:null,remaining:100},
 {tier:2,name:"Eggroll",expPerCycle:30,etaHours:2,remaining:10},
 {tier:4,name:"Sashimi",expPerCycle:0,passiveExpPerDay:0},
 {tier:3,name:"Egg Maki",expPerCycle:10,etaHours:1,remaining:20}
];
const ids=opts=>progressRows(rows,opts).map(r=>r.tier);
test("Passive-only and zero-gain rows require opt-in, even for a focus tier",()=>{
 assert.deepEqual(ids({target:1}),[10,2,3]);
 assert.deepEqual(ids({showZero:true,sort:"tier"}),[1,2,3,4,10]);
 assert.equal(progressRows(rows,{showZero:true,query:"T1"})[0].passiveExpPerDay,938);
});
test("Search uses exact tier numbers and partial names without changing filters",()=>{
 assert.deepEqual(ids({query:"1"}),[]);
 assert.deepEqual(ids({query:"t 10"}),[10]);
 assert.deepEqual(ids({query:" EGG "}),[2,3]);
});
test("Focus stays first when present, unavailable time sorts last",()=>{
 assert.deepEqual(ids({target:2,sort:"eta"}),[2,3,10]);
 assert.deepEqual(ids({sort:"eta"}),[3,2,10]);
 assert.deepEqual(ids({sort:"remaining"}),[2,3,10]);
 assert.deepEqual(rows.map(r=>r.tier),[1,10,2,4,3]);
});
