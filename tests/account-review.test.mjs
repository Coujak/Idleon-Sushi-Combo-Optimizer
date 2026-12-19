import test from "node:test";
import assert from "node:assert/strict";
import {parseSushiCurrencyExternal} from "../src/sushi-currency-external.mjs";
import {progressionComparableMetric as metric} from "../src/progression-impact.mjs";
import {getProgressionAdvice} from "../src/progression-advisor.mjs";
import {buildProgressionPurchasePlan} from "../src/progression-roadmap.mjs";
import {getUpgradeRows,getKnowledgeRows} from "../src/lab-model.mjs";
import {calculateKnowledgeCreationExp} from "../src/knowledge-creation-exp.mjs";
import {plannedLoadout,reviewAccount} from "../src/account-review.mjs";
import {sessionFuel} from "../src/knowledge-fuel-safety.mjs";
import {checkSettledReplay} from "../src/settled-replay.mjs";
import {simulateMerge} from "../src/optimizer-core.mjs";
function account(){
 const sushi=[Array(120).fill(1),Array(120).fill(0),Array(46).fill(0),
  Array(15).fill(1),[100,0,0,1e35],Array(64).fill(1),Array(64).fill(0),Array(64).fill(30)];
 const research=[Array(200).fill(0),Array(200).fill(-1)];
 sushi[2][18]=1;sushi[2][21]=16;research[0][188]=2;
 const spelunk=[];spelunk[52]=[21];
 return {sushi,spelunk,research,tiles:sushi[0],slots:sushi[1],fires:sushi[3]};
}
function external(level,guppy){
 const ArcadeUpg=[],Research=[],OptLacc=[];
 ArcadeUpg[67]=level;Research[20]=[];Research[20][17]=45;OptLacc[311]="答";
 const l=["27,0,0,0,0"];
 if(guppy!=null)l.push("178,0,0,0,"+guppy);
 return parseSushiCurrencyExternal({data:{ArcadeUpg:JSON.stringify(ArcadeUpg),Research,OptLacc},companion:{l}});
}
test("Normal, Super, Omega and both Guppy ranks use Arcade shop factors",()=>{
 for(const [level,pet,factor] of [[100,1,1],[101,1,2],[102,null,6],[102,0,7],[102,1,8]]){
  const x=external(level,pet);
  assert.equal(x.details.arcadeFactor,factor);
  assert.equal(x.arcadeSushi,25*level/(level+100)*factor*2);
 }
});
test("Ore Munch, Arcade and Event Shop 66 apply independently",()=>{
 const s=account(),base=metric(s,"bucks").value,cap=metric(s,"capacity").value;
 const x=external(102,0);
 s.sushiCurrencyExternal={oreMunchSushi:x.oreMunchSushi,arcadeSushi:x.arcadeSushi,eventShop66:x.eventShop66};
 assert.ok(Math.abs(metric(s,"bucks").value/base-3.25*(1+x.arcadeSushi/100))<1e-10);
 assert.equal(metric(s,"capacity").value,10*cap);
 assert.equal(parseSushiCurrencyExternal({OptLacc:[]}).eventShop66,null);
});
test("Progression uses the same multiplicative Knowledge model as leveling",()=>{
 const s=account();s.sushi[2][37]=50;s.sushi[2][38]=60;
 const xp=calculateKnowledgeCreationExp({upgradeRows:getUpgradeRows(s),knowledgeRows:getKnowledgeRows(s)});
 assert.equal(metric(s,"knowledge").value,xp.regular);
 assert.ok(xp.knowledgeMultiplier>1);
});
test("No paid Shaker recommendation beyond 60 percent",()=>{
 const s=account();
 assert.equal(metric(s,"perfecto").value,60);
 assert.ok(reviewAccount(s).free.withoutDoubler>60);
 assert.equal(getProgressionAdvice(s,"perfecto").best,null);
 assert.equal(buildProgressionPurchasePlan(s,"perfecto",4).steps.length,0);
});
test("Plan respects available Doublers, preserves per-use effects and leaves import untouched",()=>{
 const s=account();s.sushi[2][40]=200;s.sushi[2][35]=60;s.spelunk[52].push(35);
 const before=JSON.stringify(s),p=plannedLoadout(s,{bucks:1});
 assert.deepEqual(p.remove.map(u=>u.id),[21]);
 assert.deepEqual(p.add.map(u=>u.id),[40]);
 assert.deepEqual(p.keep.map(u=>u.id),[35]);
 assert.equal(p.picked.length,2);
 assert.equal(JSON.stringify(s),before);
});
test("Fuel carries over between refills and regenerates during merges",()=>{
 const cook={kind:"cook",cookFuel:9},options={startingFuel:10,capacity:10,generationPerHour:3600,secondsPerCook:1,secondsPerMerge:2};
 const p=sessionFuel([cook,{kind:"merge",src:1,dst:0},{kind:"refill"},cook],options);
 assert.equal(p.wait,5);assert.equal(p.remaining,1);assert.equal(p.first,3);
 assert.equal(sessionFuel([{kind:"cook",cookFuel:11}],options).possible,false);
});
test("Settled Wind identifies both skipped tiers and reverse drags without modifying saved scores",()=>{
 for(const [board,src,dst,score] of [[[8,8,7,4],0,1,17],[[8,7,4,8],3,0,9]]){
  const move=simulateMerge(board,src,dst,58,25);
  const result=checkSettledReplay(board,[move],58,25,[0,0,0,0]);
  assert.equal(result.firstDifference,1);assert.equal(result.score,22);
  assert.equal(move.score,score);
 }
});
