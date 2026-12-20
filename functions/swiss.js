// Club Swiss: no repeat pairings, score-based pairing preferences and balanced
// colours. This is not an implementation of a FIDE-certified Dutch system.
export const MAX_SWISS_ROUNDS = 12;
const ensure = (condition, message) => { if (!condition) throw new Error(message); };
export const isSwiss = t => t.format === 'swiss';
export const roundComplete = round => !!round && round.matches.every(m => m.bye || m.completed === true || !!m.winnerId);

export function swissComplete(t) {
  return t.rounds.length === t.roundCount && t.rounds.every(roundComplete);
}

function records(t) {
  const rows = t.roster.map(p => ({...p, wins:0, losses:0, draws:0, byes:0, forfeits:0, games:0, points:0, buchholz:0, sonnebornBerger:0, opponents:[], colours:[], unplayedWin:false}));
  const byId = Object.fromEntries(rows.map(p => [p.id, p]));
  for (const round of t.rounds) for (const match of round.matches) {
    if (match.bye) {
      const player = byId[match.winnerId];
      if (player) { player.byes++; player.points++; player.unplayedWin = true; }
      continue;
    }
    const [whiteId, blackId] = match.slots;
    if (byId[whiteId] && byId[blackId]) {
      byId[whiteId].opponents.push(blackId);
      byId[blackId].opponents.push(whiteId);
    }
    for (const game of match.games) {
      const white = byId[game.whiteId], black = byId[game.blackId];
      white.games++; black.games++;
      if (!game.outcome.includes('forfeit')) { white.colours.push('w'); black.colours.push('b'); }
      if (game.outcome === 'draw') {
        white.draws++; black.draws++; white.points += 0.5; black.points += 0.5;
      } else {
        const whiteWins = game.outcome === 'white' || game.outcome === 'black-forfeit';
        const winner = whiteWins ? white : black, loser = whiteWins ? black : white;
        winner.wins++; winner.points++; loser.losses++;
        if (game.outcome.includes('forfeit')) { loser.forfeits++; winner.unplayedWin = true; }
      }
    }
  }
  // Club tie-breaks: Buchholz = opponents' total points; Sonneborn-Berger =
  // opponents' points weighted by the recorded result. Byes add no opponent.
  // Forfeit opponents count in Buchholz and forfeit wins count as a full win
  // for Sonneborn-Berger. These simple club tie-breaks do not apply FIDE
  // virtual-opponent or other unplayed-game adjustments.
  for (const row of rows) row.buchholz = row.opponents.reduce((sum, id) => sum + byId[id].points, 0);
  for (const round of t.rounds) for (const match of round.matches) for (const game of match.games) {
    const white = byId[game.whiteId], black = byId[game.blackId];
    if (game.outcome === 'draw') { white.sonnebornBerger += black.points / 2; black.sonnebornBerger += white.points / 2; }
    else if (game.outcome === 'white' || game.outcome === 'black-forfeit') white.sonnebornBerger += black.points;
    else black.sonnebornBerger += white.points;
  }
  return rows;
}

