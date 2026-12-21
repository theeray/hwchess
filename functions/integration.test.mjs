import test,{before,after} from 'node:test';import assert from 'node:assert/strict';
import {initializeApp as adminApp,deleteApp as deleteAdmin,getApp as getAdminApp} from 'firebase-admin/app';import {getAuth as adminAuth} from 'firebase-admin/auth';import {getFirestore as adminDb} from 'firebase-admin/firestore';
import {initializeApp,deleteApp} from 'firebase/app';import {getAuth,connectAuthEmulator,signInWithEmailAndPassword} from 'firebase/auth';import {getFunctions,connectFunctionsEmulator,httpsCallable} from 'firebase/functions';
import {createGame,MODES} from './game-core.js';
import {START_RATING,RATING_K,PROVISIONAL_GAMES,BOT_RATINGS,eloChange} from './ratings.js';
const projectId='demo-headwaters';let trusted,handlers;const direct=process.env.HCC_DIRECT_CALLS==='1';const clients={};
before(async()=>{assert.match(process.env.FIRESTORE_EMULATOR_HOST||'',/^(127\.0\.0\.1|localhost):\d+$/);assert.ok(process.env.FIREBASE_AUTH_EMULATOR_HOST);const cleared=await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`,{method:'DELETE'});assert.equal(cleared.ok,true);trusted=adminApp({projectId},'integration-admin');if(direct)handlers=await import('./index.js');const au=adminAuth(trusted);for(const uid of ['director','alice','bob','pending','profile','nonmember','unverified','ratinga','ratingb','colora','colorb','colorother']){const email=`${uid}@example.invalid`,password='Testing-only-passphrase-493';try{await au.createUser({uid,email,password,emailVerified:uid!=='unverified'});}catch{}if(uid==='director')await au.setCustomUserClaims(uid,{admin:true});const app=initializeApp({projectId,apiKey:'fake-api-key',authDomain:`${projectId}.firebaseapp.com`},uid);const auth=getAuth(app);connectAuthEmulator(auth,'http://127.0.0.1:9099',{disableWarnings:true});await signInWithEmailAndPassword(auth,email,password);const functions=getFunctions(app,'us-central1');connectFunctionsEmulator(functions,'127.0.0.1',5001);clients[uid]={app,call:async(name,data)=>{if(!direct)return (await httpsCallable(functions,name,{timeout:15000})(data)).data;const token=await au.verifyIdToken(await auth.currentUser.getIdToken());return handlers[name].run({data,auth:{uid:token.uid,token}});}};} });
after(async()=>{await Promise.all(Object.values(clients).map(c=>deleteApp(c.app)));await adminDb(trusted).terminate();await deleteAdmin(trusted);if(direct){await adminDb(getAdminApp()).terminate();await deleteAdmin(getAdminApp());}});
test('membership approvals, randomized brackets, safe corrections, albums, member chess and idempotent stats',{timeout:45000},async()=>{
 const db=adminDb(trusted),director=clients.director;
 const issued=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:sendVerificationCode?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({phoneNumber:'+16505550101',recaptchaToken:'emulator-only'})}).then(r=>r.json());
 const codes=await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${projectId}/verificationCodes`).then(r=>r.json());const sms=codes.verificationCodes.find(c=>c.sessionInfo===issued.sessionInfo);assert.ok(sms);
 let phoneSession=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPhoneNumber?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({sessionInfo:issued.sessionInfo,code:sms.code})}).then(r=>r.json());assert.ok(phoneSession.idToken);
 const phoneClient={call:async(name,data)=>{if(direct){const token=await adminAuth(trusted).verifyIdToken(phoneSession.idToken);return handlers[name].run({data,auth:{uid:token.uid,token}});}const response=await fetch(`http://127.0.0.1:5001/${projectId}/us-central1/${name}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${phoneSession.idToken}`},body:JSON.stringify({data})});const body=await response.json();if(!response.ok||body.error)throw new Error(body.error?.message||'Callable failed');return body.result;}};
 await phoneClient.call('applyForMembership',{displayName:'Phone player',level:'Beginner',consent:true});
 const phoneMember=(await db.doc(`members/${phoneSession.localId}`).get()).data();assert.equal(phoneMember.email,null);assert.equal(phoneMember.verifiedPhone,'+16505550101');
 await assert.rejects(phoneClient.call('createTournament',{title:'Unauthorized',date:'2026-11-22',division:'Open'}));
 await adminAuth(trusted).setCustomUserClaims(phoneSession.localId,{admin:true});const refreshed=await fetch('http://127.0.0.1:9099/securetoken.googleapis.com/v1/token?key=fake-api-key',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'refresh_token',refresh_token:phoneSession.refreshToken})}).then(r=>r.json());phoneSession.idToken=refreshed.id_token;assert.ok(phoneSession.idToken);
 const phoneTournament=await phoneClient.call('createTournament',{title:'Phone-admin tournament',date:'2026-11-22',division:'Open'});assert.ok(phoneTournament.id);

 for(const uid of ['alice','bob','pending']){await clients[uid].call('applyForMembership',{displayName:uid,level:'Beginner',consent:true});}
 await assert.rejects(clients.alice.call('reviewMember',{uid:'alice',status:'approved'}));
 await director.call('reviewMember',{uid:'alice',status:'approved'});await director.call('reviewMember',{uid:'bob',status:'approved'});
 assert.equal((await db.doc('memberDirectory/alice').get()).data().active,true);
 await assert.rejects(clients.pending.call('challengeMember',{toUid:'bob',mode:'rapid'}));
 const tournament=await director.call('createTournament',{title:'Emulator tournament',date:'2026-11-22',division:'Open'});
 const tpath=`tournaments/${tournament.id}`;
 await director.call('updateTournament',{id:tournament.id,revision:0,action:{type:'addPlayers',names:['First','Second','Third']}});
 await assert.rejects(director.call('updateTournament',{id:tournament.id,revision:0,action:{type:'start'}}));
 await director.call('updateTournament',{id:tournament.id,revision:1,action:{type:'start'}});
 let t=(await db.doc(tpath).get()).data();assert.equal(t.status,'active');assert.equal(t.rounds[0].matches.filter(m=>m.bye).length,1);
 while(!t.rounds.at(-1).matches[0].winnerId){const m=t.rounds.flatMap(r=>r.matches).find(m=>m.slots.every(Boolean)&&!m.winnerId);await director.call('updateTournament',{id:t.id,revision:t.revision,action:{type:'result',matchId:m.id,outcome:'white',note:''}});t=(await db.doc(tpath).get()).data();}
 await director.call('updateTournament',{id:t.id,revision:t.revision,action:{type:'finish'}});
 const album=await director.call('saveAlbum',{title:'Private album',description:'',dateLabel:'',published:false});assert.equal((await db.doc(`albums/${album.id}`).get()).data().published,false);
 const challenge=await clients.alice.call('challengeMember',{toUid:'bob',mode:'rapid'});
 await assert.rejects(clients.alice.call('respondChallenge',{id:challenge.id,response:'accept'}));
 const {gameId}=await clients.bob.call('respondChallenge',{id:challenge.id,response:'accept'});const ref=db.doc(`games/${gameId}`);let g=(await ref.get()).data();
 const white=clients[g.whiteUid],black=clients[g.blackUid];
 await assert.rejects(black.call('playMemberMove',{id:gameId,revision:g.revision,action:{type:'move',uci:'e7e5'}}));
 await white.call('playMemberMove',{id:gameId,revision:g.revision,action:{type:'move',uci:'e2e4'}});g=(await ref.get()).data();assert.equal(g.revision,1);assert.equal(g.fen.split(' ')[1],'b');
 await assert.rejects(black.call('playMemberMove',{id:gameId,revision:0,action:{type:'move',uci:'e7e5'}}));
 await black.call('playMemberMove',{id:gameId,revision:1,action:{type:'resign'}});
 assert.equal((await db.doc(`memberStats/${g.whiteUid}`).get()).data().memberWins,1);
 assert.equal((await db.doc(`memberStats/${g.blackUid}/opponents/${g.whiteUid}`).get()).data().losses,1);
 await assert.rejects(black.call('playMemberMove',{id:gameId,revision:2,action:{type:'resign'}}));
 assert.equal((await db.doc(`memberStats/${g.whiteUid}`).get()).data().memberWins,1);
 const practice={id:'practice-one',ownerUid:'alice',bot:'paul',pgn:'1. f3 e5 2. g4 Qh4#',humanColor:'w',resigned:false,opening:'King’s Pawn Game'};
 await clients.alice.call('savePracticeGame',practice);await clients.alice.call('savePracticeGame',practice);
 assert.equal((await db.doc('memberStats/alice').get()).data().practiceGames,1);
 await assert.rejects(clients.alice.call('savePracticeGame',{...practice,id:'practice-two',pgn:'1. e4'}));
});

