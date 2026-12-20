import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTournament,addPlayers,startTournament,nextRound,recordResult,resetMatch,finishTournament,reopenTournament,champion,statistics,tournamentComplete,roundComplete,leaders,applyAction} from '../functions/engine.js';
import {actionInput} from '../functions/validation.js';

function seeded(seed=17){return ()=>{seed=(1664525*seed+1013904223)>>>0;return seed/4294967296;};}
const draft=(count,roundCount=3,id='swiss-test')=>addPlayers(makeTournament({id,title:'Club Swiss',date:'2027-02-28',division:'Open',format:'swiss',roundCount}),Array.from({length:count},(_,i)=>`Player ${i+1}`));
function settleRound(input,outcome='draw'){
  let t=input;
  for(const m of t.rounds.at(-1).matches)if(!m.bye)t=recordResult(t,m.id,outcome);
  return t;
}

test('Swiss preserves every player through all declared rounds without rematches',()=>{
  for(let count=2;count<=128;count++){
    const rounds=Math.min(Math.ceil(Math.log2(count)),count-1),rng=seeded(count);
    let t=startTournament(draft(count,rounds),rng),seen=new Set(),byes=new Set();
    for(let round=1;round<=rounds;round++){
      const matches=t.rounds.at(-1).matches,paired=matches.flatMap(m=>m.slots.filter(Boolean));
      assert.equal(new Set(paired).size,count,`all players paired once: ${count}/${round}`);
      assert.equal(paired.length,count);
      for(const m of matches){
        if(m.bye){assert.equal(byes.has(m.winnerId),false);byes.add(m.winnerId);assert.equal(m.games.length,0);}
        else{const key=[...m.slots].sort().join(':');assert.equal(seen.has(key),false,`no rematch: ${count}/${round}`);seen.add(key);}
      }
      assert.equal(matches.filter(m=>m.bye).length,count%2);
      if(round<rounds)assert.throws(()=>nextRound(t,rng),/every result/);
      t=settleRound(t,round%2?'draw':'white');
      assert.ok(roundComplete(t.rounds.at(-1)));
      if(round<rounds){assert.equal(tournamentComplete(t),false);assert.deepEqual(leaders(t),[]);assert.equal(champion(t),null);t=nextRound(t,rng);}
    }
    assert.ok(tournamentComplete(t));
    assert.equal(finishTournament(t).status,'completed');
    assert.throws(()=>nextRound(t,rng),/scheduled/);
    assert.equal(statistics(t).reduce((sum,p)=>sum+p.points,0),rounds*Math.ceil(count/2));
  }
});

test('Swiss draws settle the game, award half a point each and allow shared winners',()=>{
  let t=startTournament(draft(4,3),seeded());
  const match=t.rounds[0].matches[0],before=[...match.slots];
  t=recordResult(t,match.id,'draw');
  assert.deepEqual(t.rounds[0].matches[0].slots,before);
  assert.equal(t.rounds[0].matches[0].completed,true);
  assert.equal(t.rounds[0].matches[0].winnerId,null);
  assert.throws(()=>recordResult(t,match.id,'white'),/not ready/);
  assert.deepEqual(statistics(t).filter(p=>before.includes(p.id)).map(p=>p.points),[0.5,0.5]);
  for(const m of t.rounds[0].matches)if(!m.completed)t=recordResult(t,m.id,'draw');
  for(let r=2;r<=3;r++){t=nextRound(t,seeded(r));t=settleRound(t);}
  const stats=statistics(t);
  assert.ok(stats.every(p=>p.points===1.5&&p.buchholz===4.5&&p.sonnebornBerger===2.25&&p.rank===1));
  assert.equal(champion(t),null);
  assert.equal(leaders(t).length,4);
  assert.equal(finishTournament(t).status,'completed');
});

test('byes award one point and forfeit winners cannot receive a later full-point bye',()=>{
  let t=startTournament(draft(5,3),seeded());
  const bye=t.rounds[0].matches.find(m=>m.bye),m=t.rounds[0].matches.find(m=>!m.bye);
  t=recordResult(t,m.id,'black-forfeit');
  const forfeitWinner=m.slots[0],forfeitLoser=m.slots[1];
  for(const current of t.rounds[0].matches)if(!current.completed)t=recordResult(t,current.id,'draw');
  const stats=statistics(t);
  assert.equal(stats.find(p=>p.id===bye.winnerId).points,1);
  assert.equal(stats.find(p=>p.id===bye.winnerId).games,0);
  assert.equal(stats.find(p=>p.id===forfeitLoser).forfeits,1);
  assert.equal(stats.find(p=>p.id===forfeitWinner).points,1);
  t=nextRound(t,seeded(1));
  assert.ok(![bye.winnerId,forfeitWinner].includes(t.rounds[1].matches.find(m=>m.bye).winnerId));
});

test('later Swiss rounds pair within equal score groups when possible and balance colours',()=>{
  let t=settleRound(startTournament(draft(8,3),seeded()),'white');
  const scores=new Map(statistics(t).map(p=>[p.id,p.points]));
  t=nextRound(t,seeded(2));
  assert.ok(t.rounds[1].matches.every(m=>scores.get(m.slots[0])===scores.get(m.slots[1])));
  t=settleRound(t,'draw');t=nextRound(t,seeded(3));t=settleRound(t,'draw');
  for(const player of t.roster){
    const colours=t.rounds.flatMap(r=>r.matches.flatMap(m=>m.games.map(g=>g.whiteId===player.id?'w':g.blackId===player.id?'b':null).filter(Boolean)));
    assert.notEqual(colours.join(''),'www');assert.notEqual(colours.join(''),'bbb');
  }
});

