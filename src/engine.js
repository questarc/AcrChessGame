// Chess rules engine. Board index 0 = a8, 63 = h1. Pieces are 'wP', 'bK', etc.
const FILES = 'abcdefgh';
export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const sq = (name) => (8 - Number(name[1])) * 8 + FILES.indexOf(name[0]);
export const name = (i) => FILES[i % 8] + (8 - Math.floor(i / 8));
const row = (i) => Math.floor(i / 8);
const col = (i) => i % 8;
const opp = (c) => (c === 'w' ? 'b' : 'w');

const KNIGHT = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ORTHO = [[-1, 0], [1, 0], [0, -1], [0, 1]];

export class Game {
  constructor(fen = START_FEN) {
    this.load(fen);
  }

  load(fen) {
    const [placement, turn, castle, ep, half, full] = fen.trim().split(/\s+/);
    this.board = new Array(64).fill(null);
    let i = 0;
    for (const ch of placement) {
      if (ch === '/') continue;
      if (/\d/.test(ch)) i += Number(ch);
      else {
        this.board[i++] = (ch === ch.toUpperCase() ? 'w' : 'b') + ch.toUpperCase();
      }
    }
    this.turn = turn || 'w';
    this.castling = {
      wK: (castle || '').includes('K'),
      wQ: (castle || '').includes('Q'),
      bK: (castle || '').includes('k'),
      bQ: (castle || '').includes('q'),
    };
    this.ep = ep && ep !== '-' ? sq(ep) : -1;
    this.halfmove = Number(half) || 0;
    this.fullmove = Number(full) || 1;
    this.history = []; // {move, san, undo}
    this.positions = [this.positionKey()];
  }

  fen() {
    let out = '';
    for (let r = 0; r < 8; r++) {
      let empty = 0;
      for (let c = 0; c < 8; c++) {
        const p = this.board[r * 8 + c];
        if (!p) empty++;
        else {
          if (empty) out += empty;
          empty = 0;
          out += p[0] === 'w' ? p[1] : p[1].toLowerCase();
        }
      }
      if (empty) out += empty;
      if (r < 7) out += '/';
    }
    const c = this.castling;
    const cs = (c.wK ? 'K' : '') + (c.wQ ? 'Q' : '') + (c.bK ? 'k' : '') + (c.bQ ? 'q' : '') || '-';
    return `${out} ${this.turn} ${cs} ${this.ep >= 0 ? name(this.ep) : '-'} ${this.halfmove} ${this.fullmove}`;
  }

  positionKey() {
    return this.fen().split(' ').slice(0, 4).join(' ');
  }

  findKing(color) {
    return this.board.indexOf(color + 'K');
  }

  isAttacked(target, by) {
    const b = this.board;
    const tr = row(target);
    const tc = col(target);
    const at = (r, c) => (r >= 0 && r < 8 && c >= 0 && c < 8 ? b[r * 8 + c] : null);
    const pr = by === 'w' ? tr + 1 : tr - 1;
    if (at(pr, tc - 1) === by + 'P' || at(pr, tc + 1) === by + 'P') return true;
    for (const [dr, dc] of KNIGHT) if (at(tr + dr, tc + dc) === by + 'N') return true;
    for (const [dr, dc] of KING) if (at(tr + dr, tc + dc) === by + 'K') return true;
    const slide = (dirs, types) => {
      for (const [dr, dc] of dirs) {
        let r = tr + dr;
        let c = tc + dc;
        while (r >= 0 && r < 8 && c >= 0 && c < 8) {
          const p = b[r * 8 + c];
          if (p) {
            if (p[0] === by && types.includes(p[1])) return true;
            break;
          }
          r += dr;
          c += dc;
        }
      }
      return false;
    };
    return slide(DIAG, 'BQ') || slide(ORTHO, 'RQ');
  }

  inCheck(color = this.turn) {
    const k = this.findKing(color);
    return k >= 0 && this.isAttacked(k, opp(color));
  }

