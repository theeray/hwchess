import { Chess, DEFAULT_POSITION } from 'chess.js';

export const NAHOY_USERNAME = 'Yoham_123';
export const NAHOY_PHASES = ['opening', 'middlegame', 'endgame'];
export const NAHOY_FEATURES = ['capture', 'check', 'castle', 'pawn', 'minor', 'rook', 'queen', 'king', 'promotion', 'forward', 'center'];
const prepared = new WeakMap();
const validated = new WeakSet();
const dateValue = value => value instanceof Date ? new Date(value) : new Date(value ?? Date.now());

export function rollingYearStart(value = new Date()) {
  const date = dateValue(value);
  if (!Number.isFinite(date.getTime())) throw new Error('Choose a valid training date.');
  const month = date.getUTCMonth();
  date.setUTCFullYear(date.getUTCFullYear() - 1);
  if (date.getUTCMonth() !== month) date.setUTCDate(0);
  return date;
}

export function positionKey(chess) { return chess.fen().split(' ').slice(0, 4).join(' '); }
const uci = move => move.from + move.to + (move.promotion || '');

export function nahoyPhase(chess) {
  const weights = { p: 0, n: 1, b: 1, r: 2, q: 4, k: 0 };
  const material = chess.board().flat().reduce((n, piece) => n + (piece ? weights[piece.type] : 0), 0);
  if (material <= 6) return 'endgame';
  return Number(chess.fen().split(' ')[5]) <= 12 && material >= 18 ? 'opening' : 'middlegame';
}

