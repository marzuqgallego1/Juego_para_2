import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { catalog } from '../platform/catalogo.mjs';

const html = readFileSync(new URL('../juegos/aterrizaje-interplanetario/index.html', import.meta.url), 'utf8');
const game = html.match(/<script>([\s\S]*?)<\/script>/)[1];
const origin = 'http://juego.test';
const channel = 'aterrizaje-interplanetario';
const draw = new Proxy({}, {
  get: (_, name) => name.includes('Gradient') ? () => ({ addColorStop() {} }) : () => {},
});

function pilotPage(role, { coarse = false, fine = !coarse, touchPoints = 0, width = 900 } = {}) {
  const messages = [];
  const elements = new Map();
  const events = {};
  let now = 100;
  const parent = { postMessage: message => messages.push(structuredClone(message)) };
  const window = { parent, location: { search: '?room=' + role, origin },
    innerWidth: width, innerHeight: 640,
    navigator: { maxTouchPoints: touchPoints },
    matchMedia: query => ({ matches: query.includes('coarse') ? coarse : fine }),
    addEventListener: (name, listener) => { events[name] = listener; } };
  const document = {
    documentElement: { dataset: {} },
    addEventListener() {},
    getElementById(id) {
      if (!elements.has(id)) {
        const classes = new Set();
        const handlers = {};
        elements.set(id, {
          width: 900, height: 640, style: {}, value: 'coop',
          getContext: () => draw,
          setAttribute(name, value) { this[name] = value; },
          classList: {
            add: value => classes.add(value),
            remove: value => classes.delete(value),
            contains: value => classes.has(value),
            toggle: (value, force) => force ? classes.add(value) : classes.delete(value),
          },
          addEventListener: (type, handler) => { handlers[type] = handler; },
          click: () => handlers.click?.(),
          pointer: type => handlers[type]({
            preventDefault() {}, pointerId: 1, currentTarget: elements.get(id),
          }),
        });
      }
      return elements.get(id);
    }
  };
  const context = vm.createContext({ window, document, URLSearchParams,
    performance: { now: () => now }, requestAnimationFrame() {}, setTimeout() {}, clearTimeout() {},
    console: { error: error => { throw error; } },
  });
  vm.runInContext(game, context);
  return {
    document,
    run: code => vm.runInContext(code, context),
    frame(ms = 16) {
      now += ms;
      vm.runInContext(`gameLoop(${now})`, context);
    },
    key(type, code) { events[type]({ code, preventDefault() {} }); },
    takeActions() { return messages.splice(0).flatMap(message => message.action ? [message.action] : []); },
    receive(action) { events.message?.({ source: parent, origin, data: { channel, action } }); },
  };
}

function relay(from, to) {
  for (const action of from.takeActions()) to.receive(action);
}

test('la sala ofrece Aterrizaje interplanetario y reserva Órbita al rescate', () => {
  const aterrizaje = catalog.find(game => game.id === 'aterrizaje-interplanetario');
  assert.equal(aterrizaje?.title, 'Aterrizaje interplanetario');
  assert.equal(typeof aterrizaje.load, 'function');
  assert.deepEqual(catalog.find(game => game.id === 'orbita-al-rescate'), {
    id: 'orbita-al-rescate', title: 'Órbita al rescate',
  });
});