  pseudoMoves(color = this.turn) {
    const moves = [];
    const b = this.board;
    const push = (from, to, extra = {}) => moves.push({ from, to, piece: b[from], capture: b[to], ...extra });
    for (let from = 0; from < 64; from++) {
      const p = b[from];
      if (!p || p[0] !== color) continue;
      const r = row(from);
      const c = col(from);
      const type = p[1];
      if (type === 'P') {
        const dir = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const lastRow = color === 'w' ? 0 : 7;
        const add = (to, extra) => {
          if (row(to) === lastRow) for (const promo of 'QRBN') push(from, to, { ...extra, promotion: promo });
          else push(from, to, extra);
        };
        const one = from + dir * 8;
        if (!b[one]) {
          add(one);
          const two = from + dir * 16;
          if (r === startRow && !b[two]) push(from, two, { double: true });
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (nc < 0 || nc > 7) continue;
          const to = one + dc;
          if (b[to] && b[to][0] !== color) add(to);
          else if (to === this.ep) push(from, to, { enPassant: true, capture: opp(color) + 'P' });
        }
      } else if (type === 'N' || type === 'K') {
        for (const [dr, dc] of type === 'N' ? KNIGHT : KING) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr < 0 || nr > 7 || nc < 0 || nc > 7) continue;
          const to = nr * 8 + nc;
          if (!b[to] || b[to][0] !== color) push(from, to);
        }
        if (type === 'K') this.castleMoves(color, from, push);
      } else {
        const dirs = type === 'B' ? DIAG : type === 'R' ? ORTHO : [...DIAG, ...ORTHO];
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
            const to = nr * 8 + nc;
            if (b[to]) {
              if (b[to][0] !== color) push(from, to);
              break;
            }
            push(from, to);
            nr += dr;
            nc += dc;
          }
        }
      }
    }
    return moves;
  }

  castleMoves(color, from, push) {
    const home = color === 'w' ? 60 : 4;
    if (from !== home || this.inCheck(color)) return;
    const b = this.board;
    const e = opp(color);
    if (this.castling[color + 'K'] && b[home + 3] === color + 'R' && !b[home + 1] && !b[home + 2] &&
        !this.isAttacked(home + 1, e) && !this.isAttacked(home + 2, e)) {
      push(from, home + 2, { castle: 'K' });
    }
    if (this.castling[color + 'Q'] && b[home - 4] === color + 'R' && !b[home - 1] && !b[home - 2] && !b[home - 3] &&
        !this.isAttacked(home - 1, e) && !this.isAttacked(home - 2, e)) {
      push(from, home - 2, { castle: 'Q' });
    }
  }

  legalMoves(color = this.turn) {
    const out = [];
    for (const m of this.pseudoMoves(color)) {
      const u = this.apply(m);
      if (!this.inCheck(color)) out.push(m);
      this.revert(m, u);
    }
    return out;
  }

  movesFrom(from) {
    return this.legalMoves().filter((m) => m.from === from);
  }

  // Mutates board and state, returns undo info.
  apply(m) {
    const b = this.board;
    const undo = {
      castling: { ...this.castling }, ep: this.ep, halfmove: this.halfmove,
      fullmove: this.fullmove, turn: this.turn,
    };
    const color = m.piece[0];
    b[m.to] = m.promotion ? color + m.promotion : m.piece;
    b[m.from] = null;
    if (m.enPassant) b[m.to + (color === 'w' ? 8 : -8)] = null;
    if (m.castle) {
      const home = color === 'w' ? 60 : 4;
      if (m.castle === 'K') { b[home + 1] = b[home + 3]; b[home + 3] = null; }
      else { b[home - 1] = b[home - 4]; b[home - 4] = null; }
    }
    const c = this.castling;
    if (m.piece[1] === 'K') { c[color + 'K'] = false; c[color + 'Q'] = false; }
    for (const [s, key] of [[56, 'wQ'], [63, 'wK'], [0, 'bQ'], [7, 'bK']]) {
      if (m.from === s || m.to === s) c[key] = false;
    }
    this.ep = m.double ? (m.from + m.to) / 2 : -1;
    this.halfmove = m.piece[1] === 'P' || m.capture ? 0 : this.halfmove + 1;
    if (color === 'b') this.fullmove++;
    this.turn = opp(color);
    return undo;
  }

  revert(m, u) {
    const b = this.board;
    const color = m.piece[0];
    b[m.from] = m.piece;
    b[m.to] = null;
    if (m.enPassant) b[m.to + (color === 'w' ? 8 : -8)] = opp(color) + 'P';
    else if (m.capture) b[m.to] = m.capture;
    if (m.castle) {
      const home = color === 'w' ? 60 : 4;
      if (m.castle === 'K') { b[home + 3] = b[home + 1]; b[home + 1] = null; }
      else { b[home - 4] = b[home - 1]; b[home - 1] = null; }
    }
    Object.assign(this, { castling: u.castling, ep: u.ep, halfmove: u.halfmove, fullmove: u.fullmove, turn: u.turn });
  }

  // Find the legal move matching from/to (+promotion) and play it.
  move(from, to, promotion = 'Q') {
    const m = this.legalMoves().find((x) => x.from === from && x.to === to && (!x.promotion || x.promotion === promotion));
    if (!m) return null;
    const san = this.san(m);
    const undo = this.apply(m);
    this.positions.push(this.positionKey());
    const status = this.status();
    let text = san;
    if (status.state === 'checkmate') text += '#';
    else if (status.check) text += '+';
    this.history.push({ move: m, san: text, undo });
    return { ...m, san: text };
  }

  undo() {
    const h = this.history.pop();
    if (!h) return null;
    this.positions.pop();
    this.revert(h.move, h.undo);
    return h.move;
  }

  san(m) {
    if (m.castle) return m.castle === 'K' ? 'O-O' : 'O-O-O';
    const type = m.piece[1];
    let s = '';
    if (type !== 'P') {
      s += type;
      const others = this.legalMoves().filter((x) => x.piece === m.piece && x.to === m.to && x.from !== m.from);
      if (others.length) {
        if (others.every((x) => col(x.from) !== col(m.from))) s += FILES[col(m.from)];
        else if (others.every((x) => row(x.from) !== row(m.from))) s += 8 - row(m.from);
        else s += name(m.from);
      }
    } else if (m.capture) s += FILES[col(m.from)];
    if (m.capture) s += 'x';
    s += name(m.to);
    if (m.promotion) s += '=' + m.promotion;
    return s;
  }

  insufficientMaterial() {
    const pieces = this.board.filter(Boolean).filter((p) => p[1] !== 'K');
    if (pieces.length === 0) return true;
    if (pieces.some((p) => 'PRQ'.includes(p[1]))) return false;
    if (pieces.length === 1) return true;
    if (pieces.every((p) => p[1] === 'B')) {
      const shades = new Set();
      this.board.forEach((p, i) => { if (p && p[1] === 'B') shades.add((row(i) + col(i)) % 2); });
      return shades.size === 1;
    }
    return false;
  }

  status() {
    const check = this.inCheck();
    const moves = this.legalMoves();
    if (!moves.length) return check ? { state: 'checkmate', check, winner: opp(this.turn) } : { state: 'stalemate', check };
    if (this.insufficientMaterial()) return { state: 'draw', reason: 'insufficient material', check };
    if (this.halfmove >= 100) return { state: 'draw', reason: 'fifty-move rule', check };
    const key = this.positions[this.positions.length - 1];
    if (this.positions.filter((k) => k === key).length >= 3) return { state: 'draw', reason: 'threefold repetition', check };
    return { state: 'playing', check };
  }
}

export function perft(game, depth) {
  if (depth === 0) return 1;
  let n = 0;
  for (const m of game.legalMoves()) {
    const u = game.apply(m);
    n += perft(game, depth - 1);
    game.revert(m, u);
  }
  return n;
}
