(function () {
  const $ = (sel) => document.querySelector(sel);

  // Ephemeral, per-tab UI state that must survive re-renders but is never
  // persisted to the shared store (only this browser tab cares about it).
  const ui = {
    runningTimers: {}, // playerId -> startTimestamp (Date.now())
    editingTimeFor: null, // playerId whose time-editor popover is open
  };

  let rafStarted = false;
  function ensureTickLoop() {
    if (rafStarted) return;
    rafStarted = true;
    const tick = () => {
      document.querySelectorAll('.ptime-display.live-timer').forEach((el) => {
        const start = Number(el.dataset.start);
        el.textContent = formatTime(Date.now() - start);
      });
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  ensureTickLoop();

  function usesTimeFor(config) {
    return config.scoringMode === 'time' || (config.scoringMode === 'score' && config.timeMattersForScore);
  }

  function renderSetup(snap) {
    const { config } = snap;
    const usesScore = config.scoringMode === 'score';
    const usesTime = usesTimeFor(config);

    document.title = `Control · ${config.gameName || 'Untitled game'}`;
    $('#topTitle').textContent = `🎛️ Control · ${config.gameName || 'Untitled game'}`;

    const nameInput = $('#gameName');
    if (document.activeElement !== nameInput) nameInput.value = config.gameName || '';

    $('#modeScore').classList.toggle('active', usesScore);
    $('#modeTime').classList.toggle('active', config.scoringMode === 'time');

    $('#tieToggleField').style.display = usesScore ? '' : 'none';
    $('#tieToggle').classList.toggle('on', !!config.timeMattersForScore);

    $('#timingHint').style.display = usesTime ? '' : 'none';

    const preview = $('#posterPreview');
    if (config.posterUrl) {
      preview.style.backgroundImage = `url(${config.posterUrl})`;
      preview.textContent = '';
    } else {
      preview.style.backgroundImage = '';
      preview.textContent = 'No poster uploaded';
    }
    $('#posterBtn').textContent = config.posterUrl ? 'Replace poster' : 'Upload poster';
    $('#posterRemoveBtn').style.display = config.posterUrl ? '' : 'none';
  }

  function renderPlayers(snap) {
    const { config, players } = snap;
    const usesScore = config.scoringMode === 'score';
    const usesTime = usesTimeFor(config);

    $('#playerCount').textContent = `Players (${players.length})`;

    const played = players.filter((p) => p.hasResult);
    const pending = players.filter((p) => !p.hasResult);

    $('#playersEmpty').style.display = players.length === 0 ? '' : 'none';

    const list = $('#playersList');
    list.innerHTML = '';

    if (played.length > 0) {
      const head = document.createElement('div');
      head.className = 'group-head';
      head.innerHTML = `<span>🏁 Results (${played.length})</span>`;
      list.appendChild(head);
    }
    played.forEach((p) => list.appendChild(renderPlayerRow(p, config, usesScore, usesTime)));

    if (pending.length > 0) {
      const head = document.createElement('div');
      head.className = 'group-head pending';
      head.innerHTML = `<span>⏳ Yet to play (${pending.length})</span>`;
      list.appendChild(head);
    }
    pending.forEach((p) => list.appendChild(renderPlayerRow(p, config, usesScore, usesTime)));
  }

  function renderPlayerRow(p, config, usesScore, usesTime) {
    const rankClass = p.rank ? `r${p.rank <= 3 ? p.rank : ''}` : 'pending';
    const isWinner = p.id === config.winnerId;

    const row = document.createElement('div');
    row.className = `prow ${rankClass}`;
    if (isWinner) row.style.borderColor = 'var(--gold)';

    const head = document.createElement('div');
    head.className = 'prow-head';
    head.innerHTML = `
      <div class="rank">${p.rank ? `#${p.rank}` : '⏳'}</div>
      <div class="pname">${isWinner ? '👑 ' : ''}${escapeHtml(p.name)}</div>
      <div class="prow-head-actions">
        <button class="icon-btn" title="Rename" data-action="rename">✏️</button>
        <button class="icon-btn" title="Remove" data-action="delete">🗑</button>
      </div>
    `;
    head.querySelector('[data-action="rename"]').addEventListener('click', () => {
      const name = prompt('Rename player', p.name);
      if (name && name.trim()) GameStore.actions.updatePlayer(p.id, { name: name.trim() });
    });
    head.querySelector('[data-action="delete"]').addEventListener('click', () => {
      if (confirm(`Remove ${p.name}?`)) GameStore.actions.deletePlayer(p.id);
    });
    row.appendChild(head);

    const controls = document.createElement('div');
    controls.className = 'prow-controls';

    if (usesScore) {
      const wrap = document.createElement('div');
      wrap.className = 'score-control';
      wrap.innerHTML = `<label>Score</label><input class="mini-input" type="number" placeholder="—" />`;
      const input = wrap.querySelector('input');
      input.value = p.score == null ? '' : String(p.score);
      input.addEventListener('focus', (e) => e.target.select());
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      });
      input.addEventListener('blur', () => {
        const v = input.value.trim();
        GameStore.actions.updatePlayer(p.id, { score: v === '' ? null : Number(v) });
      });
      controls.appendChild(wrap);
    }

    if (usesTime) {
      controls.appendChild(renderPlayerTime(p));
    }

    row.appendChild(controls);
    return row;
  }

  function renderPlayerTime(p) {
    const wrap = document.createElement('div');
    wrap.className = 'ptime';

    const running = ui.runningTimers[p.id] != null;
    const display = document.createElement('div');
    display.className = `ptime-display ${running ? 'live live-timer' : ''}`;
    if (running) {
      display.dataset.start = String(ui.runningTimers[p.id]);
      display.textContent = formatTime(Date.now() - ui.runningTimers[p.id]);
    } else {
      display.textContent = p.timeMs == null ? '--:--.---' : formatTime(p.timeMs);
    }
    wrap.appendChild(display);

    const swBtn = document.createElement('button');
    swBtn.className = `btn sw-btn ${running ? 'gold' : 'primary'}`;
    swBtn.textContent = running ? '⏹ Stop' : `▶ ${p.timeMs == null ? 'Start' : 'Redo'}`;
    swBtn.addEventListener('click', () => {
      if (ui.runningTimers[p.id] != null) {
        const elapsed = Date.now() - ui.runningTimers[p.id];
        delete ui.runningTimers[p.id];
        GameStore.actions.updatePlayer(p.id, { timeMs: elapsed });
      } else {
        ui.editingTimeFor = null;
        ui.runningTimers[p.id] = Date.now();
        renderAll();
      }
    });
    wrap.appendChild(swBtn);

    const editBtn = document.createElement('button');
    editBtn.className = 'icon-btn';
    editBtn.title = 'Edit time by hand';
    editBtn.disabled = running;
    editBtn.textContent = '✏️';
    editBtn.addEventListener('click', () => {
      ui.editingTimeFor = ui.editingTimeFor === p.id ? null : p.id;
      renderAll();
    });
    wrap.appendChild(editBtn);

    if (ui.editingTimeFor === p.id) {
      wrap.appendChild(renderTimeEditor(p));
    }

    return wrap;
  }

  function renderTimeEditor(p) {
    const total = p.timeMs ?? 0;
    let mm = Math.floor(total / 60000);
    let ss = Math.floor((total % 60000) / 1000);
    let ms = total % 1000;

    const box = document.createElement('div');
    box.className = 'time-editor';
    box.addEventListener('click', (e) => e.stopPropagation());
    box.innerHTML = `
      <div class="te-row">
        <label>min<input class="mini-input" type="number" min="0" max="999" data-f="mm" /></label>
        <label>sec<input class="mini-input" type="number" min="0" max="59" data-f="ss" /></label>
        <label>ms<input class="mini-input" type="number" min="0" max="999" data-f="ms" /></label>
      </div>
      <div class="te-actions">
        <button class="btn ghost" data-action="clear">Clear</button>
        <button class="btn primary" data-action="done">Done</button>
      </div>
    `;
    const mmInput = box.querySelector('[data-f="mm"]');
    const ssInput = box.querySelector('[data-f="ss"]');
    const msInput = box.querySelector('[data-f="ms"]');
    mmInput.value = mm;
    ssInput.value = ss;
    msInput.value = ms;

    const commit = () => {
      const v =
        Math.max(0, Number(mmInput.value) || 0) * 60000 +
        Math.max(0, Number(ssInput.value) || 0) * 1000 +
        Math.max(0, Number(msInput.value) || 0);
      GameStore.actions.updatePlayer(p.id, { timeMs: v });
    };
    [mmInput, ssInput, msInput].forEach((el) => {
      el.addEventListener('focus', (e) => e.target.select());
      el.addEventListener('input', commit);
    });

    box.querySelector('[data-action="clear"]').addEventListener('click', () => {
      GameStore.actions.updatePlayer(p.id, { timeMs: null });
      ui.editingTimeFor = null;
      renderAll();
    });
    box.querySelector('[data-action="done"]').addEventListener('click', () => {
      ui.editingTimeFor = null;
      renderAll();
    });

    return box;
  }

  function renderWinner(snap) {
    const { config, players } = snap;
    const played = players.filter((p) => p.hasResult);
    const winnerName = players.find((p) => p.id === config.winnerId)?.name;

    if (config.ended && winnerName) {
      $('#winnerAnnounced').style.display = '';
      $('#winnerForm').style.display = 'none';
      $('#winnerAnnouncedName').textContent = winnerName;
    } else {
      $('#winnerAnnounced').style.display = 'none';
      $('#winnerForm').style.display = '';

      const select = $('#winnerSelect');
      const prevValue = select.value;
      select.innerHTML = '<option value="">Auto · current #1</option>';
      played.forEach((p) => {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = `${p.name} ${p.rank ? `(${ordinal(p.rank)})` : ''}`;
        select.appendChild(opt);
      });
      select.value = config.winnerId || prevValue || '';

      $('#endGameBtn').disabled = played.length === 0;
    }
  }

  function renderAll() {
    const snap = GameStore.snapshot();
    renderSetup(snap);
    renderPlayers(snap);
    renderWinner(snap);
  }

  // ---- Static event wiring (attached once) --------------------------------

  $('#gameName').addEventListener('input', (e) => {
    GameStore.actions.updateConfig({ gameName: e.target.value });
  });

  $('#modeScore').addEventListener('click', () => GameStore.actions.updateConfig({ scoringMode: 'score' }));
  $('#modeTime').addEventListener('click', () => GameStore.actions.updateConfig({ scoringMode: 'time' }));

  $('#tieToggle').addEventListener('click', () => {
    const current = GameStore.snapshot().config.timeMattersForScore;
    GameStore.actions.updateConfig({ timeMattersForScore: !current });
  });

  $('#posterBtn').addEventListener('click', () => $('#posterFile').click());
  $('#posterFile').addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const btn = $('#posterBtn');
    btn.disabled = true;
    btn.textContent = 'Uploading…';
    GameStore.setPosterFromFile(file, (err) => {
      btn.disabled = false;
      if (err) alert('Poster upload failed: ' + err.message);
      e.target.value = '';
    });
  });
  $('#posterRemoveBtn').addEventListener('click', () => GameStore.actions.updateConfig({ posterUrl: null }));

  $('#clearPlayersBtn').addEventListener('click', () => {
    if (confirm('Clear all players for this game? Config stays.')) GameStore.actions.resetPlayers();
  });
  $('#resetGameBtn').addEventListener('click', () => {
    if (confirm('Reset everything (players + settings) to defaults?')) GameStore.actions.resetAll();
  });

  $('#addBtn').addEventListener('click', addPlayer);
  $('#newName').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') addPlayer();
  });
  function addPlayer() {
    const input = $('#newName');
    const name = input.value.trim();
    if (!name) return;
    GameStore.actions.addPlayer(name);
    input.value = '';
  }

  $('#exportBtn').addEventListener('click', () => GameStore.exportCsv());

  $('#winnerSelect').addEventListener('change', (e) => {
    GameStore.actions.updateConfig({ winnerId: e.target.value || null });
  });
  $('#endGameBtn').addEventListener('click', () => {
    const winnerId = GameStore.snapshot().config.winnerId;
    GameStore.actions.endGame(winnerId || undefined);
  });
  $('#reopenBtn').addEventListener('click', () => GameStore.actions.clearWinner());

  GameStore.subscribe(renderAll);
})();
