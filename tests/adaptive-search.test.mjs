import {test} from "node:test";
import assert from "node:assert/strict";
import {createAdaptiveSearch,compatible} from "../src/adaptive-search.mjs";
import {validateComboReplay} from "../src/optimizer-core.mjs";
import {checkSettledReplay} from "../src/settled-replay.mjs";

function fixture(maxTier=64,count=100){
 return {maxTier,slots:Array(120).fill(-1).fill(0,0,count),cap:Math.max(0,maxTier-6),
  movementMittens:maxTier>=52,protectHighest:maxTier>=64,selectedBase:0,
  chain:25,mergeTime:1.5,relocationTime:.6,timeout:5.5};
}
function search(s,count,options){
 const engine=createAdaptiveSearch(s,options);
 let score=0;
 for(let i=0;i<count&&!engine.exhausted;i++){
  engine.step();
  assert.ok((engine.best?.search.score??0)>=score);
  score=engine.best?.search.score??0;
 }
 assert.equal(new Set(engine.checked).size,engine.checked.length);
 assert.ok(compatible(engine.best,s));
 return engine;
}

test("Adaptive search reaches 70k on a fresh T64 board in both simulations",()=>{
 const s=fixture(),engine=search(s,80);
 const {board,search:result}=engine.best;
 assert.ok(result.score>=70000);
 assert.equal(board[0],64);
 assert.equal(engine.checked.length,80);
 assert.equal(validateComboReplay(board,result.moves,58,25,s.slots,64).score,result.score);
 assert.deepEqual(checkSettledReplay(board,result.moves,58,25,s.slots,64),
  {firstDifference:null,blocked:null,score:result.score});
});
test("Compatible best survives a shorter continuation and fingerprints are skipped",()=>{
 const s=fixture(40,60),a=search(s,40);
 const b=search(s,1,{previous:a.best,seen:a.checked});
 assert.ok(b.best.search.score>=a.best.search.score);
 assert.ok(!a.checked.includes(b.checked[0]));
 assert.equal(compatible(a.best,{...s,slots:fixture(40,50).slots}),false);
 assert.equal(compatible(a.best,{...s,mergeTime:6}),false);
 const damaged=structuredClone(a.best);damaged.search.score++;
 assert.equal(compatible(damaged,s),false);
});
test("Noncontiguous boards preserve locked slots, floor, chain cap and Mittens restrictions",()=>{
 const s=fixture(25,40);s.slots[12]=-1;s.slots[99]=2;s.chain=6;s.selectedBase=7;
 const winner=search(s,20).best;
 assert.equal(winner.board[12],0);
 assert.ok(winner.board[99]>=7);
 assert.ok(winner.board.every(t=>t===0||t>=7&&t<25));
 assert.ok(winner.search.moves.every(m=>m.kind==="merge"&&m.events.length<=7));
});
test("No Wind, very small search spaces and invalid time budgets terminate",()=>{
 const s={...fixture(2,2),chain:0};
 const engine=search(s,20);
 assert.equal(engine.exhausted,true);
 assert.equal(engine.checked.length,1);
 assert.equal(engine.best.search.score,2);
 assert.throws(()=>createAdaptiveSearch({...s,mergeTime:5.5}));
 assert.throws(()=>createAdaptiveSearch(fixture(64,2)));
});
test("Manual limit below T64 keeps the protected T64 in place",()=>{
 const s={...fixture(45,65),protectHighest:true};
 const result=search(s,12).best;
 assert.equal(result.board[0],64);
 assert.equal(result.search.board[0],64);
 assert.ok(result.board.slice(1).every(t=>t<45));
});
