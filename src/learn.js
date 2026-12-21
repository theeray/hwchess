import {pieceIcon} from './pieces.js';
import {OPENING_LESSONS} from './opening-lessons.js';
import {LEARN_PROGRESS_KEY,compileLessonLine,lessonPosition,practiceStep,gradeLessonMove,questionPosition,emptyLearnProgress,readLearnProgress,markLearnProgress} from './learn-core.js';

const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pieceNames={p:'pawn',n:'knight',b:'bishop',r:'rook',q:'queen',k:'king'};
let root=null,notify=()=>{},lesson=null,state=null,progress=emptyLearnProgress(),storage=null,storageAvailable=true,replyTimer=null,generation=0;
const key=id=>`${lesson.id}/${id}`;
const colorName=color=>color==='w'?'White':'Black';

export function learnPage(){return '<section id="learn-root" class="learn-page" aria-label="Opening lessons"><div data-learn-content><p class="section">Opening the lesson book…</p></div><div class="lesson-announcement" role="status" aria-live="polite" aria-atomic="true"></div></section>';}
function content(){return root.querySelector('[data-learn-content]');}
function announce(message){const target=root?.querySelector('.lesson-announcement');if(target&&target.textContent!==message)target.textContent=message;}
export function cleanupLearn(){generation++;clearTimeout(replyTimer);replyTimer=null;if(root){root.removeEventListener('click',onClick);root.removeEventListener('change',onChange);root.removeEventListener('keydown',onKey);}root=null;lesson=null;state=null;}
export function mountLearn(id,onNotice=()=>{}){
 cleanupLearn();root=document.querySelector('#learn-root');notify=onNotice;if(!root)return;
 storageAvailable=true;try{storage=window.localStorage;progress=readLearnProgress(storage);}catch{storage=null;storageAvailable=false;progress=emptyLearnProgress();}
 root.addEventListener('click',onClick);root.addEventListener('change',onChange);root.addEventListener('keydown',onKey);
 lesson=id?OPENING_LESSONS.find(item=>item.id===id):null;
 if(id&&!lesson){content().innerHTML='<section class="page-heading"><p class="eyebrow">OPENING LESSONS</p><h1>Find your next plan.</h1><p>This lesson is not in the book yet.</p><a class="button" href="#learn">See all opening lessons ↗</a></section>';return;}
 if(!lesson){renderOverview();return;}
 state={line:0,mode:'explore',ply:0,question:0,selected:null,flipped:lesson.teachColor==='b',focusSquare:lesson.teachColor==='b'?'e7':'e2',feedback:'',feedbackKind:'',hint:false,busy:false,questionSolved:false,questionMove:null};
 renderLesson();
}

