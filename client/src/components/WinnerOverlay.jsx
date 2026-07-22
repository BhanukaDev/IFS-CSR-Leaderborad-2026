import { useMemo } from 'react';
import { motion } from 'framer-motion';
import { formatTime } from '../format.js';

function Confetti({ count = 90 }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }).map((_, i) => {
        const colors = ['#ffd54a', '#a855f7', '#8427e2', '#3ddc97', '#ff5d73', '#fff'];
        return {
          id: i,
          left: Math.random() * 100,
          delay: Math.random() * 0.6,
          duration: 2.6 + Math.random() * 2.2,
          color: colors[i % colors.length],
          rotate: Math.random() * 360,
          drift: (Math.random() - 0.5) * 160,
        };
      }),
    [count]
  );

  return (
    <div className="confetti">
      {pieces.map((p) => (
        <motion.span
          key={p.id}
          style={{ left: `${p.left}%`, background: p.color }}
          initial={{ y: -30, x: 0, rotate: p.rotate, opacity: 1 }}
          animate={{ y: '105vh', x: p.drift, rotate: p.rotate + 360, opacity: 1 }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: 'linear',
          }}
        />
      ))}
    </div>
  );
}

export default function WinnerOverlay({ winner, scoringMode, usesTime }) {
  if (!winner) return null;

  return (
    <motion.div
      className="overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.4 }}
    >
      <Confetti />
      <div>
        <motion.div
          className="winner-crown"
          initial={{ scale: 0, rotate: -30 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 200, damping: 12, delay: 0.15 }}
        >
          👑
        </motion.div>
        <motion.div
          className="winner-label"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35 }}
        >
          Winner
        </motion.div>
        <motion.div
          className="winner-name"
          initial={{ opacity: 0, scale: 0.6 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ type: 'spring', stiffness: 180, damping: 14, delay: 0.45 }}
        >
          {winner.name}
        </motion.div>
        <motion.div
          className="winner-score"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.7 }}
        >
          {scoringMode === 'score' && <>Score: {winner.score ?? '—'}</>}
          {scoringMode === 'score' && usesTime && winner.timeMs != null && ' · '}
          {usesTime && winner.timeMs != null && <>Time: {formatTime(winner.timeMs)}</>}
        </motion.div>
      </div>
    </motion.div>
  );
}
