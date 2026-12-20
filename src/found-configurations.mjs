// Previously discovered, fixed experiment boards. Never treat these as
// configurations independently discovered by the split optimizers.
import {HISTORICAL_COMBO_STRATEGIES} from "./adaptive-combo-strategies.mjs";

import {buildTuned100Candidates} from "./tuned-preparation.mjs";
import {searchLookaheadCombos} from "./lookahead-search.mjs";
import {searchCombos} from "./merge-search.mjs";
import {records,recordedCandidate} from "./recorded-experiments.mjs";
import {replays} from "./experiment-replays.mjs?v=1.57.2";

const first=Object.freeze({id:"experimental1",number:1,name:"Experiment 1 · Wind Foundations",benchmark:51608});
export const FOUND_CONFIGURATIONS=Object.freeze([first,...HISTORICAL_COMBO_STRATEGIES.map(entry=>
 Object.freeze({id:"experimental"+entry.number,number:entry.number,
  name:"Experiment "+entry.number+" · "+entry.family,
  benchmark:entry.benchmark})
),...records.filter(entry=>replays[entry.number])]);

export function buildFoundConfiguration(id,positions,maxTier,cap,chainLimit,protectHighest){
 const entry=FOUND_CONFIGURATIONS.find(item=>item.id===id);
 if(!entry)return null;
 const number=entry.number;
 const experiment=HISTORICAL_COMBO_STRATEGIES.find(entry=>entry.number===number);
 if(maxTier!==64||cap!==58||chainLimit!==25||
  !protectHighest)return null;
 if(number===1){
  const [board]=buildTuned100Candidates(positions,maxTier,cap,chainLimit,protectHighest);
  if(!board)return null;
  const recordedSearch=searchCombos(board.board,cap,chainLimit,4,99,"descending domino",maxTier);
  if(recordedSearch.score!==first.benchmark)return null;
  return {...board,name:first.name,foundExperiment:1,foundBenchmark:first.benchmark,recordedSearch};
 }
 if(!experiment)return recordedCandidate(records.find(x=>x.id===id),replays[number],positions);
 const prepared=experiment.build(positions,maxTier,cap,chainLimit,protectHighest);
 if(!prepared?.length)return null;
 const candidate=prepared[0];
 const greedy=searchCombos(candidate.board,cap,chainLimit,4,99,"descending domino",maxTier);
 const recordedSearch=number===12?searchLookaheadCombos(candidate.board,cap,chainLimit,greedy):greedy;
 if(recordedSearch.score!==entry.benchmark)throw Error("Recorded score mismatch for Experiment "+number);
 return {...candidate,recordedSearch,
  name:"Found · Experiment "+experiment.number+" · "+experiment.family,
  foundExperiment:experiment.number,
  foundBenchmark:experiment.benchmark,
  shape:"found historical configuration",
  base:experiment.base,
  strategySections:{protectedPosition:positions[0],
   enginePositions:positions.slice(experiment.boundary)},
  supplyCount:experiment.boundary,engineCount:positions.length-experiment.boundary,
  splitPercent:experiment.boundary};
}
