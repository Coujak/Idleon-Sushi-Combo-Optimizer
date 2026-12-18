import test from "node:test";
import assert from "node:assert/strict";
import {buildPhaseGuide,goalEstimate} from "../src/knowledge-phase-guide.mjs";
import {simulateContinuousKnowledgeRotation} from "../src/knowledge-continuous-rotation.mjs";
const slots=Array.from({length:120},(_,i)=>i<10?0:-1);
const run=(board,required)=>simulateContinuousKnowledgeRotation({startingBoard:board,slots,
 mode:"focused",targetTier:2,requestedTier:1,guaranteedBonus:1,expAt:()=>10,
 pattern:"uniform",levelGoal:{xp:0,required,extraChance:10}});
test("Fill labels show requested tiers on empty cells and exclude existing copies",()=>{
 const board=Array(120).fill(0);board[1]=2;
 const r=run(board,60);
 const {phases,counts}=buildPhaseGuide({steps:r.frames,targetTier:2,completed:r.completed});
 assert.deepEqual(phases[0].board,board);
 const fill=phases.find(x=>x.kind==="fill");
 assert.equal(counts[2],6);assert.equal(counts[3],1);
 assert.equal(fill.actions.length,7);
 for(const a of fill.actions){assert.equal(fill.board[a.at],0);assert.equal(a.request,1);}
 assert.deepEqual(phases.at(-1).board,r.finalBoard);
});
test("A merge can finish the goal on the imported board",()=>{
 const board=Array(120).fill(0);board[0]=board[1]=1;
 const r=run(board,10);
 const {phases}=buildPhaseGuide({steps:r.frames,targetTier:2,completed:r.completed});
 assert.deepEqual(phases.map(q=>q.kind),["imported","prepare","end"]);
 const a=phases[1].actions[0];
 assert.equal(board[a.src],1);assert.equal(board[a.dst],1);
});
test("Estimate distinguishes an unseen target from an observed yield",()=>{
 const p={perTier:[{tier:58,xpReq:500,xp:100}],layout:{slots},proposedFires:Array(15).fill(3),
  creationXp:{pink:10},targetTier:58,targetCreated:0,roundsCompleted:6};
 assert.equal(goalEstimate(p).needed,40);
 assert.equal(goalEstimate(p).fills,null);
 assert.equal(goalEstimate({...p,targetCreated:3}).fills,80);
});
