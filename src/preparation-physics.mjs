// Preparation assumes a fully settled Wind cascade before the next drag.
// Keep separate from the historical Combo scoring and replay rules.
export const MAX_SUSHI_WIND_CHAIN=25;
export function effectiveWindChainLimit(requested){
  // The game never upgrades more than 25 additional sushi from one merge.
  // Even callers bypassing the UI cannot simulate a longer cascade.
  const n=Number(requested);
  return Number.isFinite(n)?Math.max(0,Math.min(MAX_SUSHI_WIND_CHAIN,Math.floor(n))):0;
}
export function simulateMerge(board,src,dst,cap,chainLimit,maximumTier=64){
  if(!Number.isInteger(src)||!Number.isInteger(dst)||src<0||dst<0||
    src>=board.length||dst>=board.length||src===dst||
    board[src]<1||board[src]!==board[dst]||
    (board[src]>=maximumTier&&!(maximumTier===64&&board[src]===64)))return null;
  const next=board.slice(),before=next[dst];
  // At the game's fixed T64 cap, two T64 Sushi become one T64.
  // This is a legal merge, not a deletion or an upgrade to T65.
  const capped=maximumTier===64&&before===64;
  next[src]=0;next[dst]=capped?64:before+1;
  let score=next[dst];
  const events=[{at:dst,tier:next[dst],kind:"merge"}];
  const windLimit=effectiveWindChainLimit(chainLimit);
  if(!capped&&before<=cap&&windLimit>0){
    let previous=before;
    for(let q=dst+1;q<next.length&&events.length-1<windLimit;q++){
      const tier=next[q];
      // First target must be lower than the merged sushi; subsequent ones
      // must be strictly lower. The source was cleared before scanning east.
      if(tier<1||tier>=maximumTier||(q===dst+1?tier>before:tier>=previous))break;
      next[q]=tier+1;
      score+=next[q];
      events.push({at:q,tier:next[q],kind:"wind"});
      previous=tier;
    }
  }
  return {kind:"merge",board:next,score,events,src,dst};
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
