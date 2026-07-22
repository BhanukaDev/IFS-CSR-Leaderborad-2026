import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.join(__dirname, 'data');
export const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
export const EXPORTS_DIR = path.join(DATA_DIR, 'exports');
const STATE_FILE = path.join(DATA_DIR, 'state.json');

for (const dir of [DATA_DIR, UPLOADS_DIR, EXPORTS_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}

/**
 * scoringMode:
 *   "score" -> higher score is better (optionally time as tie-breaker)
 *   "time"  -> lower time is better (a pure "least time" game)
 * timeMattersForScore: only relevant for "score" mode. When true the stopwatch
 *   is shown and time breaks ties between equal scores.
 */
function defaultState() {
  return {
    config: {
      gameName: 'IFS Mini Carnival',
      posterUrl: null,
      scoringMode: 'score',
      timeMattersForScore: false,
      sessionActive: false,
      ended: false,
      winnerId: null,
    },
    players: [],
    updatedAt: Date.now(),
  };
}

let state = load();

function load() {
  try {
    const raw = fs.readFileSync(STATE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    // Merge with defaults so older files stay compatible.
    return {
      config: { ...defaultState().config, ...(parsed.config || {}) },
      players: Array.isArray(parsed.players) ? parsed.players : [],
      updatedAt: parsed.updatedAt || Date.now(),
    };
  } catch {
    return defaultState();
  }
}

let saveTimer = null;
function persist() {
  state.updatedAt = Date.now();
  // Debounced write to avoid hammering disk on rapid stopwatch edits.
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
    } catch (err) {
      console.error('Failed to persist state:', err.message);
    }
  }, 150);
}

export function getState() {
  return state;
}

/** Sorted view of players (best first) with rank + tie info attached. */
export function getRanked() {
  const { scoringMode, timeMattersForScore } = state.config;
  const useTime = scoringMode === 'time' || (scoringMode === 'score' && timeMattersForScore);

  const hasResult = (p) =>
    scoringMode === 'time' ? p.timeMs != null : p.score != null;

  const withFlags = state.players.map((p) => ({ ...p, hasResult: hasResult(p) }));

  withFlags.sort((a, b) => {
    // Players without a result always sink to the bottom.
    if (a.hasResult !== b.hasResult) return a.hasResult ? -1 : 1;
    if (!a.hasResult && !b.hasResult) return a.createdAt - b.createdAt;

    if (scoringMode === 'time') {
      return (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity);
    }
    // score mode: higher score first
    const byScore = (b.score ?? -Infinity) - (a.score ?? -Infinity);
    if (byScore !== 0) return byScore;
    if (useTime) return (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity);
    return a.createdAt - b.createdAt;
  });

  // Dense ranking (ties share a rank).
  let rank = 0;
  let prevKey = null;
  return withFlags.map((p, i) => {
    const key =
      scoringMode === 'time'
        ? `${p.timeMs}`
        : `${p.score}|${useTime ? p.timeMs : ''}`;
    if (!p.hasResult) {
      return { ...p, rank: null };
    }
    if (key !== prevKey) {
      rank = rank + 1;
      prevKey = key;
    }
    return { ...p, rank };
  });
}

// ---- Mutations -----------------------------------------------------------

export function updateConfig(patch = {}) {
  const allowed = [
    'gameName',
    'posterUrl',
    'scoringMode',
    'timeMattersForScore',
    'sessionActive',
    'ended',
    'winnerId',
  ];
  for (const key of allowed) {
    if (key in patch) state.config[key] = patch[key];
  }
  persist();
  return state;
}

export function startSession() {
  state.config.sessionActive = true;
  state.config.ended = false;
  state.config.winnerId = null;
  persist();
  return state;
}

export function addPlayer(name) {
  const clean = String(name || '').trim();
  if (!clean) return state;
  state.players.push({
    id: crypto.randomUUID(),
    name: clean,
    score: null,
    timeMs: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  });
  persist();
  return state;
}

export function updatePlayer(id, patch = {}) {
  const p = state.players.find((x) => x.id === id);
  if (!p) return state;
  if ('name' in patch) p.name = String(patch.name).trim() || p.name;
  if ('score' in patch) p.score = patch.score === null ? null : Number(patch.score);
  if ('timeMs' in patch) p.timeMs = patch.timeMs === null ? null : Number(patch.timeMs);
  p.updatedAt = Date.now();
  persist();
  return state;
}

export function deletePlayer(id) {
  state.players = state.players.filter((x) => x.id !== id);
  if (state.config.winnerId === id) state.config.winnerId = null;
  persist();
  return state;
}

export function endGame(winnerId) {
  state.config.ended = true;
  state.config.sessionActive = false;
  if (winnerId) {
    state.config.winnerId = winnerId;
  } else {
    const ranked = getRanked();
    state.config.winnerId = ranked.length && ranked[0].hasResult ? ranked[0].id : null;
  }
  persist();
  return state;
}

export function clearWinner() {
  state.config.ended = false;
  state.config.winnerId = null;
  state.config.sessionActive = true;
  persist();
  return state;
}

export function resetPlayers() {
  state.players = [];
  state.config.winnerId = null;
  state.config.ended = false;
  persist();
  return state;
}

export function resetAll() {
  state = defaultState();
  persist();
  return state;
}

export function toCsv() {
  const ranked = getRanked();
  const rows = [['Rank', 'Player', 'Score', 'Time (mm:ss.mmm)', 'Time (ms)']];
  for (const p of ranked) {
    rows.push([
      p.rank ?? '',
      p.name,
      p.score ?? '',
      p.timeMs != null ? formatTime(p.timeMs) : '',
      p.timeMs ?? '',
    ]);
  }
  return rows
    .map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
    .join('\r\n');
}

function formatTime(ms) {
  const totalMs = Math.max(0, Math.round(ms));
  const m = Math.floor(totalMs / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const millis = totalMs % 1000;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
