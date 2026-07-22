import { useEffect, useRef, useState } from 'react';
import { formatTime } from '../format.js';

/**
 * Per-player timing control: an inline stopwatch the game master can
 * start/stop right on the player's row, plus a friendly edit popover
 * (minutes / seconds / milliseconds) for fixing a time by hand.
 */
export default function PlayerTime({ timeMs, onChange }) {
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [editing, setEditing] = useState(false);
  const startRef = useRef(0);
  const rafRef = useRef(0);

  useEffect(() => {
    if (!running) return;
    const tick = () => {
      setElapsed(Date.now() - startRef.current);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [running]);

  const start = () => {
    setEditing(false);
    startRef.current = Date.now();
    setElapsed(0);
    setRunning(true);
  };
  const stop = () => {
    setRunning(false);
    onChange(elapsed);
  };

  const display = running ? elapsed : timeMs;

  return (
    <div className="ptime">
      <div className={`ptime-display ${running ? 'live' : ''}`}>
        {display == null ? '--:--.---' : formatTime(display)}
      </div>

      {!running ? (
        <button className="btn primary sw-btn" onClick={start}>
          ▶ {timeMs == null ? 'Start' : 'Redo'}
        </button>
      ) : (
        <button className="btn gold sw-btn" onClick={stop}>
          ⏹ Stop
        </button>
      )}

      <button
        className="icon-btn"
        title="Edit time by hand"
        onClick={() => setEditing((v) => !v)}
        disabled={running}
      >
        ✏️
      </button>

      {editing && (
        <TimeEditor
          timeMs={timeMs}
          onChange={onChange}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}

function TimeEditor({ timeMs, onChange, onClose }) {
  const total = timeMs ?? 0;
  const [mm, setMm] = useState(Math.floor(total / 60000));
  const [ss, setSs] = useState(Math.floor((total % 60000) / 1000));
  const [ms, setMs] = useState(total % 1000);

  const commit = (m, s, mil) => {
    const v =
      Math.max(0, Number(m) || 0) * 60000 +
      Math.max(0, Number(s) || 0) * 1000 +
      Math.max(0, Number(mil) || 0);
    onChange(v);
  };

  const field = (label, value, setValue, max) => (
    <label>
      {label}
      <input
        className="mini-input"
        type="number"
        min="0"
        max={max}
        value={value}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          const n = e.target.value === '' ? 0 : Number(e.target.value);
          setValue(n);
          const next = { mm, ss, ms };
          next[label === 'min' ? 'mm' : label === 'sec' ? 'ss' : 'ms'] = n;
          commit(next.mm, next.ss, next.ms);
        }}
      />
    </label>
  );

  return (
    <div className="time-editor" onClick={(e) => e.stopPropagation()}>
      <div className="te-row">
        {field('min', mm, setMm, 999)}
        {field('sec', ss, setSs, 59)}
        {field('ms', ms, setMs, 999)}
      </div>
      <div className="te-actions">
        <button
          className="btn ghost"
          onClick={() => {
            onChange(null);
            onClose();
          }}
        >
          Clear
        </button>
        <button className="btn primary" onClick={onClose}>
          Done
        </button>
      </div>
    </div>
  );
}
