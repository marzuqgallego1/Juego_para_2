import assert from 'node:assert/strict';
import { test } from 'node:test';
import { catalog } from '../platform/catalogo.mjs';
import { advance, apply, createKitchen, levelRules, orderStage } from '../juegos/cocina/reglas.mjs';

const moves = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

function use(state, role, id, now = state.now) {
  const target = state.stations.find(station => station.id === id);
  const { x, y } = state.players[role];
  const paths = [{ x, y, steps: [] }];
  const visited = new Set();
  for (const point of paths) {
    if (Math.abs(point.x - target.x) + Math.abs(point.y - target.y) === 1) {
      for (const dir of point.steps) apply(state, role, { type: 'move', dir }, now);
      return apply(state, role, { type: 'use', id }, now);
    }
    for (const [dir, [dx, dy]] of Object.entries(moves)) {
      const x = point.x + dx;
      const y = point.y + dy;
      const key = x + ',' + y;
      if (x < 0 || x >= 9 || y < 0 || y >= 6 || visited.has(key)) continue;
      if (state.stations.some(station => station.x === x && station.y === y)) continue;
      visited.add(key);
      paths.push({ x, y, steps: [...point.steps, dir] });
    }
  }
  assert.fail('La estación debe poder alcanzarse');
}

function prep(state, role, ingredient, slot) {
  const steps = { carrot: ['cut'], pepper: ['cut'], mushroom: ['cut', 'cook'], rice: ['cook'] };
  assert.equal(use(state, role, ingredient), true);
  for (const station of steps[ingredient]) {
    assert.equal(use(state, role, station), true);
    if (station === 'cut') advance(state, state.now + 1250);
    else {
      assert.equal(use(state, role, station), false);
      advance(state, state.now + 3600);
      assert.equal(use(state, role, station), true);
    }
  }
  assert.equal(use(state, role, slot), true);
}

function salad(state) {
  prep(state, 'host', 'carrot', 'plate-1');
  prep(state, 'guest', 'pepper', 'plate-1');
  assert.equal(use(state, 'guest', 'plate-1'), true);
}

test('la sala puede cargar Cocina a contrarreloj desde el catálogo', async () => {
  const entry = catalog.find(game => game.id === 'cocina');
  assert.equal(typeof (await entry.load()).mount, 'function');
});

test('a tiempo, bien, retrasado y no entregado cambian en el límite exacto', () => {
  const order = createKitchen(1, 500).orders[0];
  assert.equal(orderStage(order, 24_499), 'early');
  assert.equal(orderStage(order, 24_500), 'normal');
  assert.equal(orderStage(order, 44_500), 'late');
  assert.equal(orderStage(order, 62_500), 'missed');
});

test('dos personas pueden colaborar y conservar varios platos en armado', () => {
  const state = createKitchen(1, 0);
  prep(state, 'guest', 'mushroom', 'plate-2');
  salad(state);
  assert.equal(use(state, 'guest', 'serve'), true);
  assert.equal(state.score, 90);
  assert.deepEqual(state.plates[1], ['mushroom']);
  assert.equal(use(state, 'host', 'plate-2'), true);
  assert.equal(use(state, 'host', 'trash'), true);
  assert.equal(state.players.host.holding, null);
  assert.equal(state.plates[1].length, 0);
});

test('los platos coinciden con el pedido pendiente más antiguo y puntúan por tramo', () => {
  for (const [at, points] of [[15_000, 90], [30_000, 60], [50_000, 30]]) {
    const state = createKitchen(1, 0);
    salad(state);
    assert.equal(use(state, 'guest', 'serve', at), true);
    assert.equal(state.score, points);
    assert(!state.orders.some(order => order.id === 1));
  }
  const state = createKitchen(1, 0);
  advance(state, 75_000);
  assert.equal(state.score, -60);
  assert(!state.orders.some(order => order.id === 1));
  assert(state.orders.some(order => order.recipe === 'salad'));
});

test('el cierre aplica los pedidos pendientes una vez y bloquea el trabajo', () => {
  const state = createKitchen(1, 0);
  advance(state, 150_000);
  assert.equal(state.phase, 'lost');
  assert.equal(state.orders.length, 0);
  assert(state.score < 0);
  const score = state.score;
  advance(state, 200_000);
  assert.equal(state.score, score);
  assert.equal(apply(state, 'guest', { type: 'move', dir: 'right' }, 200_000), false);
});

