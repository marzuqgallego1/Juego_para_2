import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGameRuntime } from '../platform/minijuegos.mjs';

test('entrega acciones durante la carga y limpia el juego al volver al menú', async () => {
  const events = [];
  let loaded;
  let sendAction;
  const load = () => new Promise(resolve => { loaded = resolve; });
  const runtime = createGameRuntime({
    root: {}, catalog: [{ id: 'demo', load }],
    send: (round, action) => events.push(['send', round, action]),
    onError: error => { throw error; },
  });
  const opening = runtime.open('demo', 7, 'guest');
  runtime.receive(7, { move: 1 });
  runtime.receive(6, { move: 9 });
  loaded({ mount({ role, send }) {
    sendAction = send;
    events.push(['mount', role]);
    return {
      receive: action => events.push(['receive', action]),
      destroy: () => events.push(['destroy']),
    };
  }});
  await opening;
  sendAction({ move: 2 });
  runtime.close();
  sendAction({ move: 3 });
  runtime.receive(7, { move: 4 });
  assert.deepEqual(events, [
    ['mount', 'guest'], ['receive', { move: 1 }],
    ['send', 7, { move: 2 }], ['destroy'],
  ]);
});

test('volver al menú mientras carga impide montar el juego anterior', async () => {
  let loaded;
  const runtime = createGameRuntime({
    root: {}, catalog: [{ id: 'demo', load: () => new Promise(resolve => { loaded = resolve; }) }],
    send() {}, onError: error => { throw error; },
  });
  const opening = runtime.open('demo', 1, 'host');
  runtime.close();
  loaded({ mount() { assert.fail('El juego ya se cerró'); } });
  await opening;
});
