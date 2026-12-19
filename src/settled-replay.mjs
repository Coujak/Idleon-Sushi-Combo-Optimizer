import {simulateMerge,simulateRelocation} from "./preparation-physics.mjs?v=1.55.0";

// Retain the historical replay separately. Delayed Wind can interact with a subsequent drag.
export function checkSettledReplay(start,moves,cap,chain,slots,maxTier=64){
 let board=start,score=0,firstDifference=null;
 for(const [i,m] of moves.entries()){
  const next=m.kind==="move"?simulateRelocation(board,m.src,m.dst,slots,maxTier):
   simulateMerge(board,m.src,m.dst,cap,chain,maxTier);
  if(!next)return {firstDifference:firstDifference??i+1,blocked:i+1,score:null};
  if(next.score!==m.score||next.board.some((t,j)=>t!==m.board[j]))firstDifference??=i+1;
  board=next.board;score+=next.score;
 }
 return {firstDifference,blocked:null,score};
}
