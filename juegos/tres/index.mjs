const winningLines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

const pieces = {
  host: {
    name: 'Robot',
    icon: `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M32 14v7m-20 9H8v15h4m40-15h4v15h-4"/>
      <circle cx="32" cy="10" r="4" fill="currentColor" stroke="none"/>
      <rect x="13" y="21" width="38" height="33" rx="9"/>
      <path d="M25 45h14"/>
      <circle cx="24" cy="34" r="3" fill="currentColor" stroke="none"/>
      <circle cx="40" cy="34" r="3" fill="currentColor" stroke="none"/>
    </svg>`,
  },
  guest: {
    name: 'Libro con pluma',
    icon: `<svg viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M32 55c-8-5-16-6-25-3V25c9-3 17-2 25 3m0 27c8-5 16-6 25-3V29m-25 2v24M14 33c4-1 8 0 11 1m-11 7c4-1 8 0 11 1m15 1c3-1 6-2 10-2"/>
      <path d="M38 35 51 19m-11 13c-3-6-1-12 4-17 4-4 10-6 16-6-1 7-3 13-8 17-4 4-8 6-12 6Z"/>
    </svg>`,
  },
};

const styles = new URL('./tres.css', import.meta.url).href;

export function startRound(round = 1) {
  return {
    round,
    board: Array(9).fill(null),
    moves: 0,
    turn: round % 2 === 1 ? 'host' : 'guest',
    winningLine: null,
  };
}

export function applyAction(state, actor, action) {
  if ((actor !== 'host' && actor !== 'guest') || action?.round !== state.round ||
      action.moves !== state.moves) return state;
  if (action.type === 'rematch' && state.turn === null) return startRound(state.round + 1);
  const { cell } = action;
  if (action.type !== 'move' || state.turn !== actor ||
      !Number.isInteger(cell) || state.board[cell] !== null) return state;

  const board = state.board.slice();
  board[cell] = actor;
  const moves = state.moves + 1;
  const winningLine = winningLines.find(line => line.every(index => board[index] === actor)) ?? null;
  const nextPlayer = actor === 'host' ? 'guest' : 'host';
  return { ...state, board, moves, winningLine, turn: winningLine || moves === 9 ? null : nextPlayer };
}

export function mount({ root, role, send }) {
  const game = root.ownerDocument.createElement('div');
  game.className = 'tres-game';
  game.innerHTML = `
    <link rel="stylesheet" href="${styles}">
    <p class="tres-player" data-piece="${role}">${pieces[role].icon}<span>Tu ficha · ${pieces[role].name}</span></p>
    <p class="tres-status" role="status"></p>
    <div class="tres-board" role="group" aria-label="Tablero de Tres en raya">
      ${'<button class="tres-cell" type="button"></button>'.repeat(9)}
    </div>
    <button class="tres-rematch" type="button" hidden>Revancha</button>
  `;

  let state = startRound();
  const status = game.querySelector('.tres-status');
  const cells = [...game.querySelectorAll('.tres-cell')];
  const rematch = game.querySelector('.tres-rematch');

  function render() {
    const { board, turn, winningLine } = state;
    if (winningLine) {
      status.textContent = board[winningLine[0]] === role ? '¡Ganaste!' : 'Ganó la otra persona.';
    } else if (turn === null) {
      status.textContent = 'Empate.';
    } else {
      status.textContent = turn === role ? 'Tu turno.' : 'Turno de la otra persona.';
    }

    cells.forEach((button, index) => {
      const piece = pieces[board[index]];
      const row = Math.floor(index / 3) + 1;
      const column = index % 3 + 1;
      button.setAttribute('aria-label', `Fila ${row}, columna ${column}: ${piece?.name ?? 'vacía'}`);
      button.setAttribute('aria-disabled', String(turn !== role || Boolean(piece)));
      button.classList.toggle('tres-win', Boolean(winningLine?.includes(index)));
      if (button.dataset.piece === (board[index] ?? '')) return;
      button.dataset.piece = board[index] ?? '';
      button.innerHTML = piece?.icon ?? '';
    });

    const focusWasOnRematch = root.ownerDocument.activeElement === rematch;
    rematch.hidden = turn !== null;
    if (rematch.hidden && focusWasOnRematch) cells[0].focus();
  }

  function accept(actor, action) {
    const next = applyAction(state, actor, action);
    if (next === state) return false;
    state = next;
    render();
    return true;
  }

  function commit(actor, action) {
    if (accept(actor, action)) send({ type: 'commit', actor, action });
  }

  function submit(type, cell) {
    const action = { type, cell, round: state.round, moves: state.moves };
    if (role === 'host') commit(role, action);
    else send({ type: 'request', action });
  }

  cells.forEach((button, index) => {
    button.addEventListener('click', () => {
      if (state.turn === role && state.board[index] === null) submit('move', index);
    });
  });
  rematch.addEventListener('click', () => {
    if (state.turn === null) submit('rematch');
  });

  render();
  root.append(game);
  return {
    receive(message) {
      if (role === 'host' && message?.type === 'request') commit('guest', message.action);
      if (role === 'guest' && message?.type === 'commit') accept(message.actor, message.action);
    },
    destroy() {
      game.remove();
    },
  };
}