test('Swiss callables persist draws, guard round transitions and isolate concurrent tournaments',{timeout:45000},async()=>{
 const db=adminDb(trusted),director=clients.director;
 const input={title:'Emulator Swiss',date:'2027-02-28',division:'Intermediate',format:'swiss',roundCount:3};
 await assert.rejects(clients.alice.call('createTournament',input));
 await assert.rejects(director.call('createTournament',{...input,roundCount:'3'}));
 const swiss=await director.call('createTournament',input),swissRef=db.doc(`tournaments/${swiss.id}`);
 const knockout=await director.call('createTournament',{title:'Parallel knockout',date:'2027-02-28',division:'Beginner'}),knockoutRef=db.doc(`tournaments/${knockout.id}`);
 const read=async ref=>(await ref.get()).data();
 const update=async(ref,action)=>{const current=await read(ref);await director.call('updateTournament',{id:current.id,revision:current.revision,action});return read(ref);};
 await update(swissRef,{type:'addPlayers',names:['Swiss A','Swiss B','Swiss C','Swiss D']});
 let s=await update(swissRef,{type:'start'});
 await update(knockoutRef,{type:'addPlayers',names:['Knockout A','Knockout B']});
 const k=await update(knockoutRef,{type:'start'}),knockoutSnapshot=k;
 assert.equal(s.format,'swiss');assert.equal(s.roundCount,3);assert.equal(s.rounds.length,1);
 await assert.rejects(director.call('updateTournament',{id:s.id,revision:s.revision,action:{type:'nextRound'}}));
 await assert.rejects(director.call('updateTournament',{id:s.id,revision:s.revision,action:{type:'finish'}}));
 const first=s.rounds[0].matches[0],staleRevision=s.revision;
 s=await update(swissRef,{type:'result',matchId:first.id,outcome:'draw',note:'A settled Swiss draw'});
 assert.equal(s.rounds[0].matches[0].completed,true);assert.equal(s.rounds[0].matches[0].winnerId,null);
 assert.deepEqual(s.rounds[0].matches[0].slots,first.slots);assert.equal(s.rounds[0].matches[0].games.length,1);
 await assert.rejects(director.call('updateTournament',{id:s.id,revision:staleRevision,action:{type:'result',matchId:s.rounds[0].matches[1].id,outcome:'white'}}));
 // A revision from one event cannot be used as another event's revision.
 await assert.rejects(director.call('updateTournament',{id:k.id,revision:s.revision,action:{type:'result',matchId:k.rounds[0].matches[0].id,outcome:'white'}}));
 assert.deepEqual(await read(knockoutRef),knockoutSnapshot);
 const pairs=new Set();
 for(let round=1;round<=3;round++){
  for(const match of s.rounds.at(-1).matches){
   const pair=[...match.slots].sort().join(':');assert.equal(pairs.has(pair),false);pairs.add(pair);
   if(!match.completed)s=await update(swissRef,{type:'result',matchId:match.id,outcome:'draw',note:''});
  }
  assert.ok(s.rounds.at(-1).matches.every(match=>match.completed));
  assert.deepEqual(await read(knockoutRef),knockoutSnapshot);
  if(round<3)s=await update(swissRef,{type:'nextRound'});
 }
 assert.equal(pairs.size,6);
 await assert.rejects(director.call('updateTournament',{id:s.id,revision:s.revision,action:{type:'nextRound'}}));
 s=await update(swissRef,{type:'finish'});assert.equal(s.status,'completed');assert.ok(s.completedAt);
 const swissSnapshot=s;
 await assert.rejects(director.call('updateTournament',{id:s.id,revision:s.revision,action:{type:'result',matchId:first.id,outcome:'black'}}));
 await update(knockoutRef,{type:'result',matchId:k.rounds[0].matches[0].id,outcome:'white'});
 const finishedKnockout=await update(knockoutRef,{type:'finish'});assert.equal(finishedKnockout.status,'completed');
 assert.deepEqual(await read(swissRef),swissSnapshot);
});

