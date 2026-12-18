import test from "node:test";
import assert from "node:assert/strict";
import {simulateContinuousKnowledgeRotation as simulate} from "../src/knowledge-continuous-rotation.mjs";
const plan={mode:"focused",targetTier:2,requestedTier:1,guaranteedBonus:1,
 pattern:"uniform",startingBoard:Array(120).fill(0),slots:Array(120).fill(0),
 expAt:()=>10,levelGoal:{xp:85,required:100}};
test("Existing T2 stays on the board without giving new EXP",()=>{
 const board=plan.startingBoard.slice();board[0]=2;
 const p=simulate({...plan,startingBoard:board});
 assert.deepEqual(p.frames[0].board,board);
 assert.equal(p.completed,true);assert.equal(p.rounds,1);
 assert.equal(p.cooks,2);assert.equal(p.targetCreated,2);
 assert.equal(p.goalXp,105);assert.equal(p.frames.at(-1).kind,"cook");
});
test("A target merge can reach the level before any refill",()=>{
 const board=plan.startingBoard.slice();board[0]=board[1]=1;
 const p=simulate({...plan,startingBoard:board,levelGoal:{xp:90,required:100}});
 assert.equal(p.completed,true);assert.equal(p.rounds,0);
 assert.equal(p.cooks,0);assert.equal(p.frames.at(-1).kind,"merge");
});
test("Extra cooking tiers do not count as new T2",()=>{
 const p=simulate({...plan,levelGoal:{...plan.levelGoal,extraChance:50}});
 assert.equal(p.cooks,4);assert.equal(p.targetCreated,2);
 assert.equal(p.gains[3],20);assert.equal(p.frames.at(-1).events[0].tier,2);
});