test('una victoria se decide al cierre y la progresión aumenta la meta y respeta el mínimo', () => {
  const state = createKitchen(1, 0);
  state.score = 10_000;
  advance(state, 150_000);
  assert.equal(state.phase, 'won');
  assert(levelRules(2).goal > levelRules(1).goal);
  assert.deepEqual(levelRules(2).windows, [23, 43, 61]);
  assert.deepEqual(levelRules(5).windows, [20, 40, 58]);
  assert.deepEqual(levelRules(6).windows, levelRules(5).windows);
  const next = createKitchen(2, 150_000);
  assert.notDeepEqual(next.stations, state.stations);
  assert.equal(next.score, 0);
});

test('la cocina rechaza acciones lejanas, mal formadas y platos sin pedido', () => {
  const state = createKitchen(1, 0);
  assert.equal(apply(state, 'guest', { type: 'move', dir: '__proto__' }, 0), false);
  assert.equal(apply(state, 'host', { type: 'use', id: 'carrot' }, 0), false);
  prep(state, 'host', 'carrot', 'plate-3');
  assert.equal(use(state, 'host', 'plate-3'), true);
  assert.equal(use(state, 'host', 'serve'), false);
  assert.deepEqual(state.players.host.holding, { plate: ['carrot'] });
});

test('los obstáculos bloquean el paso y se pueden rodear en el primer nivel', () => {
  const state = createKitchen(1, 0);
  apply(state, 'host', { type: 'move', dir: 'right' }, 0);
  assert.equal(state.players.host.x, 1);
  for (const dir of ['down', 'right', 'right', 'up']) apply(state, 'host', { type: 'move', dir }, 0);
  assert.equal(state.players.host.x, 3);
  assert.equal(state.players.host.y, 3);
});

test('una cocina dividida exige pasar ingredientes y el plato terminado entre cocineros', () => {
  const state = createKitchen(3, 0);

  assert.equal(use(state, 'host', 'carrot'), true);
  assert.equal(use(state, 'host', 'cut'), true);
  advance(state, 1250);

  assert.equal(use(state, 'guest', 'pepper'), true);
  assert.equal(use(state, 'host', 'pass-1'), true);
  assert.equal(use(state, 'guest', 'pass-1'), false);
  assert.deepEqual(state.players.guest.holding, { ingredient: 'pepper', step: 0 });
  assert.equal(use(state, 'guest', 'pass-2'), true);
  assert.equal(use(state, 'host', 'pass-2'), true);
  assert.equal(use(state, 'guest', 'pass-1'), true);
  assert.deepEqual(state.players.guest.holding, { ingredient: 'carrot', step: 1 });
  assert.equal(use(state, 'guest', 'plate-1'), true);

  assert.equal(use(state, 'host', 'cut'), true);
  advance(state, 2500);
  assert.equal(use(state, 'host', 'pass-1'), true);
  assert.equal(use(state, 'guest', 'pass-1'), true);
  assert.equal(use(state, 'guest', 'plate-1'), true);
  assert.equal(use(state, 'guest', 'plate-1'), true);
  assert.equal(use(state, 'guest', 'pass-2'), true);
  assert.equal(use(state, 'host', 'pass-2'), true);
  assert.equal(use(state, 'host', 'serve'), true);
  assert.equal(state.score, 90);
  assert.deepEqual(state.handoffs, [null, null]);
});

test('las dos cocinas divididas bloquean toda la columna e invierten el lado de armado', () => {
  for (const level of [3, 5]) {
    const state = createKitchen(level, 0);
    assert.deepEqual(state.stations.filter(station => station.x === 4).map(station => station.y).sort(), [0, 1, 2, 3, 4, 5]);
    assert.equal(state.stations.find(station => station.id === 'plate-1').x > 4, level === 3);
    assert.equal(state.stations.filter(station => station.type === 'handoff').length, 2);
  }
});

test('los obstáculos del último nivel dejan paso entre los mostradores del sur', () => {
  const state = createKitchen(6, 0);
  for (const dir of ['down', 'right', 'right', 'right', 'down']) {
    apply(state, 'host', { type: 'move', dir }, 0);
  }
  assert.equal(state.players.host.x, 4);
  assert.equal(state.players.host.y, 5);
});

