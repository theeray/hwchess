export const MAX_OPEN_TOURNAMENTS=8;
export const LOCAL_DESK_KEY='headwaters-local-tournament-desk-v1';
export function readLocalDesk(storage=sessionStorage){
 try{const items=JSON.parse(storage.getItem(LOCAL_DESK_KEY)||'[]');return Array.isArray(items)?items.filter(t=>typeof t?.id==='string'&&t.id.startsWith('demo-')&&Array.isArray(t.roster)&&Array.isArray(t.rounds)).slice(0,MAX_OPEN_TOURNAMENTS):[];}catch{return [];}
}
export function writeLocalDesk(items,storage=sessionStorage){
 if(items.length>MAX_OPEN_TOURNAMENTS)throw new Error('This browser demo supports eight separate tournaments.');
 storage.setItem(LOCAL_DESK_KEY,JSON.stringify(items));
}
export function openedTournamentIds(all,stored){
 const valid=new Set(all.map(t=>t.id));
 return [...new Set(Array.isArray(stored)?stored:all.filter(t=>t.status!=='completed').slice(0,3).map(t=>t.id))].filter(id=>valid.has(id)).slice(0,MAX_OPEN_TOURNAMENTS);
}
