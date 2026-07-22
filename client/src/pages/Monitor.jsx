import { AnimatePresence, motion } from 'framer-motion';
import { useGame } from '../useGame.js';
import { formatTime } from '../format.js';
import WinnerOverlay from '../components/WinnerOverlay.jsx';

export default function Monitor() {
  const { state, connected } = useGame();

  if (!state) {
    return (
      <div className="page">
        <p className="muted">Connecting to leaderboard…</p>
      </div>
    );
  }

  const { config, players } = state;
  const usesTime =
    config.scoringMode === 'time' ||
    (config.scoringMode === 'score' && config.timeMattersForScore);
  const ranked = players.filter((p) => p.hasResult);
  const winner =
    config.ended && config.winnerId ? players.find((p) => p.id === config.winnerId) : null;

  return (
    <div className="monitor">
      {config.posterUrl && (
        <div
          className="monitor-bg"
          style={{ backgroundImage: `url(${config.posterUrl})` }}
        />
      )}

      <div className="monitor-inner">
        <div className="monitor-header">
          <div className="monitor-sub">IFS Mini Carnival · Live Leaderboard</div>
          <h1 className="monitor-title">{config.gameName || 'Game'}</h1>
          <div className="muted">
            {config.scoringMode === 'time'
              ? 'Fastest time wins'
              : usesTime
                ? 'Highest score wins · time breaks ties'
                : 'Highest score wins'}
          </div>
        </div>

        <div className="board">
          <AnimatePresence initial={false}>
            {ranked.map((p) => (
              <motion.div
                key={p.id}
                layout
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                transition={{ type: 'spring', stiffness: 300, damping: 30 }}
                className={`brow ${p.rank <= 3 ? `top${p.rank}` : ''}`}
              >
                <div className="brank">
                  {p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : p.rank}
                </div>
                <div className="bname">{p.name}</div>
                <div>
                  {config.scoringMode === 'score' ? (
                    <>
                      <div className="bval">{p.score ?? '—'}</div>
                      {usesTime && p.timeMs != null && (
                        <div className="bsub">{formatTime(p.timeMs)}</div>
                      )}
                    </>
                  ) : (
                    <div className="bval">{formatTime(p.timeMs)}</div>
                  )}
                </div>
              </motion.div>
            ))}
          </AnimatePresence>

          {ranked.length === 0 && (
            <div className="empty-board">
              Waiting for the first result… 🎪
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {winner && (
          <WinnerOverlay
            winner={winner}
            scoringMode={config.scoringMode}
            usesTime={usesTime}
          />
        )}
      </AnimatePresence>

      <div className="conn">
        <span className="pill">
          <span className={`dot ${connected ? 'on' : 'off'}`} />
          {connected ? 'Live' : 'Reconnecting…'}
        </span>
      </div>
    </div>
  );
}
