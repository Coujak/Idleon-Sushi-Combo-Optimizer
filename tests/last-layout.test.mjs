import test from "node:test";
import assert from "node:assert/strict";
import {snapshotLayout,replaySnapshot} from "../src/last-layout.mjs";

function fixture(){
 const slots=Array(120).fill(-1).fill(0,0,5),board=Array(120).fill(0);
 board.splice(0,5,64,5,0,5,4);
 return {slots,tiles:board.map(n=>n-1),maxTier:64,chain:25,cap:58,
  timeout:5.5,moveTime:1.5,relocationTime:.6,plan:{reserve:[0]},privateData:"omit",
  solution:{slots,board,search:{score:11,moves:[{src:1,dst:2,kind:"move"},{src:2,dst:3,kind:"merge"}]}}};
}
test("Last layout rebuilds repositions and Wind from a compact browser record",()=>{
 const state=fixture(),str=JSON.stringify(snapshotLayout(state));
 assert.ok(!str.includes("privateData")&&!str.includes('"moves"'));
 const {solution,verified}=replaySnapshot(JSON.parse(str));
 assert.deepEqual(solution.board,state.solution.board);
 assert.deepEqual(solution.search.board.slice(0,5),[64,0,0,6,5]);
 assert.equal(verified.repositions,1);
 assert.equal(verified.score,11);
});
test("Reject invalid actions, stale scores and changes to reserved sushi",()=>{
 const saved=snapshotLayout(fixture());
 assert.throws(()=>replaySnapshot({...saved,score:16}));
 assert.throws(()=>replaySnapshot({...saved,actions:[[2,3,false]]}));
 assert.throws(()=>replaySnapshot({...saved,plan:{reserve:[4]}}));
});

import {exportLayout,importLayout} from "../src/last-layout.mjs";
function portable(){
 const s=fixture();
 s.plan={reserve:[0],after:s.tiles.slice(),masked:s.slots.map((v,i)=>i?v:-1),swaps:[]};
 return {...snapshotLayout(s),checks:[0,2],boxes:[true,false]};
}
test("Portable JSON preserves the replay, reservations and preparation progress",()=>{
 const source=portable();
 const data=importLayout(exportLayout(source));
 assert.deepEqual(data.checks,source.checks);
 assert.deepEqual(data.boxes,source.boxes);
 assert.deepEqual(data.plan,source.plan);
 assert.equal(data.saved,source.saved);
 assert.deepEqual(replaySnapshot(data).solution.search.board,replaySnapshot(source).solution.search.board);
 assert.deepEqual(importLayout(exportLayout(data)),data);
});
test("Layout import rejects saves, unknown formats, broken reservations and invalid actions",()=>{
 for(const text of ["{}",'{"Sushi":[]}',"bad",JSON.stringify({version:2,format:"sushi-station-combo",data:portable()})])
  assert.throws(()=>importLayout(text));
 for(const change of [d=>d.score++,d=>d.actions[0][0]=999,d=>d.plan.after[0]--,d=>d.checks.push(100),
   d=>d.layout.slots[0]=-1,d=>d.plan.masked[0]=1,d=>d.actions[0][2]="yes"]){
  const d=portable();change(d);
  assert.throws(()=>importLayout(exportLayout(d)));
 }
});
