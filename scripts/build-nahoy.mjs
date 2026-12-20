#!/usr/bin/env node
import { mkdir, writeFile, rename, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { resolve, dirname } from 'node:path';
import { gzipSync } from 'node:zlib';
import { buildNahoyModel, compactNahoyModel, rollingYearStart, NAHOY_USERNAME } from '../src/nahoy.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [username = NAHOY_USERNAME] = process.argv.slice(2);
if (username.toLowerCase() !== NAHOY_USERNAME.toLowerCase()) throw new Error(`This bot is configured only for ${NAHOY_USERNAME}.`);
const now = new Date(), from = rollingYearStart(now);
const agent = 'HeadwatersChessClub-Nahoy/1.0 (source: https://github.com/theeray/hwchess)';
async function getJson(url) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': agent, Accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
    if (response.status === 429 && attempt === 0) {
      const delay = Number(response.headers.get('retry-after') || 2);
      if (!Number.isFinite(delay) || delay > 10) throw new Error('Chess.com rate limited this request; retry the build later.');
      await new Promise(resolve => setTimeout(resolve, Math.max(1, delay) * 1000));
      continue;
    }
    if (!response.ok) throw new Error(`Chess.com returned HTTP ${response.status}. The build stopped without publishing a replacement profile.`);
    return response.json();
  }
  throw new Error('Chess.com rate limited this request; retry the build later.');
}

try {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(username.toLowerCase())}/games`;
  const listing = await getJson(`${base}/archives`);
  if (!Array.isArray(listing.archives)) throw new Error('Chess.com did not return an archive list.');
  const fromMonth = from.toISOString().slice(0, 7), throughMonth = now.toISOString().slice(0, 7);
  const archives = listing.archives.filter(url => {
    const match = String(url).match(/^https:\/\/api\.chess\.com\/pub\/player\/([a-z0-9_-]+)\/games\/(\d{4})\/(\d{2})$/i);
    return match && match[1].toLowerCase() === username.toLowerCase() && `${match[2]}-${match[3]}` >= fromMonth && `${match[2]}-${match[3]}` <= throughMonth;
  }).sort();
  const games = [];
  // Requests are deliberately serial, as required by the public API's rate-limit guidance.
  for (const url of archives) {
    const archive = await getJson(url);
    if (!Array.isArray(archive.games)) throw new Error('Chess.com did not return the expected games array.');
    games.push(...archive.games);
    console.log(`Read ${url.slice(-7)}: ${archive.games.length} public archive games.`);
  }
  const model = compactNahoyModel(buildNahoyModel(games, username, { now }));
  if (!model.gameCount) throw new Error('No eligible completed standard-chess games were found in the past 12 months.');
  const destination = resolve(root, 'public/bots/nahoy.json');
  await mkdir(dirname(destination), { recursive: true });
  const envelope = { schemaVersion: 1, encoding: 'gzip-base64', username: model.username, generatedAt: model.generatedAt,
    data: gzipSync(Buffer.from(JSON.stringify(model)), { level: 9 }).toString('base64') };
  const temporary = `${destination}.tmp-${process.pid}`;
  try { await writeFile(temporary, JSON.stringify(envelope)); await rename(temporary, destination); }
  finally { await rm(temporary, { force: true }); }
  console.log(JSON.stringify({ username: model.username, games: model.gameCount, ownMoves: model.moveCount, phaseCounts: model.phaseCounts, book: model.book,
    from: model.window.from, through: model.window.through, skipped: model.skipped }, null, 2));
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
