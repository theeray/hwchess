import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {BOT_LEVELS,legalMove,promotionRequest,promotionUci,currentGameMatches} from '../src/play-rules.js';
import {ComputerOpponent} from '../src/stockfish.js';

class FakeWorker {
 constructor({handshake=true}={}){this.commands=[];this.handshake=handshake;this.started=new Promise(resolve=>{this.onStart=resolve;});}
 postMessage(command){this.commands.push(command);if(this.handshake&&command==='uci')queueMicrotask(()=>this.emit('uciok'));if(this.handshake&&command==='isready')queueMicrotask(()=>this.emit('readyok'));if(command.startsWith('go '))this.onStart();}
 emit(data){this.onmessage?.({data});}
 terminate(){this.terminated=true;}
}

for(const [color,fen,from,to] of [['white','4k3/P7/8/8/8/8/8/4K3 w - - 0 1','a7','a8'],['black','4k3/8/8/8/8/8/p7/4K3 b - - 0 1','a2','a1']]){
 test(`${color} promotion requires an explicit legal queen, rook, bishop or knight choice`,()=>{
  const chess=new Chess(fen),before=chess.fen(),request=promotionRequest(chess,from,to);
  assert.deepEqual(request.choices,['q','r','b','n']);assert.equal(chess.fen(),before,'opening or cancelling the picker does not play the move');
  assert.equal(legalMove(chess,from+to),null,'no implicit queen promotion');
  for(const piece of request.choices){const copy=new Chess(fen);const uci=promotionUci(copy,request,piece);copy.move({from,to,promotion:uci[4]});assert.equal(copy.get(to).type,piece);}
  assert.throws(()=>promotionUci(chess,request,'k'));
 });
}
test('capture promotion is offered and a choice from a stale position is rejected',()=>{
 const chess=new Chess('1r2k3/P7/8/8/8/8/8/4K3 w - - 0 1');
 const request=promotionRequest(chess,'a7','b8');assert.equal(promotionUci(chess,request,'n'),'a7b8n');
 chess.move('Ke2');assert.throws(()=>promotionUci(chess,request,'q'));
});
test('computer replies are accepted only for the same active game, generation, and position',()=>{
 const chess=new Chess(),game={id:'one',status:'active'},fen=chess.fen();
 assert.equal(currentGameMatches(1,1,game,game,fen,chess),true);
 assert.equal(currentGameMatches(1,2,game,game,fen,chess),false);
 assert.equal(currentGameMatches(1,1,game,{...game,id:'two'},fen,chess),false);
 chess.move('e4');assert.equal(currentGameMatches(1,1,game,game,fen,chess),false);
 game.status='completed';assert.equal(currentGameMatches(1,1,game,game,chess.fen(),chess),false);
});
test('relaxed Lucette and Paul levels stay ordered below their earlier strengths',()=>{
 assert.ok(BOT_LEVELS.babe.depth<BOT_LEVELS.lucette.depth);
 assert.ok(BOT_LEVELS.lucette.depth<BOT_LEVELS.paul.depth);
 assert.ok(BOT_LEVELS.lucette.skill<BOT_LEVELS.paul.skill);
 assert.ok(BOT_LEVELS.lucette.skill<7&&BOT_LEVELS.lucette.depth<9);
 assert.ok(BOT_LEVELS.paul.skill<20&&BOT_LEVELS.paul.depth<16);
});
test('computer engine preserves an underpromotion instead of replacing it with a queen',async()=>{
 const chess=new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1'),worker=new FakeWorker(),engine=new ComputerOpponent({createWorker:()=>worker,random:()=>0.99});
 const reply=engine.move(chess,'paul');await worker.started;worker.emit('bestmove a7a8n');
 assert.equal(await reply,'a7a8n');engine.destroy();
});
test('destroying a loading engine rejects the pending request and never starts a search',async()=>{
 const worker=new FakeWorker({handshake:false}),engine=new ComputerOpponent({createWorker:()=>worker});
 const pending=engine.move(new Chess(),'lucette');engine.destroy();
 await assert.rejects(pending,{name:'AbortError'});worker.emit('uciok');worker.emit('readyok');
 assert.ok(worker.terminated);assert.equal(worker.commands.some(command=>command.startsWith('go ')),false);
});
test('destroying a searching engine rejects its pending reply and ignores late messages',async()=>{
 const worker=new FakeWorker(),engine=new ComputerOpponent({createWorker:()=>worker});
 const pending=engine.move(new Chess(),'lucette');await worker.started;engine.destroy();worker.emit('bestmove e2e4');
 await assert.rejects(pending,{name:'AbortError'});await assert.rejects(engine.move(new Chess(),'paul'),{name:'AbortError'});
});
