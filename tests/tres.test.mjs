import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalog } from '../platform/catalogo.mjs';

const loadGame = () => catalog.find(game => game.id === 'tres').load();
const play = (apply, state, actor, cell) => apply(state, actor, {
  type: 'move', round: state.round, moves: state.moves, cell,
});

test('Tres en raya abre desde el catálogo y detecta una victoria diagonal', async () => {
  const { mount, startRound, applyAction } = await loadGame();
  assert.equal(typeof mount, 'function');
  let state = startRound();
  for (const [actor, cell] of [['host', 0], ['guest', 1], ['host', 4], ['guest', 2], ['host', 8]]) {
    state = play(applyAction, state, actor, cell);
  }
  assert.deepEqual(state.winningLine, [0, 4, 8]);
  assert.equal(state.turn, null);
  assert.equal(play(applyAction, state, 'guest', 3), state);
});

test('rechaza las jugadas fuera de turno, repetidas o con casilla inválida', async () => {
  const { startRound, applyAction } = await loadGame();
  const initial = startRound();
  assert.equal(play(applyAction, initial, 'guest', 0), initial);
  assert.equal(play(applyAction, initial, 'host', -1), initial);
  assert.equal(play(applyAction, initial, 'host', '0'), initial);
  const state = play(applyAction, initial, 'host', 0);
  assert.equal(play(applyAction, state, 'guest', 0), state);
  assert.equal(applyAction(state, 'guest', { type: 'move', round: 1, moves: 0, cell: 1 }), state);
});

test('tras un empate, la revancha limpia el tablero y alterna quién empieza una sola vez', async () => {
  const { startRound, applyAction } = await loadGame();
  const firstRound = { type: 'rematch', round: 1, moves: 9 };
  let state = startRound();
  assert.equal(applyAction(state, 'guest', { ...firstRound, moves: 0 }), state);
  for (const cell of [0, 1, 2, 4, 3, 5, 7, 6, 8]) {
    state = play(applyAction, state, state.turn, cell);
  }
  assert.equal(state.turn, null);
  assert.equal(state.winningLine, null);
  state = applyAction(state, 'guest', firstRound);
  assert.equal(state.turn, 'guest');
  assert.deepEqual(state.board, Array(9).fill(null));
  assert.equal(applyAction(state, 'host', firstRound), state);
  for (const cell of [0, 3, 1, 4, 2]) state = play(applyAction, state, state.turn, cell);
  assert.deepEqual(state.winningLine, [0, 1, 2]);
  state = applyAction(state, 'host', { type: 'rematch', round: 2, moves: 5 });
  assert.equal(state.turn, 'host');
});
