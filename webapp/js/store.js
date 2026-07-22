/**
 * State lives entirely in this browser's localStorage — no server. The
 * Control and Monitor pages sync via BroadcastChannel plus the native
 * `storage` event (fires in every OTHER tab/window of the same browser when
 * localStorage changes here), with a slow poll as a last-resort fallback
 * for browsers that handle these APIs differently for file:// pages.
 */
window.Store = (function () {
  const STORAGE_KEY = 'ifs_leaderboard_state_v1';
  const CHANNEL_NAME = 'ifs_leaderboard_channel_v1';

  function genId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'p-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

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

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        config: Object.assign(defaultState().config, parsed.config || {}),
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
    listeners.forEach((fn) => fn(state));
  }

  function reloadFromStorage() {
    const fresh = load();
    if (fresh.updatedAt !== state.updatedAt) {
      state = fresh;
      notify();
    }
  }

  function save() {
    state.updatedAt = Date.now();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      console.error('Failed to save state:', err);
      alert(
        'Could not save changes — this browser\'s local storage may be full. ' +
          'A large poster image is the usual cause; try removing it.'
      );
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

  // Fires in every OTHER tab/window of this browser when the state changes.
  window.addEventListener('storage', (e) => {
    if (e.key !== STORAGE_KEY) return;
    reloadFromStorage();
  });
  if (channel) channel.onmessage = () => reloadFromStorage();
  // Belt-and-braces: some browsers restrict storage events / BroadcastChannel
  // for pages opened straight from disk (file://). A slow poll guarantees
  // the two tabs still converge either way.
  setInterval(reloadFromStorage, 700);

  function subscribe(fn) {
    listeners.add(fn);
    fn(state);
    return () => listeners.delete(fn);
  }

  function getState() {
    return state;
  }

  /** Sorted view of players (best first) with rank + tie info attached. */
  function getRanked() {
    const { scoringMode, timeMattersForScore } = state.config;
    const useTime = scoringMode === 'time' || (scoringMode === 'score' && timeMattersForScore);
    const hasResult = (p) => (scoringMode === 'time' ? p.timeMs != null : p.score != null);
    const withFlags = state.players.map((p) => Object.assign({}, p, { hasResult: hasResult(p) }));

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
      if (!p.hasResult) return Object.assign({}, p, { rank: null });
      if (key !== prevKey) {
        rank = rank + 1;
        prevKey = key;
      }
      return Object.assign({}, p, { rank });
    });
  }

  function updateConfig(patch) {
    patch = patch || {};
    const allowed = [
      'gameName',
      'posterUrl',
      'scoringMode',
      'timeMattersForScore',
      'sessionActive',
      'ended',
      'winnerId',
    ];
    allowed.forEach((key) => {
      if (key in patch) state.config[key] = patch[key];
    });
    save();
  }

  function addPlayer(name) {
    const clean = String(name || '').trim();
    if (!clean) return;
    state.players.push({
      id: genId(),
      name: clean,
      score: null,
      timeMs: null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    save();
  }

  function updatePlayer(id, patch) {
    patch = patch || {};
    const p = state.players.find((x) => x.id === id);
    if (!p) return;
    if ('name' in patch) p.name = String(patch.name).trim() || p.name;
    if ('score' in patch) p.score = patch.score === null || patch.score === '' ? null : Number(patch.score);
    if ('timeMs' in patch) p.timeMs = patch.timeMs === null ? null : Number(patch.timeMs);
    p.updatedAt = Date.now();
    save();
  }

  function deletePlayer(id) {
    state.players = state.players.filter((x) => x.id !== id);
    if (state.config.winnerId === id) state.config.winnerId = null;
    save();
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
    save();
  }

  function clearWinner() {
    state.config.ended = false;
    state.config.winnerId = null;
    state.config.sessionActive = true;
    save();
  }

  function resetPlayers() {
    state.players = [];
    state.config.winnerId = null;
    state.config.ended = false;
    save();
  }

  function resetAll() {
    state = defaultState();
    save();
  }

  function toCsv() {
    const ranked = getRanked();
    const rows = [['Rank', 'Player', 'Score', 'Time (mm:ss.mmm)', 'Time (ms)']];
    ranked.forEach((p) => {
      rows.push([
        p.rank ?? '',
        p.name,
        p.score ?? '',
        p.timeMs != null ? window.Fmt.formatTime(p.timeMs) : '',
        p.timeMs ?? '',
      ]);
    });
    return rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  }

  function exportCsv() {
    const csv = toCsv();
    const name = (state.config.gameName || 'leaderboard').replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${name}_results.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  return {
    subscribe,
    getState,
    getRanked,
    updateConfig,
    addPlayer,
    updatePlayer,
    deletePlayer,
    endGame,
    clearWinner,
    resetPlayers,
    resetAll,
    exportCsv,
  };
})();
