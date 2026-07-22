/**
 * Backend-free game state store.
 *
 * Everything runs in the browser: state lives in localStorage (so it
 * survives closing/reopening a tab) and every change is pushed to other
 * tabs/windows on the same origin via BroadcastChannel, with a
 * localStorage "storage" event and a slow poll as fallbacks. This is what
 * keeps the Control tab and the Monitor tab in sync without any server.
 */
const GameStore = (function () {
  const STORAGE_KEY = 'ifsCarnivalState.v1';
  const CHANNEL_NAME = 'ifs-carnival-v1';

  function defaultState() {
    return {
      config: {
        gameName: 'IFS Mini Carnival',
        posterUrl: null,
        scoringMode: 'score', // 'score' | 'time'
        timeMattersForScore: false,
        sessionActive: false,
        ended: false,
        winnerId: null,
      },
      players: [],
      updatedAt: Date.now(),
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        config: { ...defaultState().config, ...(parsed.config || {}) },
        players: Array.isArray(parsed.players) ? parsed.players : [],
        updatedAt: parsed.updatedAt || Date.now(),
      };
    } catch {
      return defaultState();
    }
  }

  let state = load();
  const listeners = new Set();

  let channel = null;
  try {
    channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL_NAME) : null;
  } catch {
    channel = null;
  }

  function notify() {
    listeners.forEach((fn) => {
      try {
        fn(snapshot());
      } catch (err) {
        console.error('GameStore listener error:', err);
      }
    });
  }

  function persist() {
    state.updatedAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('Failed to persist state (localStorage full?):', err);
    }
    if (channel) {
      try {
        channel.postMessage({ updatedAt: state.updatedAt });
      } catch {
        /* ignore */
      }
    }
    notify();
  }

  function reloadFromStorage() {
    const fresh = load();
    if (fresh.updatedAt !== state.updatedAt) {
      state = fresh;
      notify();
    }
  }

  if (channel) channel.onmessage = () => reloadFromStorage();
  window.addEventListener('storage', (e) => {
    if (e.key === STORAGE_KEY) reloadFromStorage();
  });
  // Belt-and-braces fallback: some browsers restrict storage events / the
  // BroadcastChannel API for pages opened straight from disk (file://).
  // A slow poll guarantees the two tabs still converge either way.
  setInterval(reloadFromStorage, 700);

  /** Sorted view of players (best first) with rank + tie info attached. */
  function getRanked() {
    const { scoringMode, timeMattersForScore } = state.config;
    const useTime = scoringMode === 'time' || (scoringMode === 'score' && timeMattersForScore);

    const hasResult = (p) => (scoringMode === 'time' ? p.timeMs != null : p.score != null);

    const withFlags = state.players.map((p) => ({ ...p, hasResult: hasResult(p) }));

    withFlags.sort((a, b) => {
      if (a.hasResult !== b.hasResult) return a.hasResult ? -1 : 1;
      if (!a.hasResult && !b.hasResult) return a.createdAt - b.createdAt;

      if (scoringMode === 'time') {
        return (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity);
      }
      const byScore = (b.score ?? -Infinity) - (a.score ?? -Infinity);
      if (byScore !== 0) return byScore;
      if (useTime) return (a.timeMs ?? Infinity) - (b.timeMs ?? Infinity);
      return a.createdAt - b.createdAt;
    });

    let rank = 0;
    let prevKey = null;
    return withFlags.map((p) => {
      const key = scoringMode === 'time' ? `${p.timeMs}` : `${p.score}|${useTime ? p.timeMs : ''}`;
      if (!p.hasResult) return { ...p, rank: null };
      if (key !== prevKey) {
        rank = rank + 1;
        prevKey = key;
      }
      return { ...p, rank };
    });
  }

  function snapshot() {
    return {
      config: state.config,
      players: getRanked(),
      updatedAt: state.updatedAt,
    };
  }

  // ---- Mutations ----------------------------------------------------------

  function updateConfig(patch = {}) {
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
  }

  function startSession() {
    state.config.sessionActive = true;
    state.config.ended = false;
    state.config.winnerId = null;
    persist();
  }

  function addPlayer(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    state.players.push({
      id: uuid(),
      name: clean,
      score: null,
      timeMs: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    persist();
  }

  function updatePlayer(id, patch = {}) {
    const p = state.players.find((x) => x.id === id);
    if (!p) return;
    if ('name' in patch) p.name = String(patch.name).trim() || p.name;
    if ('score' in patch) p.score = patch.score === null ? null : Number(patch.score);
    if ('timeMs' in patch) p.timeMs = patch.timeMs === null ? null : Number(patch.timeMs);
    p.updatedAt = Date.now();
    persist();
  }

  function deletePlayer(id) {
    state.players = state.players.filter((x) => x.id !== id);
    if (state.config.winnerId === id) state.config.winnerId = null;
    persist();
  }

  function endGame(winnerId) {
    state.config.ended = true;
    state.config.sessionActive = false;
    if (winnerId) {
      state.config.winnerId = winnerId;
    } else {
      const ranked = getRanked();
      state.config.winnerId = ranked.length && ranked[0].hasResult ? ranked[0].id : null;
    }
    persist();
  }

  function clearWinner() {
    state.config.ended = false;
    state.config.winnerId = null;
    state.config.sessionActive = true;
    persist();
  }

  function resetPlayers() {
    state.players = [];
    state.config.winnerId = null;
    state.config.ended = false;
    persist();
  }

  function resetAll() {
    state = defaultState();
    persist();
  }

  function toCsv() {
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

  function exportCsv() {
    const csv = '﻿' + toCsv(); // BOM so Excel opens UTF-8 correctly
    const name = (state.config.gameName || 'leaderboard').replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}_results.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /** Reads an <input type="file"> image and stores it as a data URL. */
  function setPosterFromFile(file, onDone) {
    if (!file || !file.type.startsWith('image/')) {
      onDone && onDone(new Error('Please choose an image file.'));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      onDone && onDone(new Error('Image is too large (max 15MB).'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      updateConfig({ posterUrl: reader.result });
      onDone && onDone(null);
    };
    reader.onerror = () => onDone && onDone(new Error('Could not read the image.'));
    reader.readAsDataURL(file);
  }

  return {
    subscribe(fn) {
      listeners.add(fn);
      fn(snapshot());
      return () => listeners.delete(fn);
    },
    snapshot,
    actions: {
      updateConfig,
      startSession,
      addPlayer,
      updatePlayer,
      deletePlayer,
      endGame,
      clearWinner,
      resetPlayers,
      resetAll,
    },
    exportCsv,
    setPosterFromFile,
  };
})();
