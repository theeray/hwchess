import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTournament,addPlayers,startTournament,recordResult,nextRound} from '../functions/engine.js';
import {tournamentDetail,tournamentCsv} from '../src/tournament-views.js';
import {readLocalDesk,writeLocalDesk,openedTournamentIds,LOCAL_DESK_KEY} from '../src/tournament-desk.js';

const draft=(id,format='swiss')=>addPlayers(makeTournament({id,title:'Club <Final>',date:'2027-02-28',division:id,format,...(format==='swiss'?{roundCount:2}:{})}),['<Player A>','Player B','Player C','Player D']);
const storage=()=>{const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};};

test('Swiss draws settle on screen, update standings, and permit only the next completed round',()=>{
 let t=startTournament(draft('demo-a'));
 t=recordResult(t,t.rounds[0].matches[0].id,'draw');
 let html=tournamentDetail(t,true);
 assert.match(html,/½|0\.5/);
 assert.match(html,/DRAW/);
 assert.doesNotMatch(html,/data-action="next-round"/);
 assert.equal((html.match(/data-result-match=/g)||[]).length,1);
 t=recordResult(t,t.rounds[0].matches[1].id,'white');
 html=tournamentDetail(t,true);
 assert.match(html,/data-action="next-round"/);
 assert.match(html,/Buchholz/);
 assert.match(html,/Round 1 of 2/);
 assert.doesNotMatch(html,/>Final<|data-action="finish"/);
 t=nextRound(t);
 assert.match(tournamentDetail(t,true),/Round 2 of 2/);
});

test('rendered results escape names and notes and CSV disarms spreadsheet formulae',()=>{
 let t=startTournament(draft('demo-safe','elimination'));
 const match=t.rounds[0].matches[0];
 t=recordResult(t,match.id,'white','<img src=x onerror=alert(1)>');
 const html=tournamentDetail(t,true);
 assert.match(html,/&lt;Player A&gt;/);
 assert.doesNotMatch(html,/<img src=x/);
 t.title='=SUM(A1:A2)';
 assert.match(tournamentCsv(t),/"'=SUM\(A1:A2\)"/);
});

test('multiple local tournament records stay independent through persistence and reopening',()=>{
 const store=storage(),a=startTournament(draft('demo-one')),b=startTournament(draft('demo-two'));
 writeLocalDesk([a,b],store);
 const before=JSON.stringify(b),updated=recordResult(a,a.rounds[0].matches[0].id,'black');
 writeLocalDesk(readLocalDesk(store).map(t=>t.id===a.id?updated:t),store);
 const after=readLocalDesk(store);
 assert.equal(JSON.stringify(after.find(t=>t.id===b.id)),before);
 assert.equal(after.find(t=>t.id===a.id).rounds[0].matches[0].games.length,1);
 assert.deepEqual(openedTournamentIds(after,['missing',b.id,b.id,a.id]),[b.id,a.id]);
 assert.deepEqual(openedTournamentIds(after,[]),[]);
 store.setItem(LOCAL_DESK_KEY,'not json');
 assert.deepEqual(readLocalDesk(store),[]);
});

test('workspace limits cannot silently drop tournament records',()=>{
 const store=storage();
 assert.throws(()=>writeLocalDesk(Array.from({length:9},(_,i)=>draft('demo-'+i)),store),/eight/);
 assert.equal(store.getItem(LOCAL_DESK_KEY),null);
});
