// The names describe relative club-practice difficulty, not an Elo promise.
export const BOT_LEVELS = Object.freeze({
  babe: Object.freeze({skill:0,depth:2,time:150,randomChance:0.31}),
  lucette: Object.freeze({skill:1,depth:4,time:280,randomChance:0}),
  paul: Object.freeze({skill:4,depth:7,time:500,randomChance:0}),
  // Native engine target off book, not a measured human rating. Do not add a shallow depth cap.
  nahoy: Object.freeze({skill:20,elo:1760,time:3000,randomChance:0})
});

export const PROMOTION_PIECES = Object.freeze(['q','r','b','n']);
export const moveUci = move => move.from+move.to+(move.promotion||'');

export function legalMove(chess,uci){
  if(typeof uci!=='string'||!/^([a-h][1-8]){2}[qrbn]?$/.test(uci))return null;
  return chess.moves({verbose:true}).find(move=>moveUci(move)===uci)||null;
}

export function promotionRequest(chess,from,to){
  const moves=chess.moves({square:from,verbose:true}).filter(move=>move.to===to&&move.promotion);
  if(!moves.length)return null;
  return {from,to,fen:chess.fen(),color:chess.turn(),choices:PROMOTION_PIECES.filter(piece=>moves.some(move=>move.promotion===piece))};
}

export function promotionUci(chess,request,piece){
  if(!request||request.fen!==chess.fen()||!request.choices.includes(piece))throw new Error('Choose a promotion piece for the current position.');
  const uci=request.from+request.to+piece;
  if(!legalMove(chess,uci))throw new Error('That pawn promotion is no longer available.');
  return uci;
}

export function currentGameMatches(token,generation,game,current,position,chess){
  return token===generation&&game===current&&game?.status==='active'&&position===chess.fen();
}