const scoreCompare = (a, b) => b.points - a.points || b.buchholz - a.buchholz || b.sonnebornBerger - a.sonnebornBerger;
export function swissStandings(t) {
  const rows = records(t).sort((a, b) => scoreCompare(a,b) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  let previous = null, rank = 0;
  return rows.map((row, index) => {
    if (!previous || scoreCompare(previous, row) !== 0) rank = index + 1;
    previous = row;
    const {opponents, colours, unplayedWin, ...publicRow} = row;
    return {...publicRow, rank};
  });
}

export function swissLeaders(t) {
  if (!swissComplete(t)) return [];
  return swissStandings(t).filter(p => p.rank === 1).map(p => p.id);
}

function colourPenalty(player, colour) {
  const balance = player.colours.reduce((sum, c) => sum + (c === 'w' ? 1 : -1), 0);
  const next = balance + (colour === 'w' ? 1 : -1);
  const repeated = player.colours.slice(-2).length === 2 && player.colours.slice(-2).every(c => c === colour);
  return Math.abs(next) * 2 + (Math.abs(next) > 2 ? 100 : 0) + (repeated ? 100 : 0) + (player.colours.at(-1) === colour ? 1 : 0);
}
function orientation(a,b) {
  const ab = colourPenalty(a,'w') + colourPenalty(b,'b');
  const ba = colourPenalty(a,'b') + colourPenalty(b,'w');
  return {ab, ba, cost:Math.min(ab,ba)};
}

// Edmonds' blossom maximum matching, O(n^3), with a bounded number of passes.
// Ordering candidate edges by preference keeps this a club Swiss approximation,
// while maximum matching makes the no-repeat constraint absolute.
function maximumMatching(graph) {
  const n = graph.length, match = Array(n).fill(-1);
  for (let root = 0; root < n; root++) {
    if (match[root] !== -1) continue;
    const parent = Array(n).fill(-1), base = Array.from({length:n},(_,i)=>i), used = Array(n).fill(false), queue = [root];
    used[root] = true;
    const lca = (a,b) => {
      const seen = Array(n).fill(false);
      while (true) { a=base[a]; seen[a]=true; if(match[a]===-1)break; a=parent[match[a]]; }
      while (true) { b=base[b]; if(seen[b])return b; b=parent[match[b]]; }
    };
    const markPath = (vertex, common, child, blossom) => {
      while (base[vertex] !== common) {
        blossom[base[vertex]] = blossom[base[match[vertex]]] = true;
        parent[vertex] = child; child = match[vertex]; vertex = parent[match[vertex]];
      }
    };
    let end = -1;
    for (let head=0; head<queue.length && end===-1; head++) {
      const vertex=queue[head];
      for (const other of graph[vertex]) {
        if (base[vertex]===base[other] || match[vertex]===other) continue;
        if (other===root || (match[other]!==-1 && parent[match[other]]!==-1)) {
          const common=lca(vertex,other), blossom=Array(n).fill(false);
          markPath(vertex,common,other,blossom); markPath(other,common,vertex,blossom);
          for(let i=0;i<n;i++)if(blossom[base[i]]){base[i]=common;if(!used[i]){used[i]=true;queue.push(i);}}
        } else if (parent[other]===-1) {
          parent[other]=vertex;
          if(match[other]===-1){end=other;break;}
          used[match[other]]=true;queue.push(match[other]);
        }
      }
    }
    while(end!==-1){const before=parent[end],next=before===-1?-1:match[before];match[end]=before;if(before!==-1)match[before]=end;end=next;}
  }
  return match;
}

function findPairs(players) {
  const opponents=players.map(p=>new Set(p.opponents));
  const white=players.map(p=>colourPenalty(p,'w')),black=players.map(p=>colourPenalty(p,'b'));
  const costs=players.map((a,i)=>players.map((b,j)=>Math.abs(a.points-b.points)*10000+Math.min(white[i]+black[j],black[i]+white[j])));
  const available = (a,b) => a !== b && !opponents[a].has(players[b].id);
  const cost = (a,b) => costs[a][b];
  const graph = players.map((_,a) => players.map((_,b)=>b).filter(b=>available(a,b)).sort((b,c)=>cost(a,b)-cost(a,c)||b-c));
  const match = maximumMatching(graph);
  if (match.some(m=>m===-1)) return null;
  const pairs = match.flatMap((other,index)=>index<other?[[index,other]]:[]);
  for(let pass=0;pass<4;pass++) {
    let changed=false;
    for(let i=0;i<pairs.length;i++)for(let j=i+1;j<pairs.length;j++) {
      const [a,b]=pairs[i],[c,d]=pairs[j],oldCost=cost(a,b)+cost(c,d);
      const alternatives=[[[a,c],[b,d]],[[a,d],[b,c]]].filter(choice=>choice.every(([x,y])=>available(x,y)));
      alternatives.sort((x,y)=>x.reduce((sum,[a,b])=>sum+cost(a,b),0)-y.reduce((sum,[a,b])=>sum+cost(a,b),0));
      if(alternatives.length && alternatives[0].reduce((sum,[a,b])=>sum+cost(a,b),0)<oldCost){[pairs[i],pairs[j]]=alternatives[0];changed=true;}
    }
    if(!changed)break;
  }
  return pairs.map(pair=>pair.map(index=>players[index]));
}

export function pairSwissRound(t, random = Math.random) {
  const number=t.rounds.length+1;
  ensure(number<=t.roundCount,'All scheduled Swiss rounds have been paired.');
  const order=new Map((t.pairingOrder||t.roster.map(p=>p.id)).map((id,i)=>[id,i]));
  const players=records(t).sort((a,b)=>b.points-a.points||order.get(a.id)-order.get(b.id));
  const byeCandidates=players.length%2?players.filter(p=>!p.unplayedWin).toReversed():[null];
  ensure(byeCandidates.length,'No player is eligible for another full-point bye. Review the roster or finish the event.');
  for (const bye of byeCandidates) {
    const pairs=findPairs(players.filter(p=>p!==bye));
    if(!pairs)continue;
    const matches=pairs.map(([a,b],i)=>{
      const {ab,ba}=orientation(a,b);
      const slots=ab<ba || (ab===ba && random()<0.5)?[a.id,b.id]:[b.id,a.id];
      return {id:`r${number}m${i+1}`,slots,games:[],winnerId:null,bye:false,completed:false};
    });
    if(bye)matches.push({id:`r${number}m${matches.length+1}`,slots:[bye.id,null],games:[],winnerId:bye.id,bye:true,completed:true});
    return {number,matches};
  }
  throw new Error('No Swiss pairing without repeat opponents is possible. Review earlier pairings with the director; no repeat pairings were created.');
}

export function startSwiss(t, random) {
  const max=Math.min(MAX_SWISS_ROUNDS,t.roster.length-(t.roster.length%2===0?1:0));
  ensure(Number.isInteger(t.roundCount)&&t.roundCount>=1&&t.roundCount<=max,`Choose 1–${max} Swiss rounds for this roster.`);
  const pairingOrder=[...t.roster.map(p=>p.id)];
  for(let i=pairingOrder.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pairingOrder[i],pairingOrder[j]]=[pairingOrder[j],pairingOrder[i]];}
  const next={...t,status:'active',rounds:[],pairingOrder};
  return {...next,rounds:[pairSwissRound(next,random)]};
}

