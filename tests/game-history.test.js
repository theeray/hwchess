import test from 'node:test';
import assert from 'node:assert/strict';
import {practiceOwner,createPracticeGame,canResumePractice,canSyncPractice,practiceSavePayload,gameTime,upsertPracticeHistory,pendingPracticeGames,mergePracticeHistory,summarizePractice,syncPracticeQueue} from '../src/game-history.js';

const completed=(id,ownerUid='member-a',extra={})=>({...createPracticeGame({id,bot:'babe',ownerUid,now:'2027-01-01'}),pgn:'1. e4 e5',status:'completed',result:'loss',resigned:true,reason:'resignation',completedAt:'2027-01-02T12:00:00Z',...extra});
const deferred=()=>{let resolve;const promise=new Promise(done=>resolve=done);return {promise,resolve};};
const confirmed={saved:true,result:'loss',reason:'resignation',rated:true,rating:{before:1000,after:997,delta:-3,games:1,provisional:true}};

test('only an approved verified account owns a new game; guest and other-account games cannot resume as that member',()=>{
 const session={configured:true,verified:true,member:{status:'approved'},user:{uid:'member-a'}};
 assert.equal(practiceOwner(session),'member-a');
 for(const changed of [{configured:false},{verified:false},{member:{status:'pending'}},{user:null}])assert.equal(practiceOwner({...session,...changed}),null);
 const owned=createPracticeGame({id:'owned',bot:'paul',ownerUid:'member-a'}),guest=createPracticeGame({id:'guest',bot:'paul'});
 assert.equal(canResumePractice(owned,'paul','member-a'),true);assert.equal(canResumePractice(owned,'paul','member-b'),false);assert.equal(canResumePractice(guest,'paul','member-a'),false);
 assert.equal(canResumePractice({...guest,ownerUid:undefined},'paul',null),true);
 assert.equal(canResumePractice({...owned,status:'completed'},'paul','member-a'),false);
});

test('sync payload requires the original owner, a finished game and actual moves',()=>{
 const game=completed('owned');assert.equal(canSyncPractice(game,'member-a'),true);
 assert.equal(practiceSavePayload(game,'member-a').ownerUid,'member-a');assert.equal(practiceSavePayload(game,'member-a').id,'owned');
 for(const [record,uid]of [[completed('guest',null),'member-a'],[game,'member-b'],[{...game,status:'active'},'member-a'],[{...game,pgn:''},'member-a'],[{...game,saved:true},'member-a']]){assert.equal(canSyncPractice(record,uid),false);assert.throws(()=>practiceSavePayload(record,uid));}
});

test('pending history survives the normal limit, deduplicates by owner and id, and orders retries by completion',()=>{
 let history=Array.from({length:105},(_,index)=>completed('saved-'+index,'member-a',{saved:true}));
 history=upsertPracticeHistory(history,completed('pending-1'));history=upsertPracticeHistory(history,completed('pending-2','member-a',{completedAt:'2027-01-01'}));
 assert.equal(history.filter(game=>game.saved).length,100);assert.equal(history.filter(game=>!game.saved).length,2);
 history=upsertPracticeHistory(history,completed('pending-1','member-a',{syncStatus:'failed'}));assert.equal(history.filter(game=>game.id==='pending-1').length,1);
 history=upsertPracticeHistory(history,completed('pending-1','member-b'));assert.equal(history.filter(game=>game.id==='pending-1').length,2);
 assert.deepEqual(pendingPracticeGames(history,'member-a').map(game=>game.id),['pending-2','pending-1']);
});

test('cloud history wins deduplication and member/guest histories never cross accounts',()=>{
 const local=[completed('same','member-a',{result:'win'}),completed('pending'),completed('other','member-b'),completed('guest',null)];
 const remote=[{id:'same',bot:'babe',result:'loss',completedAtMs:1800000000000,pgn:'1. e4 e5',rating:confirmed.rating}];
 const member=mergePracticeHistory(local,remote,'member-a');assert.equal(member.length,2);assert.equal(member.find(game=>game.id==='same').result,'loss');assert.equal(member.find(game=>game.id==='same').saved,true);
 assert.deepEqual(mergePracticeHistory(local,[],null).map(game=>game.id),['guest']);assert.deepEqual(mergePracticeHistory(local,[],'member-b').map(game=>game.id),['other']);
});

