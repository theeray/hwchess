import test from 'node:test';
import assert from 'node:assert/strict';
import {Chess} from 'chess.js';
import {LEARN_PROGRESS_KEY,compileLessonLine,lessonPosition,practiceStep,gradeLessonMove,questionPosition,emptyLearnProgress,readLearnProgress,markLearnProgress} from '../src/learn-core.js';

const line={id:'main',moves:[{san:'e4',why:'Claim central space.'},{san:'c5',why:'Challenge the center from the side.'},{san:'Nf3',why:'Develop a knight.'},{san:'d6',why:'Support the center.'}]};

test('lesson replay preserves legal move history and rejects unavailable positions or SAN',()=>{
 const compiled=compileLessonLine(line);
 assert.deepEqual(compiled.steps.map(move=>move.uci),['e2e4','c7c5','g1f3','d7d6']);
 const before=lessonPosition(line,1),after=lessonPosition(line,4);
 assert.deepEqual(before.history(),['e4']);
 assert.deepEqual(after.history(),['e4','c5','Nf3','d6']);
 assert.equal(before.turn(),'b');
 assert.equal(lessonPosition(line,0).fen(),new Chess().fen());
 assert.throws(()=>lessonPosition(line,-1));assert.throws(()=>lessonPosition(line,5));
 assert.throws(()=>compileLessonLine({moves:[{san:'e5'}]}));
});

test('Black practice starts with an opponent reply and only asks for Black’s moves',()=>{
 assert.equal(practiceStep(line,0,'b').kind,'reply');
 assert.equal(practiceStep(line,1,'b').kind,'learner');
 assert.equal(practiceStep(line,1,'b').step.uci,'c7c5');
 assert.equal(practiceStep(line,2,'b').kind,'reply');
 assert.equal(practiceStep(line,3,'b').kind,'learner');
 assert.equal(practiceStep(line,4,'b').kind,'complete');
 assert.equal(practiceStep(line,0,'w').kind,'learner');
 assert.throws(()=>practiceStep(line,0,'x'));
});

test('lesson grading distinguishes incorrect legal ideas from illegal moves without changing the position',()=>{
 const chess=new Chess(),fen=chess.fen();
 assert.deepEqual(gradeLessonMove(chess,'e2e4',['e2e4']),{legal:true,correct:true,san:'e4',uci:'e2e4'});
 assert.equal(gradeLessonMove(chess,'d2d4',['e2e4']).legal,true);
 assert.equal(gradeLessonMove(chess,'d2d4',['e2e4']).correct,false);
 assert.deepEqual(gradeLessonMove(chess,'e2e5',['e2e4']),{legal:false,correct:false,san:null,uci:null});
 assert.equal(chess.fen(),fen);assert.equal(chess.history().length,0);
});

test('question positions derive from their own line and permit explicit alternate answers',()=>{
 const lesson={lines:[line,{id:'other',moves:[{san:'d4'},{san:'d5'}]}]};
 const chess=questionPosition(lesson,{lineId:'main',ply:2});
 assert.deepEqual(chess.history(),['e4','c5']);
 assert.equal(gradeLessonMove(chess,'g1f3',['g1f3','b1c3']).correct,true);
 assert.equal(gradeLessonMove(chess,'b1c3',['g1f3','b1c3']).correct,true);
 assert.equal(questionPosition(lesson,{lineId:'other',ply:1}).history()[0],'d4');
 assert.throws(()=>questionPosition(lesson,{lineId:'missing',ply:0}));
});

test('browser learning marks stay separate by lesson and ignore malformed saved data',()=>{
 const original=emptyLearnProgress(),first=markLearnProgress(original,'practiced','sicilian/main');
 const second=markLearnProgress(first,'practiced','london/main');
 assert.deepEqual(original.practiced,[]);assert.deepEqual(second.practiced,['sicilian/main','london/main']);
 assert.equal(markLearnProgress(second,'practiced','sicilian/main').practiced.length,2);
 const stored={getItem:key=>{assert.equal(key,LEARN_PROGRESS_KEY);return JSON.stringify({...second,solved:['sicilian/plan','sicilian/plan','../../private','<script>']});}};
 assert.deepEqual(readLearnProgress(stored),{...second,solved:['sicilian/plan']});
 assert.deepEqual(readLearnProgress({getItem:()=>'{broken'}),emptyLearnProgress());
 assert.deepEqual(readLearnProgress({getItem:()=>{throw new Error('Storage blocked.');}}),emptyLearnProgress());
 assert.throws(()=>markLearnProgress(original,'names','person@example.com'));
});

