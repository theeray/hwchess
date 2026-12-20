import {BOT_LEVELS,legalMove,moveUci} from './play-rules.js';
import {selectNahoyMove} from './nahoy.js';

const closedError=()=>Object.assign(new Error('Computer game closed.'),{name:'AbortError'});
const randomFraction=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;

export class ComputerOpponent {
 constructor({createWorker,random=randomFraction}={}){
  this.worker=null;this.waiter=null;this.ready=null;this.initReject=null;this.initTimer=null;this.closed=false;
  this.createWorker=createWorker||(()=>new Worker(import.meta.env.BASE_URL+'engine/stockfish-19-lite-single.js'));
  this.random=random;
 }
 async init(){
  if(this.closed)throw closedError();
  if(this.ready)return this.ready;
  this.worker=this.createWorker();
  this.ready=new Promise((resolve,reject)=>{
   this.initReject=reject;
   const fail=error=>{clearTimeout(this.initTimer);this.initReject=null;reject(error);};
   this.initTimer=setTimeout(()=>fail(new Error('The chess engine took too long to load. Reload and try again.')),30000);
   this.worker.onerror=()=>{
    const error=new Error('The chess engine could not load. Please try another browser or reload.');
    fail(error);this.rejectMove(error);
   };
   this.worker.onmessage=event=>{
    if(this.closed)return;
    for(const line of String(event.data).split('\n')){
     if(line==='uciok'){this.worker.postMessage('setoption name Hash value 16');this.worker.postMessage('isready');}
     if(line==='readyok'){clearTimeout(this.initTimer);this.initReject=null;resolve();}
     if(line.startsWith('info ')&&this.waiter){
      const pv=line.match(/\bpv\s+([a-h][1-8][a-h][1-8][qrbn]?)/),rank=Number(line.match(/\bmultipv\s+(\d+)/)?.[1]||1),cp=line.match(/\bscore cp (-?\d+)/),mate=line.match(/\bscore mate (-?\d+)/);
      if(pv)this.waiter.candidates.set(rank,{uci:pv[1],scoreCp:cp?Number(cp[1]):mate?(Number(mate[1])>0?100000:-100000):undefined});
     }
     if(line.startsWith('bestmove ')&&this.waiter){
      const waiter=this.waiter;this.waiter=null;clearTimeout(waiter.timer);
      waiter.resolve({best:line.split(' ')[1],candidates:[...waiter.candidates.entries()].sort((a,b)=>a[0]-b[0]).map(([,move])=>move)});
     }
    }
   };
   this.worker.postMessage('uci');
  });
  return this.ready;
 }
 rejectMove(error){if(this.waiter){clearTimeout(this.waiter.timer);this.waiter.reject(error);this.waiter=null;}}
 async move(chess,bot,model=null){
  const level=BOT_LEVELS[bot];
  if(!level)throw new Error('Choose a computer opponent.');
  await this.init();
  if(this.closed)throw closedError();
  if(this.waiter)throw new Error('The computer is already choosing a move.');
  const legal=chess.moves({verbose:true});
  if(!legal.length)throw new Error('This game has no legal moves left.');
  if(bot==='nahoy'&&!model)throw new Error('Nahoy’s game model is not available yet.');
  this.worker.postMessage(`setoption name Skill Level value ${level.skill}`);
  this.worker.postMessage(`setoption name MultiPV value ${bot==='nahoy'?8:1}`);
  this.worker.postMessage('position fen '+chess.fen());
  const result=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{this.rejectMove(new Error('The opponent stopped responding. Reload to resume the game.'));},15000);
   this.waiter={resolve,reject,timer,candidates:new Map()};
   this.worker.postMessage(`go depth ${level.depth} movetime ${level.time}`);
  });
  if(this.closed)throw closedError();
  let uci=result.best;
  if(bot==='nahoy')uci=selectNahoyMove(chess,result.candidates.length?result.candidates:[{uci:result.best}],model,this.random);
  else if(level.randomChance&&this.random()<level.randomChance)uci=moveUci(legal[Math.min(legal.length-1,Math.floor(this.random()*legal.length))]);
  if(!legalMove(chess,uci))throw new Error('The computer returned an invalid move. Please start a new game.');
  return uci;
 }
 destroy(){
  if(this.closed)return;
  this.closed=true;clearTimeout(this.initTimer);this.initReject?.(closedError());this.initReject=null;this.rejectMove(closedError());
  this.worker?.terminate();this.worker=null;this.ready=null;
 }
}
