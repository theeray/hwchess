import test from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { gzipSync } from 'node:zlib';
import { buildNahoyModel, compactNahoyModel, decodeNahoyModel, rollingYearStart, positionKey, nahoyPhase, nahoyMoveFeatures, nahoyModelStatus, describeNahoyModel, selectNahoyBookMove, selectNahoyMove, loadNahoyModel } from '../src/nahoy.js';

const now = new Date('2026-12-20T12:00:00Z');
const cutoff = new Date('2025-12-20T12:00:00Z').getTime() / 1000;
const end = now.getTime() / 1000 - 60;
function record({ color = 'w', endedAt = end, moves = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], url = 'https://www.chess.com/game/live/1', result = '1-0', rules = 'chess' } = {}) {
  const chess = new Chess();
  chess.setHeader('White', color === 'w' ? 'Yoham_123' : 'Opponent');
  chess.setHeader('Black', color === 'b' ? 'Yoham_123' : 'Opponent');
  for (const move of moves) chess.move(move);
  chess.setHeader('Result', result);
  return { pgn: chess.pgn(), end_time: endedAt, url, rules, white: { username: color === 'w' ? 'Yoham_123' : 'Opponent', result: 'win' }, black: { username: color === 'b' ? 'Yoham_123' : 'Opponent', result: 'resigned' } };
}

test('rolling calendar-year cutoff includes the exact boundary, excludes older and future games, and handles leap day', () => {
  assert.equal(rollingYearStart(new Date('2024-02-29T18:01:02Z')).toISOString(), '2023-02-28T18:01:02.000Z');
  const model = buildNahoyModel([
    record({ endedAt: cutoff - 1, url: 'old' }), record({ endedAt: cutoff, url: 'boundary' }),
    record({ endedAt: end, url: 'recent' }), record({ endedAt: now.getTime() / 1000 + 1, url: 'future' })
  ], 'Yoham_123', { now });
  assert.equal(model.gameCount, 2);
  assert.equal(model.skipped.outsideWindow, 2);
  assert.ok(model.samples.every(sample => sample.endedAt >= cutoff && sample.endedAt <= now.getTime() / 1000));
});

test('only the named player’s own side is learned and duplicate archive entries are removed', () => {
  const white = record(), black = record({ color: 'b', url: 'black' });
  const model = buildNahoyModel([white, white, black], 'yOhAm_123', { now });
  assert.equal(model.gameCount, 2);
  assert.equal(model.moveCount, 6);
  assert.equal(model.skipped.duplicate, 1);
  for (const sample of model.samples) assert.ok(sample.observations.every(([key]) => key.split(' ')[1] === sample.color));
  const onlyWhite = buildNahoyModel([white], 'Yoham_123', { now });
  const afterE4 = new Chess(); afterE4.move('e4');
  assert.equal(selectNahoyMove(afterE4, ['e7e5', 'c7c5'], onlyWhite, () => 0, { now }), 'e7e5');
  assert.equal(selectNahoyBookMove(afterE4, onlyWhite, () => 0, { now }), null, 'the opponent’s move is never an observed own-side choice');
  // That fallback is a supplied engine candidate; no opponent observations were copied into the book.
  assert.ok(!onlyWhite.samples[0].observations.some(([key]) => key === positionKey(afterE4)));
  const withUuid = { ...white, uuid: 'same-game' };
  assert.equal(buildNahoyModel([withUuid, white], 'Yoham_123', { now }).gameCount, 1);
});

