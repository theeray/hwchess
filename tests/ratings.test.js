import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess,DEFAULT_POSITION} from 'chess.js';
import {START_RATING,RATING_K,PROVISIONAL_GAMES,BOT_RATINGS,MAX_PRACTICE_PLIES,currentRating,eloChange,rateMemberPair,rateBotGame,statsForCompletion,validatePracticeNotation} from '../functions/ratings.js';

const mate='1. f3 e5 2. g4 Qh4#';
const draw='1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8';
const practice=(pgn=mate,humanColor='w',resigned=false)=>validatePracticeNotation({pgn,humanColor,resigned});

test('website Elo starts at 1000 with K32 and scores wins, losses, draws and upsets',()=>{
 assert.equal(START_RATING,1000);assert.equal(RATING_K,32);assert.equal(currentRating({}),1000);
 assert.equal(eloChange(1000,1000,1).after,1016);assert.equal(eloChange(1000,1000,0).after,984);assert.equal(eloChange(1000,1000,0.5).after,1000);
 const upset=eloChange(1000,1200,1);assert.equal(upset.delta,24);assert.ok(upset.expected>0&&upset.expected<0.5);
 for(const args of [[NaN,1000,1],[1000,Infinity,1],['1000',1000,1],[1000,1000,0.25]])assert.throws(()=>eloChange(...args));
});

test('member ratings use the same pre-game snapshot and exactly opposite rounded changes',()=>{
 for(const whiteRating of [400,1000,1500])for(const blackRating of [600,1000,1800])for(const score of [0,0.5,1]){
  const pair=rateMemberPair({clubRating:whiteRating,ratedGames:3},{clubRating:blackRating,ratedGames:12},score);
  assert.equal(pair.white.before,whiteRating);assert.equal(pair.black.before,blackRating);
  assert.equal(pair.white.delta+pair.black.delta,0);assert.equal(pair.white.after+pair.black.after,whiteRating+blackRating);
  assert.equal(pair.white.opponentBefore,blackRating);assert.equal(pair.black.opponentBefore,whiteRating);
  assert.equal(pair.white.opponentAfter,pair.black.after);assert.equal(pair.black.opponentAfter,pair.white.after);
  assert.equal(pair.white.games,4);assert.equal(pair.black.games,13);assert.equal(pair.white.provisional,true);assert.equal(pair.black.provisional,false);
 }
});

test('all four bots count in the same pool against fixed website-only reference ratings',()=>{
 assert.deepEqual(Object.keys(BOT_RATINGS),['babe','lucette','paul','nahoy']);assert.ok(Object.isFrozen(BOT_RATINGS));
 assert.ok(BOT_RATINGS.babe<BOT_RATINGS.lucette&&BOT_RATINGS.lucette<BOT_RATINGS.paul&&BOT_RATINGS.paul<BOT_RATINGS.nahoy);
 assert.equal(BOT_RATINGS.nahoy,1760);
 for(const bot of Object.keys(BOT_RATINGS)){
  const change=rateBotGame({clubRating:1100,ratedGames:PROVISIONAL_GAMES-1},bot,'win');
  assert.equal(change.before,1100);assert.equal(change.opponentBefore,BOT_RATINGS[bot]);assert.equal(change.opponentAfter,BOT_RATINGS[bot]);
  assert.equal(change.after,eloChange(1100,BOT_RATINGS[bot],1).after);assert.equal(change.games,PROVISIONAL_GAMES);assert.equal(change.provisional,false);
 }
 assert.throws(()=>rateBotGame({},'__proto__','win'));assert.throws(()=>rateBotGame({},'paul','abandoned'));
});

test('legacy lifetime totals carry forward without retroactively rating their games',()=>{
 const old={memberGames:2,memberWins:1,memberLosses:1,memberDraws:0,practiceGames:3,practiceWins:1,practiceLosses:0,practiceDraws:2};
 const rating=rateBotGame(old,'babe','win'),update=statsForCompletion(old,'practice','win',rating),next={...old,...update};
 assert.equal(next.totalGames,6);assert.equal(next.totalWins,3);assert.equal(next.totalLosses,1);assert.equal(next.totalDraws,2);
 assert.equal(next.memberGames,2);assert.equal(next.practiceGames,4);assert.equal(next.practiceWins,2);
 assert.equal(next.ratedGames,1);assert.equal(rating.before,1000);
 const second=statsForCompletion(next,'member','draw',rateMemberPair(next,{},0.5).white);
 assert.equal(second.totalGames,7);assert.equal(second.totalDraws,3);assert.equal(second.ratedGames,2);
});

test('practice results come from the terminal board, for either color, ignoring declared result or late resignation',()=>{
 const white=practice('[Result "1-0"]\n\n'+mate+' 1-0','w');assert.equal(white.result,'loss');assert.equal(white.reason,'checkmate');
 const black=practice(mate,'b',true);assert.equal(black.result,'win');assert.equal(black.reason,'checkmate');assert.equal(black.resigned,false);
 const saved=new Chess();saved.loadPgn(white.pgn);assert.equal(saved.getHeaders().Result,'0-1');assert.equal(saved.isCheckmate(),true);
 assert.equal(white.plies,4);assert.equal(saved.history({verbose:true})[0].before,DEFAULT_POSITION);
});

test('explicit resignation counts as a loss after play; active, abandoned and zero-move games do not count',()=>{
 const resignation=practice('1. e4','w',true);assert.equal(resignation.result,'loss');assert.equal(resignation.reason,'resignation');assert.equal(resignation.resigned,true);
 assert.throws(()=>practice('1. e4','w',false),/Finish or explicitly resign/);
 assert.throws(()=>practice('','w',true),/at least one move/);assert.throws(()=>practice('','w',false),/at least one move/);
 assert.throws(()=>practice(mate,'wrong',false));assert.throws(()=>practice(mate,'w','true'));
});

test('standard-position repetition is a half-point draw and later moves after that ending are rejected',()=>{
 const result=practice(draw,'w',false);assert.equal(result.result,'draw');assert.equal(result.reason,'threefold-repetition');
 assert.equal(rateBotGame({},'paul',result.result).score,0.5);
 assert.throws(()=>practice(draw+' 5. e4','w',true),/continues after the game already ended/);
});

test('custom starts, setup tags and variants cannot manufacture short rated bot wins',()=>{
 const custom='[SetUp "1"]\n[FEN "7k/P7/7K/8/8/8/8/8 w - - 0 1"]\n\n1. a8=Q#';
 assert.throws(()=>practice(custom,'w',false),/standard initial position/);
 for(const header of ['[SetUp "0"]',`[FEN "${DEFAULT_POSITION}"]`,'[Variant "Chess960"]'])assert.throws(()=>practice(header+'\n\n'+mate,'b',false));
 assert.throws(()=>practice('1. e5','w',true));
});

test('practice notation and move-count limits are enforced before storing history',()=>{
 assert.throws(()=>practice('x'.repeat(60001)),/60000/);
 const parts=[];for(let move=1;move<=MAX_PRACTICE_PLIES/2+2;move++)parts.push(`${move}. ${move%2?'Nf3 Nf6':'Ng1 Ng8'}`);
 assert.throws(()=>practice(parts.join(' '),'w',false),/exceeds the move limit/);
});