test('la interfaz de vuelo carga sus estilos desde el propio juego', () => {
  const stylesheet = html.match(/href="(\.\/flight-utilities\.css)(?:\?[^"]*)?"/)?.[1];
  assert.ok(stylesheet, 'el juego carga una hoja de estilos del mismo sitio');
  assert.doesNotMatch(html, /<script[^>]+cdn\.tailwindcss\.com/);
  const css = readFileSync(new URL('../juegos/aterrizaje-interplanetario/' + stylesheet, import.meta.url), 'utf8');
  assert.match(css, /\.fixed\s*\{\s*position:\s*fixed/);
  assert.match(css, /\.hidden\s*\{\s*display:\s*none/);
});

test('el anfitrión de PC usa el teclado y el invitado móvil usa los botones', () => {
  const host = pilotPage('host', { width: 600 });
  const guest = pilotPage('guest', { fine: true, touchPoints: 5, width: 390 });
  assert.equal(host.document.documentElement.dataset.flightControls, 'keyboard');
  assert.equal(guest.document.documentElement.dataset.flightControls, 'touch');
  const start = host.document.getElementById('btn-start-expedition');
  assert.equal(start.disabled, true);
  relay(guest, host);
  assert.equal(start.disabled, false);
  start.click();
  host.frame();
  relay(host, guest);
  assert.equal(guest.run('gameState'), 'PLAYING');
  assert.ok(Math.abs(guest.run('world.asteroids[0].x') - host.run('world.asteroids[0].x')) <= 0.05);
  guest.document.getElementById('touch-thrust').pointer('pointerdown');
  guest.frame();
  relay(guest, host);
  host.frame(52);
  relay(host, guest);
  assert.equal(host.run('ship.landedBody.id'), 'selene');
  assert.equal(host.run('wingmate.landedBody'), null);
  assert.equal(guest.run('wingmate.landedBody'), null);

  host.key('keydown', 'ArrowUp');
  host.frame();
  assert.equal(host.run('ship.landedBody'), null);
  guest.document.getElementById('touch-thrust').pointer('pointercancel');
  guest.frame();
  relay(guest, host);
  host.frame();
  assert.equal(host.run('wingmate.thrusting'), false);
});

test('el anfitrión móvil usa los botones y el invitado de PC usa el teclado', () => {
  const host = pilotPage('host', { coarse: true, touchPoints: 5, width: 1000 });
  const guest = pilotPage('guest');
  relay(guest, host);
  host.document.getElementById('btn-start-expedition').click();
  host.frame();
  relay(host, guest);
  assert.equal(host.document.documentElement.dataset.flightControls, 'touch');
  assert.equal(guest.document.documentElement.dataset.flightControls, 'keyboard');

  host.document.getElementById('touch-thrust').pointer('pointerdown');
  host.frame();
  assert.equal(host.run('ship.landedBody'), null);
  assert.equal(host.run('wingmate.landedBody.id'), 'selene');

  guest.key('keydown', 'KeyW');
  relay(guest, host);
  host.frame();
  assert.equal(host.run('wingmate.landedBody'), null);

  guest.document.getElementById('btn-control-layout').click();
  assert.equal(guest.document.documentElement.dataset.flightControls, 'touch');
  assert.equal(guest.run('localControls()'), 0);
  relay(guest, host);
  host.frame();
  assert.equal(host.run('wingmate.thrusting'), false);

  guest.document.getElementById('btn-control-layout').click();
  host.frame(60);
  relay(host, guest);
  assert.equal(guest.document.documentElement.dataset.flightControls, 'keyboard');
  assert.equal(host.document.documentElement.dataset.flightControls, 'touch');
});

test('el invitado recibe la pausa y el reinicio conjunto', () => {
  const host = pilotPage('host');
  const guest = pilotPage('guest');
  relay(guest, host);
  host.document.getElementById('btn-jump-colossus').click();
  host.frame();
  relay(host, guest);
  assert.equal(guest.run('currentRouteIdx'), 9);
  guest.document.getElementById('btn-hud-pause').click();
  relay(guest, host);
  host.frame(52);
  relay(host, guest);
  assert.equal(guest.run('gameState'), 'PAUSED');
  assert.equal(guest.document.getElementById('touch-controls').classList.contains('hidden'), true);

  guest.document.getElementById('btn-resume').click();
  relay(guest, host);
  host.frame(52);
  relay(host, guest);
  assert.equal(guest.run('gameState'), 'PLAYING');
  assert.equal(guest.document.getElementById('touch-controls').classList.contains('hidden'), false);
  assert.equal(guest.document.getElementById('hud').classList.contains('hidden'), false);
  assert.match(guest.document.getElementById('hud-j2-condition').textContent, /100%/);

  host.run("respawnAtLastCheckpoint()");
  host.frame(52);
  relay(host, guest);
  assert.equal(guest.run('gameState'), 'PLAYING');
  assert.equal(guest.run('ship.landedPadId'), 'mothership');
  assert.equal(guest.run('wingmate.landedPadId'), 'mothership');

  host.document.getElementById('btn-jump-alien').click();
  host.frame(52);
  relay(host, guest);
  assert.equal(guest.run('ship.landedBody === world.colossus'), true);
  assert.equal(guest.run('wingmate.landedBody === world.colossus'), true);
});

test('la sala entrega acciones al marco correcto y lo retira al volver al menú', async t => {
  const { mount } = await catalog.find(game => game.id === 'aterrizaje-interplanetario').load();
  const sent = [];
  const received = [];
  const listener = new Map();
  const classes = new Set();
  const child = { postMessage: message => received.push(message.action) };
  const frame = {
    contentWindow: child,
    focus() {},
    remove() { this.removed = true; },
  };
  const panelClasses = new Set();
  const root = {
    closest: selector => {
      assert.equal(selector, '#active-game');
      return { classList: { add: value => panelClasses.add(value), remove: value => panelClasses.delete(value) } };
    },
    append: item => assert.equal(item, frame),
    classList: { add: value => classes.add(value), remove: value => classes.delete(value) },
  };
  const oldWindow = globalThis.window;
  const oldDocument = globalThis.document;
  t.after(() => {
    if (oldWindow === undefined) delete globalThis.window;
    else globalThis.window = oldWindow;
    if (oldDocument === undefined) delete globalThis.document;
    else globalThis.document = oldDocument;
  });
  globalThis.window = {
    addEventListener: (type, handler) => listener.set(type, handler),
    removeEventListener: type => listener.delete(type),
  };
  globalThis.document = { createElement: () => frame };
  const game = mount({ root, role: 'guest', send: action => sent.push(action) });
  assert.equal(panelClasses.has('aterrizaje-active'), true);
  const frameUrl = new URL(frame.src);
  assert.equal(frameUrl.pathname, new URL('../juegos/aterrizaje-interplanetario/index.html', import.meta.url).pathname);
  const frameOrigin = frameUrl.origin;
  const receive = (data, messageOrigin = frameOrigin) =>
    listener.get('message')({ source: child, origin: messageOrigin, data: { channel, ...data } });

  game.receive({ type: 'state', phase: 'PLAYING' });
  game.receive({ type: 'input', controls: 4 });
  assert.deepEqual(received, []);
  receive({ loaded: true }, 'https://otro.example');
  assert.deepEqual(received, []);
  receive({ loaded: true, action: { type: 'ready' } });
  assert.deepEqual(received, [{ type: 'state', phase: 'PLAYING' }]);
  assert.deepEqual(sent, [{ type: 'ready' }]);
  assert.equal(new URL(frame.src).searchParams.get('room'), 'guest');
  game.destroy();
  assert.equal(frame.removed, true);
  assert.equal(listener.size, 0);
  assert.equal(classes.size, 0);
  assert.equal(panelClasses.size, 0);
});
