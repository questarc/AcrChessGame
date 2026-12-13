// Minimax AI with alpha-beta pruning and piece-square tables.
const VALUE = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };

// Tables are from white's perspective, index 0 = a8.
const PST = {
  P: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5,
    0, 0, 0, 20, 20, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -20, -20, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  N: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30,
    -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30,
    -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  B: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10,
    -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  R: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5,
    -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  Q: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10,
    -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10,
    -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  K: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};

function evaluate(game) {
  let score = 0;
  game.board.forEach((p, i) => {
    if (!p) return;
    const idx = p[0] === 'w' ? i : (7 - Math.floor(i / 8)) * 8 + (i % 8);
    const v = VALUE[p[1]] + PST[p[1]][idx];
    score += p[0] === 'w' ? v : -v;
  });
  return score;
}

function order(moves) {
  const score = (m) => (m.capture ? 10 * VALUE[m.capture[1]] - VALUE[m.piece[1]] : 0) + (m.promotion ? 800 : 0);
  return moves.sort((a, b) => score(b) - score(a));
}

function search(game, depth, alpha, beta) {
  const moves = game.legalMoves();
  if (!moves.length) return game.inCheck() ? (game.turn === 'w' ? -100000 - depth : 100000 + depth) : 0;
  if (game.insufficientMaterial() || game.halfmove >= 100) return 0;
  if (depth === 0) return evaluate(game);
  const maximizing = game.turn === 'w';
  let best = maximizing ? -Infinity : Infinity;
  for (const m of order(moves)) {
    const u = game.apply(m);
    const v = search(game, depth - 1, alpha, beta);
    game.revert(m, u);
    if (maximizing) { best = Math.max(best, v); alpha = Math.max(alpha, v); }
    else { best = Math.min(best, v); beta = Math.min(beta, v); }
    if (beta <= alpha) break;
  }
  return best;
}

// level 1 = random, level N>1 searches N-1 plies.
export function bestMove(game, level = 2) {
  const moves = game.legalMoves();
  if (!moves.length) return null;
  if (level <= 1) return moves[Math.floor(Math.random() * moves.length)];
  const depth = level - 1;
  const maximizing = game.turn === 'w';
  let best = null;
  let bestScore = maximizing ? -Infinity : Infinity;
  for (const m of order(moves)) {
    const u = game.apply(m);
    const v = search(game, depth, -Infinity, Infinity) + Math.random() * 4;
    game.revert(m, u);
    if (maximizing ? v > bestScore : v < bestScore) { bestScore = v; best = m; }
  }
  return best;
}