test('optional Chess.com profiles stay owner-editable and shared only after approval',{timeout:45000},async()=>{
 const db=adminDb(trusted),member=clients.profile,director=clients.director;
 const memberRef=db.doc('members/profile'),directoryRef=db.doc('memberDirectory/profile');
 const read=async ref=>(await ref.get()).data();
 const first='https://www.chess.com/member/first_player',next='https://www.chess.com/member/next_player';
 const input={displayName:'Profile player',level:'Intermediate',consent:true,chessComProfile:'https://chess.com/member/First_Player/?ref=club#about'};
 await assert.rejects(clients.unverified.call('applyForMembership',input));
 await assert.rejects(clients.unverified.call('updateMemberProfile',{chessComProfile:first}));
 await assert.rejects(clients.nonmember.call('updateMemberProfile',{chessComProfile:first}));
 if(direct)await assert.rejects(handlers.updateMemberProfile.run({data:{chessComProfile:first}}));
 else {
  const response=await fetch(`http://127.0.0.1:5001/${projectId}/us-central1/updateMemberProfile`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({data:{chessComProfile:first}})});
  assert.equal(response.status,401);assert.equal((await response.json()).error.status,'UNAUTHENTICATED');
 }
 await member.call('applyForMembership',input);
 let saved=await read(memberRef);assert.equal(saved.status,'pending');assert.equal(saved.chessComProfile,first);
 assert.equal((await directoryRef.get()).exists,false);
 // Reapplying cannot overwrite an existing application or bypass the profile endpoint.
 await member.call('applyForMembership',{...input,chessComProfile:next});assert.equal((await read(memberRef)).chessComProfile,first);
 for(const data of [{chessComProfile:next,uid:'alice'},{chessComProfile:next,status:'approved'},{chessComProfile:next,admin:true},{chessComProfile:next,displayName:'Injected'},{},{chessComProfile:'https://evil.example/member/first_player'}])await assert.rejects(member.call('updateMemberProfile',data));
 await member.call('updateMemberProfile',{chessComProfile:next});
 saved=await read(memberRef);assert.equal(saved.status,'pending');assert.equal(saved.displayName,input.displayName);assert.equal(saved.level,input.level);assert.equal(saved.chessComProfile,next);
 assert.equal((await directoryRef.get()).exists,false);
 await director.call('reviewMember',{uid:'profile',status:'approved'});
 assert.deepEqual(await read(directoryRef),{displayName:input.displayName,active:true,chessComProfile:next});
 await member.call('updateMemberProfile',{chessComProfile:first});
 assert.deepEqual(await read(directoryRef),{displayName:input.displayName,active:true,chessComProfile:first});
 await member.call('updateMemberProfile',{chessComProfile:''});
 assert.equal((await read(memberRef)).chessComProfile,'');assert.deepEqual(await read(directoryRef),{displayName:input.displayName,active:true});
 await member.call('updateMemberProfile',{chessComProfile:first});
 await director.call('reviewMember',{uid:'profile',status:'declined'});
 assert.deepEqual(await read(directoryRef),{displayName:input.displayName,active:false});
 await member.call('updateMemberProfile',{chessComProfile:next});
 assert.equal((await read(memberRef)).status,'declined');assert.equal((await read(memberRef)).chessComProfile,next);
 assert.equal(Object.hasOwn(await read(directoryRef),'chessComProfile'),false);
 await director.call('reviewMember',{uid:'profile',status:'approved'});
 assert.deepEqual(await read(directoryRef),{displayName:input.displayName,active:true,chessComProfile:next});
 await director.call('reviewMember',{uid:'profile',status:'pending'});
 assert.deepEqual(await read(directoryRef),{displayName:input.displayName,active:false});
 // The caller identity is taken from Auth; an administrator cannot edit another member through this endpoint.
 await assert.rejects(director.call('updateMemberProfile',{uid:'profile',chessComProfile:first}));
 assert.equal((await read(memberRef)).chessComProfile,next);
});

