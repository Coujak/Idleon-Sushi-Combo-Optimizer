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
