(function () {
  const Store = window.Store;
  const Fmt = window.Fmt;

  function usesTimeFor(config) {
    return config.scoringMode === 'time' || (config.scoringMode === 'score' && config.timeMattersForScore);
  }

  function boardRowHtml(p, config, usesTime) {
    const medal = p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : p.rank;
    let valueHtml;
    if (config.scoringMode === 'score') {
      valueHtml = `<div class="bval">${p.score ?? '—'}</div>${
        usesTime && p.timeMs != null ? `<div class="bsub">${Fmt.formatTime(p.timeMs)}</div>` : ''
      }`;
    } else {
      valueHtml = `<div class="bval">${Fmt.formatTime(p.timeMs)}</div>`;
    }
    return `
      <div class="brow ${p.rank <= 3 ? `top${p.rank}` : ''}">
        <div class="brank">${medal}</div>
        <div class="bname">${Fmt.escapeHtml(p.name)}</div>
        <div>${valueHtml}</div>
      </div>`;
  }

  function winnerScoreHtml(winner, config, usesTime) {
    const parts = [];
    if (config.scoringMode === 'score') parts.push(`Score: ${winner.score ?? '—'}`);
    if (usesTime && winner.timeMs != null) parts.push(`Time: ${Fmt.formatTime(winner.timeMs)}`);
    return parts.join(' · ');
  }

  function confettiPiecesHtml(count, opts) {
    count = count || 90;
    opts = opts || {};
    const minDur = opts.minDur != null ? opts.minDur : 2.6;
    const durSpread = opts.durSpread != null ? opts.durSpread : 2.2;
    // Winner burst: everything starts falling together (tiny stagger).
    // Ambient/idle use passes a delayRange as wide as the fall itself, so
    // on first paint pieces are already scattered mid-fall instead of all
    // starting at the top like a synced burst.
    const delayRange = opts.delayRange != null ? opts.delayRange : 0.6;
    const opacity = opts.opacity != null ? opts.opacity : 0.9;
    const colors = ['#ffd54a', '#a855f7', '#8427e2', '#3ddc97', '#ff5d73', '#fff'];
    let html = '';
    for (let i = 0; i < count; i++) {
      const left = (Math.random() * 100).toFixed(2);
      const delay = (Math.random() * delayRange).toFixed(2);
      const duration = (minDur + Math.random() * durSpread).toFixed(2);
      const color = colors[i % colors.length];
      const drift = Math.round((Math.random() - 0.5) * 160);
      html += `<span style="left:${left}%;background:${color};opacity:${opacity};animation-delay:${delay}s;animation-duration:${duration}s;--drift:${drift}px"></span>`;
    }
    return html;
  }

  function winnerOverlayHtml(winner, config, usesTime) {
    return `
      <div class="confetti">${confettiPiecesHtml()}</div>
      <div>
        <div class="winner-crown">👑</div>
        <div class="winner-label">Winner</div>
        <div class="winner-name">${Fmt.escapeHtml(winner.name)}</div>
        <div class="winner-score">${winnerScoreHtml(winner, config, usesTime)}</div>
      </div>`;
  }

  function showWinner(winner, config, usesTime) {
    const overlay = document.getElementById('overlay');
    if (!winner) {
      overlay.classList.remove('show');
      overlay.innerHTML = '';
      return;
    }
    if (!overlay.classList.contains('show')) {
      overlay.classList.add('show');
      overlay.innerHTML = winnerOverlayHtml(winner, config, usesTime);
    } else {
      const nameEl = overlay.querySelector('.winner-name');
      const scoreEl = overlay.querySelector('.winner-score');
      if (nameEl) nameEl.textContent = winner.name;
      if (scoreEl) scoreEl.innerHTML = winnerScoreHtml(winner, config, usesTime);
    }
  }

  function ensureIntroConfetti() {
    const el = document.getElementById('introConfetti');
    if (el.childElementCount === 0) {
      el.innerHTML = confettiPiecesHtml(55, { minDur: 4.5, durSpread: 3.5, delayRange: 8, opacity: 0.5 });
    }
  }

  function modeTextFor(config, usesTime) {
    return config.scoringMode === 'time'
      ? 'Fastest time wins'
      : usesTime
      ? 'Highest score wins · time breaks ties'
      : 'Highest score wins';
  }

  // Until the game ends, the screen alternates between the poster/title
  // card and the live leaderboard on its own, no button needed. Once a
  // winner is announced, it settles on the leaderboard so the winner
  // overlay always has the board behind it.
  const CYCLE_MS = 8000;
  let showPoster = true;
  let cycleTimer = null;

  function startCycle() {
    if (cycleTimer) return;
    cycleTimer = setInterval(() => {
      showPoster = !showPoster;
      render();
    }, CYCLE_MS);
  }

  function stopCycle() {
    if (cycleTimer) {
      clearInterval(cycleTimer);
      cycleTimer = null;
    }
  }

  function render() {
    const state = Store.getState();
    const config = state.config;
    const players = Store.getRanked();
    const usesTime = usesTimeFor(config);
    const ranked = players.filter((p) => p.hasResult);

    const bg = document.getElementById('monitorBg');
    if (config.posterUrl) {
      bg.style.display = 'block';
      bg.style.backgroundImage = `url(${config.posterUrl})`;
    } else {
      bg.style.display = 'none';
    }

    const introScreen = document.getElementById('introScreen');
    const monitorInner = document.getElementById('monitorInner');

    if (config.ended) {
      stopCycle();
    } else {
      startCycle();
    }

    const showIntro = showPoster && !config.ended;
    if (showIntro) {
      introScreen.classList.add('show');
      monitorInner.style.display = 'none';
      document.getElementById('introTitle').textContent = config.gameName || 'Game';
      document.getElementById('introModeText').textContent = modeTextFor(config, usesTime);
      ensureIntroConfetti();
      showWinner(null, config, usesTime);
      return;
    }
    introScreen.classList.remove('show');
    monitorInner.style.display = 'flex';
    document.getElementById('introConfetti').innerHTML = '';

    document.getElementById('monitorTitle').textContent = config.gameName || 'Game';
    document.getElementById('monitorModeText').textContent = modeTextFor(config, usesTime);

    const board = document.getElementById('board');
    if (ranked.length === 0) {
      board.innerHTML = '<div class="empty-board">Waiting for the first result… 🎪</div>';
    } else {
      board.innerHTML = ranked.map((p) => boardRowHtml(p, config, usesTime)).join('');
    }

    const winner = config.ended && config.winnerId ? players.find((p) => p.id === config.winnerId) : null;
    showWinner(winner, config, usesTime);
  }

  function tickSyncBadge() {
    const state = Store.getState();
    const secs = Math.round((Date.now() - state.updatedAt) / 1000);
    const text = secs < 2 ? 'Synced just now' : secs < 60 ? `Synced ${secs}s ago` : `Synced ${Math.round(secs / 60)}m ago`;
    document.getElementById('connText').textContent = text;
  }

  function init() {
    Store.subscribe(render);
    tickSyncBadge();
    setInterval(tickSyncBadge, 1000);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
