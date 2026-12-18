import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateKnowledgeCreationExp as calculate} from '../src/knowledge-creation-exp.mjs';
const input={
 upgradeRows:[{id:37,rawBonus:100},{id:38,rawBonus:100}],
 knowledgeRows:[{category:1,discovered:true,bonus:200},
  {category:9,discovered:true,bonus:50}],
 lithiumUnlocked:true,sparks:1024
};
test('Active EXP accumulates once per result on pink columns',()=>{
 const xp=calculate(input);
 for(const [count,start,end] of [[80,10000,23596.815248482522],
                                 [15,80000,82549.4028590904]]){
  let total=start;
  for(let i=0;i<count;i++)total+=xp.expAt([3],15);
  assert.equal(total,end);
 }
 assert.equal(xp.expAt([3,0],16),xp.regular);
});
test('Pink base, Spark floor, locked upgrades and override',()=>{
 for(const sparks of [0,0.5,1])assert.equal(calculate({sparks,lithiumUnlocked:true}).pink,2);
 assert.equal(calculate({...input,searedUnlocked:false}).pink,0);
 assert.equal(calculate({...input,lithiumUnlocked:false}).pink,calculate(input).regular);
 assert.equal(calculate({lithiumUnlocked:true,options:{lithiumMultiplier:3}}).pink,3);
});

import {passivePlateBases,projectPassiveKnowledge} from '../src/knowledge-passive-layout.mjs';
test('Cold affects lower tiers only and Milktoast affects the occupant',()=>{
 const slots=Array(120).fill(-1), board=Array(120).fill(0);
 slots[0]=2; slots[1]=3; board[0]=3; board[1]=2;
 const fires=Array(15).fill(0); fires[0]=3;
 const opts={...passivePlateBases([{category:8,discovered:true,bonus:100}]),
  lithiumUnlocked:true,lithiumMultiplier:3,globalMultiplier:5};
 const {expPerDay}=projectPassiveKnowledge(board,slots,fires,opts);
 assert.deepEqual(expPerDay.slice(1,4),[6,16,0]);
});
