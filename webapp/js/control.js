(function () {
  const Store = window.Store;
  const Fmt = window.Fmt;

  const rowUi = new Map(); // playerId -> { running, startTs, elapsed, editing }
  const scoreDrafts = new Map(); // playerId -> in-progress typed value

  function ensureRowUi(id) {
    if (!rowUi.has(id)) rowUi.set(id, { running: false, startTs: 0, elapsed: 0, editing: false });
    return rowUi.get(id);
  }

  function usesTimeFor(config) {
    return config.scoringMode === 'time' || (config.scoringMode === 'score' && config.timeMattersForScore);
  }
  function usesScoreFor(config) {
    return config.scoringMode === 'score';
  }

  // ---- Poster upload: resize client-side so it fits comfortably in
  // localStorage (no server, no uploads folder). ----
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = (e) => {
        URL.revokeObjectURL(url);
        reject(e);
      };
      img.src = url;
    });
  }

  async function resizeImageToDataUrl(file, maxDim, quality) {
    maxDim = maxDim || 1600;
    quality = quality == null ? 0.82 : quality;
    const img = await loadImage(file);
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    canvas.getContext('2d').drawImage(img, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', quality);
  }

  // ---- Rendering ----
  function render() {
    const state = Store.getState();
    const config = state.config;
    const players = Store.getRanked();
    const usesTime = usesTimeFor(config);
    const usesScore = usesScoreFor(config);

    document.getElementById('gameNameHeading').textContent = `🎛️ Control · ${config.gameName || 'Untitled game'}`;
    const nameInput = document.getElementById('gameNameInput');
    if (document.activeElement !== nameInput) nameInput.value = config.gameName;

    document.getElementById('scoreModeBtn').classList.toggle('active', usesScore);
    document.getElementById('timeModeBtn').classList.toggle('active', config.scoringMode === 'time');
    document.getElementById('tieToggleWrap').style.display = usesScore ? 'flex' : 'none';
    document.getElementById('tieToggleWrap').classList.toggle('on', !!config.timeMattersForScore);
    document.getElementById('timingCard').style.display = usesTime ? 'block' : 'none';

    const posterPreview = document.getElementById('posterPreview');
    if (config.posterUrl) {
      posterPreview.style.backgroundImage = `url(${config.posterUrl})`;
      posterPreview.textContent = '';
    } else {
      posterPreview.style.backgroundImage = 'none';
      posterPreview.textContent = 'No poster uploaded';
    }
    const uploadBtn = document.getElementById('posterUploadBtn');
    if (!uploadBtn.disabled) uploadBtn.textContent = config.posterUrl ? 'Replace poster' : 'Upload poster';
    document.getElementById('posterRemoveBtn').style.display = config.posterUrl ? 'inline-flex' : 'none';

    document.getElementById('playersCount').textContent = `Players (${players.length})`;

    const played = players.filter((p) => p.hasResult);
    const pending = players.filter((p) => !p.hasResult);
    const listEl = document.getElementById('playersList');

    if (players.length === 0) {
      listEl.innerHTML =
        '<p class="muted" style="text-align:center;padding:16px 0">No players yet. Add the first competitor above.</p>';
    } else {
      let html = '';
      if (played.length) html += `<div class="group-head"><span>🏁 Results (${played.length})</span></div>`;
      played.forEach((p) => (html += playerRowHtml(p, config, usesScore, usesTime)));
      if (pending.length) html += `<div class="group-head pending"><span>⏳ Yet to play (${pending.length})</span></div>`;
      pending.forEach((p) => (html += playerRowHtml(p, config, usesScore, usesTime)));
      listEl.innerHTML = html;
    }

    renderFinish(config, players, played);
  }

  function renderFinish(config, players, played) {
    const winner = players.find((p) => p.id === config.winnerId);
    const finishBody = document.getElementById('finishBody');
    if (config.ended && winner) {
      finishBody.innerHTML = `
        <div class="stack" style="gap:12px">
          <div class="row" style="gap:10px">
            <span style="font-size:28px">🏆</span>
            <div>
              <div class="muted" style="font-size:13px">Winner announced on the monitor</div>
              <div style="font-size:22px;font-weight:800">${Fmt.escapeHtml(winner.name)}</div>
            </div>
          </div>
          <div class="row wrap">
            <button class="btn" id="reopenBtn">↩ Reopen game (hide winner)</button>
          </div>
        </div>`;
      document.getElementById('reopenBtn').onclick = () => Store.clearWinner();
    } else {
      const options = played
        .map((p) => `<option value="${p.id}">${Fmt.escapeHtml(p.name)} ${p.rank ? `(${Fmt.ordinal(p.rank)})` : ''}</option>`)
        .join('');
      finishBody.innerHTML = `
        <div class="stack" style="gap:12px">
          <p class="muted" style="margin:0">
            Announcing shows a full-screen celebration on the Monitor. By default
            the current #1 wins — you can override below.
          </p>
          <div class="field">
            <label>Winner override (optional)</label>
            <select class="input" id="winnerOverride">
              <option value="">Auto · current #1</option>
              ${options}
            </select>
          </div>
          <button class="btn gold big" id="endGameBtn" ${played.length === 0 ? 'disabled' : ''}>
            🎉 End game &amp; announce winner
          </button>
        </div>`;
      const sel = document.getElementById('winnerOverride');
      sel.value = config.winnerId || '';
      sel.onchange = (e) => Store.updateConfig({ winnerId: e.target.value || null });
      document.getElementById('endGameBtn').onclick = () => Store.endGame(sel.value || undefined);
    }
  }

  function playerRowHtml(p, config, usesScore, usesTime) {
    const isWinner = p.id === config.winnerId;
    const rankClass = p.rank ? `r${p.rank <= 3 ? p.rank : ''}` : 'pending';
    const ui = ensureRowUi(p.id);
    const scoreVal = scoreDrafts.has(p.id) ? scoreDrafts.get(p.id) : p.score == null ? '' : String(p.score);

    let timeControlHtml = '';
    if (usesTime) {
      const display = ui.running ? ui.elapsed : p.timeMs;
      timeControlHtml = `
        <div class="ptime">
          <div class="ptime-display ${ui.running ? 'live' : ''}" data-time-display="${p.id}">${
        display == null ? '--:--.---' : Fmt.formatTime(display)
      }</div>
          ${
            !ui.running
              ? `<button class="btn primary sw-btn" data-action="start" data-id="${p.id}">▶ ${
                  p.timeMs == null ? 'Start' : 'Redo'
                }</button>`
              : `<button class="btn gold sw-btn" data-action="stop" data-id="${p.id}">⏹ Stop</button>`
          }
          <button class="icon-btn" title="Edit time by hand" data-action="edit-time" data-id="${p.id}" ${
        ui.running ? 'disabled' : ''
      }>✏️</button>
          ${ui.editing ? timeEditorHtml(p) : ''}
        </div>`;
    }

    return `
      <div class="prow ${rankClass}" ${isWinner ? 'style="border-color:var(--gold)"' : ''}>
        <div class="prow-head">
          <div class="rank">${p.rank ? `#${p.rank}` : '⏳'}</div>
          <div class="pname">${isWinner ? '👑 ' : ''}${Fmt.escapeHtml(p.name)}</div>
          <div class="prow-head-actions">
            <button class="icon-btn" title="Rename" data-action="rename" data-id="${p.id}">✏️</button>
            <button class="icon-btn" title="Remove" data-action="delete" data-id="${p.id}">🗑</button>
          </div>
        </div>
        <div class="prow-controls">
          ${
            usesScore
              ? `<div class="score-control">
                  <label>Score</label>
                  <input class="mini-input" type="number" placeholder="—" value="${Fmt.escapeHtml(
                    scoreVal
                  )}" data-action="score" data-id="${p.id}" />
                </div>`
              : ''
          }
          ${timeControlHtml}
        </div>
      </div>`;
  }

  function timeEditorHtml(p) {
    const total = p.timeMs ?? 0;
    const mm = Math.floor(total / 60000);
    const ss = Math.floor((total % 60000) / 1000);
    const ms = total % 1000;
    return `
      <div class="time-editor">
        <div class="te-row">
          <label>min<input class="mini-input" type="number" min="0" max="999" value="${mm}" data-action="te-mm" data-id="${p.id}" /></label>
          <label>sec<input class="mini-input" type="number" min="0" max="59" value="${ss}" data-action="te-ss" data-id="${p.id}" /></label>
          <label>ms<input class="mini-input" type="number" min="0" max="999" value="${ms}" data-action="te-ms" data-id="${p.id}" /></label>
        </div>
        <div class="te-actions">
          <button class="btn ghost" data-action="te-clear" data-id="${p.id}">Clear</button>
          <button class="btn primary" data-action="te-done" data-id="${p.id}">Done</button>
        </div>
      </div>`;
  }

  function commitTimeEditor(id) {
    const mmEl = document.querySelector(`[data-action="te-mm"][data-id="${id}"]`);
    const ssEl = document.querySelector(`[data-action="te-ss"][data-id="${id}"]`);
    const msEl = document.querySelector(`[data-action="te-ms"][data-id="${id}"]`);
    if (!mmEl || !ssEl || !msEl) return;
    const v =
      Math.max(0, Number(mmEl.value) || 0) * 60000 +
      Math.max(0, Number(ssEl.value) || 0) * 1000 +
      Math.max(0, Number(msEl.value) || 0);
    Store.updatePlayer(id, { timeMs: v });
  }

  // ---- Event delegation on the player list ----
  function wireRowEvents() {
    const listEl = document.getElementById('playersList');

    listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const id = btn.dataset.id;
      const action = btn.dataset.action;
      const state = Store.getState();
      const player = state.players.find((x) => x.id === id);

      if (action === 'start') {
        const ui = ensureRowUi(id);
        ui.editing = false;
        ui.startTs = Date.now();
        ui.elapsed = 0;
        ui.running = true;
        render();
      } else if (action === 'stop') {
        const ui = ensureRowUi(id);
        ui.running = false;
        Store.updatePlayer(id, { timeMs: ui.elapsed });
      } else if (action === 'edit-time') {
        const ui = ensureRowUi(id);
        ui.editing = !ui.editing;
        render();
      } else if (action === 'rename') {
        const name = prompt('Rename player', player ? player.name : '');
        if (name && name.trim()) Store.updatePlayer(id, { name: name.trim() });
      } else if (action === 'delete') {
        if (confirm(`Remove ${player ? player.name : 'player'}?`)) Store.deletePlayer(id);
      } else if (action === 'te-clear') {
        Store.updatePlayer(id, { timeMs: null });
        ensureRowUi(id).editing = false;
        render();
      } else if (action === 'te-done') {
        commitTimeEditor(id);
        ensureRowUi(id).editing = false;
        render();
      }
    });

    // Typing in the mm/ss/ms fields only updates the DOM (no store write,
    // no re-render) so the user can keep typing without losing focus after
    // every keystroke. The value is committed on "Done" (see 'te-done'
    // above), which is the only point a re-render can yank focus away.
    listEl.addEventListener('input', (e) => {
      const el = e.target.closest('[data-action]');
      if (!el) return;
      if (el.dataset.action === 'score') scoreDrafts.set(el.dataset.id, el.value);
    });

    listEl.addEventListener(
      'focus',
      (e) => {
        const el = e.target.closest('[data-action="score"]');
        if (el) el.select();
      },
      true
    );

    listEl.addEventListener(
      'blur',
      (e) => {
        const el = e.target.closest('[data-action="score"]');
        if (!el) return;
        const id = el.dataset.id;
        const draft = scoreDrafts.get(id);
        scoreDrafts.delete(id);
        const v = (draft ?? '').trim();
        Store.updatePlayer(id, { score: v === '' ? null : Number(v) });
      },
      true
    );

    listEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.closest('[data-action="score"]')) {
        e.target.blur();
      }
    });
  }

  // ---- Live stopwatch ticker (updates just the running rows) ----
  function startTicker() {
    const loop = () => {
      rowUi.forEach((ui, id) => {
        if (!ui.running) return;
        ui.elapsed = Date.now() - ui.startTs;
        const el = document.querySelector(`[data-time-display="${id}"]`);
        if (el) el.textContent = Fmt.formatTime(ui.elapsed);
      });
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  function init() {
    document.getElementById('gameNameInput').addEventListener('input', (e) => {
      Store.updateConfig({ gameName: e.target.value });
    });
    document.getElementById('scoreModeBtn').addEventListener('click', () => Store.updateConfig({ scoringMode: 'score' }));
    document.getElementById('timeModeBtn').addEventListener('click', () => Store.updateConfig({ scoringMode: 'time' }));
    document.getElementById('tieToggleWrap').addEventListener('click', () => {
      const config = Store.getState().config;
      Store.updateConfig({ timeMattersForScore: !config.timeMattersForScore });
    });

    const fileInput = document.getElementById('posterFileInput');
    document.getElementById('posterUploadBtn').addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const uploadBtn = document.getElementById('posterUploadBtn');
      uploadBtn.textContent = 'Uploading…';
      uploadBtn.disabled = true;
      try {
        const dataUrl = await resizeImageToDataUrl(file);
        Store.updateConfig({ posterUrl: dataUrl });
      } catch (err) {
        alert('Could not read that image: ' + (err && err.message ? err.message : err));
      } finally {
        uploadBtn.disabled = false;
        fileInput.value = '';
      }
    });
    document.getElementById('posterRemoveBtn').addEventListener('click', () => Store.updateConfig({ posterUrl: null }));

    const newNameInput = document.getElementById('newPlayerName');
    const addPlayer = () => {
      const name = newNameInput.value.trim();
      if (!name) return;
      Store.addPlayer(name);
      newNameInput.value = '';
    };
    document.getElementById('addPlayerBtn').addEventListener('click', addPlayer);
    newNameInput.addEventListener('keydown', (e) => e.key === 'Enter' && addPlayer());

    document.getElementById('exportCsvBtn').addEventListener('click', () => Store.exportCsv());

    document.getElementById('clearPlayersBtn').addEventListener('click', () => {
      if (confirm('Clear all players for this game? Config stays.')) Store.resetPlayers();
    });
    document.getElementById('resetGameBtn').addEventListener('click', () => {
      if (confirm('Reset everything (players + settings) to defaults?')) Store.resetAll();
    });

    wireRowEvents();
    Store.subscribe(render);
    startTicker();
  }

  document.addEventListener('DOMContentLoaded', init);
})();