test('una caja admite un solo ingrediente y la pareja puede recogerlo', () => {
  const state = createKitchen(1, 0);
  assert.equal(use(state, 'host', 'carrot'), true);
  assert.equal(use(state, 'host', 'block-1'), true);
  assert.equal(state.players.host.holding, null);
  assert.equal(use(state, 'guest', 'pepper'), true);
  assert.equal(use(state, 'guest', 'block-1'), false);
  assert.equal(use(state, 'guest', 'block-2'), true);
  assert.equal(use(state, 'guest', 'block-1'), true);
  assert.deepEqual(state.players.guest.holding, { ingredient: 'carrot', step: 0 });
  assert.equal(use(state, 'host', 'block-1'), false);
  const plated = createKitchen(1, 0);
  salad(plated);
  assert.equal(use(plated, 'guest', 'block-1'), false);
  assert.deepEqual(plated.players.guest.holding, { plate: ['carrot', 'pepper'] });
});

test('picar exige mantener la acción y soltar o moverse interrumpe el corte', () => {
  const state = createKitchen(1, 0);
  assert.equal(use(state, 'host', 'carrot'), true);
  assert.equal(use(state, 'host', 'cut'), true);
  assert.equal(apply(state, 'host', { type: 'release' }, 1249), true);
  advance(state, 1500);
  assert.equal(state.players.host.holding.step, 0);
  assert.equal(use(state, 'host', 'cut'), true);
  apply(state, 'host', { type: 'move', dir: 'left' }, 1550);
  advance(state, 3000);
  assert.equal(state.players.host.holding.step, 0);
  assert.equal(use(state, 'host', 'cut'), true);
  advance(state, 4249);
  assert.equal(state.players.host.holding.step, 0);
  advance(state, 4250);
  assert.equal(state.players.host.holding.step, 1);
});

test('cada cocina tiene dos puestos independientes de corte y dos de cocción', () => {
  for (let level = 1; level <= 6; level++) {
    const { stations, players } = createKitchen(level, 0);
    assert.equal(stations.filter(station => station.type === 'cut').length, 2);
    assert.equal(stations.filter(station => station.type === 'cook').length, 2);
    assert.equal(new Set(stations.map(({ x, y }) => `${x},${y}`)).size, stations.length);
    for (const { x, y } of Object.values(players)) {
      assert(!stations.some(station => station.x === x && station.y === y), `Salida tapada en el nivel ${level}`);
    }
  }
  const state = createKitchen(1, 0);
  assert.equal(use(state, 'host', 'carrot'), true);
  assert.equal(use(state, 'guest', 'pepper'), true);
  assert.equal(use(state, 'host', 'cut'), true);
  assert.equal(use(state, 'guest', 'cut-2'), true);
  advance(state, 1250);
  assert.equal(state.players.host.holding.step, 1);
  assert.equal(state.players.guest.holding.step, 1);
});

test('la cocción se completa a los 3,6 segundos y sigue mientras los cocineros se mueven', () => {
  const state = createKitchen(1, 0);
  assert.equal(use(state, 'host', 'rice'), true);
  assert.equal(use(state, 'host', 'cook-2'), true);
  assert.equal(use(state, 'host', 'cook-2', 3599), false);
  assert.equal(use(state, 'guest', 'cook-2', 3600), true);
  assert.deepEqual(state.players.guest.holding, { ingredient: 'rice', step: 1 });
});

test('una confirmación tardía libera solo el estado más reciente', async () => {
  const { createSnapshotSender } = await catalog.find(game => game.id === 'cocina').load();
  let revision = 0;
  const sent = [];
  const snapshots = createSnapshotSender(sequence => sent.push({ sequence, revision }));

  snapshots.publish();
  for (revision = 1; revision <= 1200; revision++) snapshots.publish();
  assert.deepEqual(sent, [{ sequence: 1, revision: 0 }]);
  snapshots.acknowledge(0);
  assert.equal(sent.length, 1);
  snapshots.acknowledge(1);
  assert.deepEqual(sent.at(-1), { sequence: 2, revision: 1201 });
  snapshots.acknowledge(1);
  assert.equal(sent.length, 2);
  snapshots.acknowledge(2);
  assert.equal(sent.length, 2);
});
