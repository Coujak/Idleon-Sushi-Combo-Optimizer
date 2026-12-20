import {simulateMerge,simulateRelocation,validateComboReplay} from "./optimizer-core.mjs";

export const records=Object.freeze([
 {number:14,benchmark:76850},{number:15,benchmark:76950},{number:16,benchmark:77407},
 {number:17,benchmark:77801},{number:18,benchmark:78052}
].map(entry=>Object.freeze({...entry,id:"experimental"+entry.number,
 name:"Experiment "+entry.number+" · Recorded sequence"})));

export function recordedCandidate(entry,data,positions){
 if(!entry||!data||positions.length!==100||positions.some((p,i)=>
  !Number.isInteger(p)||p<0||p>=120||p!==positions[0]+i))return null;
 if(data.score!==entry.benchmark||data.board?.length!==100||data.board[0]!==64||
    data.board.some(t=>!Number.isInteger(t)||t<1||t>64)||
    !Array.isArray(data.actions)||!data.actions.length||data.actions.length>1000)return null;
 const supply=Number(data.split?.split("/")[0]);
 if(!Number.isInteger(supply)||supply<2||supply>=100||data.split!==supply+"/"+(100-supply))return null;
 const slots=Array(120).fill(-1),board=Array(120).fill(0),moves=[];
 positions.forEach((p,i)=>{slots[p]=0;board[p]=data.board[i];});
 let current=board;
 for(const {kind,src,dst} of data.actions){
  if(!["merge","move","relocate","relocation"].includes(kind)||
    ![src,dst].every(i=>Number.isInteger(i)&&i>0&&i<100))return null;
  const step=kind==="merge"?simulateMerge(current,positions[src],positions[dst],58,25,64):
    simulateRelocation(current,positions[src],positions[dst],slots,64);
  if(!step||step.board[positions[0]]!==64)return null;
  moves.push(step);current=step.board;
 }
 const {score}=validateComboReplay(board,moves,58,25,slots,64);
 if(score!==entry.benchmark)return null;
 return {name:entry.name,foundExperiment:entry.number,foundBenchmark:score,board,
  base:Math.min(...data.board),shape:data.split+" recorded board",
  supplyCount:supply,engineCount:100-supply,splitPercent:supply,
  strategySections:{protectedPosition:positions[0],enginePositions:positions.slice(supply)},
  recordedSearch:{score,moves,board:current,remaining:current.filter(Boolean).length,
   strategy:"Recorded sequence",strategiesTested:1}};
}
