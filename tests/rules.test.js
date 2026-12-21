import test,{before,after} from 'node:test';import fs from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,setDoc,getDoc,getDocs,collection,query,where,setLogLevel} from 'firebase/firestore';
import {ref,uploadBytes,getBytes} from 'firebase/storage';
setLogLevel('silent');let env;const projectId='demo-headwaters';
before(async()=>{env=await initializeTestEnvironment({projectId,firestore:{rules:fs.readFileSync('firestore.rules','utf8')},storage:{rules:fs.readFileSync('storage.rules','utf8')}});await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();for(const [path,data] of Object.entries({'members/alice':{uid:'alice',email:'alice@example.invalid',status:'pending'},'members/bob':{uid:'bob',email:'bob@example.invalid',status:'approved'},'tournaments/public':{published:true},'tournaments/draft':{published:false},'albums/published':{published:true},'albums/draft':{published:false},'albums/published/photos/shown':{visible:true},'albums/published/photos/hidden':{visible:false},'albums/draft/photos/shown':{visible:true},'audit/a':{actorUid:'admin'},'games/game':{participantUids:['alice','bob'],status:'active'},'challenges/challenge':{participantUids:['alice','bob']},'memberStats/alice':{memberWins:1},'memberDirectory/bob':{active:true,displayName:'B'},'members/alice/practice/game':{result:'win'}}))await setDoc(doc(db,path),data);});});
after(async()=>await env?.cleanup());
const anon=()=>env.unauthenticatedContext();const user=id=>env.authenticatedContext(id,{email_verified:true});const admin=()=>env.authenticatedContext('admin',{email_verified:true,admin:true});
test('members: owner and verified admin can read; public and other members cannot',async()=>{await assertSucceeds(getDoc(doc(user('alice').firestore(),'members/alice')));await assertSucceeds(getDoc(doc(admin().firestore(),'members/alice')));await assertFails(getDoc(doc(user('bob').firestore(),'members/alice')));await assertFails(getDoc(doc(anon().firestore(),'members/alice')));await assertFails(getDocs(collection(user('alice').firestore(),'members')));await assertSucceeds(getDocs(collection(admin().firestore(),'members')));});
test('every client, including admin, is denied all direct writes and privilege escalation',async()=>{for(const c of [anon(),user('alice'),admin()]){for(const path of ['members/alice','members/new','tournaments/public','albums/published','albums/published/photos/shown','audit/a'])await assertFails(setDoc(doc(c.firestore(),path),{admin:true,status:'approved'}));}});
test('public listing must filter publication; unpublished records and orphan photos are private',async()=>{const db=anon().firestore();await assertSucceeds(getDoc(doc(db,'tournaments/public')));await assertFails(getDoc(doc(db,'tournaments/draft')));await assertFails(getDocs(collection(db,'tournaments')));await assertSucceeds(getDocs(query(collection(db,'tournaments'),where('published','==',true))));await assertSucceeds(getDocs(query(collection(db,'albums'),where('published','==',true))));await assertFails(getDocs(collection(db,'albums')));await assertSucceeds(getDoc(doc(db,'albums/published/photos/shown')));await assertFails(getDoc(doc(db,'albums/published/photos/hidden')));await assertFails(getDoc(doc(db,'albums/draft/photos/shown')));await assertFails(getDoc(doc(db,'albums/missing/photos/shown')));await assertSucceeds(getDocs(query(collection(db,'albums/published/photos'),where('visible','==',true))));});
test('unverified admin token cannot access private records',async()=>{const c=env.authenticatedContext('unverified',{admin:true,email_verified:false});await assertFails(getDoc(doc(c.firestore(),'members/alice')));await assertFails(getDoc(doc(c.firestore(),'audit/a')));});
test('storage rejects ordinary uploads, nonexistent albums, unknown paths and disallowed MIME',async()=>{const bytes=new Uint8Array([1,2,3]);await assertFails(uploadBytes(ref(user('alice').storage(),'albums/published/originals/new'),bytes,{contentType:'image/png'}));await assertFails(uploadBytes(ref(admin().storage(),'albums/missing/originals/new'),bytes,{contentType:'image/png'}));await assertFails(uploadBytes(ref(admin().storage(),'albums/published/other/new'),bytes,{contentType:'image/png'}));await assertFails(uploadBytes(ref(admin().storage(),'albums/published/originals/new'),bytes,{contentType:'image/svg+xml'}));await assertSucceeds(uploadBytes(ref(admin().storage(),'albums/published/originals/shown'),bytes,{contentType:'image/png'}));await assertFails(uploadBytes(ref(admin().storage(),'albums/published/originals/shown'),bytes,{contentType:'image/png'}));await assertFails(uploadBytes(ref(admin().storage(),'albums/published/originals/shown'),new Uint8Array([9,8,7]),{contentType:'image/png'}));await assertSucceeds(getBytes(ref(anon().storage(),'albums/published/originals/shown')));});
test('storage protects draft albums and hidden originals',async()=>{const bytes=new Uint8Array([1,2,3]);await assertSucceeds(uploadBytes(ref(admin().storage(),'albums/draft/originals/shown'),bytes,{contentType:'image/png'}));await assertSucceeds(uploadBytes(ref(admin().storage(),'albums/published/originals/hidden'),bytes,{contentType:'image/png'}));await assertFails(getBytes(ref(anon().storage(),'albums/draft/originals/shown')));await assertFails(getBytes(ref(anon().storage(),'albums/published/originals/hidden')));await assertSucceeds(getBytes(ref(admin().storage(),'albums/draft/originals/shown')));});

