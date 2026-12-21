const PROFILE_URL = /^https:\/\/(?:www\.)?chess\.com\/member\/([a-z0-9_-]{2,50})\/?(?:[?#][^\s\\]*)?$/i;

/** Canonical public profile link. An empty value opts out of member sharing. */
export function normalizeChessComProfile(value) {
 if(value===undefined)return '';
 if(typeof value!=='string'||value.length>200)throw new Error('Use a Chess.com profile link of 200 characters or fewer.');
 const trimmed=value.trim();
 if(!trimmed)return '';
 const match=/[\u0000-\u0020\u007f]/.test(trimmed)?null:trimmed.match(PROFILE_URL);
 if(!match)throw new Error('Use a Chess.com profile link such as https://www.chess.com/member/yourname.');
 return `https://www.chess.com/member/${match[1].toLowerCase()}`;
}
