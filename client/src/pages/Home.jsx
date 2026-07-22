import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';

export default function Home() {
  return (
    <div className="home">
      <motion.div
        className="home-inner"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
      >
        <div className="monitor-sub">IFS Mini Carnival · CSR</div>
        <h1 className="brand-title">Game Leaderboard</h1>
        <p className="muted" style={{ maxWidth: 560, margin: '0 auto' }}>
          Run one game from this laptop. Open the <b>Control</b> panel to manage
          players and scores, and open the <b>Monitor</b> in a second window on the
          big screen to show the live leaderboard.
        </p>

        <div className="choose-grid">
          <Link to="/control" className="card choose">
            <div className="icon">🎛️</div>
            <h3>Control Panel</h3>
            <p className="muted">
              Set up the game, add players, run the stopwatch, enter scores and
              announce the winner.
            </p>
          </Link>
          <Link to="/monitor" className="card choose">
            <div className="icon">🏆</div>
            <h3>Monitor / Big Screen</h3>
            <p className="muted">
              Live leaderboard with animated winner reveal. Open this on the
              display for the crowd.
            </p>
          </Link>
        </div>

        <p className="muted" style={{ marginTop: 22, fontSize: 13 }}>
          Tip: open Monitor in a separate browser window and drag it to the second
          screen, then present it fullscreen (F11).
        </p>
      </motion.div>
    </div>
  );
}
