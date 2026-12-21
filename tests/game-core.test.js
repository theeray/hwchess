import test from 'node:test';import assert from 'node:assert/strict';import {createGame,gameAction,remainingMs,checkTimeout,normalizeSenderColor,challengePlayers} from '../functions/game-core.js';
const start=(mode='blitz')=>createGame({id:'test',whiteUid:'alice',blackUid:'bob',whiteName:'A',blackName:'B',mode},1000);
test('server checks ownership, turn order, move legality, and advances revision',()=>{let g=start();assert.throws(()=>gameAction(g,'outsider',{type:'move',uci:'e2e4'},2000));assert.throws(()=>gameAction(g,'bob',{type:'move',uci:'e7e5'},2000));assert.throws(()=>gameAction(g,'alice',{type:'move',uci:'e2e5'},2000));g=gameAction(g,'alice',{type:'move',uci:'e2e4'},5000);assert.equal(g.revision,1);assert.equal(g.whiteMs,178000);assert.equal(g.blackMs,180000);assert.equal(g.fen.split(' ')[1],'b');assert.equal(remainingMs(g,'b',10000),175000);});
test('clock cannot be avoided with a late move or changed by draw offers',()=>{let g=start();g=gameAction(g,'alice',{type:'offerDraw'},100000);assert.equal(g.turnStartedAt,1000);g=gameAction(g,'alice',{type:'move',uci:'e2e4'},182000);assert.equal(g.status,'completed');assert.equal(g.winnerUid,'bob');assert.equal(g.reason,'timeout');assert.equal(g.pgn,'');});
test('correspondence gives each player fourteen days for each move',()=>{let g=start('correspondence');const fourteen=14*86400000;assert.equal(g.whiteMs,fourteen);g=gameAction(g,'alice',{type:'move',uci:'e2e4'},1000+13*86400000);assert.equal(g.whiteMs,fourteen);assert.equal(remainingMs(g,'b',g.turnStartedAt+86400000),13*86400000);g=gameAction(g,'bob',{type:'move',uci:'e7e5'},g.turnStartedAt+86400000);assert.equal(remainingMs(g,'w',g.turnStartedAt),fourteen);});
test('untimed games never expire and only the recipient accepts a draw',()=>{let g=start('untimed');assert.equal(checkTimeout(g,1e12).status,'active');g=gameAction(g,'alice',{type:'offerDraw'},1e12);assert.throws(()=>gameAction(g,'alice',{type:'acceptDraw'},1e12));g=gameAction(g,'bob',{type:'acceptDraw'},1e12);assert.equal(g.status,'completed');assert.equal(g.winnerUid,null);assert.throws(()=>gameAction(g,'alice',{type:'resign'},1e12));});
test('Fool’s Mate ends once with the correct winner; no post-game mutation',()=>{let g=start('rapid');for(const [uid,uci] of [['alice','f2f3'],['bob','e7e5'],['alice','g2g4'],['bob','d8h4']])g=gameAction(g,uid,{type:'move',uci},g.turnStartedAt+1000);assert.equal(g.status,'completed');assert.equal(g.winnerUid,'bob');assert.equal(g.reason,'checkmate');assert.throws(()=>gameAction(g,'alice',{type:'move',uci:'e2e4'},10000));});
test('threefold repetition uses full history, including after reconnection',()=>{let g=start('untimed');for(const uci of ['g1f3','g8f6','f3g1','f6g8','g1f3','g8f6','f3g1','f6g8'])g=gameAction(JSON.parse(JSON.stringify(g)),g.fen.split(' ')[1]==='w'?'alice':'bob',{type:'move',uci},g.turnStartedAt+1000);assert.equal(g.status,'completed');assert.equal(g.reason,'threefold-repetition');});

test('new challenges default to White and reject every unsupported color or fake time-control key',()=>{
 assert.equal(normalizeSenderColor(), 'w');assert.equal(normalizeSenderColor('w'),'w');assert.equal(normalizeSenderColor('b'),'b');
 for(const color of ['random','white','black','',null,false,0,[],{}])assert.throws(()=>normalizeSenderColor(color));
 for(const mode of ['__proto__','constructor','missing'])assert.throws(()=>start(mode),/supported time control/);
});

test('both chosen sides map names, first turn, clocks and resignation to the correct members',()=>{
 const original={fromUid:'challenger',toUid:'recipient',fromName:'Challenger C',toName:'Recipient R'};
 for(const senderColor of ['w','b']){
  const invitation={...original,senderColor},snapshot=structuredClone(invitation),players=challengePlayers(invitation);
  assert.equal(players.senderColor,senderColor);
  assert.equal(players.whiteUid,senderColor==='w'?'challenger':'recipient');assert.equal(players.blackUid,senderColor==='w'?'recipient':'challenger');
  assert.equal(players.whiteName,senderColor==='w'?'Challenger C':'Recipient R');assert.equal(players.blackName,senderColor==='w'?'Recipient R':'Challenger C');
  let game=createGame({id:'chosen-color',...players,mode:'blitz'},1000);
  assert.deepEqual(game.participantUids,[players.whiteUid,players.blackUid]);assert.equal(game.fen.split(' ')[1],'w');
  assert.equal(game.whiteMs,180000);assert.equal(game.blackMs,180000);
  assert.throws(()=>gameAction(game,players.blackUid,{type:'move',uci:'e7e5'},2000),/other player/);
  assert.throws(()=>gameAction(game,'outsider',{type:'move',uci:'e2e4'},2000),/not a player/);
  game=gameAction(game,players.whiteUid,{type:'move',uci:'e2e4'},5000);
  assert.equal(game.whiteMs,178000);assert.equal(game.blackMs,180000);assert.equal(game.fen.split(' ')[1],'b');
  game=gameAction(game,players.blackUid,{type:'move',uci:'e7e5'},10000);
  assert.equal(game.whiteMs,178000);assert.equal(game.blackMs,177000);assert.equal(game.fen.split(' ')[1],'w');
  game=gameAction(game,'challenger',{type:'resign'},11000);
  assert.equal(game.status,'completed');assert.equal(game.winnerUid,'recipient');assert.equal(game.reason,'resignation');
  assert.deepEqual(invitation,snapshot,'Resolving an invitation must not mutate its stored choice.');
 }
});

test('legacy invitations use an explicitly supplied random result and cannot override a stored choice',()=>{
 const legacy={fromUid:'a',toUid:'b',fromName:'A',toName:'B'};
 assert.throws(()=>challengePlayers(legacy),/Choose White or Black/);
 assert.equal(challengePlayers(legacy,'w').whiteUid,'a');assert.equal(challengePlayers(legacy,'b').whiteUid,'b');
 assert.equal(challengePlayers({...legacy,senderColor:'b'},'w').whiteUid,'b');
 assert.throws(()=>challengePlayers({...legacy,senderColor:null},'w'),/Choose White or Black/);
 assert.equal(Object.hasOwn(legacy,'senderColor'),false);
});
