'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { assertPlayerTurn, countTurns, createApplication, isValidMove, publicGame, validCode } = require('../server');
const { createQueenPowerToken, verifyMoveSequence } = require('../game-rules');

function memoryPool() {
  const games = new Map();
  async function query(sql, values = []) {
    if (sql.startsWith('INSERT INTO games')) {
      const [id, variant, white, black, creator, status] = values;
      if (games.has(id)) return { rows: [], rowCount: 0 };
      const row = {
        id, variant, white_id: white, black_id: black, creator_id: creator, moves: [],
        status, result: '', reason: '', draw_offer: null, next_id: null,
        created_at: new Date(), updated_at: new Date()
      };
      games.set(id, row);
      return { rows: [row], rowCount: 1 };
    }
    if (sql.includes('SELECT * FROM games WHERE id = $1')) {
      const row = games.get(values[0]);
      return { rows: row ? [{ ...row }] : [], rowCount: row ? 1 : 0 };
    }
    const join = sql.match(/UPDATE games SET (white_id|black_id) = \$2/);
    if (join) {
      const row = games.get(values[0]);
      row[join[1]] = values[1];
      row.status = 'active';
      row.updated_at = new Date();
      return { rows: [{ ...row }], rowCount: 1 };
    }
    if (sql.includes("reason = 'cheat'")) {
      const row = games.get(values[0]);
      row.status = 'over';
      row.result = values[1];
      row.reason = 'cheat';
      row.draw_offer = null;
      row.updated_at = new Date();
      return { rows: [{ ...row }], rowCount: 1 };
    }
    if (sql.includes('moves = moves ||')) {
      const row = games.get(values[0]);
      row.moves.push(...JSON.parse(values[1]));
      const outcome = values[2] ? JSON.parse(values[2]) : null;
      row.status = outcome ? 'over' : 'active';
      row.result = outcome?.result || '';
      row.reason = outcome?.reason || '';
      row.draw_offer = null;
      row.updated_at = new Date();
      return { rows: [{ ...row }], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  }
  return {
    query,
    connect: async () => ({ query, release() {} })
  };
}

test('invite codes require six lowercase alphanumeric characters', () => {
  assert.equal(validCode('a2bcde'), true);
  assert.equal(validCode('A2bcde'), false);
  assert.equal(validCode('short'), false);
  assert.equal(validCode('abcde!'), false);
});

test('move tokens accept chess and supported power moves but reject cheat tokens', () => {
  assert.equal(isValidMove('e2e4'), true);
  assert.equal(isValidMove('e7e8q'), true);
  assert.equal(isValidMove('Up2e4'), true);
  assert.equal(isValidMove('Zph'), false);
  assert.equal(isValidMove('e9e4'), false);
  assert.equal(isValidMove('Uunknown'), false);
  assert.equal(isValidMove({ a: 'e2e4' }), false);
});

test('turn count handles classic and variant move records and ignores local-only flags', () => {
  assert.equal(countTurns(['e2e4', 'Zph', 'e7e5', { a: 'Uq1d4', t: 10 }]), 3);
  assert.equal(countTurns([]), 0);
});

test('only the seated player whose color is next may submit a turn', () => {
  const game = { white_id: 'white-id', black_id: 'black-id', status: 'active', moves: [] };
  assert.equal(assertPlayerTurn(game, 'white-id'), 'w');
  assert.throws(() => assertPlayerTurn(game, 'black-id'), error => error.status === 409);
  assert.throws(() => assertPlayerTurn(game, 'spectator'), error => error.status === 403);
  game.moves = ['e2e4'];
  assert.equal(assertPlayerTurn(game, 'black-id'), 'b');
  game.status = 'over';
  assert.throws(() => assertPlayerTurn(game, 'black-id'), error => error.status === 409);
});

test('public game snapshots translate PostgreSQL dates and column names', () => {
  const created = new Date('2026-01-02T03:04:05.000Z');
  const updated = new Date('2026-01-02T03:05:05.000Z');
  const view = publicGame({
    id: 'a2bcde', variant: 'classic', white_id: 'white-id', black_id: null,
    creator_id: 'white-id', moves: [], status: 'waiting', result: '', reason: '',
    draw_offer: null, next_id: null, created_at: created, updated_at: updated
  });
  assert.equal(view.white, 'white-id');
  assert.equal(view.created, created.getTime());
  assert.equal(view.updated, updated.getTime());
});

test('HTTP session cookie persists the guest identity and serves the game', async t => {
  const { server, io } = createApplication({
    pool: { query: async () => ({ rows: [], rowCount: 0 }) },
    secret: 'integration-test-secret-with-at-least-32-characters'
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => io.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;

  const first = await fetch(`${origin}/api/session`);
  const firstSession = await first.json();
  const cookie = first.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/);

  const next = await fetch(`${origin}/api/session`, { headers: { Cookie: cookie.split(';')[0] } });
  assert.deepEqual(await next.json(), firstSession);

  const page = await fetch(origin);
  assert.equal(page.status, 200);
  const markup = await page.text();
  assert.match(markup, /Arasatranç/);
  assert.doesNotMatch(markup, /CHH|id="cheat"|skinF/);
  assert.match(markup, /id="powerUnlockToggle"/);
  assert.match(markup, /id="powerUnlockForm" class="power-form" hidden/);
  assert.doesNotMatch(markup, /YÜCE DİKTATÖRÜMÜZ BU OYUNU ASMIŞTIR|foto\.jpg/);
  const socketClient = await fetch(`${origin}/socket.io/socket.io.js`);
  assert.equal(socketClient.status, 200);
});

test('invite creation, seat claiming and alternating moves use the saved room state', async t => {
  const { server, io } = createApplication({
    pool: memoryPool(),
    secret: 'integration-test-secret-with-at-least-32-characters'
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => io.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const hostSession = await fetch(`${origin}/api/session`);
  const hostCookie = hostSession.headers.get('set-cookie').split(';')[0];
  const guestSession = await fetch(`${origin}/api/session`);
  const guestCookie = guestSession.headers.get('set-cookie').split(';')[0];

  const created = await fetch(`${origin}/api/games`, {
    method: 'POST',
    headers: { Cookie: hostCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ variant: 'classic', color: 'w' })
  });
  assert.equal(created.status, 201);
  const { game: waiting } = await created.json();

  const joined = await fetch(`${origin}/api/games/${waiting.id}/join`, {
    method: 'POST',
    headers: { Cookie: guestCookie }
  });
  assert.equal(joined.status, 200);
  assert.equal((await joined.json()).game.status, 'active');

  const postMove = (cookie, move, extra = {}) => fetch(`${origin}/api/games/${waiting.id}/moves`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ move, ...extra })
  });
  assert.equal((await postMove(hostCookie, 'e2e4', {
    outcome: { result: '0-1', reason: 'mate' }
  })).status, 200);
  assert.equal((await postMove(hostCookie, 'e4e5')).status, 409);
  assert.equal((await postMove(guestCookie, 'e7e5')).status, 200);
  const illegal = await postMove(hostCookie, 'e2e5');
  assert.equal(illegal.status, 200);

  const saved = await fetch(`${origin}/api/games/${waiting.id}`, { headers: { Cookie: hostCookie } });
  const { game } = await saved.json();
  assert.deepEqual(game.moves, ['e2e4', 'e7e5']);
  assert.equal(game.status, 'over');
  assert.equal(game.result, '0-1');
  assert.equal(game.reason, 'cheat');
  assert.equal((await postMove(guestCookie, 'e7e6')).status, 409);
});

test('online cheat tokens end the game and award the opponent the win', async t => {
  const { server, io } = createApplication({
    pool: memoryPool(),
    secret: 'integration-test-secret-with-at-least-32-characters'
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => io.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const session = await fetch(`${origin}/api/session`);
  const whiteCookie = session.headers.get('set-cookie').split(';')[0];
  const guestSession = await fetch(`${origin}/api/session`);
  const blackCookie = guestSession.headers.get('set-cookie').split(';')[0];
  const created = await fetch(`${origin}/api/games`, {
    method: 'POST',
    headers: { Cookie: whiteCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ variant: 'super', color: 'w' })
  });
  const { game: waiting } = await created.json();
  await fetch(`${origin}/api/games/${waiting.id}/join`, {
    method: 'POST',
    headers: { Cookie: blackCookie }
  });
  const normalMove = await fetch(`${origin}/api/games/${waiting.id}/moves`, {
    method: 'POST',
    headers: { Cookie: whiteCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ move: 'e2e4' })
  });
  assert.equal(normalMove.status, 200);

  const response = await fetch(`${origin}/api/games/${waiting.id}/moves`, {
    method: 'POST',
    headers: { Cookie: whiteCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ move: 'Zph' })
  });
  assert.equal(response.status, 200);
  const { game } = await response.json();
  assert.equal(game.status, 'over');
  assert.equal(game.result, '0-1');
  assert.equal(game.reason, 'cheat');
  assert.equal(game.moves.length, 1);
  assert.equal(game.moves[0].a, 'e2e4');
});

