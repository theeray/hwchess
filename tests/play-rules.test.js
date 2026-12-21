import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {BOT_LEVELS,legalMove,promotionRequest,promotionUci,currentGameMatches} from '../src/play-rules.js';
import {ComputerOpponent} from '../src/stockfish.js';
import {buildNahoyModel} from '../src/nahoy.js';

const nativeOptions=[
 'option name UCI_LimitStrength type check default false',
 'option name UCI_Elo type spin default 1320 min 1320 max 3190'
];
function nahoyModel(now=new Date()){
 const chess=new Chess();chess.setHeader('White','Yoham_123');chess.setHeader('Black','Opponent');
 for(const move of ['e4','e5','Nf3','Nc6'])chess.move(move);chess.setHeader('Result','1-0');
 return buildNahoyModel([{rules:'chess',pgn:chess.pgn(),end_time:Math.floor(now.getTime()/1000)-60,white:{username:'Yoham_123'},black:{username:'Opponent'}}],'Yoham_123',{now});
}
function offBook(){const chess=new Chess();chess.move('d4');return chess;}

class FakeWorker {
 constructor({handshake=true,options=nativeOptions}={}){this.commands=[];this.handshake=handshake;this.options=options;this.started=this.nextSearch();}
 nextSearch(){return new Promise(resolve=>{this.onStart=resolve;});}
 postMessage(command){this.commands.push(command);if(this.handshake&&command==='uci')queueMicrotask(()=>this.emit([...this.options,'uciok'].join('\n')));if(this.handshake&&command==='isready')queueMicrotask(()=>this.emit('readyok'));if(command.startsWith('go '))this.onStart();}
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
 assert.equal(await reply,'a7a8n');assert.ok(worker.commands.includes('position fen '+chess.fen()));engine.destroy();
});
test('Nahoy uses a supported native 1760 target without a depth cap and preserves strength-limited bestmove',async()=>{
 const worker=new FakeWorker(),engine=new ComputerOpponent({createWorker:()=>worker,random:()=>0}),chess=offBook();
 const pending=engine.move(chess,'nahoy',nahoyModel());await worker.started;
 const position=worker.commands.findIndex(command=>command.startsWith('position '));
 assert.deepEqual(worker.commands.slice(position-5,position),[
  'setoption name UCI_LimitStrength value false','setoption name Skill Level value 20',
  'setoption name UCI_Elo value 1760','setoption name UCI_LimitStrength value true','setoption name MultiPV value 1'
 ]);
 assert.equal(worker.commands.at(-1),'go movetime 3000');
 assert.equal(BOT_LEVELS.nahoy.elo,1760);assert.equal(BOT_LEVELS.nahoy.depth,undefined);
 worker.emit('info depth 12 multipv 1 score cp 50 pv e7e5');
 worker.emit('info depth 12 multipv 2 score cp 20 pv d7d5');
 worker.emit('bestmove a7a6');
 assert.equal(await pending,'a7a6','native bestmove, rather than the strongest PV or a style-weighted replacement');engine.destroy();
});
test('switching between Nahoy and the other bots resets native strength limits and skill on every search',async()=>{
 const worker=new FakeWorker(),engine=new ComputerOpponent({createWorker:()=>worker}),model=nahoyModel();
 for(const bot of ['nahoy','paul','nahoy','lucette','babe']){
  const start=worker.commands.length,began=worker.nextSearch(),pending=engine.move(offBook(),bot,model);await began;
  const commands=worker.commands.slice(start),limited=bot==='nahoy';
  assert.ok(commands.includes('setoption name UCI_LimitStrength value false'));
  assert.ok(commands.includes(`setoption name Skill Level value ${BOT_LEVELS[bot].skill}`));
  assert.equal(commands.includes('setoption name UCI_LimitStrength value true'),limited);
  assert.equal(commands.filter(command=>command==='setoption name MultiPV value 1').length,1);
  assert.equal(commands.some(command=>command.includes('MultiPV value 8')),false);
  worker.emit('bestmove a7a6');await pending;
 }
 engine.destroy();
});
test('Nahoy returns an eligible observed choice before loading or searching the engine',async()=>{
 let created=false;const engine=new ComputerOpponent({createWorker:()=>{created=true;throw new Error('Book moves need no worker');},random:()=>0});
 assert.equal(await engine.move(new Chess(),'nahoy',nahoyModel()),'e2e4');assert.equal(created,false);engine.destroy();
});
test('Nahoy rejects missing or expired game data instead of silently pretending to use a profile',async()=>{
 let created=false;const engine=new ComputerOpponent({createWorker:()=>{created=true;throw new Error('No data');}});
 await assert.rejects(engine.move(offBook(),'nahoy',null),/unavailable/);
 await assert.rejects(engine.move(offBook(),'nahoy',nahoyModel(new Date('2020-01-01'))),/past 12 months/);
 assert.equal(created,false);engine.destroy();
});
test('Nahoy refuses engines whose advertised options cannot support the 1760 target',async()=>{
 for(const options of [[],[nativeOptions[0],nativeOptions[1].replace('min 1320','min 1800')]]){
  const worker=new FakeWorker({options}),engine=new ComputerOpponent({createWorker:()=>worker});
  await assert.rejects(engine.move(offBook(),'nahoy',nahoyModel()),/does not support.*1760/);
  assert.equal(worker.commands.some(command=>command.startsWith('go ')),false);engine.destroy();
 }
});
test('engine receives standard-game move history so repetitions remain visible to search',async()=>{
 const chess=new Chess();for(const move of ['Nf3','Nf6','Ng1','Ng8'])chess.move(move);
 const worker=new FakeWorker(),engine=new ComputerOpponent({createWorker:()=>worker});
 const pending=engine.move(chess,'paul');await worker.started;
 assert.ok(worker.commands.includes('position startpos moves g1f3 g8f6 f3g1 f6g8'));
 worker.emit('bestmove e2e4');assert.equal(await pending,'e2e4');engine.destroy();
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
