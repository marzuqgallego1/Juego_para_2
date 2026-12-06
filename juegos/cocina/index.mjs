import { advance, apply, createKitchen, HEIGHT, INGREDIENTS, LEVELS, RECIPES, WIDTH } from './reglas.mjs';
import { createView } from './vista.mjs';

const KEYS = {
  arrowup: 'up', w: 'up', arrowdown: 'down', s: 'down',
  arrowleft: 'left', a: 'left', arrowright: 'right', d: 'right',
};
const SIDES = ['host', 'guest'];
const MOVE_INTERVAL = 135;
const stylesheet = new URL('./cocina.css', import.meta.url).href;

function validIngredient(id) {
  return typeof id === 'string' && Object.hasOwn(INGREDIENTS, id);
}

function validPlate(value) {
  return Array.isArray(value) && value.length <= 4 && value.every(validIngredient);
}

function validIngredientItem(item) {
  return validIngredient(item?.ingredient) && Number.isInteger(item.step) &&
    item.step >= 0 && item.step <= INGREDIENTS[item.ingredient].steps.length;
}

function validHolding(item) {
  if (item === null) return true;
  if (!item || typeof item !== 'object') return false;
  return Object.hasOwn(item, 'plate') ? validPlate(item.plate) : validIngredientItem(item);
}

function validState(state) {
  if (!state || !Number.isInteger(state.level) || state.level < 1 || state.level > LEVELS ||
      !['playing', 'won', 'lost'].includes(state.phase) ||
      ![state.goal, state.score, state.now, state.closesAt].every(Number.isFinite)) return false;

  if (!Array.isArray(state.plates) || state.plates.length !== 3 || !state.plates.every(validPlate) ||
      !Array.isArray(state.handoffs) || state.handoffs.length > 2 || !state.handoffs.every(validHolding) ||
      !Array.isArray(state.orders) || state.orders.length > 8) return false;

  for (const order of state.orders) {
    if (!order || typeof order.recipe !== 'string' || !Object.hasOwn(RECIPES, order.recipe) ||
        !Number.isInteger(order.id) || !Number.isInteger(order.customer) || order.customer < 0 || order.customer > 4 ||
        ![order.createdAt, order.earlyUntil, order.normalUntil, order.expiresAt].every(Number.isFinite) ||
        !(order.createdAt < order.earlyUntil && order.earlyUntil < order.normalUntil && order.normalUntil < order.expiresAt)) return false;
  }

  for (const side of SIDES) {
    const player = state.players?.[side];
    if (!player || !Number.isInteger(player.x) || player.x < 0 || player.x >= WIDTH ||
        !Number.isInteger(player.y) || player.y < 0 || player.y >= HEIGHT ||
        !['up', 'down', 'left', 'right'].includes(player.facing) ||
        !validHolding(player.holding)) return false;
  }

  for (const type of ['cut', 'cook']) {
    const job = state.jobs?.[type];
    if (job !== null && !(validIngredientItem(job?.item) && Number.isFinite(job.readyAt))) return false;
  }

  const notice = state.notice;
  return notice === null || (['early', 'normal', 'late', 'missed'].includes(notice?.stage) &&
    Number.isFinite(notice.points) && Number.isFinite(notice.at) &&
    (notice.count === undefined || Number.isInteger(notice.count)));
}