test('public power code grants each player three queens and free queen powers once per game', async t => {
  const { server, io } = createApplication({
    pool: memoryPool(),
    secret: 'integration-test-secret-with-at-least-32-characters',
    powerUpCode: 'test-power-code'
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => io.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const whiteSession = await fetch(`${origin}/api/session`);
  const whiteCookie = whiteSession.headers.get('set-cookie').split(';')[0];
  const blackSession = await fetch(`${origin}/api/session`);
  const blackCookie = blackSession.headers.get('set-cookie').split(';')[0];
  const created = await fetch(`${origin}/api/games`, {
    method: 'POST',
    headers: { Cookie: whiteCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ variant: 'xmas', color: 'w' })
  });
  const { game: waiting } = await created.json();
  await fetch(`${origin}/api/games/${waiting.id}/join`, {
    method: 'POST',
    headers: { Cookie: blackCookie }
  });
  const unlock = cookie => fetch(`${origin}/api/games/${waiting.id}/powerup`, {
    method: 'POST',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'test-power-code' })
  });

  const rejected = await fetch(`${origin}/api/games/${waiting.id}/powerup`, {
    method: 'POST',
    headers: { Cookie: whiteCookie, 'Content-Type': 'application/json' },
    body: JSON.stringify({ code: 'incorrect' })
  });
  assert.equal(rejected.status, 403);

  const whitePower = await unlock(whiteCookie);
  assert.equal(whitePower.status, 200);
  assert.equal((await unlock(whiteCookie)).status, 409);
  const blackPower = await unlock(blackCookie);
  assert.equal(blackPower.status, 200);
  assert.equal((await unlock(blackCookie)).status, 409);
  const { game } = await blackPower.json();
  assert.equal(game.status, 'active');
  assert.deepEqual(verifyMoveSequence('xmas', game.moves).queens, { w: 4, b: 4 });
  assert.deepEqual(verifyMoveSequence('xmas', game.moves).queenPower, { w: 1, b: 1 });
});

test('unlimited queen powers remain available when a player has no energy', () => {
  const unlocked = createQueenPowerToken('xmas', [], 'w', 1);
  const phaseToken = { a: 'Zph', t: 1 };
  const state = verifyMoveSequence('xmas', [unlocked, phaseToken, phaseToken, phaseToken], 1);
  assert.equal(state.valid, true);
  assert.equal(state.queenPower.w, 1);
  assert.ok(state.queenActions > 0);
});
