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

  function confettiPiecesHtml(count) {
    count = count || 90;
    const colors = ['#ffd54a', '#a855f7', '#8427e2', '#3ddc97', '#ff5d73', '#fff'];
    let html = '';
    for (let i = 0; i < count; i++) {
      const left = (Math.random() * 100).toFixed(2);
      const delay = (Math.random() * 0.6).toFixed(2);
      const duration = (2.6 + Math.random() * 2.2).toFixed(2);
      const color = colors[i % colors.length];
      const drift = Math.round((Math.random() - 0.5) * 160);
      html += `<span style="left:${left}%;background:${color};animation-delay:${delay}s;animation-duration:${duration}s;--drift:${drift}px"></span>`;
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

    document.getElementById('monitorTitle').textContent = config.gameName || 'Game';
    document.getElementById('monitorModeText').textContent =
      config.scoringMode === 'time'
        ? 'Fastest time wins'
        : usesTime
        ? 'Highest score wins · time breaks ties'
        : 'Highest score wins';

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