function milestones(item,kind,items){return items.filter(entry=>progress[kind].includes(`${item.id}/${entry.id}`)).length;}
function saveMilestone(kind,id){
 progress=markLearnProgress(progress,kind,key(id));
 try{if(!storage)throw new Error('Storage is unavailable.');storage.setItem(LEARN_PROGRESS_KEY,JSON.stringify(progress));}catch{storageAvailable=false;}
}
function privacyMarkup(){return `<div class="lesson-progress"><p class="small-text">${storageAvailable?'Your progress stays in this browser. Only lesson completion marks are stored; no account or game history is sent.':'Progress cannot be saved in this browser. Every lesson still works.'}</p><button type="button" class="text-button" data-learn="clear-progress">Clear learning progress</button></div>`;}
function miniBoard(item){
 const line=item.lines[0],board=lessonPosition(line,Math.min(compileLessonLine(line).length,6)),files=item.teachColor==='b'?'hgfedcba':'abcdefgh',ranks=item.teachColor==='b'?'12345678':'87654321';
 return `<div class="lesson-mini-board" aria-hidden="true">${[...ranks].flatMap(rank=>[...files].map(file=>{const piece=board.get(file+rank);return `<span class="square ${(file.charCodeAt(0)-97+Number(rank))%2===0?'red-square':'blue-square'}">${piece?pieceIcon(piece.type,piece.color):''}</span>`;})).join('')}</div>`;
}
function renderOverview(){
 if(!root)return;
 content().innerHTML=`<section class="page-heading"><p class="eyebrow">LEARN, ONE MOVE AT A TIME</p><h1>Find a plan.<br>Make it yours.</h1><p class="lede">${OPENING_LESSONS.length} openings. Clear ideas. A board you can try them on. Follow a guided line, play your side, then check what you’ve learned.</p></section><section class="section compact"><div class="learn-overview">${OPENING_LESSONS.map(item=>{const practiced=milestones(item,'practiced',item.lines),solved=milestones(item,'solved',item.questions);return `<article class="lesson-card"><a class="lesson-preview" href="#learn/${esc(item.id)}" tabindex="-1" aria-hidden="true">${miniBoard(item)}</a><div class="lesson-card-copy"><p class="eyebrow">PLAY AS ${colorName(item.teachColor).toUpperCase()} · ${item.lines.length} EXAMPLE LINES</p><h2><a href="#learn/${esc(item.id)}">${esc(item.title)}</a></h2><p>${esc(item.subtitle)}</p><p class="small-text">${practiced} of ${item.lines.length} lines practiced · ${solved} of ${item.questions.length} plan checks solved</p><a class="button" href="#learn/${esc(item.id)}">Explore ${esc(item.title)} ↗</a></div></article>`;}).join('')}</div><div class="lesson-safety paper-panel"><h3>Learn the idea, then read the board.</h3><p>These are useful example lines, not a script every opponent must follow. Different legal moves can lead to good chess. In practice mode, matching the lesson move helps you rehearse its plan; it is not an engine judgment of every alternative.</p><p class="small-text">New to notation? A letter names the piece: N knight, B bishop, R rook, Q queen, K king. A pawn move has no piece letter. “x” means capture; “+” means check; O-O means castle kingside.</p></div>${privacyMarkup()}</section>`;
}
function currentLine(){return lesson.lines[state.line];}
function currentQuestion(){return lesson.questions[state.question];}
function boardPosition(){
 if(state.mode!=='questions')return lessonPosition(currentLine(),state.ply);
 const board=questionPosition(lesson,currentQuestion());
 if(state.questionMove)board.move({from:state.questionMove.slice(0,2),to:state.questionMove.slice(2,4),promotion:state.questionMove[4]});
 return board;
}
function lastMove(){
 if(state.mode==='questions')return state.questionMove?{from:state.questionMove.slice(0,2),to:state.questionMove.slice(2,4)}:null;
 return compileLessonLine(currentLine()).steps[state.ply-1]||null;
}
function boardMarkup(){
 const board=boardPosition(),files=state.flipped?'hgfedcba':'abcdefgh',ranks=state.flipped?'12345678':'87654321',last=lastMove();
 const legal=state.selected?board.moves({square:state.selected,verbose:true}).map(move=>move.to):[];
 return `<div class="chess-board lesson-board" role="group" aria-label="${state.mode==='explore'?'Example position.':'Practice board. Select a piece and its destination.'} Arrow keys move between squares." aria-describedby="lesson-board-instructions">${[...ranks].flatMap((rank,ri)=>[...files].map((file,fi)=>{const square=file+rank,piece=board.get(square);return `<button type="button" class="square ${(file.charCodeAt(0)-97+Number(rank))%2===0?'red-square':'blue-square'} ${state.selected===square?'selected':''} ${last&&(last.from===square||last.to===square)?'last-move':''}" data-learn-square="${square}" tabindex="${state.focusSquare===square?'0':'-1'}" aria-label="${square}${piece?': '+colorName(piece.color)+' '+pieceNames[piece.type]:': empty'}${legal.includes(square)?', legal destination':''}" ${state.busy?'aria-disabled="true"':''}>${fi===0?`<span class="rank-label">${rank}</span>`:''}${ri===7?`<span class="file-label">${file}</span>`:''}${piece?pieceIcon(piece.type,piece.color):''}${legal.includes(square)?'<span class="move-dot" aria-hidden="true"></span>':''}</button>`;})).join('')}</div>`;
}
function exploreMarkup(){
 const line=currentLine(),sequence=compileLessonLine(line),step=sequence.steps[state.ply-1];
 return `<p class="eyebrow">${state.ply?`AFTER ${Math.ceil(state.ply/2)}${step.color==='b'?'…':'.'} ${esc(step.san)}`:'BEFORE THE FIRST MOVE'}</p><h2>${state.ply?'Why this move?':'Start with the idea.'}</h2><p class="lesson-why">${esc(step?.why||line.description)}</p><p class="small-text">${state.ply} of ${sequence.length} half-moves shown. Use Next to follow both sides.</p>${state.ply===sequence.length?'<div class="lesson-concept"><strong>You’ve seen the plan.</strong><p>Now try playing your side without following the move list.</p><button type="button" class="button small" data-learn="practice">Practice this line ↗</button></div>':''}`;
}
function practiceMarkup(){
 const next=practiceStep(currentLine(),state.ply,lesson.teachColor),completed=next.kind==='complete';
 const last=compileLessonLine(currentLine()).steps[state.ply-1];
 return `<p class="eyebrow">${completed?'LINE PRACTICED':state.busy?'YOUR OPPONENT’S REPLY':`YOUR TURN · ${colorName(lesson.teachColor).toUpperCase()}`}</p><h2>${completed?'The plan is taking shape.':state.busy?'Watch the reply.':'Find the lesson move.'}</h2><p>${completed?'You played your side of this example. Try another line to see how the same idea adapts.':state.busy?'The example opponent will reply automatically.':`You are playing ${colorName(lesson.teachColor)}. Select a piece and then its destination.`}</p>${last?`<p class="small-text"><strong>${esc(last.san)}:</strong> ${esc(last.why)}</p>`:''}${state.hint&&next.step?`<div class="lesson-hint"><strong>Try ${esc(next.step.san)}.</strong><p>${esc(next.step.why)}</p></div>`:''}${completed?`<div class="actions"><button type="button" class="button small" data-learn="reset">Practice again</button><button type="button" class="button outline small" data-learn="questions">Check your plan ↗</button></div>`:`<button type="button" class="text-button" data-learn="hint" ${state.busy?'disabled':''}>${state.hint?'Hint shown':'Show a hint'}</button>`}<p class="small-text">Other legal moves may be playable. This exercise rehearses this example’s plan.</p>`;
}
function questionMarkup(){
 const question=currentQuestion(),board=boardPosition();
 return `<p class="eyebrow">PLAN CHECK ${state.question+1} OF ${lesson.questions.length}</p><h2>${esc(question.question)}</h2><p>${state.questionSolved?'The move is on the board. Read the explanation below.':`${colorName(board.turn())} to move. Choose a piece and its destination.`}</p>${state.questionSolved?`<div class="lesson-concept"><strong>Plan found.</strong><p>${esc(question.feedback)}</p><button type="button" class="button small" data-learn="next-question">${state.question+1<lesson.questions.length?'Next plan check ↗':'Review the lesson ↗'}</button></div>`:'<p class="small-text">Look for a move that serves the idea in the question. You can try again if your first choice misses it.</p>'}<div class="lesson-question-nav" aria-label="Choose a plan check">${lesson.questions.map((item,index)=>`<button type="button" class="button ${index===state.question?'':'outline'} small" data-question-index="${index}" aria-pressed="${index===state.question}">${index+1}${progress.solved.includes(key(item.id))?' ✓':''}</button>`).join('')}</div>`;
}
function renderLesson(focusSquare){
 if(!root||!lesson||!state)return;
 const active=root.contains(document.activeElement)?document.activeElement:null;
 const focusSelector=active?.dataset.learn?`[data-learn="${active.dataset.learn}"]`:active?.matches('[data-learn-line]')?'[data-learn-line]':active?.dataset.lessonPly?`[data-lesson-ply="${active.dataset.lessonPly}"]`:active?.dataset.questionIndex!==undefined?`[data-question-index="${active.dataset.questionIndex}"]`:null;
 if(!focusSquare&&active?.dataset.learnSquare)focusSquare=active.dataset.learnSquare;
 const line=currentLine(),sequence=compileLessonLine(line);
 const practiced=milestones(lesson,'practiced',lesson.lines),solved=milestones(lesson,'solved',lesson.questions);
 content().innerHTML=`<section class="page-heading lesson-header"><a class="text-link" href="#learn">← All opening lessons</a><p class="eyebrow">PLAY AS ${colorName(lesson.teachColor).toUpperCase()} · ${esc(lesson.firstMoves||'OPENING IDEAS')}</p><h1>${esc(lesson.title)}</h1><p class="lede">${esc(lesson.intro)}</p></section><section class="section compact"><div class="lesson-summary"><span>${practiced} of ${lesson.lines.length} lines practiced</span><span>${solved} of ${lesson.questions.length} plan checks solved</span><a class="text-link" href="#play">Try it in a game ↗</a></div><div class="lesson-mode-tabs" aria-label="Lesson mode">${[['explore','1. Explore the line'],['practice','2. Play your side'],['questions','3. Check your plan']].map(([mode,label])=>`<button type="button" class="button ${state.mode===mode?'':'outline'} small" data-learn="${mode}" aria-pressed="${state.mode===mode}">${label}</button>`).join('')}</div><div class="lesson-workspace"><div class="lesson-board-column">${state.mode!=='questions'?`<label class="lesson-line-selector">Example line<select data-learn-line>${lesson.lines.map((item,index)=>`<option value="${index}" ${state.line===index?'selected':''}>${esc(item.title)}${progress.practiced.includes(key(item.id))?' · practiced':''}</option>`).join('')}</select></label>`:`<p class="small-text">${esc(currentQuestion().lineId===line.id?line.title:lesson.lines.find(item=>item.id===currentQuestion().lineId)?.title||'Example position')}</p>`}${boardMarkup()}<p id="lesson-board-instructions" class="small-text">${state.mode==='explore'?'Use Previous and Next to inspect the position. ':''}Tab to the board; use arrow keys to inspect squares. Enter or Space selects a piece or destination in practice.</p><div class="lesson-controls">${state.mode==='explore'?`<button type="button" class="button outline small" data-learn="previous" ${state.ply===0?'disabled':''}>← Previous</button><button type="button" class="button small" data-learn="next" ${state.ply===sequence.length?'disabled':''}>Next move →</button>`:''}<button type="button" class="text-button" data-learn="reset">Start over</button><button type="button" class="text-button" data-learn="flip">Flip board</button></div>${state.mode==='explore'?`<div class="lesson-move-list" aria-label="Moves in this example">${sequence.steps.map((step,index)=>`<button type="button" class="text-button ${state.ply===index+1?'current':''}" data-lesson-ply="${index+1}" ${state.ply===index+1?'aria-current="step"':''}>${index%2===0?`${Math.floor(index/2)+1}. `:''}${esc(step.san)}</button>`).join('')}</div>`:''}</div><aside class="lesson-sidebar"><section class="lesson-note">${state.mode==='explore'?exploreMarkup():state.mode==='practice'?practiceMarkup():questionMarkup()}<div class="lesson-feedback ${state.feedbackKind}">${esc(state.mode==='questions'&&state.questionSolved?'Your move matches the lesson’s plan.':state.feedback)}</div></section><section class="lesson-plans paper-panel"><h3>Your plan</h3><ul>${lesson.plans.map(text=>`<li>${esc(text)}</li>`).join('')}</ul><h3>What your opponent wants</h3><ul>${(lesson.opponentPlans||[]).map(text=>`<li>${esc(text)}</li>`).join('')}</ul><h3>Keep an eye on</h3><ul>${lesson.watchFor.map(text=>`<li>${esc(text)}</li>`).join('')}</ul></section></aside></div>${lesson.sources?.length?`<details class="lesson-sources"><summary>More to explore</summary><ul>${lesson.sources.map(source=>`<li><a href="${esc(source.url)}" target="_blank" rel="noopener noreferrer">${esc(source.label)} ↗</a></li>`).join('')}</ul></details>`:''}${privacyMarkup()}</section>`;
 if(focusSquare)root.querySelector(`[data-learn-square="${focusSquare}"]`)?.focus({preventScroll:true});
 else if(focusSelector){const target=root.querySelector(focusSelector),fallback=active?.dataset.learn==='next'?root.querySelector('.lesson-concept [data-learn=practice]'):active?.dataset.learn==='previous'?root.querySelector('.lesson-controls [data-learn=next]'):root.querySelector('.lesson-mode-tabs [aria-pressed=true]');if(target&&!target.disabled)target.focus({preventScroll:true});else fallback?.focus({preventScroll:true});}
 const step=sequence.steps[state.ply-1];announce(state.feedback||(state.mode==='explore'?(step?`${step.san}. ${step.why}`:line.description):state.mode==='questions'?currentQuestion().question:'Play your side of this line.'));
}
function cancelReply(){clearTimeout(replyTimer);replyTimer=null;generation++;if(state)state.busy=false;}
function resetPosition(){cancelReply();state.ply=0;state.selected=null;state.feedback='';state.feedbackKind='';state.hint=false;state.questionSolved=false;state.questionMove=null;renderLesson();if(state.mode==='practice')scheduleReply();}
function setMode(mode){cancelReply();state.mode=mode;resetPosition();}
function finishPractice(){saveMilestone('practiced',currentLine().id);state.feedback=`${state.feedback?state.feedback+' ':''}Line practiced. You connected the moves with their plan.`;state.feedbackKind='success';}
function scheduleReply(){
 const next=practiceStep(currentLine(),state.ply,lesson.teachColor);
 if(next.kind==='complete'){finishPractice();renderLesson();return;}
 if(next.kind!=='reply')return;
 const learnerFeedback=state.feedbackKind==='success'?state.feedback:'';
 state.busy=true;renderLesson();const token=generation;
 replyTimer=setTimeout(()=>{replyTimer=null;if(token!==generation||!root||state.mode!=='practice')return;state.ply++;state.busy=false;state.selected=null;state.feedback=`${learnerFeedback?learnerFeedback+' ':''}${colorName(next.step.color)} replies ${next.step.san}. ${next.step.why}`;state.feedbackKind=learnerFeedback?'success':'';if(practiceStep(currentLine(),state.ply,lesson.teachColor).kind==='complete')finishPractice();renderLesson();},650);
}
function chooseSquare(square){
 state.focusSquare=square;for(const button of root.querySelectorAll('[data-learn-square]'))button.tabIndex=button.dataset.learnSquare===square?0:-1;
 if(state.mode==='explore'||state.busy||state.questionSolved)return;
 const board=boardPosition(),next=state.mode==='practice'?practiceStep(currentLine(),state.ply,lesson.teachColor):null;
 if(next?.kind!=='learner'&&state.mode==='practice')return;
 const piece=board.get(square);
 if(state.selected){
  const moves=board.moves({square:state.selected,verbose:true}).filter(move=>move.to===square);
  if(moves.length){
   const move=moves[0],uci=move.from+move.to+(move.promotion||''),accepted=state.mode==='practice'?[next.step.uci]:currentQuestion().correctMoves,grade=gradeLessonMove(board,uci,accepted);
   state.selected=null;state.hint=false;
   if(!grade.correct){state.feedback=state.mode==='questions'?(currentQuestion().wrongFeedback||'That is legal, but look for the idea in the question and try again.'):`${grade.san} is legal. This example practices a different idea. Try another move, or ask for a hint.`;state.feedbackKind='try-again';renderLesson(square);return;}
   if(state.mode==='questions'){state.questionSolved=true;state.questionMove=uci;state.feedback=`${grade.san} finds the lesson’s plan. ${currentQuestion().feedback}`;state.feedbackKind='success';saveMilestone('solved',currentQuestion().id);renderLesson(square);return;}
   state.ply++;state.feedback=`${grade.san} follows the plan. ${next.step.why}`;state.feedbackKind='success';renderLesson(square);scheduleReply();return;
  }
  if(!piece||piece.color!==board.turn()){state.feedback='That square is not a legal destination for the selected piece. Choose a marked square, or select another piece.';state.feedbackKind='try-again';renderLesson(square);return;}
 }
 state.selected=piece?.color===board.turn()?(state.selected===square?null:square):null;
 state.feedback=state.selected?`${colorName(piece.color)} ${pieceNames[piece.type]} selected on ${square}. Choose a marked destination.`:`Select a ${colorName(board.turn())} piece first.`;state.feedbackKind='';renderLesson(square);
}
function changeQuestion(index){cancelReply();state.question=index;state.selected=null;state.questionSolved=false;state.questionMove=null;state.feedback='';state.feedbackKind='';state.hint=false;renderLesson();}
function onClick(event){
 const button=event.target.closest('button');if(!button||!root?.contains(button))return;
 try{
  if(button.dataset.learn==='clear-progress'){progress=emptyLearnProgress();try{storage?.removeItem(LEARN_PROGRESS_KEY);}catch{storageAvailable=false;}if(lesson)renderLesson();else renderOverview();notify('Learning progress cleared in this browser.');return;}
  if(!lesson||!state)return;
  if(button.dataset.learnSquare){chooseSquare(button.dataset.learnSquare);return;}
  if(button.dataset.questionIndex!==undefined){changeQuestion(Number(button.dataset.questionIndex));return;}
  if(button.dataset.lessonPly!==undefined){state.ply=Number(button.dataset.lessonPly);state.selected=null;state.feedback='';if(state.ply===compileLessonLine(currentLine()).length)saveMilestone('explored',currentLine().id);renderLesson();return;}
  switch(button.dataset.learn){
   case 'explore':case 'practice':case 'questions':setMode(button.dataset.learn);break;
   case 'previous':state.ply=Math.max(0,state.ply-1);state.feedback='';renderLesson();break;
   case 'next':state.ply=Math.min(compileLessonLine(currentLine()).length,state.ply+1);if(state.ply===compileLessonLine(currentLine()).length)saveMilestone('explored',currentLine().id);state.feedback='';renderLesson();break;
   case 'reset':resetPosition();break;
   case 'flip':state.flipped=!state.flipped;renderLesson();break;
   case 'hint':state.hint=true;renderLesson();break;
   case 'next-question':if(state.question+1<lesson.questions.length)changeQuestion(state.question+1);else setMode('explore');break;
  }
 }catch(error){notify(error.message,true);}
}
function onChange(event){if(!event.target.matches('[data-learn-line]')||!state)return;const index=Number(event.target.value);if(!Number.isInteger(index)||!lesson.lines[index])return;state.line=index;resetPosition();}
function onKey(event){
 if(!event.target.matches('[data-learn-square]')||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
 event.preventDefault();const buttons=[...root.querySelectorAll('[data-learn-square]')],index=buttons.indexOf(event.target),row=Math.floor(index/8),column=index%8;
 const nextRow=Math.max(0,Math.min(7,row+(event.key==='ArrowUp'?-1:event.key==='ArrowDown'?1:0))),nextColumn=Math.max(0,Math.min(7,column+(event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:0))),next=buttons[nextRow*8+nextColumn];
 buttons.forEach(button=>button.tabIndex=button===next?0:-1);state.focusSquare=next.dataset.learnSquare;next.focus();
}
