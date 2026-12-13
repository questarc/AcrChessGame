import { Game, name } from './engine.js';
import { bestMove } from './ai.js';

const GLYPH = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞', P: '♟' };
const VALUE = { P: 1, N: 3, B: 3, R: 5, Q: 9 };
const SAVE_KEY = 'arcchess.v1';

const $ = (id) => document.getElementById(id);
const boardEl = $('board');
const game = new Game();
const ui = {
  mode: 'cpu', side: 'w', level: 2, flipped: false,
  selected: -1, targets: [], last: null, thinking: false, drag: null,
};

const pieceHtml = (p) => `<span class="piece ${p[0]}">${GLYPH[p[1]]}\uFE0E</span>`;

function save() {
  localStorage.setItem(SAVE_KEY, JSON.stringify({
    moves: game.history.map((h) => [h.move.from, h.move.to, h.move.promotion || null]),
    mode: ui.mode, side: ui.side, level: ui.level, flipped: ui.flipped,
  }));
}

function restore() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!s) return;
    Object.assign(ui, { mode: s.mode, side: s.side, level: s.level, flipped: s.flipped });
    for (const [f, t, p] of s.moves) if (!game.move(f, t, p || 'Q')) break;
  } catch { /* ignore corrupt saves */ }
}

function humanTurn() {
  return ui.mode === 'two' || game.turn === ui.side;
}

function buildBoard() {
  boardEl.innerHTML = '';
  for (let v = 0; v < 64; v++) {
    const i = ui.flipped ? 63 - v : v;
    const r = Math.floor(v / 8);
    const c = v % 8;
    const el = document.createElement('div');
    el.className = `sq ${(r + c) % 2 ? 'dark' : 'light'}`;
    el.dataset.i = i;
    el.setAttribute('role', 'gridcell');
    if (c === 0) el.insertAdjacentHTML('beforeend', `<span class="coord rank">${name(i)[1]}</span>`);
    if (r === 7) el.insertAdjacentHTML('beforeend', `<span class="coord file">${name(i)[0]}</span>`);
    boardEl.appendChild(el);
  }
}

function render() {
  const status = game.status();
  const kingSq = status.check ? game.findKing(game.turn) : -1;
  for (const el of boardEl.children) {
    const i = Number(el.dataset.i);
    const p = game.board[i];
    const target = ui.targets.find((m) => m.to === i);
    el.classList.toggle('selected', i === ui.selected);
    el.classList.toggle('last', !!ui.last && (i === ui.last.from || i === ui.last.to));
    el.classList.toggle('check', i === kingSq);
    el.classList.toggle('target', !!target);
    el.classList.toggle('capture', !!target && !!target.capture);
    el.classList.toggle('dragging', ui.drag?.from === i && ui.drag.moved);
    el.setAttribute('aria-label', `${name(i)}${p ? ' ' + p : ''}`);
    el.querySelector('.piece')?.remove();
    if (p) el.insertAdjacentHTML('afterbegin', pieceHtml(p));
  }
  renderStatus(status);
  renderMoves();
  renderPlayers();
  $('undo').disabled = !game.history.length || ui.thinking;
}

function renderStatus(status) {
  const el = $('status');
  el.classList.toggle('over', status.state !== 'playing');
  const who = game.turn === 'w' ? 'White' : 'Black';
  if (status.state === 'checkmate') el.textContent = `Checkmate — ${status.winner === 'w' ? 'White' : 'Black'} wins`;
  else if (status.state === 'stalemate') el.textContent = 'Draw — stalemate';
  else if (status.state === 'draw') el.textContent = `Draw — ${status.reason}`;
  else if (ui.thinking) el.textContent = 'Computer is thinking…';
  else el.textContent = `${who} to move${status.check ? ' — check!' : ''}`;
}