export function nahoyMoveFeatures(move) {
  const castle = /[kq]/.test(move.flags || '') && move.piece === 'k';
  const progress = (Number(move.to[1]) - Number(move.from[1])) * (move.color === 'w' ? 1 : -1);
  return [
    !!move.captured, /[+#]/.test(move.san || ''), castle, move.piece === 'p',
    ['n', 'b'].includes(move.piece), move.piece === 'r', move.piece === 'q', move.piece === 'k' && !castle,
    !!move.promotion, progress > 0, /^[de][45]$/.test(move.to)
  ].map(Number);
}

const blankStyle = () => ({ n: 0, selected: NAHOY_FEATURES.map(() => 0), available: NAHOY_FEATURES.map(() => 0) });
const styles = () => Object.fromEntries(NAHOY_PHASES.map(phase => [phase, blankStyle()]));

function ownColor(game, username) {
  const name = username.toLowerCase();
  const white = game.white?.username?.toLowerCase() === name;
  const black = game.black?.username?.toLowerCase() === name;
  return white === black ? null : white ? 'w' : 'b';
}

/** Pure build step: API records in, only the requested player's own completed-game moves out. */
export function buildNahoyModel(games, username = NAHOY_USERNAME, { now = new Date() } = {}) {
  if (typeof username !== 'string' || !/^[a-z0-9_-]{2,50}$/i.test(username)) throw new Error('Enter a valid Chess.com username.');
  if (!Array.isArray(games)) throw new Error('Expected a Chess.com archive games array.');
  const through = dateValue(now), from = rollingYearStart(through);
  const lower = from.getTime() / 1000, upper = through.getTime() / 1000;
  const samples = [], seen = new Set();
  const skipped = { outsideWindow: 0, variant: 0, otherPlayer: 0, incomplete: 0, duplicate: 0, invalidPgn: 0, nonstandardStart: 0 };
  for (const game of games) {
    if (game.rules !== 'chess') { skipped.variant++; continue; }
    const endedAt = Number(game.end_time);
    if (!Number.isFinite(endedAt) || endedAt < lower || endedAt > upper) { skipped.outsideWindow++; continue; }
    const color = ownColor(game, username);
    if (!color) { skipped.otherPlayer++; continue; }
    if (typeof game.pgn !== 'string' || game.pgn.length > 150000) { skipped.invalidPgn++; continue; }
    const identities = [game.uuid ? `uuid:${game.uuid}` : null, game.url ? `url:${game.url}` : null].filter(Boolean);
    if (!identities.length) identities.push(`${endedAt}:${game.white.username}:${game.black.username}:${game.pgn}`);
    if (identities.some(identity => seen.has(identity))) { skipped.duplicate++; continue; }
    let history, headers;
    try {
      const gameChess = new Chess();
      gameChess.loadPgn(game.pgn);
      headers = gameChess.getHeaders();
      if (!['1-0', '0-1', '1/2-1/2'].includes(headers.Result)) { skipped.incomplete++; continue; }
      if ((headers.Variant && headers.Variant.toLowerCase() !== 'standard') || (headers.FEN && headers.FEN !== DEFAULT_POSITION)) { skipped.nonstandardStart++; continue; }
      const ownHeader = color === 'w' ? headers.White : headers.Black;
      if (!ownHeader || ownHeader.toLowerCase() !== username.toLowerCase()) { skipped.otherPlayer++; continue; }
      history = gameChess.history({ verbose: true });
    } catch { skipped.invalidPgn++; continue; }
    if (!history.length) { skipped.incomplete++; continue; }
    const chess = new Chess(), observations = [], sampleStyles = styles();
    try {
      for (const recorded of history) {
        if (chess.turn() === color) {
          const legal = chess.moves({ verbose: true });
          const chosen = legal.find(move => uci(move) === uci(recorded));
          if (!chosen) throw new Error('Illegal game history');
          const phase = nahoyPhase(chess), style = sampleStyles[phase], features = nahoyMoveFeatures(chosen), availableFeatures = legal.map(nahoyMoveFeatures);
          observations.push([positionKey(chess), uci(chosen)]);
          style.n++;
          for (let i = 0; i < NAHOY_FEATURES.length; i++) {
            style.selected[i] += features[i];
            style.available[i] += availableFeatures.reduce((total, values) => total + values[i], 0) / legal.length;
          }
        }
        chess.move({ from: recorded.from, to: recorded.to, ...(recorded.promotion ? { promotion: recorded.promotion } : {}) });
      }
    } catch { skipped.invalidPgn++; continue; }
    identities.forEach(identity => seen.add(identity));
    if (observations.length) samples.push({ endedAt, color, observations, styles: sampleStyles });
  }
  samples.sort((a, b) => a.endedAt - b.endedAt);
  const phaseCounts = Object.fromEntries(NAHOY_PHASES.map(phase => [phase, samples.reduce((n, sample) => n + sample.styles[phase].n, 0)]));
  return {
    schemaVersion: 1, name: 'Nahoy', username, generatedAt: through.toISOString(),
    window: { policy: 'rolling-12-months', from: from.toISOString(), through: through.toISOString() },
    gameCount: samples.length, moveCount: samples.reduce((n, sample) => n + sample.observations.length, 0), phaseCounts, skipped,
    method: 'Observed own-side position frequencies and phase-specific move-feature preferences; engine-supported outside observed positions.',
    samples
  };
}

/** Limit the exact-position book while keeping every accepted game's full phase statistics. */
export function compactNahoyModel(model, { maxBookPositions = 8000 } = {}) {
  if (!Number.isInteger(maxBookPositions) || maxBookPositions < 3 || maxBookPositions > 30000) throw new Error('Choose a valid book size.');
  const frequencies = Object.fromEntries(NAHOY_PHASES.map(phase => [phase, new Map()]));
  const observationPhase = (key, index) => {
    const weights = { n: 1, b: 1, r: 2, q: 4 }, material = [...key.split(' ')[0]].reduce((sum, piece) => sum + (weights[piece.toLowerCase()] || 0), 0);
    return material <= 6 ? 'endgame' : index < 12 && material >= 18 ? 'opening' : 'middlegame';
  };
  for (const sample of model.samples) sample.observations.forEach(([key], index) => {
    const counts = frequencies[observationPhase(key, index)]; counts.set(key, (counts.get(key) || 0) + 1);
  });
  const order = entries => [...entries].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const selected = new Set(), quotas = [0.25, 0.4375, 0.3125];
  NAHOY_PHASES.forEach((phase, index) => order(frequencies[phase]).slice(0, Math.floor(maxBookPositions * quotas[index])).forEach(([key]) => selected.add(key)));
  const all = new Map();
  for (const counts of Object.values(frequencies)) for (const [key, count] of counts) all.set(key, (all.get(key) || 0) + count);
  for (const [key] of order(all)) { if (selected.size >= maxBookPositions) break; selected.add(key); }
  const samples = model.samples.map(sample => ({ ...sample, observations: sample.observations.filter(([key]) => selected.has(key)),
    styles: Object.fromEntries(NAHOY_PHASES.map(phase => [phase, { ...sample.styles[phase], available: sample.styles[phase].available.map(value => Math.round(value * 1000) / 1000) }])) }));
  return { ...model, samples, book: { maxPositions: maxBookPositions, positions: selected.size, ownMoves: samples.reduce((sum, sample) => sum + sample.observations.length, 0),
    selection: 'Most frequent positions with reserved opening, middlegame and endgame coverage. Phase preferences include every accepted game.' } };
}

function validateModel(model) {
  if (model && validated.has(model)) return;
  if (!model || model.schemaVersion !== 1 || model.name !== 'Nahoy' || model.username?.toLowerCase() !== NAHOY_USERNAME.toLowerCase()) throw new Error('Nahoy’s game profile is unavailable.');
  if (!Number.isFinite(Date.parse(model.generatedAt)) || !Array.isArray(model.samples) || model.samples.length > 30000) throw new Error('Nahoy’s game profile is invalid.');
  for (const sample of model.samples) {
    if (!Number.isFinite(sample.endedAt) || !['w', 'b'].includes(sample.color) || !Array.isArray(sample.observations) || sample.observations.length > 1000) throw new Error('Nahoy’s game profile is invalid.');
    for (const phase of NAHOY_PHASES) {
      const style = sample.styles?.[phase];
      if (!style || !Number.isInteger(style.n) || style.n < 0 || ![style.selected, style.available].every(values => Array.isArray(values) && values.length === NAHOY_FEATURES.length && values.every(v => Number.isFinite(v) && v >= 0 && v <= style.n + 0.000001))) throw new Error('Nahoy’s game profile is invalid.');
    }
    for (const observation of sample.observations) if (!Array.isArray(observation) || typeof observation[0] !== 'string' || observation[0].length > 110 || !/^[a-h][1-8][a-h][1-8][nbrq]?$/.test(observation[1])) throw new Error('Nahoy’s game profile is invalid.');
  }
  validated.add(model);
}

function compile(model, now = new Date()) {
  validateModel(model);
  const date = dateValue(now), lower = rollingYearStart(date).getTime() / 1000, upper = date.getTime() / 1000;
  const eligible = model.samples.filter(sample => sample.endedAt >= lower && sample.endedAt <= upper);
  // Individual end times are checked on every use. The heavy tables are rebuilt only when eligibility changes.
  const key = eligible.map(sample => sample.endedAt).join(',');
  const previous = prepared.get(model);
  if (previous?.key === key) return previous;
  const positions = new Map(), combined = styles();
  let moveCount = 0, bookMoveCount = 0;
  for (const sample of eligible) {
    for (const [key, move] of sample.observations) {
      const counts = positions.get(key) || new Map(); counts.set(move, (counts.get(move) || 0) + 1); positions.set(key, counts); bookMoveCount++;
    }
    for (const phase of NAHOY_PHASES) {
      const target = combined[phase], source = sample.styles[phase]; target.n += source.n; moveCount += source.n;
      for (let i = 0; i < NAHOY_FEATURES.length; i++) { target.selected[i] += source.selected[i]; target.available[i] += source.available[i]; }
    }
  }
  const result = { key, positions, styles: combined, gameCount: eligible.length, moveCount, bookMoveCount, phaseCounts: Object.fromEntries(NAHOY_PHASES.map(phase => [phase, combined[phase].n])),
    firstGame: eligible.length ? new Date(Math.min(...eligible.map(game => game.endedAt)) * 1000).toISOString() : null,
    lastGame: eligible.length ? new Date(Math.max(...eligible.map(game => game.endedAt)) * 1000).toISOString() : null };
  prepared.set(model, result); return result;
}

export function nahoyModelStatus(model, { now = new Date() } = {}) {
  try {
    const compiled = compile(model, now);
    return { ready: compiled.gameCount > 0, reason: compiled.gameCount ? '' : 'Nahoy needs completed games from the past 12 months.', username: model.username,
      gameCount: compiled.gameCount, moveCount: compiled.moveCount, bookMoveCount: compiled.bookMoveCount, phaseCounts: compiled.phaseCounts,
      from: compiled.firstGame, to: compiled.lastGame, generatedAt: model.generatedAt,
      needsRefresh: dateValue(now).getTime() - Date.parse(model.generatedAt) > 30 * 86400000 };
  } catch (error) { return { ready: false, reason: error.message, gameCount: 0, phaseCounts: { opening: 0, middlegame: 0, endgame: 0 } }; }
}

/** Plain text for the play screen, recalculated against the same rolling cutoff as move selection. */
export function describeNahoyModel(model, { now = new Date(), timeZone = 'America/Chicago' } = {}) {
  const status = nahoyModelStatus(model, { now });
  if (!status.ready) return status.reason || 'Nahoy’s game profile is unavailable.';
  const dates = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone });
  const date = value => dates.format(new Date(value));
  const freshness = status.needsRefresh
    ? 'This profile is over 30 days old; it needs a refresh to include newer games.'
    : 'Newer games are included when the profile is refreshed.';
  return `Source: ${status.username} on Chess.com. Model imported ${date(status.generatedAt)}. ${status.gameCount.toLocaleString('en-US')} eligible completed public ${status.gameCount === 1 ? 'game' : 'games'}, from ${date(status.from)} through ${date(status.to)}. ${freshness} Only games still within the rolling past 12 months are used. Recorded choices follow Yohan’s eligible games; off script, Stockfish uses a 1760 engine target. This is approximate, not measured playing strength or an official rating, and does not reproduce Yohan’s judgment. Not affiliated with Chess.com.`;
}