test('club ratings settle valid results exactly once and serialize concurrent finishes',{timeout:60000},async()=>{
 const db=adminDb(trusted),a=clients.ratinga,b=clients.ratingb;
 const read=async path=>(await db.doc(path).get()).data();
 const stats=uid=>read(`memberStats/${uid}`);
 for(const uid of ['ratinga','ratingb']){
  await clients[uid].call('applyForMembership',{displayName:uid,level:'Intermediate',consent:true});
  await clients.director.call('reviewMember',{uid,status:'approved'});
 }
 const checkRating=(rating,before,opponentBefore,score,games)=>{
  const expected=eloChange(before,opponentBefore,score);
  for(const key of ['before','after','delta','score','k'])assert.equal(rating[key],expected[key],`Rating ${key} must come from the server formula.`);
  assert.ok(Math.abs(rating.expected-expected.expected)<1e-12,'Expected scores must follow the Elo formula.');
  assert.equal(rating.k,RATING_K);assert.equal(rating.opponentBefore,opponentBefore);
  assert.equal(rating.games,games);assert.equal(rating.provisional,games<PROVISIONAL_GAMES);
 };
 const base={ownerUid:'ratinga',bot:'paul',pgn:'1. f3 e5 2. g4 Qh4#',humanColor:'w',resigned:false,opening:'King’s Pawn Game'};
 const save=data=>a.call('savePracticeGame',data);
 const first={...base,id:'rating-duplicate'};
 const duplicates=await Promise.all([save(first),save(first)]);
 assert.equal(duplicates.filter(result=>result.alreadySaved===false).length,1);
 assert.equal(duplicates.filter(result=>result.alreadySaved===true).length,1);
 assert.ok(duplicates.every(result=>result.saved===true&&result.rated===true&&result.result==='loss'));
 assert.deepEqual(duplicates[0].rating,duplicates[1].rating);
 checkRating(duplicates[0].rating,START_RATING,BOT_RATINGS.paul,0,1);
 let current=await stats('ratinga');
 assert.equal(current.ratedGames,1);assert.equal(current.totalGames,1);assert.equal(current.practiceGames,1);assert.equal(current.totalLosses,1);
 const storedFirst=await read('members/ratinga/practice/rating-duplicate');
 assert.equal(storedFirst.kind,'club-practice');assert.equal(storedFirst.rated,true);assert.equal(storedFirst.result,'loss');assert.equal(storedFirst.reason,'checkmate');
 assert.deepEqual(storedFirst.rating,duplicates[0].rating);assert.ok(storedFirst.completedAtMs>0);assert.ok(storedFirst.ratedAt);
 const altered=await save({...first,bot:'babe',humanColor:'b'});
 assert.equal(altered.alreadySaved,true);assert.equal(altered.result,'loss');assert.deepEqual(altered.rating,storedFirst.rating);
 assert.equal((await stats('ratinga')).ratedGames,1);

 // The two independent transactions contend for the same player's current rating.
 const beforeConcurrent=current.clubRating;
 const independent=[{...base,id:'rating-parallel-a',bot:'lucette',humanColor:'b',resigned:true},{...base,id:'rating-parallel-b',bot:'babe',humanColor:'b'}];
 const replies=await Promise.all(independent.map(save));
 assert.ok(replies.every(result=>result.saved===true&&!result.alreadySaved&&result.result==='win'));
 const records=await Promise.all(independent.map(game=>read(`members/ratinga/practice/${game.id}`)));
 records.sort((left,right)=>left.rating.games-right.rating.games);
 assert.deepEqual(records.map(record=>record.rating.games),[2,3]);
 checkRating(records[0].rating,beforeConcurrent,BOT_RATINGS[records[0].bot],1,2);
 checkRating(records[1].rating,records[0].rating.after,BOT_RATINGS[records[1].bot],1,3);
 current=await stats('ratinga');assert.equal(current.clubRating,records[1].rating.after);assert.equal(current.ratedGames,3);assert.equal(current.totalGames,3);assert.equal(current.totalWins,2);assert.equal(current.totalLosses,1);

 const draw=await save({...base,id:'rating-practice-draw',pgn:'1. Nf3 Nf6 2. Ng1 Ng8 3. Nf3 Nf6 4. Ng1 Ng8'});
 assert.equal(draw.result,'draw');checkRating(draw.rating,current.clubRating,BOT_RATINGS.paul,0.5,4);
 const resignation=await save({...base,id:'rating-practice-resignation',bot:'nahoy',pgn:'1. e4',resigned:true});
 assert.equal(resignation.result,'loss');assert.equal(resignation.reason,'resignation');checkRating(resignation.rating,draw.rating.after,BOT_RATINGS.nahoy,0,5);
 const whiteMate=await save({...base,id:'rating-white-checkmate',pgn:'1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#',humanColor:'b'});
 assert.equal(whiteMate.result,'loss');assert.equal(whiteMate.reason,'checkmate');checkRating(whiteMate.rating,resignation.rating.after,BOT_RATINGS.paul,0,6);
 current=await stats('ratinga');assert.equal(current.ratedGames,6);assert.equal(current.practiceGames,6);assert.equal(current.totalGames,6);assert.equal(current.totalWins,2);assert.equal(current.totalLosses,3);assert.equal(current.totalDraws,1);

 const gameRef=db.doc('games/rating-member-finish');
 await gameRef.set(createGame({id:gameRef.id,whiteUid:'ratinga',blackUid:'ratingb',whiteName:'Rating A',blackName:'Rating B',mode:'untimed'},Date.now()));
 await a.call('playMemberMove',{id:gameRef.id,revision:0,action:{type:'move',uci:'e2e4'}});
 const finishes=await Promise.allSettled([b.call('playMemberMove',{id:gameRef.id,revision:1,action:{type:'resign'}}),b.call('playMemberMove',{id:gameRef.id,revision:1,action:{type:'resign'}})]);
 assert.equal(finishes.filter(result=>result.status==='fulfilled').length,1);assert.equal(finishes.filter(result=>result.status==='rejected').length,1);
 const finished=await read(gameRef.path),afterA=await stats('ratinga'),afterB=await stats('ratingb');
 assert.equal(finished.status,'completed');assert.equal(finished.rated,true);assert.equal(finished.winnerUid,'ratinga');
 checkRating(finished.ratingChanges.ratinga,current.clubRating,START_RATING,1,7);
 checkRating(finished.ratingChanges.ratingb,START_RATING,current.clubRating,0,1);
 assert.equal(finished.ratingChanges.ratinga.opponentAfter,finished.ratingChanges.ratingb.after);
 assert.equal(finished.ratingChanges.ratingb.opponentAfter,finished.ratingChanges.ratinga.after);
 assert.equal(afterA.clubRating,finished.ratingChanges.ratinga.after);assert.equal(afterB.clubRating,finished.ratingChanges.ratingb.after);
 assert.equal(afterA.ratedGames,7);assert.equal(afterA.totalGames,7);assert.equal(afterA.totalWins,3);assert.equal(afterB.ratedGames,1);assert.equal(afterB.totalGames,1);assert.equal(afterB.totalLosses,1);
 for(const revision of [1,2])await assert.rejects(b.call('playMemberMove',{id:gameRef.id,revision,action:{type:'resign'}}));
 assert.deepEqual(await stats('ratinga'),afterA);assert.deepEqual(await stats('ratingb'),afterB);

 const drawRef=db.doc('games/rating-member-draw');
 await drawRef.set(createGame({id:drawRef.id,whiteUid:'ratinga',blackUid:'ratingb',whiteName:'Rating A',blackName:'Rating B',mode:'untimed'},Date.now()));
 await a.call('playMemberMove',{id:drawRef.id,revision:0,action:{type:'offerDraw'}});
 await b.call('playMemberMove',{id:drawRef.id,revision:1,action:{type:'acceptDraw'}});
 const agreed=await read(drawRef.path);
 assert.equal(agreed.winnerUid,null);checkRating(agreed.ratingChanges.ratinga,afterA.clubRating,afterB.clubRating,0.5,8);checkRating(agreed.ratingChanges.ratingb,afterB.clubRating,afterA.clubRating,0.5,2);
 current=await stats('ratinga');assert.equal(current.totalGames,8);assert.equal(current.ratedGames,8);assert.equal(current.totalWins,3);assert.equal(current.totalLosses,3);assert.equal(current.totalDraws,2);
 assert.equal((await stats('ratingb')).totalDraws,1);

 const beforeRejected=current,withoutOwner={...base};delete withoutOwner.ownerUid;
 const invalid=[
  {...base,id:'rating-client-result',result:'win'},
  {...base,id:'rating-client-rating',rating:{after:9999}},
  {...base,id:'rating-client-rated',rated:true},
  {...base,id:'rating-wrong-owner',ownerUid:'ratingb'},
  {...withoutOwner,id:'rating-missing-owner'},
  {...base,id:'rating-unknown-bot',bot:'unknown'},
  {...base,id:'rating-nonterminal',pgn:'1. e4'},
  {...base,id:'rating-custom-fen',pgn:'[SetUp "1"]\n[FEN "7k/P7/7K/8/8/8/8/8 w - - 0 1"]\n\n1. a8=Q#'},
  {...base,id:'rating-setup-header',pgn:'[SetUp "1"]\n\n1. f3 e5 2. g4 Qh4#'},
  {...base,id:'rating-variant',pgn:'[Variant "Chess960"]\n\n1. f3 e5 2. g4 Qh4#'}
 ];
 for(const data of invalid){await assert.rejects(save(data));assert.equal((await db.doc(`members/ratinga/practice/${data.id}`).get()).exists,false);}
 await assert.rejects(clients.pending.call('savePracticeGame',{...base,ownerUid:'pending',id:'rating-pending'}));
 await assert.rejects(clients.unverified.call('savePracticeGame',{...base,ownerUid:'unverified',id:'rating-unverified'}));
 assert.deepEqual(await stats('ratinga'),beforeRejected);

 const legacyRef=db.doc('members/ratinga/practice/rating-legacy');
 await legacyRef.set({bot:'paul',pgn:base.pgn,humanColor:'w',result:'loss',opening:'Old unrated game',kind:'unrated-practice'});
 const legacy=await save({...base,id:'rating-legacy'});
 assert.equal(legacy.saved,true);assert.equal(legacy.alreadySaved,true);assert.equal(legacy.rated,false);assert.equal(legacy.rating,null);
 assert.equal((await read(legacyRef.path)).kind,'unrated-practice');assert.equal((await read(legacyRef.path)).rated,undefined);
 assert.deepEqual(await stats('ratinga'),beforeRejected);
});