test('Swiss correction retains other same-round results and clears all later pairings',()=>{
  let t=startTournament(draft(6,3),seeded());
  t=settleRound(t,'white');
  const untouched=structuredClone(t.rounds[0].matches[1]);
  t=nextRound(t,seeded(2));t=settleRound(t,'black');t=nextRound(t,seeded(3));t=settleRound(t,'draw');
  t=finishTournament(t);
  assert.throws(()=>resetMatch(t,'r1m1'),/Reopen/);
  t=resetMatch(reopenTournament(t),'r1m1');
  assert.equal(t.rounds.length,1);
  assert.deepEqual(t.rounds[0].matches[1],untouched);
  assert.equal(t.rounds[0].matches[0].completed,false);
  assert.equal(t.rounds[0].matches[0].games.length,0);
  assert.equal(tournamentComplete(t),false);
  assert.throws(()=>nextRound(t),/every result/);
  assert.throws(()=>finishTournament(t),/scheduled Swiss/);
  t=recordResult(t,'r1m1','black');
  assert.equal(nextRound(t,seeded(4)).rounds.length,2);
});

test('format, round limits and impossible pairing inputs fail without a silent rematch',()=>{
  assert.throws(()=>makeTournament({title:'Test',date:'2027-02-28',division:'A',format:'unknown'}));
  for(const value of [0,13,2.5,'3'])assert.throws(()=>draft(8,value));
  assert.throws(()=>makeTournament({title:'Test',date:'2027-02-28',division:'A',format:'swiss'}));
  assert.throws(()=>startTournament(draft(2,2)),/1–1/);
  assert.throws(()=>startTournament(draft(4,4)),/1–3/);
  let t=settleRound(startTournament(draft(4,3),seeded()));
  // Force all pairings to be exhausted, proving the solver refuses repeats.
  const ids=t.roster.map(p=>p.id);
  t.roundCount=4;
  t.rounds=[{number:1,matches:[[0,1],[2,3]].map(([a,b],i)=>({id:`r1m${i}`,slots:[ids[a],ids[b]],games:[],bye:false,completed:true}))},{number:2,matches:[[0,2],[1,3]].map(([a,b],i)=>({id:`r2m${i}`,slots:[ids[a],ids[b]],games:[],bye:false,completed:true}))},{number:3,matches:[[0,3],[1,2]].map(([a,b],i)=>({id:`r3m${i}`,slots:[ids[a],ids[b]],games:[],bye:false,completed:true}))}];
  assert.throws(()=>nextRound(t),/without repeat/);
  assert.equal(t.rounds.length,3);
  assert.doesNotThrow(()=>actionInput({id:'a',revision:0,action:{type:'nextRound'}}));
});

test('multiple Swiss and elimination events retain independent rosters, rounds and results',()=>{
  const a=startTournament(draft(8,3,'a'),seeded(1));
  const b=startTournament(draft(5,3,'b'),seeded(2));
  const c=startTournament(addPlayers(makeTournament({id:'c',title:'Knockout',date:'2027-02-28',division:'Beginner'}),['One','Two']),seeded(3));
  const snapshots=[structuredClone(a),structuredClone(b),structuredClone(c)];
  let changed=settleRound(a,'white');changed=applyAction(changed,{type:'nextRound'});
  assert.equal(changed.rounds.length,2);
  assert.deepEqual(a,snapshots[0]);assert.deepEqual(b,snapshots[1]);assert.deepEqual(c,snapshots[2]);
  assert.equal(b.rounds.length,1);assert.equal(c.rounds[0].matches[0].games.length,0);
});

test('draft format and round-count configuration preserves the roster and locks at start',()=>{
  const original={...draft(2,3),createdBy:'director',revision:7,published:true},snapshot=structuredClone(original);
  assert.throws(()=>startTournament(original),/1–1/);
  const configured=applyAction(original,{type:'configure',format:'swiss',roundCount:1});
  assert.equal(configured.roundCount,1);assert.equal(configured.createdAt,original.createdAt);
  assert.equal(configured.createdBy,'director');assert.equal(configured.revision,7);assert.equal(configured.published,true);
  assert.deepEqual(configured.roster,original.roster);assert.deepEqual(original,snapshot);
  const active=startTournament(configured,seeded());
  assert.throws(()=>applyAction(active,{type:'configure',format:'elimination'}),/locked/);
  const completed=finishTournament(settleRound(active,'draw'));
  assert.throws(()=>applyAction(completed,{type:'configure',format:'swiss',roundCount:1}),/locked/);
  const knockout=applyAction(original,{type:'configure',format:'elimination'});
  assert.equal(knockout.format,'elimination');assert.equal('roundCount' in knockout,false);
  assert.deepEqual(knockout.roster,original.roster);assert.ok(startTournament(knockout).rounds.length);
  for(const action of [{type:'configure',format:'unknown'},{type:'configure',format:'swiss',roundCount:0},{type:'configure',format:'swiss',roundCount:'3'},{type:'configure',format:'elimination',roundCount:999},{type:'configure',format:'swiss',roundCount:3,names:['Injected']},{type:'start',format:'swiss'}]){
    assert.throws(()=>actionInput({id:'a',revision:0,action}));
  }
  assert.doesNotThrow(()=>actionInput({id:'a',revision:0,action:{type:'configure',format:'swiss',roundCount:1}}));
});
