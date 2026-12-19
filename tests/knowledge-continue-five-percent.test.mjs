import test from "node:test";
import assert from "node:assert/strict";
import {knowledgeContinueWaveCount,knowledgeContinueButtonLabel}
 from "../src/knowledge-refill-scale.mjs";

test("Continue advances by five percent of total completed refills",()=>{
 for(const [completed,waves] of [
  [0,1],[6,1],[20,1],[100,5],[500,25],
  [510,26],[1000,50],[1050,53],[2000,100]
 ])assert.equal(knowledgeContinueWaveCount(completed),waves,
  "Completed refills: "+completed);
 assert.equal(knowledgeContinueButtonLabel(100),
  "Continue rotation +5 refills");
 assert.equal(knowledgeContinueButtonLabel(1000),
  "Continue rotation +50 refills");
 assert.equal(knowledgeContinueButtonLabel(6),
  "Continue rotation +1 refill");
});
