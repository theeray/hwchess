import {normalizeChessComProfile} from '../functions/chess-profile.js';

export {normalizeChessComProfile};
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function safeProfile(value){try{return normalizeChessComProfile(value);}catch{return '';}}

export function chessProfileLink(value,label='View Chess.com profile ↗'){
 const profile=safeProfile(value);
 return profile?`<a class="text-link" href="${esc(profile)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`:'';
}

export function chessProfileField(value=''){
 return `<label>Chess.com profile link (optional)<input type="url" name="chessComProfile" value="${esc(safeProfile(value))}" maxlength="200" placeholder="https://www.chess.com/member/your-username" autocomplete="url" aria-describedby="chess-profile-help"></label><p id="chess-profile-help" class="small-text">Adding a link shares your Chess.com profile with approved club members so they can add you as a friend. Leave it blank to keep it private, or remove it later.</p>`;
}

export function chessFriendDirectory(members,currentUid){
 const shared=members.filter(member=>member.id!==currentUid&&safeProfile(member.chessComProfile));
 return `<section class="space-top"><h3>Find club friends on Chess.com</h3><p class="small-text">Open a member’s profile, then choose Add Friend on Chess.com. You may need to sign in there.</p>${shared.length?`<div class="table-scroll"><table><thead><tr><th scope="col">Member</th><th scope="col">Chess.com</th></tr></thead><tbody>${shared.map(member=>`<tr><th scope="row">${esc(member.displayName)}</th><td>${chessProfileLink(member.chessComProfile,'Open Chess.com profile ↗')}</td></tr>`).join('')}</tbody></table></div>`:'<p class="muted">No other members have shared a Chess.com profile yet.</p>'}<p><a class="text-link" href="#join">Add or update your Chess.com profile ↗</a></p></section>`;
}