export async function decodeNahoyModel(payload) {
  if (payload?.encoding !== 'gzip-base64') return payload;
  if (typeof DecompressionStream !== 'function') throw new Error('Nahoy needs a browser with compressed-profile support. Please update your browser.');
  if (typeof payload.data !== 'string' || payload.data.length > 2000000) throw new Error('Nahoy’s compressed game profile is invalid.');
  try {
    const bytes = Uint8Array.from(atob(payload.data), character => character.charCodeAt(0));
    const text = await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    if (text.length > 20000000) throw new Error('Oversized profile');
    return JSON.parse(text);
  } catch { throw new Error('Nahoy’s compressed game profile could not be read.'); }
}

export async function loadNahoyModel({ baseUrl = '/', now = new Date(), fetcher = globalThis.fetch } = {}) {
  const response = await fetcher(`${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}bots/nahoy.json`, { cache: 'no-cache' });
  if (!response.ok) throw new Error('Nahoy’s game profile has not been published yet.');
  const model = await decodeNahoyModel(await response.json()), status = nahoyModelStatus(model, { now });
  if (!status.ready) throw new Error(status.reason);
  return model;
}

function weighted(items, random) {
  const total = items.reduce((n, item) => n + item.weight, 0);
  let value = Math.min(0.999999999, Math.max(0, Number(random()) || 0)) * total;
  for (const item of items) { value -= item.weight; if (value < 0) return item.uci; }
  return items.at(-1)?.uci || null;
}

