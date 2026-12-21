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
test('all four opening courses contain legal annotated lines and answerable exercises for the taught color',()=>{
 assert.deepEqual(OPENING_LESSONS.map(lesson=>lesson.id),['london','english','bishops','sicilian']);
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
