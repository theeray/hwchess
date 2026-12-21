import test from 'node:test';
import assert from 'node:assert/strict';
import {chessProfileLink,chessProfileField,chessFriendDirectory} from '../src/member-profile.js';

test('shared links cannot render non-Chess.com destinations and escape link text',()=>{
 for(const value of ['javascript:alert(1)','https://chess.com.example.org/member/player','https://www.chess.com/member/player/other','https://user:secret@www.chess.com/member/player'])assert.equal(chessProfileLink(value),'');
 const html=chessProfileLink('https://chess.com/member/Player_123?ref=club','<friend>');
 assert.match(html,/href="https:\/\/www\.chess\.com\/member\/player_123"/);
 assert.match(html,/&lt;friend&gt;/);
 assert.match(html,/rel="noopener noreferrer"/);
 assert.doesNotMatch(html,/<friend>|ref=club/);
});

test('directory shows only other members with valid shared profiles and escapes display names',()=>{
 const html=chessFriendDirectory([
  {id:'self',displayName:'Me',chessComProfile:'https://www.chess.com/member/me123'},
  {id:'a',displayName:'<Player A>',chessComProfile:'https://www.chess.com/member/player_a'},
  {id:'b',displayName:'No profile'},
  {id:'c',displayName:'Bad profile',chessComProfile:'https://example.com/member/player_c'}
 ],'self');
 assert.match(html,/&lt;Player A&gt;/);
 assert.match(html,/member\/player_a/);
 assert.doesNotMatch(html,/member\/me123|Bad profile|No profile|<Player A>/);
 assert.match(html,/choose Add Friend on Chess\.com/);
 assert.match(chessFriendDirectory([],'self'),/No other members have shared/);
});

test('optional field discloses member-only sharing and safely handles legacy invalid data',()=>{
 const html=chessProfileField('https://evil.example/" onfocus="alert(1)');
 assert.match(html,/name="chessComProfile" value=""/);
 assert.match(html,/approved club members/);
 assert.match(html,/remove it later/);
 assert.doesNotMatch(html,/onfocus|evil\.example/);
});