test('variants, unfinished games, mismatched account headers, other players and nonstandard starts are excluded', () => {
  const variant = record({ rules: 'chess960', url: 'variant' });
  const unfinished = record({ result: '*', url: 'unfinished' });
  const other = record({ url: 'other' }); other.white.username = 'SomebodyElse';
  const mismatch = record({ url: 'mismatch' }); mismatch.pgn = mismatch.pgn.replace('[White "Yoham_123"]', '[White "NotYohan"]');
  const custom = record({ url: 'custom' });
  custom.pgn = '[White "Yoham_123"]\n[Black "Opponent"]\n[SetUp "1"]\n[FEN "7k/P7/7K/8/8/8/8/8 w - - 0 1"]\n[Result "1-0"]\n\n1. a8=Q+ 1-0';
  const model = buildNahoyModel([variant, unfinished, other, mismatch, custom, record({ url: 'valid' })], 'Yoham_123', { now });
  assert.equal(model.gameCount, 1);
  assert.equal(model.skipped.variant, 1);
  assert.equal(model.skipped.incomplete, 1);
  assert.equal(model.skipped.otherPlayer, 2);
  assert.equal(model.skipped.nonstandardStart, 1);
});

test('an observed legal choice wins over engine alternatives; choosing a move leaves the board unchanged', () => {
  const model = buildNahoyModel([record({ moves: ['d4', 'd5', 'c4', 'e6'] })], 'Yoham_123', { now });
  const chess = new Chess(), before = chess.fen();
  assert.equal(selectNahoyMove(chess, [{ uci: 'e2e4', scoreCp: 30 }], model, () => 0, { now }), 'd2d4');
  assert.equal(selectNahoyBookMove(chess, model, () => 0, { now }), 'd2d4');
  assert.equal(chess.fen(), before);
  assert.equal(chess.history().length, 0);
});

test('expired individual games are discarded at play time without discarding newer samples', () => {
  const model = buildNahoyModel([
    record({ endedAt: cutoff, moves: ['d4', 'd5'], url: 'boundary' }),
    record({ endedAt: end, moves: ['e4', 'e5'], url: 'recent' })
  ], 'Yoham_123', { now });
  assert.equal(nahoyModelStatus(model, { now }).gameCount, 2);
  const later = new Date(now.getTime() + 1000);
  assert.equal(nahoyModelStatus(model, { now: later }).gameCount, 1);
  assert.equal(selectNahoyMove(new Chess(), [], model, () => 0, { now: later }), 'e2e4');
  assert.equal(selectNahoyBookMove(new Chess(), model, () => 0, { now: later }), 'e2e4');
  const expired = new Date('2028-01-01T00:00:00Z');
  assert.equal(nahoyModelStatus(model, { now: expired }).ready, false);
  assert.equal(selectNahoyMove(new Chess(), ['e2e4'], model, () => 0, { now: expired }), null);
  assert.equal(selectNahoyBookMove(new Chess(), model, () => 0, { now: expired }), null);
});

test('observed-only selection covers all phases and returns null off script without mutating the board', () => {
  const model = buildNahoyModel([record()], 'Yoham_123', { now });
  const middle = new Chess('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 20');
  const ending = new Chess('7k/P7/7K/8/8/8/8/8 w - - 0 40');
  model.samples[0].observations.push([positionKey(middle), 'd2d4'], [positionKey(ending), 'a7a8n']);
  for (const [chess, expected] of [[new Chess(), 'e2e4'], [middle, 'd2d4'], [ending, 'a7a8n']]) {
    const before = chess.fen();
    assert.equal(selectNahoyBookMove(chess, model, () => 0, { now }), expected);
    assert.equal(chess.fen(), before);
  }
  const unseen = new Chess(); unseen.move('a3');
  assert.equal(selectNahoyBookMove(unseen, model, () => 0, { now }), null);
  assert.equal(selectNahoyBookMove(new Chess(), null, () => 0, { now }), null);
});

test('phase classification covers opening, middlegame and low-material endgame; promotion is recognized', () => {
  assert.equal(nahoyPhase(new Chess()), 'opening');
  assert.equal(nahoyPhase(new Chess('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 20')), 'middlegame');
  const endgame = new Chess('7k/P7/7K/8/8/8/8/8 w - - 0 1');
  assert.equal(nahoyPhase(endgame), 'endgame');
  const promotion = endgame.moves({ verbose: true }).find(move => move.promotion === 'n');
  assert.equal(nahoyMoveFeatures(promotion)[8], 1);
});

