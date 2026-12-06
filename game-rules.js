'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RULES_TIMEOUT_MS = 2000;
const VARIANTS = new Set(['classic', 'super', 'xmas']);
const engine = fs.readFileSync(path.join(__dirname, 'game-engine.js'), 'utf8');

if (!engine.trim()) throw new Error('The game rules engine is empty.');

const context = vm.createContext({});
new vm.Script(`${engine}
globalThis.__verifyGame = ({ variant, moves, now }) => {
  if (variant === 'classic') {
    const game = replay(moves);
    return { valid: game.moves.length === moves.length, outcome: outcome(game) || null };
  }
  const game = sReplay(moves, variant === 'xmas');
  if (game.moves.length !== moves.length) return { valid: false, outcome: null };
  const legal = sLegalR(game.s, now);
  const result = legal.length ? null : sInCheck(game.s)
    ? { result: game.s.t === 'w' ? '0-1' : '1-0', reason: 'mate' }
    : { result: '1/2', reason: 'stalemate' };
  return {
    valid: true,
    outcome: result,
    queens: {
      w: game.s.b.filter(piece => piece === 'Q').length,
      b: game.s.b.filter(piece => piece === 'q').length
    },
    queenPower: { ...game.s.qInf },
    queenActions: legal.filter(move => move.a.u && move.a.u[0] === 'q').length
  };
};
globalThis.__createQueenPowerToken = ({ variant, moves, side, now }) => {
  if ((variant !== 'super' && variant !== 'xmas') || (side !== 'w' && side !== 'b')) return null;
  const game = sReplay(moves, variant === 'xmas');
  if (game.moves.length !== moves.length || game.s.qInf[side]) return null;
  const preferred = side === 'w'
    ? [...Array.from({ length: 8 }, (_, i) => 40 + i), ...Array.from({ length: 8 }, (_, i) => 32 + i)]
    : [...Array.from({ length: 8 }, (_, i) => 16 + i), ...Array.from({ length: 8 }, (_, i) => 24 + i)];
  const squares = [];
  for (const i of [...preferred, ...Array.from({ length: 64 }, (_, n) => n)]) {
    if (!squares.includes(i) && !game.s.b[i] && !hzAt(game.s, i, now) && !game.s.gift[i]) {
      squares.push(i);
      if (squares.length === 3) break;
    }
  }
  if (squares.length !== 3) return null;
  return { a: 'Zq3' + side, t: now, squares };
};`, { filename: 'arasatranc-rules-engine.js' }).runInContext(context, { timeout: RULES_TIMEOUT_MS });

function runRulesScript(script) {
  return JSON.parse(new vm.Script(script).runInContext(context, { timeout: RULES_TIMEOUT_MS }));
}

function verifyMoveSequence(variant, moves, now = Date.now()) {
  if (!VARIANTS.has(variant) || !Array.isArray(moves)) return { valid: false, outcome: null };
  context.__rulesInput = JSON.stringify({ variant, moves, now });
  return runRulesScript('JSON.stringify(__verifyGame(JSON.parse(__rulesInput)))');
}

function createQueenPowerToken(variant, moves, side, now = Date.now()) {
  if (!VARIANTS.has(variant) || !Array.isArray(moves)) return null;
  context.__rulesInput = JSON.stringify({ variant, moves, side, now });
  return runRulesScript('JSON.stringify(__createQueenPowerToken(JSON.parse(__rulesInput)))');
}

module.exports = { createQueenPowerToken, verifyMoveSequence };