test('session summaries count finished win/loss/draw records per bot and omit unfinished games',()=>{
 const summary=summarizePractice([completed('win',null,{result:'win'}),completed('loss',null),completed('draw',null,{bot:'paul',result:'draw'}),{...completed('unfinished',null,{result:'win'}),status:'active'}]);
 assert.deepEqual(summary,{games:3,wins:1,losses:1,draws:1,byBot:{babe:{games:2,wins:1,losses:1,draws:0},paul:{games:1,wins:0,losses:0,draws:1}}});
 assert.equal(gameTime({createdAt:{seconds:10}}),10000);assert.equal(gameTime({createdAt:{toMillis:()=>123}}),123);
});

test('a failed owned result stays pending while other results save, then retries the same stable id',async()=>{
 let history=[completed('retry-fails'),completed('retry-saves')],fail=true;const calls=[];
 const options={uid:'member-a',getUid:()=> 'member-a',readHistory:()=>history,writeHistory:next=>history=next,save:async payload=>{calls.push(payload.id);if(payload.id==='retry-fails'&&fail)throw new Error('Offline');return confirmed;}};
 assert.deepEqual(await syncPracticeQueue(options),{saved:1,failed:1});assert.equal(history.find(game=>game.id==='retry-fails').syncStatus,'failed');assert.equal(history.find(game=>game.id==='retry-saves').rating.delta,-3);
 fail=false;assert.deepEqual(await syncPracticeQueue(options),{saved:1,failed:0});assert.deepEqual(calls,['retry-fails','retry-saves','retry-fails']);assert.ok(history.every(game=>game.saved));
});

test('concurrent retry entry points share one in-flight save',async()=>{
 let history=[completed('inflight')],calls=0;const response=deferred();
 const options={uid:'member-a',getUid:()=> 'member-a',readHistory:()=>history,writeHistory:next=>history=next,save:()=>{calls++;return response.promise;}};
 const first=syncPracticeQueue(options),second=syncPracticeQueue(options);assert.equal(calls,1);response.resolve(confirmed);await Promise.all([first,second]);assert.equal(calls,1);assert.equal(history.length,1);assert.equal(history[0].saved,true);
});

test('account changes stop remaining uploads; late responses update only their captured owner/id',async()=>{
 let uid='member-a',history=[completed('old-first'),completed('old-second')];const response=deferred(),calls=[];
 const task=syncPracticeQueue({uid:'member-a',getUid:()=>uid,readHistory:()=>history,writeHistory:next=>history=next,save:payload=>{calls.push(payload.id);return response.promise;}});
 uid='member-b';const newer=completed('new-game','member-b',{result:'win'});history=upsertPracticeHistory(history,newer);response.resolve(confirmed);await task;
 assert.deepEqual(calls,['old-first']);assert.deepEqual(history.find(game=>game.id==='new-game'),newer);assert.equal(history.find(game=>game.id==='old-second').saved,false);assert.equal(history.find(game=>game.id==='old-first').ownerUid,'member-a');
 assert.deepEqual(await syncPracticeQueue({uid:'member-a',getUid:()=>uid}),{saved:0,failed:0});
});

test('a response without save confirmation does not invent saved status or a rating',async()=>{
 let history=[completed('unconfirmed')];await syncPracticeQueue({uid:'member-a',getUid:()=> 'member-a',readHistory:()=>history,writeHistory:next=>history=next,save:async()=>({result:'loss'})});
 assert.equal(history[0].saved,false);assert.equal(history[0].syncStatus,'failed');assert.equal(history[0].rating,undefined);
});
