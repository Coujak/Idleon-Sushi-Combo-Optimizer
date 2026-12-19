import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const ui=readFileSync(new URL("../src/knowledge-leveling-ui.mjs",import.meta.url),"utf8");
const css=readFileSync(new URL("../styles.css",import.meta.url),"utf8");
const section=html.split('<section id="knowledgePlanner"')[1]
 .split('<div id="lab-upgrades"')[0];



test("Knowledge styling is isolated within its planner and remains responsive",()=>{
 assert.match(css,/#knowledgePlanner \.lab-kp-primary-stats/);
 assert.match(css,/#knowledgePlanner \.lab-kp-replay-shell/);
 assert.match(css,/#knowledgePlanner \.lab-kp-progress-table tr\.is-target/);
 assert.match(css,/#knowledgePlanner \.lab-kp-board-legend/);
 assert.match(css,/@media\(max-width:490px\)/);
 assert.match(section,/lab-kp-estimate-tag">Estimated/);
});

test("Passive Sushi checkbox aligns with strategy select and stays at right",()=>{
 const rule=css.split("/* Align Preserve passive Sushi with the selector's lower control row.")[1];
 assert.ok(rule,"Right-hand alignment rule is present");
 assert.match(rule,/grid-column:3/);
 assert.match(rule,/justify-self:end/);
 assert.match(rule,/align-self:end/);
 assert.match(rule,/@media\(max-width:960px\)/);
 assert.match(rule,/grid-column:2/);
 assert.match(rule,/@media\(max-width:490px\)/);
 assert.match(section,/id="knowledgePlanProtectPassive"/);
});


test("Knowledge EXP bars stay inside aligned table cells",()=>{
 assert.match(ui,/const nameContent=elem\("div","lab-kp-tier-content"\)/);
 assert.match(ui,/name\.append\(nameContent\)/);
 assert.match(ui,/const activeContent=elem\("div","lab-kp-active-content"\)/);
 assert.match(ui,/const activeHeading=elem\("div","lab-kp-active-heading"\)/);
 assert.match(ui,/expBadges\.append\(gained,levelStatus\)/);
 assert.match(ui,/activeHeading\.append\(expBadges,created\)/);
 assert.match(ui,/activeContent\.append\(progressWrap\)/);
 assert.match(ui,/active\.append\(activeContent\)/);
 assert.match(css,/#knowledgePlanner \.lab-kp-tier\{display:table-cell\}/);
 assert.doesNotMatch(css,/#knowledgePlanner \.lab-kp-tier\{display:flex/);
 assert.match(css,/#knowledgePlanner \.lab-kp-progress-table td\{\s*display:table-cell/);
 assert.match(css,/#knowledgePlanner \.lab-kp-active-heading\{/);
 assert.match(css,/#knowledgePlanner \.lab-kp-progress-table\{\s*width:100%;\s*min-width:880px;\s*table-layout:fixed/);
});



test("Knowledge EXP has one bar that stays full with compact +X Lv. badge",()=>{
 assert.match(ui,/projectKnowledgeLevelProgress\(display\.level,display\.xp,exp\)/);
 assert.match(ui,/projection\.projectedLevel/);
 assert.match(ui,/projection\.levelUps/);
 assert.match(ui,/const additional=leveled\?100-display\.initialPct:/);
 assert.match(ui,/display\.levelStatus\.textContent="\+"\+projection\.levelUps\+" Lv\."/);
 assert.doesNotMatch(ui,/elem\("div","lab-kp-tier-exp-projected-bar"\)/);
 assert.doesNotMatch(ui,/display\.overflowWrap\.classList/);
 assert.match(css,/#knowledgePlanner \.lab-kp-tier-level-status/);
});

test("Knowledge +X Lv. badge sits inline with the green EXP bubble, not below it",()=>{
 assert.match(ui,/const levelStatus=elem\("small","lab-kp-tier-level-status hidden"\)/);
 assert.match(ui,/const expBadges=elem\("span","lab-kp-exp-badges"\)/);
 assert.match(ui,/expBadges\.append\(gained,levelStatus\)/);
 assert.match(ui,/activeHeading\.append\(expBadges,created\)/);
 assert.match(ui,/progressWrap\.append\(label,expBar\)/);
 assert.doesNotMatch(ui,/progressWrap\.append\(levelStatus,/);
 assert.match(css,/#knowledgePlanner \.lab-kp-exp-badges\{[\s\S]*?flex-wrap:nowrap/);
 assert.match(css,/#knowledgePlanner \.lab-kp-tier-level-status\{[\s\S]*?white-space:nowrap/);
});
