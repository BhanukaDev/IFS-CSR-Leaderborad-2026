(function () {
  const $ = (sel) => document.querySelector(sel);

  let confettiBuilt = false;
  let lastWinnerShown = false;

  function buildConfetti() {
    const el = $('#confetti');
    el.innerHTML = '';
    const colors = ['#ffd54a', '#a855f7', '#8427e2', '#3ddc97', '#ff5d73', '#fff'];
    for (let i = 0; i < 90; i++) {
      const span = document.createElement('span');
      const left = Math.random() * 100;
      const delay = Math.random() * 0.6;
      const duration = 2.6 + Math.random() * 2.2;
      const drift = (Math.random() - 0.5) * 160;
      span.style.left = `${left}%`;
      span.style.background = colors[i % colors.length];
      span.style.animationDuration = `${duration}s`;
      span.style.animationDelay = `${delay}s`;
      span.style.setProperty('--drift', `${drift}px`);
      el.appendChild(span);
    }
  }

  function render(snap) {
    const { config, players } = snap;
    const usesTime = config.scoringMode === 'time' || (config.scoringMode === 'score' && config.timeMattersForScore);
    const ranked = players.filter((p) => p.hasResult);
    const winner = config.ended && config.winnerId ? players.find((p) => p.id === config.winnerId) : null;

    document.title = `${config.gameName || 'Game'} · Monitor`;
    $('#monitorTitle').textContent = config.gameName || 'Game';
    $('#monitorRule').textContent =
      config.scoringMode === 'time' ? 'Fastest time wins' : usesTime ? 'Highest score wins · time breaks ties' : 'Highest score wins';

    const bg = $('#monitorBg');
    if (config.posterUrl) {
      bg.style.display = '';
      bg.style.backgroundImage = `url(${config.posterUrl})`;
    } else {
      bg.style.display = 'none';
    }

    const board = $('#board');
    board.innerHTML = '';
    ranked.forEach((p) => {
      const row = document.createElement('div');
      row.className = `brow ${p.rank <= 3 ? `top${p.rank}` : ''}`;
      const medal = p.rank === 1 ? '🥇' : p.rank === 2 ? '🥈' : p.rank === 3 ? '🥉' : p.rank;

      let valueHtml;
      if (config.scoringMode === 'score') {
        valueHtml = `<div class="bval">${p.score ?? '—'}</div>`;
        if (usesTime && p.timeMs != null) valueHtml += `<div class="bsub">${formatTime(p.timeMs)}</div>`;
      } else {
        valueHtml = `<div class="bval">${formatTime(p.timeMs)}</div>`;
      }

      row.innerHTML = `
        <div class="brank">${medal}</div>
        <div class="bname">${escapeHtml(p.name)}</div>
        <div>${valueHtml}</div>
      `;
      board.appendChild(row);
    });
    $('#emptyBoard').style.display = ranked.length === 0 ? '' : 'none';

    const overlay = $('#overlay');
    if (winner) {
      $('#winnerName').textContent = winner.name;
      let scoreText = '';
      if (config.scoringMode === 'score') scoreText += `Score: ${winner.score ?? '—'}`;
      if (config.scoringMode === 'score' && usesTime && winner.timeMs != null) scoreText += ' · ';
      if (usesTime && winner.timeMs != null) scoreText += `Time: ${formatTime(winner.timeMs)}`;
      $('#winnerScore').textContent = scoreText;

      overlay.style.display = '';
      if (!lastWinnerShown) {
        buildConfetti();
        confettiBuilt = true;
      }
      lastWinnerShown = true;
    } else {
      overlay.style.display = 'none';
      lastWinnerShown = false;
    }
  }

  GameStore.subscribe(render);
})();
