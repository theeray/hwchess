import {getFirestore,FieldValue} from 'firebase-admin/firestore';import {onCall,HttpsError} from 'firebase-functions/v2/https';
import {createGame,gameAction,MODES,normalizeSenderColor,challengePlayers} from './game-core.js';import {hasVerifiedIdentity} from './auth-identity.js';
import {assert} from './engine.js';import * as v from './validation.js';
import {BOT_RATINGS,RATING_SYSTEM,rateMemberPair,rateBotGame,statsForCompletion,validatePracticeNotation} from './ratings.js';
const options={region:'us-central1',maxInstances:10,timeoutSeconds:30};
const callable=handler=>onCall(options,async req=>{try{return await handler(req);}catch(e){if(e instanceof HttpsError)throw e;throw new HttpsError('invalid-argument',e.message||'Unable to complete this action.');}});
async function member(req){if(!hasVerifiedIdentity(req.auth?.token))throw new HttpsError('unauthenticated','Sign in with a verified email or phone number.');const snap=await getFirestore().doc(`members/${req.auth.uid}`).get();if(!snap.exists||snap.data().status!=='approved')throw new HttpsError('permission-denied','Approved membership is required.');return {uid:req.auth.uid,...snap.data()};}
function recordMemberStats(tx,g,whiteStats,blackStats){
 const db=getFirestore(),whiteScore=g.winnerUid===null?0.5:g.winnerUid===g.whiteUid?1:0;
 const pair=rateMemberPair(whiteStats,blackStats,whiteScore),ratingChanges={[g.whiteUid]:pair.white,[g.blackUid]:pair.black};
 for(const uid of [g.whiteUid,g.blackUid]){
  const opponentId=uid===g.whiteUid?g.blackUid:g.whiteUid,result=g.winnerUid===null?'draw':g.winnerUid===uid?'win':'loss',outcome=result==='draw'?'draws':result==='win'?'wins':'losses';
  const previous=uid===g.whiteUid?whiteStats:blackStats;
  tx.set(db.doc(`memberStats/${uid}`),{...statsForCompletion(previous,'member',result,ratingChanges[uid]),ratingUpdatedAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()},{merge:true});
  tx.set(db.doc(`memberStats/${uid}/opponents/${opponentId}`),{games:FieldValue.increment(1),[outcome]:FieldValue.increment(1),updatedAt:FieldValue.serverTimestamp(),displayName:uid===g.whiteUid?g.blackName:g.whiteName},{merge:true});
 }
 return ratingChanges;
}
export const challengeMember=callable(async req=>{const me=await member(req);v.object(req.data,['toUid','mode','senderColor']);const toUid=v.id(req.data.toUid),mode=req.data.mode,senderColor=normalizeSenderColor(req.data.senderColor);assert(Object.hasOwn(MODES,mode),'Choose a time control.');assert(toUid!==me.uid,'Choose another member.');const db=getFirestore(),other=await db.doc(`members/${toUid}`).get();assert(other.exists&&other.data().status==='approved','This member is not available.');const ref=db.doc(`challenges/${me.uid}_${toUid}_${mode}`),now=Date.now();
 await db.runTransaction(async tx=>{const old=await tx.get(ref),throttle=db.doc(`challengeLimits/${me.uid}`),last=await tx.get(throttle);assert(!old.exists||old.data().status!=='pending'||old.data().expiresAtMs<now,'A challenge is already pending.');assert(!last.exists||now-last.data().lastAt>=5000,'Please wait a moment before sending another challenge.');tx.set(ref,{fromUid:me.uid,toUid,participantUids:[me.uid,toUid],fromName:me.displayName,toName:other.data().displayName,mode,senderColor,status:'pending',createdAt:FieldValue.serverTimestamp(),expiresAtMs:now+7*86400000,gameId:null});tx.set(throttle,{lastAt:now});});return {id:ref.id};});
