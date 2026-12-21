const inFlight=new Map();
export const PRACTICE_HISTORY_KEY='headwaters-practice-v1';
const identity=game=>`${game.ownerUid||'guest'}/${game.id}`;
export function practiceOwner(session){return session?.configured&&session.verified&&session.member?.status==='approved'&&session.user?.uid||null;}
export function createPracticeGame({id,bot,humanColor='w',ownerUid=null,now=new Date()}){
 return {id,type:'computer',bot,humanColor,ownerUid,pgn:'',status:'active',saved:false,syncStatus:ownerUid?'not-finished':'session-only',startedAt:new Date(now).toISOString()};
}
export function canResumePractice(game,bot,ownerUid){return game?.type==='computer'&&game.status==='active'&&game.bot===bot&&(game.ownerUid||null)===(ownerUid||null)&&typeof game.pgn==='string';}
export function canSyncPractice(game,uid){return !!uid&&game?.ownerUid===uid&&game.status==='completed'&&!game.saved&&typeof game.pgn==='string'&&game.pgn.trim().length>0;}
export function practiceSavePayload(game,uid){
 if(!canSyncPractice(game,uid))throw new Error('Only a completed game started by this member can be synced.');
 return {id:game.id,ownerUid:game.ownerUid,bot:game.bot,pgn:game.pgn,humanColor:game.humanColor,resigned:game.resigned===true,opening:game.opening||'Unclassified opening'};
}
export function gameTime(game){
 for(const value of [game.completedAtMs,game.completedAt,game.createdAt]){
  const milliseconds=typeof value?.toMillis==='function'?value.toMillis():typeof value==='number'?value:typeof value==='string'?Date.parse(value):Number.isFinite(value?.seconds)?value.seconds*1000:NaN;
  if(Number.isFinite(milliseconds))return milliseconds;
 }
 return 0;
}
export function upsertPracticeHistory(history,game){
 const records=[{...game},...history.filter(old=>identity(old)!==identity(game))];let recent=0;
 // Pending owned games must not disappear when the ordinary session-history limit is reached.
 return records.filter(item=>canSyncPractice(item,item.ownerUid)||recent++<100);
}
export function pendingPracticeGames(history,uid){return history.filter(game=>canSyncPractice(game,uid)).sort((a,b)=>gameTime(a)-gameTime(b));}
export function mergePracticeHistory(local,remote,uid=null){
 const games=new Map();
 for(const game of local)if((game.ownerUid||null)===(uid||null)&&game.status==='completed'&&['win','loss','draw'].includes(game.result))games.set(game.id,{...game,source:'browser'});
 for(const game of remote)if(uid&&game.id)games.set(game.id,{...games.get(game.id),...game,ownerUid:uid,status:'completed',saved:true,syncStatus:'saved',source:'club'});
 return [...games.values()].sort((a,b)=>gameTime(b)-gameTime(a));
}
export function summarizePractice(games){
 const summary={games:0,wins:0,losses:0,draws:0,byBot:{}};
 for(const game of games){if(game.status!=='completed'||!['win','loss','draw'].includes(game.result))continue;const field=game.result==='win'?'wins':game.result==='loss'?'losses':'draws';summary.games++;summary[field]++;const bot=summary.byBot[game.bot]||{games:0,wins:0,losses:0,draws:0};bot.games++;bot[field]++;summary.byBot[game.bot]=bot;}
 return summary;
}

/** Retries keep the original owner/id; no callback receives or mutates the active board. */
export async function syncPracticeQueue({uid,getUid,readHistory,writeHistory,save,onUpdate=()=>{}}){
 if(!uid||getUid()!==uid)return {saved:0,failed:0};
 let saved=0,failed=0;
 for(const game of pendingPracticeGames(readHistory(),uid)){
  if(getUid()!==uid)break;
  const latest=readHistory().find(item=>identity(item)===identity(game));if(!canSyncPractice(latest,uid))continue;
  const key=identity(game);let task=inFlight.get(key);
  if(!task){
   const snapshot={...game,syncStatus:'syncing',syncError:null};writeHistory(upsertPracticeHistory(readHistory(),snapshot));onUpdate(snapshot);
   task=(async()=>{
    try{
     if(getUid()!==uid)return {...snapshot,syncStatus:'pending'};
     const response=await save(practiceSavePayload(snapshot,uid));
     if(response?.saved!==true)throw new Error('The club did not confirm this result. Please retry.');
     return {...snapshot,result:response.result||snapshot.result,reason:response.reason||snapshot.reason,rated:response.rated===true,rating:response.rating||null,saved:true,syncStatus:'saved',syncError:null};
    }catch(error){return {...snapshot,saved:false,syncStatus:'failed',syncError:error.message||'The result could not sync.'};}
   })();inFlight.set(key,task);
  }
  const updated=await task;inFlight.delete(key);
  writeHistory(upsertPracticeHistory(readHistory(),updated));onUpdate(updated);
  if(updated.saved)saved++;else if(updated.syncStatus==='failed')failed++;
 }
 return {saved,failed};
}
