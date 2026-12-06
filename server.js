'use strict';

const crypto = require('node:crypto');
const http = require('node:http');
const path = require('node:path');
const express = require('express');
const { Pool } = require('pg');
const { Server } = require('socket.io');
const { createQueenPowerToken, verifyMoveSequence } = require('./game-rules');

const CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789';
const VALID_VARIANTS = new Set(['classic', 'super', 'xmas']);
const POWER_CODES = 'p1 p2 p3 n1 n2 n3 b1 b2 b3 r1 r2 r3 q1 q2 q3 k1 k2 k3'.split(' ');
const COOKIE_NAME = 'arasatranc_guest';

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function validCode(value) {
  return typeof value === 'string' && /^[a-z0-9]{6}$/.test(value);
}

function matchesPowerUpCode(supplied, configured) {
  if (typeof supplied !== 'string' || typeof configured !== 'string' || supplied.length > 128) return false;
  const input = Buffer.from(supplied);
  const expected = Buffer.from(configured);
  return input.length === expected.length && crypto.timingSafeEqual(input, expected);
}

function isValidMove(value) {
  if (typeof value !== 'string' || value.length > 32) return false;
  if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(value)) return true;
  return POWER_CODES.some(code => new RegExp(`^U${code}(?:[a-h][1-8]){0,3}[0-7]?[qrbnp]?$`).test(value));
}

function countTurns(moves) {
  return moves.reduce((count, item) => {
    const move = typeof item === 'string' ? item : item && item.a;
    return count + (typeof move === 'string' && !move.startsWith('Z') ? 1 : 0);
  }, 0);
}

function colorForPlayer(game, guestId) {
  if (game.white === guestId) return 'w';
  if (game.black === guestId) return 'b';
  return null;
}

function assertPlayerTurn(game, guestId) {
  if (game.status !== 'active') throw new HttpError(409, 'Bu oyun şu anda hamle kabul etmiyor.');
  const color = colorForPlayer({ white: game.white_id, black: game.black_id }, guestId);
  if (!color) throw new HttpError(403, 'Bu oyunda oyuncu değilsin.');
  const currentColor = countTurns(game.moves) % 2 === 0 ? 'w' : 'b';
  if (color !== currentColor) throw new HttpError(409, 'Şu anda rakibinin sırası.');
  return color;
}

async function endForCheat(client, gameId, playerColor) {
  const result = await client.query(
    `UPDATE games SET status = 'over', result = $2, reason = 'cheat',
       draw_offer = NULL, updated_at = NOW()
     WHERE id = $1 RETURNING *`,
    [gameId, playerColor === 'w' ? '0-1' : '1-0']
  );
  return result.rows[0];
}

function publicGame(row) {
  return {
    id: row.id,
    variant: row.variant,
    rules: 2,
    white: row.white_id,
    black: row.black_id,
    creator: row.creator_id,
    moves: row.moves,
    status: row.status,
    result: row.result,
    reason: row.reason,
    drawOffer: row.draw_offer,
    next: row.next_id,
    created: new Date(row.created_at).getTime(),
    updated: new Date(row.updated_at).getTime()
  };
}

function signGuest(id, secret) {
  return crypto.createHmac('sha256', secret).update(id).digest('base64url');
}

function readGuestCookie(req, secret) {
  const raw = (req.headers.cookie || '').split(';').map(part => part.trim())
    .find(part => part.startsWith(COOKIE_NAME + '='));
  if (!raw) return null;
  let value;
  try {
    value = decodeURIComponent(raw.slice(COOKIE_NAME.length + 1));
  } catch {
    return null;
  }
  const split = value.lastIndexOf('.');
  if (split < 1) return null;
  const id = value.slice(0, split);
  const supplied = Buffer.from(value.slice(split + 1));
  const expected = Buffer.from(signGuest(id, secret));
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return null;
  return id;
}