test('challenge colors are chosen by the sender and remain bound to each accepted game',{timeout:60000},async()=>{
 const db=adminDb(trusted),a=clients.colora,b=clients.colorb,outsider=clients.colorother;
 const names={colora:'Color sender',colorb:'Color recipient',colorother:'Color outsider'};
 const read=async path=>(await db.doc(path).get()).data();
 const clearThrottle=()=>db.doc('challengeLimits/colora').set({lastAt:0});
 for(const uid of Object.keys(names)){
  await clients[uid].call('applyForMembership',{displayName:names[uid],level:'Intermediate',consent:true});
  await clients.director.call('reviewMember',{uid,status:'approved'});
 }
 const base={toUid:'colorb',mode:'blitz'};
 for(const senderColor of ['random','white','W',null,0,{},[]])await assert.rejects(a.call('challengeMember',{...base,senderColor}));
 for(const data of [
  {...base,senderColor:'b',fromUid:'colorb'},
  {...base,senderColor:'b',whiteUid:'colora'},
  {...base,senderColor:'b',blackName:'Injected name'},
  {...base,senderColor:'b',fromName:'Injected sender'},
  {...base,senderColor:'b',color:'w'},
  {...base,senderColor:'b',mode:'__proto__'}
 ])await assert.rejects(a.call('challengeMember',data));
 const invitation=await a.call('challengeMember',{...base,senderColor:'b'});
 const invitationPath=`challenges/${invitation.id}`;
 let pending=await read(invitationPath);
 assert.equal(pending.status,'pending');assert.equal(pending.senderColor,'b');assert.equal(pending.gameId,null);
 assert.equal(pending.fromUid,'colora');assert.equal(pending.toUid,'colorb');assert.equal(pending.fromName,names.colora);assert.equal(pending.toName,names.colorb);
 // Reset only the test throttle so this checks the pending-invite guard itself.
 await clearThrottle();
 await assert.rejects(a.call('challengeMember',{...base,senderColor:'w'}));
 assert.deepEqual(await read(invitationPath),pending);
 await assert.rejects(a.call('respondChallenge',{id:invitation.id,response:'accept'}));
 await assert.rejects(b.call('respondChallenge',{id:invitation.id,response:'cancel'}));
 for(const response of ['accept','cancel'])await assert.rejects(outsider.call('respondChallenge',{id:invitation.id,response}));
 for(const extras of [{senderColor:'w'},{whiteUid:'colora'},{blackName:'Injected name'},{color:'w'}])await assert.rejects(b.call('respondChallenge',{id:invitation.id,response:'accept',...extras}));
 assert.deepEqual(await read(invitationPath),pending);

 const accepted=await b.call('respondChallenge',{id:invitation.id,response:'accept'});
 let game=await read(`games/${accepted.gameId}`),acceptedInvite=await read(invitationPath);
 assert.equal(acceptedInvite.status,'accepted');assert.equal(acceptedInvite.senderColor,'b');assert.equal(acceptedInvite.gameId,accepted.gameId);
 assert.equal(game.whiteUid,'colorb');assert.equal(game.blackUid,'colora');assert.equal(game.whiteName,names.colorb);assert.equal(game.blackName,names.colora);
 assert.deepEqual(game.participantUids,['colorb','colora']);assert.equal(game.fen.split(' ')[1],'w');assert.equal(game.revision,0);
 assert.equal(game.whiteMs,MODES.blitz.initialMs);assert.equal(game.blackMs,MODES.blitz.initialMs);
 await assert.rejects(a.call('playMemberMove',{id:game.id,revision:0,action:{type:'move',uci:'e7e5'}}));
 const firstMove=await b.call('playMemberMove',{id:game.id,revision:0,action:{type:'move',uci:'e2e4'}});
 const moved=await read(`games/${game.id}`);
 assert.equal(moved.fen.split(' ')[1],'b');assert.equal(moved.blackMs,MODES.blitz.initialMs);
 assert.equal(moved.whiteMs,Math.max(0,MODES.blitz.initialMs-(firstMove.serverNow-game.turnStartedAt))+MODES.blitz.incrementMs);
 await a.call('playMemberMove',{id:game.id,revision:1,action:{type:'resign'}});
 const firstFinished=await read(`games/${game.id}`);
 assert.equal(firstFinished.status,'completed');assert.equal(firstFinished.winnerUid,'colorb');assert.equal(firstFinished.reason,'resignation');
 assert.equal((await read('memberStats/colorb')).memberWins,1);assert.equal((await read('memberStats/colora')).memberLosses,1);
 await assert.rejects(b.call('respondChallenge',{id:invitation.id,response:'accept'}));
 assert.deepEqual(await read(invitationPath),acceptedInvite);

 // A fresh invitation may reuse the route's ID, but never an old game's colors.
 await clearThrottle();
 const replacement=await a.call('challengeMember',{...base,senderColor:'w'});
 assert.equal(replacement.id,invitation.id);assert.equal((await read(invitationPath)).senderColor,'w');
 assert.deepEqual(await read(`games/${game.id}`),firstFinished);
 const secondAccepted=await b.call('respondChallenge',{id:replacement.id,response:'accept'});
 assert.notEqual(secondAccepted.gameId,accepted.gameId);
 const secondGame=await read(`games/${secondAccepted.gameId}`);
 assert.equal(secondGame.whiteUid,'colora');assert.equal(secondGame.blackUid,'colorb');assert.equal(secondGame.whiteName,names.colora);assert.equal(secondGame.blackName,names.colorb);
 assert.equal((await read(invitationPath)).senderColor,'w');assert.equal((await read(invitationPath)).gameId,secondGame.id);
 assert.deepEqual(await read(`games/${game.id}`),firstFinished);

 // Older clients omitting the field create a new invitation with explicit White.
 await clearThrottle();
 const defaultInvite=await a.call('challengeMember',{toUid:'colorb',mode:'untimed'});
 assert.equal((await read(`challenges/${defaultInvite.id}`)).senderColor,'w');
 const defaultAccepted=await b.call('respondChallenge',{id:defaultInvite.id,response:'accept'});
 const defaultGame=await read(`games/${defaultAccepted.gameId}`);
 assert.equal(defaultGame.whiteUid,'colora');assert.equal(defaultGame.blackUid,'colorb');assert.equal(defaultGame.whiteMs,null);assert.equal(defaultGame.blackMs,null);

 // A previously stored pending invitation has no choice. Resolve it once,
 // persist that resolution, and keep every later read on the same game.
 const legacyRef=db.doc('challenges/color-legacy');
 await legacyRef.set({fromUid:'colora',toUid:'colorb',participantUids:['colora','colorb'],fromName:names.colora,toName:names.colorb,mode:'rapid',status:'pending',expiresAtMs:Date.now()+60000,gameId:null});
 assert.equal(Object.hasOwn(await read(legacyRef.path),'senderColor'),false);
 const legacyAccepted=await b.call('respondChallenge',{id:legacyRef.id,response:'accept'});
 const resolved=await read(legacyRef.path),legacyGame=await read(`games/${legacyAccepted.gameId}`);
 assert.ok(['w','b'].includes(resolved.senderColor));assert.equal(resolved.status,'accepted');assert.equal(resolved.gameId,legacyGame.id);
 const senderWhite=resolved.senderColor==='w';
 assert.equal(legacyGame.whiteUid,senderWhite?'colora':'colorb');assert.equal(legacyGame.blackUid,senderWhite?'colorb':'colora');
 assert.equal(legacyGame.whiteName,names[legacyGame.whiteUid]);assert.equal(legacyGame.blackName,names[legacyGame.blackUid]);
 assert.equal(legacyGame.whiteMs,MODES.rapid.initialMs);assert.equal(legacyGame.blackMs,MODES.rapid.initialMs);
 await assert.rejects(b.call('respondChallenge',{id:legacyRef.id,response:'accept'}));
 assert.deepEqual(await read(legacyRef.path),resolved);assert.deepEqual(await read(`games/${legacyGame.id}`),legacyGame);
});