export function nextSwissRound(t,random) {
  ensure(t.status==='active','Only an active Swiss tournament can create a round.');
  ensure(t.rounds.length>0&&t.rounds.every(roundComplete),'Record every result in the current round before pairing the next round.');
  return {...t,rounds:[...t.rounds,pairSwissRound(t,random)]};
}

export function recordSwissResult(input,matchId,outcome,note) {
  const t=structuredClone(input),round=t.rounds.at(-1),match=round?.matches.find(m=>m.id===matchId);
  ensure(match && match.slots.every(Boolean) && !match.completed && !match.bye && !match.games.length,'This Swiss game is not ready for a result.');
  match.games.push({whiteId:match.slots[0],blackId:match.slots[1],outcome,note,recordedAt:new Date().toISOString()});
  match.winnerId=outcome==='draw'?null:outcome==='white'||outcome==='black-forfeit'?match.slots[0]:match.slots[1];
  match.completed=true;
  return t;
}

export function resetSwissMatch(input,matchId) {
  const t=structuredClone(input),index=t.rounds.findIndex(r=>r.matches.some(m=>m.id===matchId));
  ensure(index>=0,'Match not found.');
  const match=t.rounds[index].matches.find(m=>m.id===matchId);
  ensure(!match.bye,'A bye does not have a game result.');
  match.games=[];match.winnerId=null;match.completed=false;
  // Every later pairing depends on all earlier scores, so all later Swiss
  // rounds are discarded. Other results in the corrected round stay intact.
  t.rounds=t.rounds.slice(0,index+1);
  return t;
}