export const respondChallenge=callable(async req=>{const me=await member(req);v.object(req.data,['id','response']);const id=v.id(req.data.id),response=req.data.response;assert(['accept','decline','cancel'].includes(response),'Choose a response.');const db=getFirestore(),ref=db.doc(`challenges/${id}`),gameRef=db.collection('games').doc(),now=Date.now();return db.runTransaction(async tx=>{const snap=await tx.get(ref);assert(snap.exists,'Challenge not found.');const c=snap.data();assert(c.status==='pending'&&c.expiresAtMs>now,'This challenge is no longer available.');assert(response==='cancel'?c.fromUid===me.uid:c.toUid===me.uid,'This challenge is not yours to answer.');if(response==='accept'){const sender=await tx.get(db.doc(`members/${c.fromUid}`));assert(sender.exists&&sender.data().status==='approved','The challenger is no longer an approved member.');const legacySenderColor=c.senderColor===undefined?(crypto.getRandomValues(new Uint8Array(1))[0]%2===0?'w':'b'):undefined;const {senderColor,...players}=challengePlayers(c,legacySenderColor);const g=createGame({id:gameRef.id,...players,mode:c.mode},now);tx.create(gameRef,{...g,createdAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()});tx.update(ref,{status:'accepted',gameId:gameRef.id,senderColor});return {gameId:gameRef.id};}tx.update(ref,{status:response==='decline'?'declined':'cancelled'});return {ok:true};});});
export const playMemberMove=callable(async req=>{
 const me=await member(req);v.object(req.data,['id','revision','action']);const id=v.id(req.data.id),action=v.object(req.data.action,['type','uci']);assert(Number.isInteger(req.data.revision),'A game revision is required.');
 const db=getFirestore(),ref=db.doc(`games/${id}`),now=Date.now();
 return db.runTransaction(async tx=>{
  const snap=await tx.get(ref);assert(snap.exists,'Game not found.');const old=snap.data();assert(old.revision===req.data.revision,'The board changed. Wait for the latest position and try again.');
  const next=gameAction(old,me.uid,action,now);let ratingChanges=null;
  if(old.status!=='completed'&&next.status==='completed'){
   // Every rating snapshot is read before the first transaction write. Two
   // simultaneous completions involving either player are retried serially.
   const [white,black]=await tx.getAll(db.doc(`memberStats/${next.whiteUid}`),db.doc(`memberStats/${next.blackUid}`));
   ratingChanges=recordMemberStats(tx,next,white.data()||{},black.data()||{});
  }
  tx.set(ref,{...next,...(ratingChanges?{rated:true,ratingSystem:RATING_SYSTEM,ratingChanges,ratedAt:FieldValue.serverTimestamp()}:{}),updatedAt:FieldValue.serverTimestamp()});
  return {ok:true,serverNow:now,...(ratingChanges?{rated:true,ratingChanges}:{})};
 });
});

export const savePracticeGame=callable(async req=>{
 const me=await member(req);v.object(req.data,['id','ownerUid','bot','pgn','humanColor','resigned','opening']);
 const id=v.id(req.data.id);assert(req.data.ownerUid===req.auth.uid,'Save a game only from the account that started it.');assert(Object.hasOwn(BOT_RATINGS,req.data.bot),'Unknown opponent.');
 const game=validatePracticeNotation({pgn:req.data.pgn,humanColor:req.data.humanColor,resigned:v.boolean(req.data.resigned)}),opening=v.text(req.data.opening,'Opening',200,0);
 const db=getFirestore(),ref=db.doc(`members/${me.uid}/practice/${id}`),statsRef=db.doc(`memberStats/${me.uid}`),botRef=statsRef.collection('bots').doc(req.data.bot),now=Date.now();
 return db.runTransaction(async tx=>{
  const old=await tx.get(ref);
  // A retry returns the original outcome and rating, even if a later request
  // reuses its ID with different valid notation. Legacy games stay unrated.
  if(old.exists){const saved=old.data();return {saved:true,alreadySaved:true,result:saved.result,reason:saved.reason||null,rated:saved.rated===true,rating:saved.rating||null};}
  const [stats,botStats]=await tx.getAll(statsRef,botRef),previous=stats.data()||{},botPrevious=botStats.data()||{};
  const rating=rateBotGame(previous,req.data.bot,game.result),outcome=game.result==='draw'?'draws':game.result==='win'?'wins':'losses';
  tx.create(ref,{...game,ownerUid:me.uid,bot:req.data.bot,opening,createdAt:FieldValue.serverTimestamp(),completedAtMs:now,kind:'club-practice',rated:true,ratingSystem:RATING_SYSTEM,rating,ratedAt:FieldValue.serverTimestamp()});
  tx.set(statsRef,{...statsForCompletion(previous,'practice',game.result,rating),ratingUpdatedAt:FieldValue.serverTimestamp(),updatedAt:FieldValue.serverTimestamp()},{merge:true});
  const counter=value=>Number.isSafeInteger(value)&&value>=0?value:0;
  tx.set(botRef,{games:counter(botPrevious.games)+1,wins:counter(botPrevious.wins)+(outcome==='wins'?1:0),losses:counter(botPrevious.losses)+(outcome==='losses'?1:0),draws:counter(botPrevious.draws)+(outcome==='draws'?1:0),referenceRating:BOT_RATINGS[req.data.bot],updatedAt:FieldValue.serverTimestamp()});
  return {saved:true,alreadySaved:false,result:game.result,reason:game.reason,rated:true,rating};
 });
});