test('missing and invalid models are never presented as trained and loader rejects empty or missing data', async () => {
  assert.equal(nahoyModelStatus(null, { now }).ready, false);
  assert.equal(selectNahoyMove(new Chess(), ['e2e4'], null, () => 0, { now }), null);
  await assert.rejects(loadNahoyModel({ now, fetcher: async () => ({ ok: false }) }), /not been published/);
  const empty = buildNahoyModel([], 'Yoham_123', { now });
  await assert.rejects(loadNahoyModel({ now, fetcher: async () => ({ ok: true, json: async () => empty }) }), /past 12 months/);
  const model = buildNahoyModel([record()], 'Yoham_123', { now });
  const loaded = await loadNahoyModel({ baseUrl: '/club/', now, fetcher: async (path, options) => { assert.equal(path, '/club/bots/nahoy.json'); assert.equal(options.cache, 'no-cache'); return { ok: true, json: async () => model }; } });
  assert.equal(loaded, model);
});

test('book cap preserves all accepted games and phase statistics; compressed download decodes correctly', async () => {
  const source = buildNahoyModel([
    record(), record({ moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6'], url: 'other-opening' })
  ], 'Yoham_123', { now });
  const compact = compactNahoyModel(source, { maxBookPositions: 3 });
  assert.equal(compact.gameCount, source.gameCount);
  assert.equal(compact.moveCount, source.moveCount);
  assert.deepEqual(compact.phaseCounts, source.phaseCounts);
  assert.ok(compact.book.positions <= 3);
  assert.ok(compact.book.ownMoves < source.moveCount);
  assert.equal(nahoyModelStatus(compact, { now }).moveCount, source.moveCount);
  const envelope = { encoding: 'gzip-base64', data: gzipSync(Buffer.from(JSON.stringify(compact))).toString('base64') };
  assert.deepEqual(await decodeNahoyModel(envelope), compact);
  const loaded = await loadNahoyModel({ now, fetcher: async () => ({ ok: true, json: async () => envelope }) });
  assert.equal(nahoyModelStatus(loaded, { now }).gameCount, 2);
  await assert.rejects(decodeNahoyModel({ encoding: 'gzip-base64', data: 'invalid' }), /could not be read/);
});


test('profile description reports actual eligible dates and count after samples expire', () => {
  const model = buildNahoyModel([
    record({ endedAt: cutoff, url: 'boundary' }), record({ endedAt: end, url: 'recent' })
  ], 'Yoham_123', { now });
  const initial = describeNahoyModel(model, { now });
  assert.match(initial, /Source: Yoham_123 on Chess\.com/);
  assert.match(initial, /Model imported Dec 20, 2026/);
  assert.match(initial, /2 eligible completed public games, from Dec 20, 2025 through Dec 20, 2026/);
  const later = describeNahoyModel(model, { now: new Date(now.getTime() + 1000) });
  assert.match(later, /1 eligible completed public game, from Dec 20, 2026 through Dec 20, 2026/);
  assert.doesNotMatch(later, /Dec 20, 2025/);
  assert.match(later, /rolling past 12 months/);
  assert.match(later, /Recorded choices follow Yohan.*off script, Stockfish uses a 1760 engine target/);
  assert.match(later, /approximate, not measured playing strength or an official rating/);
});

test('profile freshness is shown only after 30 days and unavailable profiles never claim a sample', () => {
  const model = buildNahoyModel([record()], 'Yoham_123', { now });
  const boundary = new Date(now.getTime() + 30 * 86400000);
  assert.doesNotMatch(describeNahoyModel(model, { now: boundary }), /over 30 days old/);
  assert.match(describeNahoyModel(model, { now: new Date(boundary.getTime() + 1) }), /over 30 days old.*refresh/);
  assert.match(describeNahoyModel(model, { now: new Date('2028-01-01') }), /needs completed games from the past 12 months/);
  assert.doesNotMatch(describeNahoyModel(null, { now }), /eligible completed public games|Model imported/);
});