function observedMove(chess, data, legal, random) {
  const known = [...(data.positions.get(positionKey(chess)) || [])].filter(([move]) => legal.has(move)).map(([uci, weight]) => ({ uci, weight }));
  return known.length ? weighted(known, random) : null;
}

/** Only eligible own-side recorded choices; null means the engine must choose off book. */
export function selectNahoyBookMove(chess, model, random = Math.random, { now = new Date() } = {}) {
  let data;
  try { data = compile(model, now); } catch { return null; }
  if (!data.gameCount) return null;
  return observedMove(chess, data, new Map(chess.moves({ verbose: true }).map(move => [uci(move), move])), random);
}

/** Statistical candidate helper retained for experiments. The native 1760 opponent uses only the observed book, then Stockfish's strength-limited bestmove. */
export function selectNahoyMove(chess, candidateMoves, model, random = Math.random, { now = new Date() } = {}) {
  let data;
  try { data = compile(model, now); } catch { return null; }
  if (!data.gameCount) return null;
  const legal = new Map(chess.moves({ verbose: true }).map(move => [uci(move), move]));
  const known = observedMove(chess, data, legal, random);
  if (known) return known;
  const candidates = [...new Map((candidateMoves || []).map(candidate => typeof candidate === 'string' ? { uci: candidate } : candidate).filter(candidate => candidate && legal.has(candidate.uci)).map(candidate => [candidate.uci, candidate])).values()];
  if (!candidates.length) return null;
  const style = data.styles[nahoyPhase(chess)], best = Math.max(...candidates.filter(candidate => Number.isFinite(candidate.scoreCp)).map(candidate => candidate.scoreCp), -100000);
  return weighted(candidates.map(candidate => {
    const features = nahoyMoveFeatures(legal.get(candidate.uci)); let bias = 0;
    if (style.n >= 4) for (let i = 0; i < features.length; i++) {
      const selected = (style.selected[i] + 2) / (style.n + 4), available = (style.available[i] + 2) / (style.n + 4);
      const ratio = features[i] ? selected / available : (1 - selected) / (1 - available);
      bias += Math.max(-1, Math.min(1, Math.log(ratio))) * 0.45;
    }
    const loss = Number.isFinite(candidate.scoreCp) ? Math.max(0, best - candidate.scoreCp) : 0;
    return { uci: candidate.uci, weight: Math.exp(Math.max(-2, Math.min(2, bias))) * Math.exp(-Math.min(loss, 1200) / 180) };
  }), random);
}

export const chooseNahoyMove = selectNahoyMove;
