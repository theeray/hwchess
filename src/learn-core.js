import {Chess} from 'chess.js';

export const LEARN_PROGRESS_KEY='headwaters-opening-lessons-v1';
const compiled=new WeakMap();
const uci=move=>move.from+move.to+(move.promotion||'');

export function compileLessonLine(line){
 if(compiled.has(line))return compiled.get(line);
 if(!Array.isArray(line?.moves)||!line.moves.length)throw new Error('This lesson needs a legal example line.');
 const chess=new Chess(),steps=[];
 for(const entry of line.moves){
  const before=chess.fen(),move=chess.move(entry.san);
  if(!move)throw new Error('This lesson contains an unavailable move.');
  steps.push({...entry,san:move.san,uci:uci(move),color:move.color,from:move.from,to:move.to,before,after:chess.fen()});
 }
 const result={steps,length:steps.length};compiled.set(line,result);return result;
}

export function lessonPosition(line,ply=0){
 const sequence=compileLessonLine(line);
 if(!Number.isInteger(ply)||ply<0||ply>sequence.length)throw new Error('Choose an available lesson move.');
 const chess=new Chess();
 for(const move of sequence.steps.slice(0,ply))chess.move(move.san);
 return chess;
}

export function practiceStep(line,ply,color){
 const sequence=compileLessonLine(line);
 if(!['w','b'].includes(color)||!Number.isInteger(ply)||ply<0||ply>sequence.length)throw new Error('Choose a valid practice position.');
 const step=sequence.steps[ply];
 return step?{kind:step.color===color?'learner':'reply',step}:{kind:'complete',step:null};
}

// A rejected guess never changes the teaching position, including legal alternatives.
export function gradeLessonMove(chess,moveUci,accepted){
 const move=chess.moves({verbose:true}).find(move=>uci(move)===moveUci);
 return {legal:!!move,correct:!!move&&accepted.includes(moveUci),san:move?.san||null,uci:move?uci(move):null};
}

export function questionPosition(lesson,question){
 const line=lesson.lines.find(line=>line.id===question.lineId);
 if(!line)throw new Error('This question’s example line is unavailable.');
 return lessonPosition(line,question.ply);
}

export function emptyLearnProgress(){return {version:1,explored:[],practiced:[],solved:[]};}
const progressKinds=['explored','practiced','solved'];
const validKey=value=>typeof value==='string'&&/^[a-z0-9-]+\/[a-z0-9-]+$/.test(value)&&value.length<=150;
export function readLearnProgress(storage){
 try{
  const saved=JSON.parse(storage?.getItem(LEARN_PROGRESS_KEY)||'null');
  if(saved?.version!==1)return emptyLearnProgress();
  return Object.fromEntries([['version',1],...progressKinds.map(kind=>[kind,[...new Set(Array.isArray(saved[kind])?saved[kind].filter(validKey):[])].slice(0,200)])]);
 }catch{return emptyLearnProgress();}
}
export function markLearnProgress(progress,kind,key){
 if(!progressKinds.includes(kind)||!validKey(key))throw new Error('Choose a valid lesson milestone.');
 return {...progress,[kind]:[...new Set([...progress[kind],key])].slice(-200)};
}
