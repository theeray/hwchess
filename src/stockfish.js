import {DEFAULT_POSITION} from 'chess.js';
import {BOT_LEVELS,legalMove,moveUci} from './play-rules.js';
import {nahoyModelStatus,selectNahoyBookMove} from './nahoy.js';

const closedError=()=>Object.assign(new Error('Computer game closed.'),{name:'AbortError'});
const randomFraction=()=>crypto.getRandomValues(new Uint32Array(1))[0]/4294967296;

export class ComputerOpponent {
 constructor({createWorker,random=randomFraction}={}){
  this.worker=null;this.waiter=null;this.ready=null;this.initReject=null;this.initTimer=null;this.closed=false;this.options=new Map();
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
     const option=line.match(/^option name (.+?) type (\w+)(.*)$/);
     if(option)this.options.set(option[1],{type:option[2],min:Number(option[3].match(/\bmin (-?\d+)/)?.[1]),max:Number(option[3].match(/\bmax (-?\d+)/)?.[1])});
     if(line==='uciok'){this.worker.postMessage('setoption name Hash value 16');this.worker.postMessage('isready');}
     if(line==='readyok'){clearTimeout(this.initTimer);this.initReject=null;resolve();}
     if(line.startsWith('bestmove ')&&this.waiter){
      const waiter=this.waiter;this.waiter=null;clearTimeout(waiter.timer);
      waiter.resolve(line.split(' ')[1]);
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
  if(this.closed)throw closedError();
  if(this.waiter)throw new Error('The computer is already choosing a move.');
  const legal=chess.moves({verbose:true});
  if(!legal.length)throw new Error('This game has no legal moves left.');
  if(bot==='nahoy'){
   const status=nahoyModelStatus(model);
   if(!status.ready)throw new Error(status.reason||'Nahoy’s game model is not available yet.');
   // Preserve Yohan's eligible recorded choices in every phase before starting any engine search.
   const observed=selectNahoyBookMove(chess,model,this.random);
   if(observed)return observed;
  }
  await this.init();
  if(this.closed)throw closedError();
  if(this.waiter)throw new Error('The computer is already choosing a move.');
  if(level.elo){
   const limit=this.options.get('UCI_LimitStrength'),elo=this.options.get('UCI_Elo');
   if(limit?.type!=='check'||elo?.type!=='spin'||!(elo.min<=level.elo&&elo.max>=level.elo))throw new Error('This chess engine does not support Nahoy’s 1760 strength target. Reload to update the engine.');
  }
  // Reset every search so a previous opponent's limit cannot leak into another bot.
  if(this.options.has('UCI_LimitStrength'))this.worker.postMessage('setoption name UCI_LimitStrength value false');
  this.worker.postMessage(`setoption name Skill Level value ${level.skill}`);
  if(level.elo){this.worker.postMessage(`setoption name UCI_Elo value ${level.elo}`);this.worker.postMessage('setoption name UCI_LimitStrength value true');}
  this.worker.postMessage('setoption name MultiPV value 1');
  const history=chess.history({verbose:true}),initial=history[0]?.before||chess.fen();
  // Send the full history so the engine can recognize repetitions, including games started from a FEN.
  this.worker.postMessage(`position ${initial===DEFAULT_POSITION?'startpos':'fen '+initial}${history.length?' moves '+history.map(moveUci).join(' '):''}`);
  let uci=await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{this.rejectMove(new Error('The opponent stopped responding. Reload to resume the game.'));},15000);
   this.waiter={resolve,reject,timer};
   this.worker.postMessage(level.elo?`go movetime ${level.time}`:`go depth ${level.depth} movetime ${level.time}`);
  });
  if(this.closed)throw closedError();
  // Native bestmove already contains Stockfish's strength choice; resampling PVs would override it.
  if(level.randomChance&&this.random()<level.randomChance)uci=moveUci(legal[Math.min(legal.length-1,Math.floor(this.random()*legal.length))]);
  if(!legalMove(chess,uci))throw new Error('The computer returned an invalid move. Please start a new game.');
  return uci;
 }
 destroy(){
  if(this.closed)return;
  this.closed=true;clearTimeout(this.initTimer);this.initReject?.(closedError());this.initReject=null;this.rejectMove(closedError());
  this.worker?.terminate();this.worker=null;this.ready=null;
 }
}
