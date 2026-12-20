import test from "node:test";
import assert from "node:assert/strict";
import {FOUND_CONFIGURATIONS,buildFoundConfiguration} from "../src/found-configurations.mjs";
import {searchCombos} from "../src/merge-search.mjs";
import {validateComboReplay} from "../src/optimizer-core.mjs";

const positions=Array.from({length:100},(_,i)=>i);
test("Found Configurations list contains separately selectable historical boards",()=>{
 const published=Array.from({length:18},(_,i)=>i+1);
 assert.deepEqual(FOUND_CONFIGURATIONS.map(x=>x.number),
  published);
 assert.equal(new Set(FOUND_CONFIGURATIONS.map(x=>x.id)).size,published.length);
});
test("Found Experiment 13 is one exact reproducible board and replay",()=>{
 const found=buildFoundConfiguration("experimental13",positions,64,58,25,true);
 assert.ok(found);
 assert.equal(found.foundExperiment,13);
 assert.equal(found.foundBenchmark,76532);
 assert.equal(found.supplyCount,24);
 assert.equal(found.engineCount,76);
 assert.equal(found.board.length,120);
 assert.equal(found.board.filter(tier=>tier>0).length,100);
 const greedy=searchCombos(found.board,58,25,4,99,"descending domino",64);
 const slots=Array.from({length:120},(_,i)=>i<100?0:-1);
 const replay=validateComboReplay(found.board,greedy.moves,58,25,slots,64);
 assert.equal(greedy.score,76532);
 assert.equal(replay.score,greedy.score);
 assert.equal(replay.merges,93);
 assert.equal(replay.repositions,0);
});
test("Found layouts are not reused at incompatible progression settings",()=>{
 assert.equal(buildFoundConfiguration("experimental13",positions,80,74,25,true),null);
 assert.equal(buildFoundConfiguration("experimental13",positions,64,57,25,true),null);
 assert.equal(buildFoundConfiguration("experimental13",positions,64,58,24,true),null);
 assert.equal(buildFoundConfiguration("experimental13",positions.slice(0,90),64,58,25,true),null);
 assert.equal(buildFoundConfiguration("experimental99",positions,64,58,25,true),null);
});

test("Menu entries reproduce their benchmark without additional optimization",()=>{
 const slots=Array(120).fill(-1).fill(0,0,100);
 for(const entry of FOUND_CONFIGURATIONS){
  const c=buildFoundConfiguration(entry.id,positions,64,58,25,true);
  const replay=validateComboReplay(c.board,c.recordedSearch.moves,58,25,slots,64);
  assert.equal(replay.score,entry.benchmark,entry.name);
  assert.equal(replay.board[0],64);
  if(entry.number>=14){
   assert.equal(replay.merges,[93,92,91,93,94][entry.number-14]);
   assert.equal(replay.repositions,entry.number===18?6:0);
  }
 }
});
test("Recorded routes handle offset boards and reject gaps",()=>{
 for(const entry of FOUND_CONFIGURATIONS.filter(x=>x.number>=14)){
  const shifted=positions.map(x=>x+20);
  const c=buildFoundConfiguration(entry.id,shifted,64,58,25,true);
  const replay=validateComboReplay(c.board,c.recordedSearch.moves,58,25,Array(120).fill(0).fill(-1,0,20),64);
  assert.equal(replay.score,entry.benchmark);
  shifted[0]=0;
  assert.equal(buildFoundConfiguration(entry.id,shifted,64,58,25,true),null);
 }
 assert.equal(buildFoundConfiguration("experimental19",positions,64,58,25,true),null);
});