export function mount({ root, role, send }) {
  const isHost = role === 'host';
  const frame = root.closest('#active-game');
  frame?.classList.add('cocina-active');
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = stylesheet;
  document.head.append(link);

  const { game, start, render } = createView(root, role);
  const preview = createKitchen(1, 0);
  const events = new AbortController();
  const listener = { signal: events.signal };
  let state;
  let turn = 0;
  let ready = false;
  let feedbackUntil = 0;
  let movement;
  let lastRemoteMove = 0;
  let pendingGuest = !isHost;

  function draw() {
    render(state, ready, preview, Date.now() < feedbackUntil ? 'No se pudo usar esa estación' : '');
  }

  function publish() {
    draw();
    if (state) {
      const { stations, ...snapshot } = state;
      send({ type: 'cocina-state', turn, snapshot });
    }
  }

  function commit(side, action) {
    if (state?.phase !== 'playing') return;
    const now = Date.now();
    if (side === 'guest' && action?.type === 'move') {
      if (now - lastRemoteMove < 65) return;
      lastRemoteMove = now;
    }
    const done = apply(state, side, action, now);
    if (action?.type === 'use') {
      if (side === role) feedbackUntil = done ? 0 : now + 1350;
      else send({ type: 'cocina-feedback', turn, done });
    } else if (side === role) {
      feedbackUntil = 0;
    }
    publish();
  }

  function act(action) {
    if (state?.phase !== 'playing') return;
    if (isHost) commit(role, action);
    else send({ type: 'cocina-action', turn, action });
  }

  function stopMoving() {
    clearInterval(movement?.timer);
    movement = undefined;
  }

  function beginMoving(dir, source) {
    if (state?.phase !== 'playing' || movement?.source === source) return;
    stopMoving();
    const move = () => act({ type: 'move', dir });
    move();
    movement = { source, timer: setInterval(move, MOVE_INTERVAL) };
  }

  start.addEventListener('click', () => {
    if (!isHost || !ready || state?.phase === 'playing') return;
    stopMoving();
    const nextLevel = state?.phase === 'won' ? state.level % LEVELS + 1 : state?.level ?? 1;
    state = createKitchen(nextLevel, Date.now());
    feedbackUntil = 0;
    lastRemoteMove = 0;
    turn++;
    publish();
  }, listener);

  window.addEventListener('keydown', event => {
    if (state?.phase !== 'playing' || event.ctrlKey || event.metaKey || event.altKey ||
        event.target.closest?.('input, select, textarea, [contenteditable="true"]')) return;
    const key = event.key.toLowerCase();
    if (Object.hasOwn(KEYS, key)) {
      event.preventDefault();
      if (!event.repeat) beginMoving(KEYS[key], key);
    } else if ((key === 'e' || (key === ' ' && !event.target.closest?.('button'))) && !event.repeat) {
      event.preventDefault();
      act({ type: 'use' });
    }
  }, listener);
  window.addEventListener('keyup', event => {
    if (movement?.source === event.key.toLowerCase()) stopMoving();
  }, listener);
  window.addEventListener('blur', stopMoving, listener);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopMoving();
  }, listener);

  for (const button of game.querySelectorAll('[data-dir]')) {
    button.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      button.setPointerCapture(event.pointerId);
      beginMoving(button.dataset.dir, event.pointerId);
    }, listener);
    for (const eventName of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      button.addEventListener(eventName, event => {
        if (movement?.source === event.pointerId) stopMoving();
      }, listener);
    }
    button.addEventListener('click', event => {
      if (event.detail === 0) act({ type: 'move', dir: button.dataset.dir });
    }, listener);
  }
  game.querySelector('.ck-act').addEventListener('click', () => act({ type: 'use' }), listener);
  game.querySelector('.ck-map').addEventListener('click', event => {
    const id = event.target.closest('[data-station]')?.dataset.station;
    if (id) act({ type: 'use', id });
  }, listener);

  let lastHello = 0;
  function tick() {
    const now = Date.now();
    if (isHost && state?.phase === 'playing') {
      advance(state, now);
      if (state.phase !== 'playing') stopMoving();
      publish();
    } else if (pendingGuest && now - lastHello >= 900) {
      lastHello = now;
      send({ type: 'cocina-ready' });
    }
  }

  draw();
  const timer = setInterval(tick, 100);

  return {
    receive(message) {
      if (isHost) {
        if (message?.type === 'cocina-ready') {
          ready = true;
          send({ type: 'cocina-ready-ack' });
          publish();
        } else if (message?.type === 'cocina-action' && message.turn === turn) {
          commit('guest', message.action);
        }
        return;
      }

      if (message?.type === 'cocina-ready-ack') pendingGuest = false;
      if (message?.type === 'cocina-feedback' && message.turn === turn) {
        feedbackUntil = message.done ? 0 : Date.now() + 1350;
        draw();
      }
      if (message?.type !== 'cocina-state' || !Number.isSafeInteger(message.turn) || message.turn < Math.max(turn, 1) ||
          !validState(message.snapshot)) return;

      const layout = state?.level === message.snapshot.level ? state : createKitchen(message.snapshot.level, 0);
      if (message.snapshot.handoffs.length !== layout.handoffs.length) return;

      if (message.turn !== turn || message.snapshot.phase !== 'playing') {
        stopMoving();
        feedbackUntil = 0;
      }
      turn = message.turn;
      pendingGuest = false;
      state = { ...message.snapshot, stations: layout.stations };
      draw();
    },
    destroy() {
      clearInterval(timer);
      stopMoving();
      events.abort();
      link.remove();
      frame?.classList.remove('cocina-active');
      root.replaceChildren();
    },
  };
}
