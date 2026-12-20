import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import {fireplaceOverviewAdvice,sparkFireplaceBonus,formatSparkBonusPoints} from "../src/fireplace-advice.mjs";
import {sushiUpgradeIconPath} from "../src/sushi-reference.mjs";

function saveWith({sparks=100,fires=Array(15).fill(0),potassium=1}={}){
 const upgrades=Array(45).fill(0);upgrades[25]=potassium;
 upgrades[24]=1;upgrades[26]=1;upgrades[27]=1;
 const tiles=Array(120).fill(-1);
 tiles[0]=50;tiles[1]=40;tiles[15]=40;
 return {eventShop66:false,sushi:[[],[],upgrades,[],[0,0,sparks],Array(64).fill(0),[],Array(64).fill(0)],tiles,fires};
}
test("A fixed number of Sparks gives diminishing bonus and doubling adds a fixed increment",()=>{
 const perDouble=sparkFireplaceBonus(2_000)-sparkFireplaceBonus(1_000);
 assert.ok(Math.abs(perDouble-(.2+Math.log(2)/2.30259))<1e-10);
 assert.ok(Math.abs(perDouble-
  (sparkFireplaceBonus(2_000_000)-sparkFireplaceBonus(1_000_000)))<1e-10);
 assert.ok(sparkFireplaceBonus(100+86400)-sparkFireplaceBonus(100)>
  sparkFireplaceBonus(1_000_000+86400)-sparkFireplaceBonus(1_000_000));
 assert.equal(sparkFireplaceBonus(undefined),null);
});
test("Overview explains Potassium when it is not unlocked",()=>{
 const item=fireplaceOverviewAdvice(saveWith({potassium:0,sparks:100,fires:[0,1,2]}));
 assert.match(item.summary,/not unlocked/i);
 assert.equal(item.scenarios,undefined);
});
test("Charcoal swaps minimize Fuel loss without changing the imported board",()=>{
 const save=saveWith(),before=structuredClone(save);
 const a=fireplaceOverviewAdvice(save);
 assert.deepEqual(a.scenarios.map(r=>r.count),[1,5,10,15]);
 assert.deepEqual(a.scenarios[0].columns,[3]);
 assert.equal(a.scenarios[0].change,0);
 assert.ok(a.scenarios.at(-1).change<0);
 assert.ok(a.scenarios.at(-1).fuel.seconds>a.current.seconds);
 assert.deepEqual(save,before);
 assert.match(a.idle,/Once Fuel is full/);
 save.sushi[4][0]=1e20;
 assert.match(fireplaceOverviewAdvice(save).idle,/Fuel is full/);
});
test("Keep other colors intact and restore the strongest Purple column first",()=>{
 const a=fireplaceOverviewAdvice(saveWith({fires:[4,4,0,...Array(12).fill(3)]}));
 const [one,current,five]=a.scenarios;
 assert.deepEqual(one.columns,[1]);
 assert.ok(one.change>0);
 assert.equal(current.count,2);
 assert.equal(current.change,0);
 assert.ok(five.blocked);
 assert.equal(five.fuel,undefined);
 assert.deepEqual(five.columns,[]);
});
test("Incomplete boards and missing Spark data do not produce invented estimates",()=>{
 const save=saveWith();
 save.tiles=[];
 assert.equal(fireplaceOverviewAdvice(save).current,null);
 save.fires=[];
 assert.equal(fireplaceOverviewAdvice(save).scenarios,undefined);
 save.sushi[4][2]=undefined;
 assert.match(fireplaceOverviewAdvice(save).summary,/data unavailable/);
 assert.equal(fireplaceOverviewAdvice(null),null);
});
test("Overview puts the Fireplace card at the bottom of the whole Account Dashboard",()=>{
 const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../src/lab-ui.mjs",import.meta.url),"utf8");
 const css=readFileSync(new URL("../styles.css",import.meta.url),"utf8");
 for(const id of ["overviewFireplaceAdvice","overviewFireplaceAdviceHeading",
  "overviewFireplaceAdviceSummary"]){
  assert.equal(html.split('id="'+id+'"').length-1,1);
  assert.match(ui,new RegExp(id));
 }
 assert.equal(html.includes('id="overviewFireplaceAdviceDetail"'),false);
 const perfectos=html.indexOf('id="labMissingPerfectos"');
 const tiers=html.indexOf('id="labMissingTiers"');
 const card=html.indexOf('id="overviewFireplaceAdvice"');
 const board=html.indexOf('id="boardStatus"');
 assert.ok(perfectos>=0&&perfectos<tiers&&tiers<card&&card<board);
 // The card is outside and after the two-column missing-sushi grid.
 assert.match(html,/<section class="lab-dashboard-section" aria-labelledby="labMissingTiersTitle">[^\n]*<\/section>\s*<\/div>\s*<div id="overviewFireplaceAdvice"/);
 assert.equal(html.includes('class="lab-dashboard-column"'),false);
 assert.match(css,/#lab-overview \.overview-fireplace-advice\{/);
 assert.match(ui,/fireplaceOverviewAdvice\(data\)/);
});


test("Projected gains use total Purple count and credited Research time capped at 100%",()=>{
 const save=saveWith({sparks:100000,fires:Array(15).fill(4)});
 for(const rate of [0,50,100,150]){
  const a=fireplaceOverviewAdvice(save,rate);
  assert.match(a.idle,/already generate/);
  for(const row of a.scenarios){
   const expected=[1,7,30].map(d=>sparkFireplaceBonus(100000+86400*d*row.count*Math.min(1,rate/100))-sparkFireplaceBonus(100000));
   assert.deepEqual(row.gains,expected);
  }
 }
 assert.equal(sparkFireplaceBonus(.1),0);
 assert.equal(formatSparkBonusPoints(0),"0");
});
test("Potassium image uses the actual installed upgrade icon",()=>{
 const path=sushiUpgradeIconPath(25);
 assert.equal(path,
  "assets/upgrades/Potassium%20Firelighter%20(Upgrade%2042).png");
 assert.ok(existsSync(new URL("../assets/upgrades/Potassium Firelighter (Upgrade 42).png",import.meta.url)));
 const ui=readFileSync(new URL("../src/lab-ui.mjs",import.meta.url),"utf8");
 const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
 assert.match(html,/id="overviewFireplaceAdviceIcon"/);
 assert.match(html,/id="overviewFireplaceAdviceGains"/);
 assert.match(html,/id="overviewFireplaceAdviceNote"/);
 assert.match(ui,/sushiUpgradeIconPath\(25\)/);
 assert.match(ui,/fireAdvice\.scenarios/);
});
