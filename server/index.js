import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import multer from 'multer';
import { Server } from 'socket.io';
import * as store from './store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 4000;
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

app.use(cors());
app.use(express.json({ limit: '2mb' }));

// Serve uploaded posters.
app.use('/uploads', express.static(store.UPLOADS_DIR));

// ---- Poster upload -------------------------------------------------------
const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, store.UPLOADS_DIR),
    filename: (req, file, cb) => {
      const ext = (path.extname(file.originalname) || '.png').toLowerCase();
      cb(null, `poster-${Date.now()}${ext}`);
    },
  }),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => cb(null, file.mimetype.startsWith('image/')),
});

app.post('/api/poster', upload.single('poster'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No image uploaded' });
  const url = `/uploads/${req.file.filename}`;
  store.updateConfig({ posterUrl: url });
  broadcast();
  res.json({ url });
});

// ---- CSV export ----------------------------------------------------------
app.get('/api/export.csv', (req, res) => {
  const csv = store.toCsv();
  const name = (store.getState().config.gameName || 'leaderboard')
    .replace(/[^a-z0-9]+/gi, '_')
    .toLowerCase();
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${name}_results.csv"`);
  res.send('﻿' + csv); // BOM so Excel opens UTF-8 correctly
});

app.get('/api/state', (req, res) => {
  res.json(snapshot());
});

// ---- Serve built client --------------------------------------------------
if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) return next();
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

// ---- Realtime sync -------------------------------------------------------
function snapshot() {
  return {
    config: store.getState().config,
    players: store.getRanked(),
    updatedAt: store.getState().updatedAt,
  };
}

function broadcast() {
  io.emit('state', snapshot());
}

io.on('connection', (socket) => {
  socket.emit('state', snapshot());

  const withBroadcast = (fn) => (payload, ack) => {
    try {
      fn(payload);
    } catch (err) {
      console.error('socket handler error:', err.message);
    }
    broadcast();
    if (typeof ack === 'function') ack(snapshot());
  };

  socket.on('state:get', (_p, ack) => {
    if (typeof ack === 'function') ack(snapshot());
    else socket.emit('state', snapshot());
  });

  socket.on('config:update', withBroadcast((patch) => store.updateConfig(patch)));
  socket.on('session:start', withBroadcast(() => store.startSession()));
  socket.on('player:add', withBroadcast((p) => store.addPlayer(p?.name)));
  socket.on('player:update', withBroadcast((p) => store.updatePlayer(p?.id, p)));
  socket.on('player:delete', withBroadcast((p) => store.deletePlayer(p?.id)));
  socket.on('game:end', withBroadcast((p) => store.endGame(p?.winnerId)));
  socket.on('winner:clear', withBroadcast(() => store.clearWinner()));
  socket.on('players:reset', withBroadcast(() => store.resetPlayers()));
  socket.on('game:reset', withBroadcast(() => store.resetAll()));
});

server.listen(PORT, () => {
  console.log('\n  IFS Carnival Leaderboard server running');
  console.log(`  Control (game master): http://localhost:${PORT}/control`);
  console.log(`  Monitor  (big screen): http://localhost:${PORT}/monitor\n`);
});
