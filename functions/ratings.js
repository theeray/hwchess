import {Chess,DEFAULT_POSITION} from 'chess.js';

// These anchors calibrate this website's single rating pool. They are not
// estimates of the bots' US Chess, FIDE, or Chess.com playing strengths.
export const START_RATING=1000;
export const RATING_K=32;
export const PROVISIONAL_GAMES=10;
export const RATING_SYSTEM='headwaters-elo-v1';
export const BOT_RATINGS=Object.freeze({babe:600,lucette:900,paul:1200,nahoy:1760});
export const MAX_PRACTICE_PLIES=1200;
const ensure=(condition,message)=>{if(!condition)throw new Error(message);};
const count=value=>Number.isSafeInteger(value)&&value>=0?value:0;
export const currentRating=stats=>Number.isSafeInteger(stats?.clubRating)?stats.clubRating:START_RATING;
export const scoreForResult=result=>{ensure(['win','loss','draw'].includes(result),'Choose a completed game result.');return result==='win'?1:result==='loss'?0:0.5;};

export function eloChange(before,opponentBefore,score){
 ensure(Number.isSafeInteger(before)&&Number.isSafeInteger(opponentBefore),'Ratings must be finite integers.');
 ensure([0,0.5,1].includes(score),'A rating needs a win, draw, or loss.');
 const expected=1/(1+10**((opponentBefore-before)/400));
 const delta=Math.round(RATING_K*(score-expected))||0;
 return {before,after:before+delta,delta,expected,score,k:RATING_K};
}
function completionRating(stats,change,opponentBefore,opponentAfter){
 const games=count(stats?.ratedGames)+1;
 return {...change,opponentBefore,opponentAfter,games,provisional:games<PROVISIONAL_GAMES};
}
export function rateBotGame(stats,bot,result){
 ensure(Object.hasOwn(BOT_RATINGS,bot),'Unknown computer opponent.');
 const opponent=BOT_RATINGS[bot],change=eloChange(currentRating(stats),opponent,scoreForResult(result));
 return completionRating(stats,change,opponent,opponent);
}
export function rateMemberPair(whiteStats,blackStats,whiteScore){
 const whiteBefore=currentRating(whiteStats),blackBefore=currentRating(blackStats);
 const whiteChange=eloChange(whiteBefore,blackBefore,whiteScore);
 // Use opposite deltas to keep a member game exactly zero-sum after rounding.
 const blackChange={before:blackBefore,after:blackBefore-whiteChange.delta,delta:-whiteChange.delta||0,expected:1-whiteChange.expected,score:1-whiteScore,k:RATING_K};
 return {white:completionRating(whiteStats,whiteChange,blackBefore,blackChange.after),black:completionRating(blackStats,blackChange,whiteBefore,whiteChange.after)};
}
export function statsForCompletion(previous={},kind,result,rating){
 ensure(['member','practice'].includes(kind),'Unknown game category.');
 scoreForResult(result);
 const ending=result==='win'?'Wins':result==='loss'?'Losses':'Draws';
 // Legacy games remain in lifetime counters, but they never gain a rating
 // retrospectively. The first newly completed game starts ratedGames at one.
 const lifetime=suffix=>Number.isSafeInteger(previous[`total${suffix}`])?count(previous[`total${suffix}`]):count(previous[`member${suffix}`])+count(previous[`practice${suffix}`]);
 return {clubRating:rating.after,ratedGames:rating.games,ratingSystem:RATING_SYSTEM,
  totalGames:lifetime('Games')+1,totalWins:lifetime('Wins')+(result==='win'?1:0),totalLosses:lifetime('Losses')+(result==='loss'?1:0),totalDraws:lifetime('Draws')+(result==='draw'?1:0),
  [`${kind}Games`]:count(previous[`${kind}Games`])+1,[`${kind}${ending}`]:count(previous[`${kind}${ending}`])+1};
}

/** Validate a completed, standard-start browser practice game; derive its result. */
export function validatePracticeNotation({pgn,humanColor,resigned}){
 ensure(typeof pgn==='string'&&pgn.length<=60000,'Game notation must be at most 60000 characters.');
 ensure(['w','b'].includes(humanColor),'Choose a color.');
 ensure(typeof resigned==='boolean','Choose whether the game ended by resignation.');
 // chess.js removes a FEN tag if it happens to equal the standard start.
 // Reject submitted setup tags before parsing as well as checking the replay.
 ensure(!/\[\s*(?:setup|fen)\s+"/i.test(pgn),'Practice games must start from the standard initial position.');
 const parsed=new Chess();parsed.loadPgn(pgn);
 const headers=parsed.getHeaders(),keys=Object.keys(headers);
 ensure(!keys.some(key=>['setup','fen'].includes(key.toLowerCase())),'Practice games must start from the standard initial position.');
 const variant=keys.find(key=>key.toLowerCase()==='variant');
 ensure(!variant||['standard','chess'].includes(headers[variant].toLowerCase().trim()),'Only standard chess practice games can be saved.');
 const moves=parsed.history({verbose:true});
 ensure(moves.length>0,'Play at least one move before saving a practice result.');
 ensure(moves.length<=MAX_PRACTICE_PLIES,'The practice game exceeds the move limit.');
 ensure(!moves.length||moves[0].before===DEFAULT_POSITION,'Practice games must start from the standard initial position.');
 const chess=new Chess();
 for(const move of moves){
  ensure(!chess.isGameOver(),'This notation continues after the game already ended.');
  chess.move({from:move.from,to:move.to,...(move.promotion?{promotion:move.promotion}:{})});
 }
 const natural=chess.isGameOver();
 ensure(natural||resigned,'Finish or explicitly resign the practice game before saving it.');
 let result,reason;
 if(chess.isCheckmate()){result=chess.turn()===humanColor?'loss':'win';reason='checkmate';}
 else if(natural){result='draw';reason=chess.isStalemate()?'stalemate':chess.isThreefoldRepetition()?'threefold-repetition':chess.isInsufficientMaterial()?'insufficient-material':'fifty-move-rule';}
 else {result='loss';reason='resignation';}
 // Ignore any submitted PGN Result header and store the derived board result.
 const whiteScore=result==='draw'?0.5:(result==='win')===(humanColor==='w')?1:0;
 chess.setHeader('Result',whiteScore===1?'1-0':whiteScore===0?'0-1':'1/2-1/2');
 return {pgn:chess.pgn(),humanColor,result,reason,resigned:!natural&&resigned,plies:moves.length};
}