function renderMoves() {
  const list = $('moves');
  list.innerHTML = '';
  game.history.forEach((h, n) => {
    if (n % 2 === 0) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="num">${n / 2 + 1}.</span><span class="m">${h.san}</span>`;
      list.appendChild(li);
    } else {
      list.lastElementChild.insertAdjacentHTML('beforeend', `<span class="m">${h.san}</span>`);
    }
  });
  list.lastElementChild?.querySelector('.m:last-child')?.classList.add('cur');
  list.scrollTop = list.scrollHeight;
}

function renderPlayers() {
  const bottom = ui.flipped ? 'b' : 'w';
  const top = bottom === 'w' ? 'b' : 'w';
  const label = (c) => (ui.mode === 'two' ? (c === 'w' ? 'White' : 'Black') : c === ui.side ? 'You' : 'Computer');
  const material = { w: 0, b: 0 };
  const lost = { w: [], b: [] };
  game.history.forEach((h) => {
    if (h.move.capture) {
      const col = h.move.capture[0];
      lost[col].push(h.move.capture[1]);
      material[col === 'w' ? 'b' : 'w'] += VALUE[h.move.capture[1]];
    }
    if (h.move.promotion) material[h.move.piece[0]] += VALUE[h.move.promotion] - 1;
  });
  for (const [el, c] of [[$('player-top'), top], [$('player-bottom'), bottom]]) {
    el.querySelector('.name').textContent = label(c);
    el.classList.toggle('active', game.turn === c && game.status().state === 'playing');
    const order = 'QRBNP';
    const icons = lost[opp(c)].sort((a, b) => order.indexOf(a) - order.indexOf(b)).map((t) => GLYPH[t] + '\uFE0E').join('');
    const diff = material[c] - material[opp(c)];
    el.querySelector('.captured').innerHTML = `${icons}${diff > 0 ? `<span class="adv">+${diff}</span>` : ''}`;
  }
}

const opp = (c) => (c === 'w' ? 'b' : 'w');

function select(i) {
  ui.selected = i;
  ui.targets = i >= 0 ? game.movesFrom(i) : [];
}

function afterMove(m) {
  ui.last = { from: m.from, to: m.to };
  select(-1);
  save();
  render();
  maybeComputer();
}

function tryMove(from, to) {
  const candidates = game.movesFrom(from).filter((m) => m.to === to);
  if (!candidates.length) return false;
  if (candidates[0].promotion) {
    askPromotion(game.turn, (promo) => {
      const m = game.move(from, to, promo);
      if (m) afterMove(m);
    });
    return true;
  }
  afterMove(game.move(from, to));
  return true;
}

function askPromotion(color, done) {
  const box = $('promo');
  box.innerHTML = '';
  for (const t of 'QRBN') {
    const b = document.createElement('button');
    b.setAttribute('aria-label', `Promote to ${t}`);
    b.innerHTML = pieceHtml(color + t);
    b.onclick = () => { box.hidden = true; done(t); };
    box.appendChild(b);
  }
  box.hidden = false;
  box.firstChild.focus();
}

function maybeComputer() {
  if (ui.mode !== 'cpu' || game.turn === ui.side || game.status().state !== 'playing') return;
  ui.thinking = true;
  render();
  setTimeout(() => {
    const m = bestMove(game, ui.level);
    ui.thinking = false;
    if (m && ui.mode === 'cpu') afterMove(game.move(m.from, m.to, m.promotion || 'Q'));
    else render();
  }, 250);
}

function canInteract() {
  return !ui.thinking && $('promo').hidden && game.status().state === 'playing' && humanTurn();
}

function squareAt(x, y) {
  const el = document.elementFromPoint(x, y)?.closest('.sq');
  return el ? Number(el.dataset.i) : -1;
}

boardEl.addEventListener('pointerdown', (e) => {
  if (!canInteract()) return;
  const i = squareAt(e.clientX, e.clientY);
  if (i < 0) return;
  const p = game.board[i];
  if (ui.selected >= 0 && ui.targets.some((m) => m.to === i)) {
    tryMove(ui.selected, i);
    return;
  }
  if (p && p[0] === game.turn) {
    select(i);
    ui.drag = { from: i, moved: false, x: e.clientX, y: e.clientY, ghost: null };
    boardEl.setPointerCapture(e.pointerId);
  } else {
    select(-1);
  }
  render();
});

boardEl.addEventListener('pointermove', (e) => {
  const d = ui.drag;
  if (!d) return;
  if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 6) {
    d.moved = true;
    d.ghost = document.createElement('div');
    d.ghost.className = 'ghost';
    d.ghost.innerHTML = pieceHtml(game.board[d.from]);
    document.body.appendChild(d.ghost);
    render();
  }
  if (d.ghost) {
    d.ghost.style.left = `${e.clientX}px`;
    d.ghost.style.top = `${e.clientY}px`;
  }
});

function endDrag(e, cancel) {
  const d = ui.drag;
  if (!d) return;
  ui.drag = null;
  d.ghost?.remove();
  if (d.moved && !cancel) {
    const to = squareAt(e.clientX, e.clientY);
    if (to !== d.from && tryMove(d.from, to)) return;
    select(-1);
  }
  render();
}
boardEl.addEventListener('pointerup', (e) => endDrag(e, false));
boardEl.addEventListener('pointercancel', (e) => endDrag(e, true));

function newGame() {
  game.load('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1');
  ui.last = null;
  ui.thinking = false;
  $('promo').hidden = true;
  select(-1);
  if (ui.mode === 'cpu') ui.flipped = ui.side === 'b';
  buildBoard();
  save();
  render();
  maybeComputer();
}

function undo() {
  if (ui.thinking || !game.history.length) return;
  game.undo();
  // Against the computer, also take back its reply so it is the human's turn again.
  if (ui.mode === 'cpu' && game.turn !== ui.side && game.history.length) game.undo();
  const h = game.history.at(-1);
  ui.last = h ? { from: h.move.from, to: h.move.to } : null;
  select(-1);
  save();
  render();
  maybeComputer();
}

$('new').onclick = newGame;
$('undo').onclick = undo;
$('flip').onclick = () => { ui.flipped = !ui.flipped; buildBoard(); save(); render(); };
$('mode').onchange = (e) => { ui.mode = e.target.value; $('side').disabled = ui.mode === 'two'; newGame(); };
$('side').onchange = (e) => { ui.side = e.target.value; newGame(); };
$('level').onchange = (e) => { ui.level = Number(e.target.value); save(); };

restore();
$('mode').value = ui.mode;
$('side').value = ui.side;
$('level').value = ui.level;
$('side').disabled = ui.mode === 'two';
const lastMove = game.history.at(-1);
if (lastMove) ui.last = { from: lastMove.move.from, to: lastMove.move.to };
buildBoard();
render();
maybeComputer();
