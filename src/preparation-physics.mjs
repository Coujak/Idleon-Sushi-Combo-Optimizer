// Preparation assumes a fully settled Wind cascade before the next drag.
// Keep separate from the historical Combo scoring and replay rules.
import {mergeWithWind,effectiveWindChainLimit,MAX_SUSHI_WIND_CHAIN} from "./wind-physics.mjs";
export {effectiveWindChainLimit,MAX_SUSHI_WIND_CHAIN};
export function simulateMerge(board,src,dst,cap,chainLimit,maximumTier=64){
  return mergeWithWind(board,src,dst,cap,chainLimit,maximumTier,true);
}
export function simulateRelocation(board,src,dst,slots,maximumTier=64){
  if(!Number.isInteger(src)||!Number.isInteger(dst)||src===dst||
    src<0||dst<0||src>=board.length||dst>=board.length||
    board[src]<1||board[src]>maximumTier||board[dst]!==0||
    (slots&&(!(slots[src]>=0)||!(slots[dst]>=0))))return null;
  const next=board.slice(),tier=board[src];
  next[dst]=tier;next[src]=0;
  return {kind:"move",board:next,score:0,src,dst,tier,events:[]};
}
