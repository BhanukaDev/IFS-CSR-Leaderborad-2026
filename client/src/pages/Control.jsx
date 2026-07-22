import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useGame } from '../useGame.js';
import { formatTime, ordinal } from '../format.js';
import PlayerTime from '../components/PlayerTime.jsx';

export default function Control() {
  const { state, connected, actions } = useGame();
  const [newName, setNewName] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  if (!state) {
    return (
      <div className="page">
        <p className="muted">Connecting to server…</p>
      </div>
    );
  }

  const { config, players } = state;
  const usesTime =
    config.scoringMode === 'time' ||
    (config.scoringMode === 'score' && config.timeMattersForScore);
  const usesScore = config.scoringMode === 'score';

  const played = players.filter((p) => p.hasResult);
  const pending = players.filter((p) => !p.hasResult);

  const addPlayer = () => {
    const name = newName.trim();
    if (!name) return;
    actions.addPlayer(name);
    setNewName('');
  };

  const onPoster = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const form = new FormData();
      form.append('poster', file);
      const res = await fetch('/api/poster', { method: 'POST', body: form });
      if (!res.ok) throw new Error('upload failed');
    } catch (err) {
      alert('Poster upload failed: ' + err.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  // Cheap derived value; kept inline (not a hook) so it stays after the
  // early return above without breaking the rules of hooks.
  const winnerName = players.find((p) => p.id === config.winnerId)?.name;

  const renderRow = (p) => (
    <PlayerRow
      key={p.id}
      player={p}
      usesScore={usesScore}
      usesTime={usesTime}
      isWinner={p.id === config.winnerId}
      onUpdate={actions.updatePlayer}
      onDelete={actions.deletePlayer}
    />
  );

  return (
    <div className="page">
      <div className="topbar">
        <h1>🎛️ Control · {config.gameName || 'Untitled game'}</h1>
        <div className="row wrap" style={{ gap: 10 }}>
          <span className="pill">
            <span className={`dot ${connected ? 'on' : 'off'}`} />
            {connected ? 'Connected' : 'Offline'}
          </span>
          <a className="btn ghost" href="/monitor" target="_blank" rel="noreferrer">
            🖥️ Open Monitor
          </a>
          <Link className="back-link" to="/">
            ← Home
          </Link>
        </div>
      </div>

      <div className="control-grid">
        {/* ---------------- Left: setup ---------------- */}
        <div className="stack">
          <div className="card">
            <p className="section-title">Game setup</p>
            <div className="stack" style={{ gap: 14 }}>
              <div className="field">
                <label>Game name</label>
                <input
                  className="input"
                  value={config.gameName}
                  onChange={(e) => actions.updateConfig({ gameName: e.target.value })}
                  placeholder="e.g. Ring Toss"
                />
              </div>

              <div className="field">
                <label>Scoring type</label>
                <div className="seg">
                  <button
                    className={usesScore ? 'active' : ''}
                    onClick={() => actions.updateConfig({ scoringMode: 'score' })}
                  >
                    🎯 Highest score
                  </button>
                  <button
                    className={config.scoringMode === 'time' ? 'active' : ''}
                    onClick={() => actions.updateConfig({ scoringMode: 'time' })}
                  >
                    ⏱️ Least time
                  </button>
                </div>
              </div>

              {usesScore && (
                <div
                  className={`toggle ${config.timeMattersForScore ? 'on' : ''}`}
                  onClick={() =>
                    actions.updateConfig({
                      timeMattersForScore: !config.timeMattersForScore,
                    })
                  }
                >
                  <div className="track">
                    <div className="knob" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700 }}>Time breaks ties</div>
                    <div className="muted" style={{ fontSize: 12 }}>
                      Track time too; faster player wins on equal scores.
                    </div>
                  </div>
                </div>
              )}

              <div className="field">
                <label>Poster / background (optional)</label>
                <div
                  className="poster-preview"
                  style={
                    config.posterUrl
                      ? { backgroundImage: `url(${config.posterUrl})` }
                      : undefined
                  }
                >
                  {!config.posterUrl && 'No poster uploaded'}
                </div>
                <div className="row" style={{ marginTop: 8 }}>
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={onPoster}
                    style={{ display: 'none' }}
                  />
                  <button
                    className="btn"
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                  >
                    {uploading ? 'Uploading…' : config.posterUrl ? 'Replace poster' : 'Upload poster'}
                  </button>
                  {config.posterUrl && (
                    <button
                      className="btn ghost"
                      onClick={() => actions.updateConfig({ posterUrl: null })}
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {usesTime && (
            <div className="card">
              <p className="section-title">Timing</p>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>
                Each player has their own <b>▶ Start / ⏹ Stop</b> stopwatch on their
                row — no need to pick from a list. Stop writes the time to that
                player. Use the ✏️ button on a row to fix a time by hand.
              </p>
            </div>
          )}

          <div className="card">
            <p className="section-title">Danger zone</p>
            <div className="row wrap">
              <button
                className="btn danger"
                onClick={() => {
                  if (confirm('Clear all players for this game? Config stays.')) {
                    actions.resetPlayers();
                  }
                }}
              >
                Clear players
              </button>
              <button
                className="btn danger"
                onClick={() => {
                  if (confirm('Reset everything (players + settings) to defaults?')) {
                    actions.resetGame();
                  }
                }}
              >
                Reset game
              </button>
            </div>
          </div>
        </div>

        {/* ---------------- Right: players + winner ---------------- */}
        <div className="stack">
          <div className="card">
            <div className="row spread" style={{ marginBottom: 12 }}>
              <p className="section-title" style={{ margin: 0 }}>
                Players ({players.length})
              </p>
              <a className="btn ghost" href="/api/export.csv">
                ⬇ Export CSV
              </a>
            </div>

            <div className="row" style={{ marginBottom: 14 }}>
              <input
                className="input"
                style={{ flex: 1 }}
                placeholder="New player name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addPlayer()}
              />
              <button className="btn primary" onClick={addPlayer}>
                + Add
              </button>
            </div>

            {players.length === 0 ? (
              <p className="muted" style={{ textAlign: 'center', padding: '16px 0' }}>
                No players yet. Add the first competitor above.
              </p>
            ) : (
              <div className="players">
                {played.length > 0 && (
                  <div className="group-head">
                    <span>🏁 Results ({played.length})</span>
                  </div>
                )}
                <AnimatePresence initial={false}>{played.map(renderRow)}</AnimatePresence>

                {pending.length > 0 && (
                  <div className="group-head pending">
                    <span>⏳ Yet to play ({pending.length})</span>
                  </div>
                )}
                <AnimatePresence initial={false}>{pending.map(renderRow)}</AnimatePresence>
              </div>
            )}
          </div>

          <div className="card">
            <p className="section-title">Finish &amp; announce</p>
            {config.ended && winnerName ? (
              <div className="stack" style={{ gap: 12 }}>
                <div className="row" style={{ gap: 10 }}>
                  <span style={{ fontSize: 28 }}>🏆</span>
                  <div>
                    <div className="muted" style={{ fontSize: 13 }}>
                      Winner announced on the monitor
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 800 }}>{winnerName}</div>
                  </div>
                </div>
                <div className="row wrap">
                  <button className="btn" onClick={actions.clearWinner}>
                    ↩ Reopen game (hide winner)
                  </button>
                </div>
              </div>
            ) : (
              <div className="stack" style={{ gap: 12 }}>
                <p className="muted" style={{ margin: 0 }}>
                  Announcing shows a full-screen celebration on the Monitor. By default
                  the current #1 wins — you can override below.
                </p>
                <div className="field">
                  <label>Winner override (optional)</label>
                  <select
                    className="input"
                    value={config.winnerId || ''}
                    onChange={(e) =>
                      actions.updateConfig({ winnerId: e.target.value || null })
                    }
                  >
                    <option value="">Auto · current #1</option>
                    {played.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} {p.rank ? `(${ordinal(p.rank)})` : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  className="btn gold big"
                  disabled={played.length === 0}
                  onClick={() => actions.endGame(config.winnerId || undefined)}
                >
                  🎉 End game &amp; announce winner
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function PlayerRow({ player, usesScore, usesTime, isWinner, onUpdate, onDelete }) {
  const [scoreDraft, setScoreDraft] = useState(
    player.score == null ? '' : String(player.score)
  );

  const scoreValue = player.score == null ? '' : String(player.score);
  useEffect(() => {
    setScoreDraft(scoreValue);
  }, [scoreValue]);

  const commitScore = () => {
    const v = scoreDraft.trim();
    onUpdate(player.id, { score: v === '' ? null : Number(v) });
  };
  const rename = () => {
    const name = prompt('Rename player', player.name);
    if (name && name.trim()) onUpdate(player.id, { name: name.trim() });
  };

  const rankClass = player.rank ? `r${player.rank <= 3 ? player.rank : ''}` : 'pending';

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: 20 }}
      transition={{ type: 'spring', stiffness: 400, damping: 32 }}
      className={`prow ${rankClass}`}
      style={isWinner ? { borderColor: 'var(--gold)' } : undefined}
    >
      <div className="prow-head">
        <div className="rank">{player.rank ? `#${player.rank}` : '⏳'}</div>
        <div className="pname">
          {isWinner && '👑 '}
          {player.name}
        </div>
        <div className="prow-head-actions">
          <button className="icon-btn" title="Rename" onClick={rename}>
            ✏️
          </button>
          <button
            className="icon-btn"
            title="Remove"
            onClick={() => {
              if (confirm(`Remove ${player.name}?`)) onDelete(player.id);
            }}
          >
            🗑
          </button>
        </div>
      </div>

      <div className="prow-controls">
        {usesScore && (
          <div className="score-control">
            <label>Score</label>
            <input
              className="mini-input"
              type="number"
              placeholder="—"
              value={scoreDraft}
              onChange={(e) => setScoreDraft(e.target.value)}
              onFocus={(e) => {
                setScoreDraft(scoreValue);
                e.target.select();
              }}
              onBlur={commitScore}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </div>
        )}
        {usesTime && (
          <PlayerTime
            timeMs={player.timeMs}
            onChange={(ms) => onUpdate(player.id, { timeMs: ms })}
          />
        )}
      </div>
    </motion.div>
  );
}