async function initializeDatabase(pool) {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS games (
      id VARCHAR(6) PRIMARY KEY CHECK (length(id) = 6),
      variant TEXT NOT NULL CHECK (variant IN ('classic', 'super', 'xmas')),
      white_id TEXT,
      black_id TEXT,
      creator_id TEXT NOT NULL,
      moves JSONB NOT NULL DEFAULT '[]'::jsonb,
      status TEXT NOT NULL CHECK (status IN ('waiting', 'active', 'over')),
      result TEXT NOT NULL DEFAULT '',
      reason TEXT NOT NULL DEFAULT '',
      draw_offer TEXT,
      next_id VARCHAR(6),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await pool.query('CREATE INDEX IF NOT EXISTS games_updated_at_idx ON games (updated_at DESC)');
}

function createApplication({ pool, secret, powerUpCode = process.env.POWER_UP_CODE }) {
  if (!pool) throw new Error('A PostgreSQL pool is required.');
  if (typeof secret !== 'string' || secret.length < 32) throw new Error('SESSION_SECRET must contain at least 32 characters.');

  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    let id = readGuestCookie(req, secret);
    if (!id) {
      id = crypto.randomUUID();
      const signed = `${id}.${signGuest(id, secret)}`;
      const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
      res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`);
    }
    req.guestId = id;
    next();
  });
  app.use(express.json({ limit: '32kb' }));
  app.use(express.static(path.join(__dirname, 'public'), { index: 'index.html', maxAge: 0 }));

  function broadcast(game) {
    io.to(`game:${game.id}`).emit('game:update', game);
    io.emit('lobby:update');
  }

  async function getRow(id, client = pool) {
    const result = await client.query('SELECT * FROM games WHERE id = $1', [id]);
    if (!result.rowCount) throw new HttpError(404, 'Bu davet koduyla bir oyun bulunamadı.');
    return result.rows[0];
  }

  async function createGame(client, guestId, variant, color, status = 'waiting', whiteId, blackId) {
    for (let attempt = 0; attempt < 8; attempt++) {
      const id = Array.from({ length: 6 }, () => CODE_CHARS[crypto.randomInt(CODE_CHARS.length)]).join('');
      const white = whiteId === undefined ? (color === 'b' ? null : guestId) : whiteId;
      const black = blackId === undefined ? (color === 'w' ? null : guestId) : blackId;
      const result = await client.query(
        `INSERT INTO games (id, variant, white_id, black_id, creator_id, status)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (id) DO NOTHING RETURNING *`,
        [id, variant, white, black, guestId, status]
      );
      if (result.rowCount) return result.rows[0];
    }
    throw new HttpError(503, 'Davet kodu oluşturulamadı. Lütfen yeniden deneyin.');
  }

  async function inTransaction(work) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const value = await work(client);
      await client.query('COMMIT');
      return value;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  app.get('/healthz', async (req, res, next) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ok' });
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/session', (req, res) => {
    res.json({ id: req.guestId });
  });

  app.get('/api/games', async (req, res, next) => {
    try {
      const result = await pool.query(
        `SELECT * FROM games
         WHERE updated_at > NOW() - INTERVAL '24 hours'
         ORDER BY updated_at DESC LIMIT 80`
      );
      res.json({ games: result.rows.map(publicGame) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/games', async (req, res, next) => {
    try {
      const body = req.body || {};
      const variant = body.variant;
      const color = body.color;
      if (!VALID_VARIANTS.has(variant)) throw new HttpError(400, 'Geçersiz oyun türü.');
      if (!['w', 'b', 'r'].includes(color)) throw new HttpError(400, 'Geçersiz taş rengi.');
      const chosenColor = color === 'r' ? (crypto.randomInt(2) ? 'w' : 'b') : color;
      const row = await createGame(pool, req.guestId, variant, chosenColor);
      const game = publicGame(row);
      res.status(201).json({ game });
      io.emit('lobby:update');
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/games/:id', async (req, res, next) => {
    try {
      if (!validCode(req.params.id)) throw new HttpError(400, 'Davet kodu 6 karakter olmalı.');
      res.json({ game: publicGame(await getRow(req.params.id)) });
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/games/:id/join', async (req, res, next) => {
    try {
      if (!validCode(req.params.id)) throw new HttpError(400, 'Davet kodu 6 karakter olmalı.');
      const row = await inTransaction(async client => {
        const selected = await client.query('SELECT * FROM games WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (!selected.rowCount) throw new HttpError(404, 'Bu davet koduyla bir oyun bulunamadı.');
        const game = selected.rows[0];
        if (game.white_id === req.guestId || game.black_id === req.guestId) return game;
        if (game.status !== 'waiting') throw new HttpError(409, 'Bu oyunun iki oyuncusu zaten katılmış.');
        const column = game.white_id ? 'black_id' : 'white_id';
        const updated = await client.query(
          `UPDATE games SET ${column} = $2, status = 'active', updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [req.params.id, req.guestId]
        );
        return updated.rows[0];
      });
      const game = publicGame(row);
      res.json({ game });
      broadcast(game);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/games/:id/powerup', async (req, res, next) => {
    try {
      if (!validCode(req.params.id)) throw new HttpError(400, 'Davet kodu 6 karakter olmalı.');
      if (typeof powerUpCode !== 'string' || !powerUpCode) {
        throw new HttpError(503, 'Güç kodu henüz etkinleştirilmedi.');
      }
      const { code } = req.body || {};
      if (!matchesPowerUpCode(code, powerUpCode)) throw new HttpError(403, 'Kod geçersiz.');
      const submittedAt = Date.now();
      const row = await inTransaction(async client => {
        const selected = await client.query('SELECT * FROM games WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (!selected.rowCount) throw new HttpError(404, 'Bu davet koduyla bir oyun bulunamadı.');
        const game = selected.rows[0];
        const playerColor = colorForPlayer({ white: game.white_id, black: game.black_id }, req.guestId);
        if (!playerColor) throw new HttpError(403, 'Bu oyunda oyuncu değilsin.');
        if (game.status !== 'active') throw new HttpError(409, 'Bu oyun şu anda güç kodu kabul etmiyor.');
        if (game.variant === 'classic') throw new HttpError(409, 'Bu güç yalnızca Süper Güç ve Yılbaşı modlarında çalışır.');
        if (game.moves.some(move => move && move.a === `Zq3${playerColor}`)) {
          throw new HttpError(409, 'Bu oyuncu güç kodunu bu oyunda zaten kullandı.');
        }
        const token = createQueenPowerToken(game.variant, game.moves, playerColor, submittedAt);
        if (!token) throw new HttpError(409, 'Tahtada vezirler için yeterli boş kare yok.');
        const candidateMoves = [...game.moves, token];
        const verification = verifyMoveSequence(game.variant, candidateMoves, submittedAt);
        if (!verification.valid) throw new Error('The queen power-up could not be replayed by the rules engine.');
        const outcome = verification.outcome;
        const updated = await client.query(
          `UPDATE games SET moves = moves || $2::jsonb,
             status = CASE WHEN $3::jsonb IS NULL THEN 'active' ELSE 'over' END,
             result = COALESCE($3::jsonb->>'result', ''),
             reason = COALESCE($3::jsonb->>'reason', ''),
             draw_offer = NULL, updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [req.params.id, JSON.stringify([token]), outcome ? JSON.stringify(outcome) : null]
        );
        return updated.rows[0];
      });
      const game = publicGame(row);
      res.json({ game });
      broadcast(game);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/games/:id/moves', async (req, res, next) => {
    try {
      if (!validCode(req.params.id)) throw new HttpError(400, 'Davet kodu 6 karakter olmalı.');
      const { move } = req.body || {};
      const submittedAt = Date.now();
      const row = await inTransaction(async client => {
        const selected = await client.query('SELECT * FROM games WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (!selected.rowCount) throw new HttpError(404, 'Bu davet koduyla bir oyun bulunamadı.');
        const game = selected.rows[0];
        const cheatToken = typeof move === 'string' && move.startsWith('Z');
        if (cheatToken) {
          if (game.status !== 'active') throw new HttpError(409, 'Bu oyun şu anda hamle kabul etmiyor.');
          const playerColor = colorForPlayer({ white: game.white_id, black: game.black_id }, req.guestId);
          if (!playerColor) throw new HttpError(403, 'Bu oyunda oyuncu değilsin.');
          return endForCheat(client, req.params.id, playerColor);
        }
        const playerColor = assertPlayerTurn(game, req.guestId);
        const specialInClassic = game.variant === 'classic' && typeof move === 'string' && move.startsWith('U');
        const token = game.variant === 'classic' ? move : { a: move, t: submittedAt };
        const candidateMoves = [...game.moves, token];
        const verification = isValidMove(move) && !cheatToken && !specialInClassic
          ? verifyMoveSequence(game.variant, candidateMoves, submittedAt)
          : { valid: false, outcome: null };

        if (!verification.valid) return endForCheat(client, req.params.id, playerColor);

        const outcome = verification.outcome;
        const updated = await client.query(
          `UPDATE games SET moves = moves || $2::jsonb,
             status = CASE WHEN $3::jsonb IS NULL THEN 'active' ELSE 'over' END,
             result = COALESCE($3::jsonb->>'result', ''),
             reason = COALESCE($3::jsonb->>'reason', ''),
             draw_offer = NULL, updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [req.params.id, JSON.stringify([token]), outcome ? JSON.stringify(outcome) : null]
        );
        return updated.rows[0];
      });
      const game = publicGame(row);
      res.json({ game });
      broadcast(game);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/games/:id/actions', async (req, res, next) => {
    try {
      if (!validCode(req.params.id)) throw new HttpError(400, 'Davet kodu 6 karakter olmalı.');
      const { action } = req.body || {};
      if (!['resign', 'draw', 'drawYes', 'drawNo'].includes(action)) throw new HttpError(400, 'Geçersiz oyun işlemi.');
      const row = await inTransaction(async client => {
        const selected = await client.query('SELECT * FROM games WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (!selected.rowCount) throw new HttpError(404, 'Bu davet koduyla bir oyun bulunamadı.');
        const game = selected.rows[0];
        const color = colorForPlayer({ white: game.white_id, black: game.black_id }, req.guestId);
        if (!color) throw new HttpError(403, 'Bu oyunda oyuncu değilsin.');
        if (game.status !== 'active') throw new HttpError(409, 'Bu oyun artık devam etmiyor.');
        let fields;
        if (action === 'resign') {
          fields = { status: 'over', result: color === 'w' ? '0-1' : '1-0', reason: 'resign', drawOffer: null };
        } else if (action === 'draw') {
          if (game.draw_offer) throw new HttpError(409, 'Cevaplanmamış bir beraberlik teklifi var.');
          fields = { drawOffer: req.guestId };
        } else {
          if (!game.draw_offer || game.draw_offer === req.guestId) throw new HttpError(409, 'Yanıtlanacak bir beraberlik teklifi yok.');
          fields = action === 'drawYes'
            ? { status: 'over', result: '1/2', reason: 'agreed', drawOffer: null }
            : { drawOffer: null };
        }
        const updated = await client.query(
          `UPDATE games SET status = COALESCE($2, status), result = COALESCE($3, result),
             reason = COALESCE($4, reason), draw_offer = $5, updated_at = NOW()
           WHERE id = $1 RETURNING *`,
          [req.params.id, fields.status || null, fields.result || null, fields.reason || null, fields.drawOffer]
        );
        return updated.rows[0];
      });
      const game = publicGame(row);
      res.json({ game });
      broadcast(game);
    } catch (error) {
      next(error);
    }
  });

  app.post('/api/games/:id/rematch', async (req, res, next) => {
    try {
      if (!validCode(req.params.id)) throw new HttpError(400, 'Davet kodu 6 karakter olmalı.');
      const result = await inTransaction(async client => {
        const selected = await client.query('SELECT * FROM games WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (!selected.rowCount) throw new HttpError(404, 'Bu davet koduyla bir oyun bulunamadı.');
        const source = selected.rows[0];
        if (!colorForPlayer({ white: source.white_id, black: source.black_id }, req.guestId)) {
          throw new HttpError(403, 'Bu oyunda oyuncu değilsin.');
        }
        if (source.status !== 'over') throw new HttpError(409, 'Rövanş ancak oyun bittikten sonra başlatılabilir.');
        if (source.next_id) return { game: await getRow(source.next_id, client), source };
        const row = await createGame(client, req.guestId, source.variant,
          source.black_id ? 'w' : 'b', 'active', source.black_id, source.white_id);
        await client.query('UPDATE games SET next_id = $2 WHERE id = $1', [source.id, row.id]);
        return { game: row, source: { ...source, next_id: row.id } };
      });
      const game = publicGame(result.game);
      res.status(201).json({ game });
      broadcast(game);
      if (result.source.next_id) io.to(`game:${result.source.id}`).emit('game:update', publicGame(result.source));
      io.emit('lobby:update');
    } catch (error) {
      next(error);
    }
  });

  app.delete('/api/games/:id', async (req, res, next) => {
    try {
      if (!validCode(req.params.id)) throw new HttpError(400, 'Davet kodu 6 karakter olmalı.');
      const deleted = await inTransaction(async client => {
        const selected = await client.query('SELECT * FROM games WHERE id = $1 FOR UPDATE', [req.params.id]);
        if (!selected.rowCount) throw new HttpError(404, 'Bu davet koduyla bir oyun bulunamadı.');
        const game = selected.rows[0];
        if (game.status !== 'waiting' || !colorForPlayer({ white: game.white_id, black: game.black_id }, req.guestId)) {
          throw new HttpError(403, 'Yalnızca katıldığın bekleyen oyunu iptal edebilirsin.');
        }
        await client.query('DELETE FROM games WHERE id = $1', [req.params.id]);
        return game.id;
      });
      res.status(204).end();
      io.to(`game:${deleted}`).emit('game:deleted', { id: deleted });
      io.emit('lobby:update');
    } catch (error) {
      next(error);
    }
  });

  io.on('connection', socket => {
    socket.data.guestId = socket.request.guestId;
    socket.on('watch-game', async id => {
      if (!validCode(id)) return;
      if (socket.data.gameId) socket.leave(`game:${socket.data.gameId}`);
      socket.data.gameId = id;
      socket.join(`game:${id}`);
      try {
        const game = publicGame(await getRow(id));
        socket.emit('game:update', game);
      } catch {
        socket.emit('game:deleted', { id });
      }
    });
  });

  io.engine.use((req, res, next) => {
    let id = readGuestCookie(req, secret);
    if (!id) {
      id = crypto.randomUUID();
      const signed = `${id}.${signGuest(id, secret)}`;
      const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
      res.setHeader('Set-Cookie', `${COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000${secure}`);
    }
    req.guestId = id;
    next();
  });

  app.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    const status = Number.isInteger(error.status) ? error.status : 500;
    if (status >= 500) console.error(error);
    res.status(status).json({ error: status >= 500 ? 'Sunucuda bir hata oluştu.' : error.message });
  });

  return { app, server, io };
}

async function start() {
  const secret = process.env.SESSION_SECRET || (process.env.NODE_ENV === 'production' ? '' : 'local-development-secret-change-before-deploy');
  if (secret.length < 32) throw new Error('SESSION_SECRET must be set to a random value of at least 32 characters.');
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is required. Attach a Railway PostgreSQL service.');
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10 });
  pool.on('error', error => console.error('Unexpected PostgreSQL pool error:', error));
  await initializeDatabase(pool);
  const { server, io } = createApplication({ pool, secret });
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => console.log(`Arasatranç listening on ${port}`));
  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    io.close(() => {
      pool.end().catch(error => {
        console.error('Unable to close PostgreSQL pool cleanly:', error);
        process.exitCode = 1;
      });
    });
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

if (require.main === module) {
  start().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { assertPlayerTurn, countTurns, createApplication, initializeDatabase, isValidMove, publicGame, validCode };
