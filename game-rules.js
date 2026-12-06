'use strict';

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const RULES_TIMEOUT_MS = 2000;
const VARIANTS = new Set(['classic', 'super', 'xmas']);
const html = fs.readFileSync(path.join(__dirname, 'public', 'index.html'), 'utf8');
const engine = html.match(/<script id="engine">([\s\S]*?)<\/script>/);

if (!engine) throw new Error('The game rules engine was not found in public/index.html.');

const context = vm.createContext({});
new vm.Script(`${engine[1]}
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
  return { valid: true, outcome: result };
};`, { filename: 'arasatranc-rules-engine.js' }).runInContext(context, { timeout: RULES_TIMEOUT_MS });

function verifyMoveSequence(variant, moves, now = Date.now()) {
  if (!VARIANTS.has(variant) || !Array.isArray(moves)) return { valid: false, outcome: null };
  context.__rulesInput = JSON.stringify({ variant, moves, now });
  const result = new vm.Script('JSON.stringify(__verifyGame(JSON.parse(__rulesInput)))')
    .runInContext(context, { timeout: RULES_TIMEOUT_MS });
  return JSON.parse(result);
}

module.exports = { verifyMoveSequence };
