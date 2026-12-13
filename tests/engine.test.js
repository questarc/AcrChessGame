import test from 'node:test';
import assert from 'node:assert/strict';
import { Game, perft, sq } from '../src/engine.js';
import { bestMove } from '../src/ai.js';

const KIWIPETE = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1';

test('perft from start position', () => {
  const g = new Game();
  assert.equal(perft(g, 1), 20);
  assert.equal(perft(g, 2), 400);
  assert.equal(perft(g, 3), 8902);
});

test('perft kiwipete (castling, en passant, pins)', () => {
  assert.equal(perft(new Game(KIWIPETE), 2), 2039);
  assert.equal(perft(new Game(KIWIPETE), 3), 97862);
});

test('perft position with promotions and en passant', () => {
  assert.equal(perft(new Game('8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1'), 4), 43238);
});

test('fool\'s mate is checkmate', () => {
  const g = new Game();
  for (const [a, b] of [['f2', 'f3'], ['e7', 'e5'], ['g2', 'g4'], ['d8', 'h4']]) assert.ok(g.move(sq(a), sq(b)));
  assert.equal(g.status().state, 'checkmate');
  assert.equal(g.status().winner, 'b');
  assert.equal(g.history.at(-1).san, 'Qh4#');
});

test('stalemate detected', () => {
  assert.equal(new Game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1').status().state, 'stalemate');
});

test('undo restores position exactly', () => {
  const g = new Game(KIWIPETE);
  const before = g.fen();
  g.move(sq('e1'), sq('g1'));
  assert.equal(g.history.at(-1).san, 'O-O');
  g.undo();
  assert.equal(g.fen(), before);
});

test('promotion honours chosen piece', () => {
  const g = new Game('8/P6k/8/8/8/8/8/K7 w - - 0 1');
  g.move(sq('a7'), sq('a8'), 'N');
  assert.equal(g.board[sq('a8')], 'wN');
});

test('threefold repetition and insufficient material', () => {
  const g = new Game('4k3/8/8/8/8/8/8/R3K3 w - - 0 1');
  for (let i = 0; i < 2; i++) for (const [a, b] of [['a1', 'a2'], ['e8', 'e7'], ['a2', 'a1'], ['e7', 'e8']]) g.move(sq(a), sq(b));
  assert.equal(g.status().reason, 'threefold repetition');
  assert.equal(new Game('4k3/8/8/8/8/8/8/4KB2 w - - 0 1').status().reason, 'insufficient material');
});

test('AI returns a legal move and finds mate in one', () => {
  const g = new Game('6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1');
  const m = bestMove(g, 2);
  assert.equal(m.from, sq('a1'));
  assert.equal(m.to, sq('a8'));
  assert.ok(bestMove(new Game(), 3));
});