test('member games and personal stats are private, and direct move/history writes are blocked',async()=>{await assertSucceeds(getDoc(doc(user('alice').firestore(),'games/game')));await assertFails(getDoc(doc(user('outsider').firestore(),'games/game')));await assertFails(getDoc(doc(anon().firestore(),'games/game')));await assertFails(setDoc(doc(user('alice').firestore(),'games/game'),{winnerUid:'alice'}));await assertFails(getDoc(doc(user('bob').firestore(),'memberStats/alice')));await assertSucceeds(getDoc(doc(user('alice').firestore(),'members/alice/practice/game')));await assertFails(getDoc(doc(user('bob').firestore(),'members/alice/practice/game')));await assertFails(getDocs(collection(anon().firestore(),'memberDirectory')));});

test('club ratings and bot records stay private and every client is denied rating writes',async()=>{
 await env.withSecurityRulesDisabled(async context=>{
  await setDoc(doc(context.firestore(),'memberStats/alice'),{clubRating:1016,ratedGames:1},{merge:true});
  await setDoc(doc(context.firestore(),'memberStats/alice/bots/babe'),{displayName:'Babe',wins:1,games:1});
 });
 for(const path of ['memberStats/alice','memberStats/alice/bots/babe','members/alice/practice/game']){
  await assertSucceeds(getDoc(doc(user('alice').firestore(),path)));
  await assertSucceeds(getDoc(doc(admin().firestore(),path)));
  await assertFails(getDoc(doc(user('bob').firestore(),path)));
  await assertFails(getDoc(doc(anon().firestore(),path)));
  for(const context of [anon(),user('alice'),user('bob'),admin()]){
   await assertFails(setDoc(doc(context.firestore(),path),{clubRating:9999,ratedGames:100,result:'win'},{merge:true}));
  }
 }
});

test('verified phone admin can read private records; an ordinary phone account or claimed number cannot',async()=>{
 const phone={phone_number:'+16505550101',firebase:{sign_in_provider:'phone'}};
 await assertSucceeds(getDoc(doc(env.authenticatedContext('phoneadmin',{...phone,admin:true}).firestore(),'members/alice')));
 await assertFails(getDoc(doc(env.authenticatedContext('phoneuser',phone).firestore(),'members/alice')));
 await assertFails(getDoc(doc(env.authenticatedContext('unverifiedphone',{admin:true,phone_number:'+16505550101',firebase:{sign_in_provider:'password'}}).firestore(),'members/alice')));
});

test('Chess.com directory profiles are shared only with verified approved members and admins',async()=>{
 const profile='https://www.chess.com/member/chess-friend';
 await env.withSecurityRulesDisabled(async context=>{
  const db=context.firestore();
  for(const [path,data] of Object.entries({
   'members/profile-declined':{uid:'profile-declined',status:'declined'},
   'members/profile-unverified':{uid:'profile-unverified',status:'approved'},
   'memberDirectory/chess-profile-active':{displayName:'Chess friend',active:true,chessComProfile:profile},
   'memberDirectory/chess-profile-inactive':{displayName:'Inactive member',active:false}
  }))await setDoc(doc(db,path),data);
 });
 const activePath='memberDirectory/chess-profile-active',inactivePath='memberDirectory/chess-profile-inactive';
 const approved=user('bob').firestore();
 const result=await assertSucceeds(getDoc(doc(approved,activePath)));
 if(result.data().chessComProfile!==profile)throw new Error('Approved members should receive the opted-in profile link.');
 await assertSucceeds(getDocs(query(collection(approved,'memberDirectory'),where('active','==',true))));
 await assertFails(getDoc(doc(approved,inactivePath)));
 await assertSucceeds(getDoc(doc(admin().firestore(),inactivePath)));
 const unverified=env.authenticatedContext('profile-unverified',{email_verified:false});
 for(const context of [anon(),user('alice'),user('profile-declined'),unverified]){
  await assertFails(getDoc(doc(context.firestore(),activePath)));
  await assertFails(getDocs(query(collection(context.firestore(),'memberDirectory'),where('active','==',true))));
 }
 for(const context of [anon(),user('bob'),admin()]){
  await assertFails(setDoc(doc(context.firestore(),activePath),{chessComProfile:profile},{merge:true}));
  await assertFails(setDoc(doc(context.firestore(),'members/bob'),{chessComProfile:profile},{merge:true}));
 }
});
