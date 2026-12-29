import test from "node:test";
import assert from "node:assert/strict";
import {planReserve,restoreReserve} from "../src/combo-reserve.mjs";
import {createAdaptiveSearch} from "../src/adaptive-search.mjs";
import {validateComboReplay} from "../src/optimizer-core.mjs";
import {checkSettledReplay} from "../src/settled-replay.mjs";

test("No selection leaves the original optimizer alone",()=>{
 assert.equal(planReserve([],[],new Set(),true,64),null);
 const candidate={};assert.equal(restoreReserve(candidate,null),candidate);
});
test("Count duplicates, reuse matching tiers and never swap equal sushi",()=>{
 const tiles=[5,7,-1,5,5,8,8,63],slots=[0,1,-1,2,1,0,0,1];
 const p=planReserve(tiles,slots,new Set([4,6]),true,64);
 assert.deepEqual(p.reserve,[0,1,3]);
 assert.deepEqual(p.reserve.map(i=>p.after[i]).sort((a,b)=>a-b),[5,8,63]);
 const state=tiles.slice();
 for(const {src,dst,tier} of p.swaps){
  assert.notEqual(state[src],state[dst]);assert.equal(state[src]+1,tier);
  [state[src],state[dst]]=[state[dst],state[src]];
 }
 assert.deepEqual(state,p.after);assert.equal(p.needsAnchor,false);
 assert.deepEqual(tiles,[5,7,-1,5,5,8,8,63]);
 const q=planReserve(tiles,slots,new Set([3,4,6]),true,64);
 assert.equal(q.reserve.filter(i=>q.after[i]===5).length,2);
});
test("Reserve one top tier and require two free plates",()=>{
 assert.throws(()=>planReserve([1,2,3],[0,0,0],new Set([1]),true,64),/two plates/);
 assert.throws(()=>planReserve([1,-1,3],[0,0,0],new Set([1]),false,20),/occupied/);
 const p=planReserve([1,2,63],[0,0,0],new Set([2]),true,64);
 assert.equal(p.free,2);assert.equal(p.needsAnchor,false);
});
for(const mittens of [false,true])test("Preserved sushi survive all moves and both Wind models, mittens="+mittens,()=>{
 const slots=Array.from({length:120},(_,i)=>i%6===0?-1:i%4);
 const tiles=slots.map((s,i)=>s<0?-1:i%64);
 const p=planReserve(tiles,slots,new Set([11,13,47,63,79,92,101]),true,64);
 const engine=createAdaptiveSearch({slots:p.masked,maxTier:64,chain:25,cap:58,
  protectHighest:p.needsAnchor,movementMittens:mittens,timeout:5.5,mergeTime:1.5,relocationTime:.6});
 for(let i=0;i<15;i++)engine.step();
 const {board,search}=restoreReserve(engine.best,p);
 assert.ok(search.score>0);
 assert.equal(validateComboReplay(board,search.moves,58,25,slots,64).score,search.score);
 assert.equal(checkSettledReplay(board,search.moves,58,25,slots,64).firstDifference,null);
 for(const i of p.reserve){
  assert.equal(engine.best.board[i],0);assert.equal(board[i],p.after[i]+1);
  for(const m of search.moves)assert.equal(m.board[i],board[i]);
 }
});
