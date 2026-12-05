const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { runInNewContext } = require('node:vm');
const { readFileSync } = require('node:fs');

const script = readFileSync('platform/sala.mjs', 'utf8').replace(/^import .*;$/gm, '');
function browser(Peer, catalog, createGameRuntime) {
  const elements = new Map();
  const document = { createElement: () => ({}), getElementById(id) {
    if (!elements.has(id)) elements.set(id, Object.assign(new EventEmitter(), { append() {} }));
    const element = elements.get(id);
    element.addEventListener = element.on;
    return element;
  }};
  runInNewContext(script, {
    document, Peer, catalog, createGameRuntime, crypto, setTimeout, clearTimeout, navigator: {},
    addEventListener() {},
  });
  return document.getElementById;
}

test('dos jugadores abren y cierran un juego dentro de la misma sala', async () => {
  const { createGameRuntime } = await import('../platform/minijuegos.mjs');
  const events = [];
  const senders = new Map();
  const catalog = [{
    id: 'tres', title: 'Juego de prueba',
    async load() {
      return { mount({ role, send }) {
        senders.set(role, send);
        events.push(['mount', role]);
        return {
          receive: action => events.push([role, action]),
          destroy: () => events.push(['destroy', role]),
        };
      }};
    },
  }];
  const peers = [];
  class Peer extends EventEmitter {
    constructor(id) { super(); this.id = id; peers.push(this); }
    destroy() {}
    connect(id) {
      assert.equal(id, peers[0].id);
      const guest = new EventEmitter();
      const host = new EventEmitter();
      for (const [local, other] of [[guest, host], [host, guest]]) {
        local.send = data => other.emit('data', data);
        local.close = () => { local.emit('close'); other.emit('close'); };
      }
      peers[0].emit('connection', host);
      queueMicrotask(() => { host.emit('open'); guest.emit('open'); });
      return guest;
    }
  }
  const host = browser(Peer, catalog, createGameRuntime);
  const guest = browser(Peer, catalog, createGameRuntime);
  host('create').emit('click');
  peers[0].emit('open');
  guest('code').value = host('room-code').textContent.toLowerCase();
  guest('join-form').emit('submit', { preventDefault() {} });
  peers[1].emit('open');
  await new Promise(resolve => setImmediate(resolve));
  try {
    assert.equal(host('count').textContent, '2 de 2');
    assert.equal(guest('count').textContent, '2 de 2');
    host('games').emit('change', { target: { value: 'tres' } });
    assert.equal(host('play').hidden, false);
    assert.equal(guest('games').value, 'tres');
    assert.equal(host('games').value, 'tres');
    guest('play').emit('click');
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(host('active-game').hidden, false);
    assert.equal(guest('active-game').hidden, false);
    senders.get('guest')({ move: 2 });
    assert.deepEqual(events.at(-1), ['host', { move: 2 }]);
    host('back').emit('click');
    assert.equal(guest('menu').hidden, false);
    assert.equal(host('count').textContent, '2 de 2');
    assert.equal(events.filter(([event]) => event === 'destroy').length, 2);
    guest('leave').emit('click');
    assert.equal(host('count').textContent, '1 de 2');
    assert.match(host('status').textContent, /salió/);
  } finally {
    guest('leave').emit('click');
    host('leave').emit('click');
  }
});