// Exercise every authored position so later curriculum edits cannot silently break a lesson.
import {OPENING_LESSONS} from '../src/opening-lessons.js';
test('every opening course contains legal annotated lines and answerable exercises for the taught color',()=>{
 assert.deepEqual(OPENING_LESSONS.map(lesson=>lesson.id),['london','english','bishops','sicilian','trompowsky']);
 for(const lesson of OPENING_LESSONS){
  const lineIds=new Set();
  for(const line of lesson.lines){
   assert.ok(!lineIds.has(line.id));lineIds.add(line.id);
   const board=new Chess();
   for(const entry of line.moves){assert.ok(entry.why.trim().length>12);const move=board.move(entry.san,{strict:true});assert.equal(move.san,entry.san);}
   assert.equal(compileLessonLine(line).length,line.moves.length);
  }
  for(const question of lesson.questions){
   const board=questionPosition(lesson,question);
   assert.equal(board.turn(),lesson.teachColor,`${lesson.id}/${question.id} must ask for the learner's side`);
   assert.ok(question.correctMoves.length);
   for(const move of question.correctMoves)assert.ok(gradeLessonMove(board,move,question.correctMoves).correct,`${lesson.id}/${question.id}: ${move}`);
   assert.ok(question.feedback.length>20);
  }
 }
});

test('Trompowsky covers each requested reply family with distinct choices against the knight jump',()=>{
 const lesson=OPENING_LESSONS.find(item=>item.id==='trompowsky');
 assert.ok(lesson);assert.equal(lesson.teachColor,'w');
 const sequences=lesson.lines.map(line=>line.moves.map(move=>move.san));
 const startsWith=(moves,prefix)=>prefix.every((move,index)=>moves[index]===move);
 const start=['d4','Nf6','Bg5'];
 for(const response of ['d5','g6','d6','e6','c5']){
  assert.ok(sequences.some(moves=>startsWith(moves,[...start,response])),`Missing the ${response} reply family.`);
 }
 assert.ok(sequences.some(moves=>startsWith(moves,[...start,'Ne4'])&&moves[4]!=='Bf4'),'Show another response to the bishop attack as well as Bf4.');
 for(const response of ['d5','c5']){
  assert.ok(sequences.some(moves=>startsWith(moves,[...start,'Ne4','Bf4',response])),`Missing the Bf4 ${response} branch.`);
 }
 assert.ok(lesson.lines.length>=8);assert.ok(lesson.questions.length>=8);
 for(const line of lesson.lines)assert.ok(lesson.questions.some(question=>question.lineId===line.id),`${line.id} needs a position-specific exercise.`);
});

test('Trompowsky practice rehearses every White move and answers from its own board',()=>{
 const lesson=OPENING_LESSONS.find(item=>item.id==='trompowsky');
 for(const line of lesson.lines){
  const compiled=compileLessonLine(line),board=new Chess();let learnerMoves=0,replies=0;
  for(let ply=0;ply<compiled.length;ply++){
   const next=practiceStep(line,ply,lesson.teachColor);
   assert.equal(next.kind,board.turn()==='w'?'learner':'reply');
   const grade=gradeLessonMove(board,next.step.uci,[next.step.uci]);assert.equal(grade.correct,true);
   if(next.kind==='learner')learnerMoves++;else replies++;
   board.move(next.step.san,{strict:true});assert.equal(board.fen(),next.step.after);
  }
  assert.ok(learnerMoves>=5&&replies>=4,'Teach the continuation as well as the first bishop move.');
  assert.equal(practiceStep(line,compiled.length,'w').kind,'complete');
 }
});

test('Trompowsky key positions preserve the attack, queen recapture and checking-queen decisions',()=>{
 const attack=new Chess();for(const san of ['d4','Nf6','Bg5'])attack.move(san);
 assert.ok(attack.moves().includes('Ne4'),'The f6-knight is attacked, not pinned, in the initial Trompowsky position.');
 attack.move('Ne4');assert.equal(attack.isAttacked('g5','b'),true);
 const positional=new Chess();for(const san of ['d4','Nf6','Bg5','e6','Bxf6','Qxf6'])positional.move(san);
 assert.equal(positional.get('f7')?.type,'p');assert.equal(positional.get('g7')?.type,'p');
 const checked=new Chess();for(const san of ['d4','Nf6','Bg5','Ne4','Bf4','c5','e3','Qa5+'])checked.move(san);
 assert.equal(checked.isCheck(),true);assert.ok(checked.moves().includes('c3'));
});
