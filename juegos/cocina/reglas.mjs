export const WIDTH = 9;
export const HEIGHT = 6;
export const LEVELS = 6;
export const MOVE_INTERVAL = 135;
export const WORK_TIME = { cut: 1250, cook: 3600 };
export const WORK_STATIONS = { cut: 'cut', 'cut-2': 'cut', cook: 'cook', 'cook-2': 'cook' };

export const DIRECTIONS = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
};

export const INGREDIENTS = {
  carrot: { name: 'Zanahoria', steps: ['cut'] },
  pepper: { name: 'Pimiento', steps: ['cut'] },
  mushroom: { name: 'Champiñón', steps: ['cut', 'cook'] },
  rice: { name: 'Arroz', steps: ['cook'] },
};

export const RECIPES = {
  salad: { name: 'Ensalada del huerto', ingredients: ['carrot', 'pepper'], points: 60 },
  stew: { name: 'Arroz del bosque', ingredients: ['mushroom', 'rice'], points: 80 },
  roast: { name: 'Salteado de raíz', ingredients: ['carrot', 'mushroom'], points: 80 },
  bowl: { name: 'Tazón arcoíris', ingredients: ['carrot', 'pepper', 'rice'], points: 100 },
};

const STATION_IDS = ['carrot', 'pepper', 'mushroom', 'rice', 'cut', 'cook', 'serve', 'trash'];
const STATION_TYPES = { cut: 'cut', cook: 'cook', serve: 'serve', trash: 'trash' };
const COUNTERS = [[1, 0], [3, 0], [5, 0], [7, 0], [7, 5], [5, 5], [3, 5], [1, 5]];
const SPLIT_COUNTERS = [[1, 0], [5, 0], [3, 0], [7, 0], [1, 5], [7, 5], [3, 5], [5, 5]];
const EXTRA_WORK = [
  [[0, 0], [8, 5]], [[0, 5], [8, 0]], [[0, 0], [8, 0]],
  [[8, 0], [0, 5]], [[0, 0], [8, 0]], [[0, 0], [8, 5]],
];
const OBSTACLES = {
  1: [[2, 3], [6, 3]],
  2: [[2, 2], [6, 3]],
  4: [[1, 2], [8, 3], [7, 4], [4, 1]],
  6: [[2, 3], [3, 3], [6, 2], [7, 2], [5, 4]],
};
const MENU = ['salad', 'stew', 'salad', 'roast', 'bowl', 'stew', 'roast', 'bowl'];
const ARRIVALS = [0, 18, 36, 52, 68, 84, 100, 116];
const SHIFT_LENGTH = 150_000;

export function levelRules(level) {
  const reduction = Math.min(level - 1, 4);
  return { goal: 130 + 15 * (level - 1), windows: [24 - reduction, 44 - reduction, 62 - reduction] };
}

function kitchenLayout(level) {
  const offset = (level - 1) * 3;
  const divided = level === 3 || level === 5;
  const stations = STATION_IDS.map((id, index) => {
    const [column, row] = divided ? SPLIT_COUNTERS[index] : COUNTERS[(index + offset) % COUNTERS.length];
    const x = level === 5 ? WIDTH - 1 - column : column;
    const y = level === 5 ? HEIGHT - 1 - row : row;
    return { id, x, y, type: STATION_TYPES[id] ?? 'supply' };
  });
  EXTRA_WORK[level - 1].forEach(([column, row], index) => {
    const type = index === 0 ? 'cut' : 'cook';
    const x = level === 5 ? WIDTH - 1 - column : column;
    const y = level === 5 ? HEIGHT - 1 - row : row;
    stations.push({ id: `${type}-2`, type, x, y });
  });
  const assemblyX = [3, 2, 5, 3, 1, 4][level - 1];
  for (let index = 0; index < 3; index++) {
    stations.push({ id: `plate-${index + 1}`, type: 'assembly', index, x: assemblyX + index, y: level % 2 ? 2 : 3 });
  }

  const blocks = divided ? [[4, 0], [4, 2], [4, 3], [4, 5]] : OBSTACLES[level];
  blocks.forEach(([x, y], index) => {
    stations.push({ id: `block-${index + 1}`, type: 'crate', index, x, y });
  });
  const passCounters = divided ? [[4, 1], [4, 4]] : level === 2 ? [[6, 2]] : [];
  passCounters.forEach(([x, y], index) => {
    stations.push({ id: `pass-${index + 1}`, type: 'handoff', index, x, y });
  });

  return { stations, handoffs: passCounters.map(() => null), crates: blocks.map(() => null) };
}

export function createKitchen(level, now) {
  const makePlayer = (x, facing) => ({ x, y: 3, facing, holding: null, movedAt: null });
  const state = {
    level,
    now,
    startedAt: now,
    closesAt: now + SHIFT_LENGTH,
    ...levelRules(level),
    phase: 'playing',
    score: 0,
    orders: [],
    nextOrder: 0,
    notice: null,
    ...kitchenLayout(level),
    players: { host: makePlayer(1, 'right'), guest: makePlayer(7, 'left') },
    plates: [[], [], []],
    jobs: Object.fromEntries(Object.keys(WORK_STATIONS).map(id => [id, null])),
  };
  advance(state, now);
  return state;
}

export function orderStage(order, now) {
  if (now < order.earlyUntil) return 'early';
  if (now < order.normalUntil) return 'normal';
  if (now < order.expiresAt) return 'late';
  return 'missed';
}

export function advance(state, now) {
  if (state.phase !== 'playing') return;
  state.now = Math.min(Math.max(now, state.now), state.closesAt);
  const closing = state.now === state.closesAt;

  for (const [id, type] of Object.entries(WORK_STATIONS)) {
    const job = state.jobs[id];
    if (type === 'cut' && job && (job.readyAt <= state.now || closing)) {
      if (job.readyAt <= state.now) state.players[job.role].holding.step++;
      state.jobs[id] = null;
    }
  }

  while (state.nextOrder < ARRIVALS.length) {
    const index = state.nextOrder;
    const createdAt = state.startedAt + ARRIVALS[index] * 1000;
    if (createdAt > state.now) break;
    const [earlyUntil, normalUntil, expiresAt] = state.windows.map(seconds => createdAt + seconds * 1000);
    state.orders.push({
      id: index + 1,
      recipe: MENU[(index + state.level - 1) % MENU.length],
      customer: (index + state.level - 1) % 5,
      createdAt, earlyUntil, normalUntil, expiresAt,
    });
    state.nextOrder++;
  }

  let missed = 0;
  let penalty = 0;
  state.orders = state.orders.filter(order => {
    if (!closing && orderStage(order, state.now) !== 'missed') return true;
    missed++;
    penalty += RECIPES[order.recipe].points;
    return false;
  });
  if (missed) {
    state.score -= penalty;
    state.notice = { stage: 'missed', points: -penalty, count: missed, at: state.now };
  }

  if (closing) state.phase = state.score >= state.goal ? 'won' : 'lost';
}

export function nearbyStation(state, role) {
  const player = state.players[role];
  const [dx, dy] = DIRECTIONS[player.facing];
  const adjacent = state.stations.filter(station => distance(player, station) === 1);
  return adjacent.find(station => station.x === player.x + dx && station.y === player.y + dy) ?? adjacent[0];
}

function distance(a, b) {
  return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
}

function activeCut(state, role) {
  return Object.keys(WORK_STATIONS).find(id => WORK_STATIONS[id] === 'cut' && state.jobs[id]?.role === role);
}

function work(state, role, { id, type }) {
  const player = state.players[role];
  const current = state.jobs[id];
  if (current) {
    if (type === 'cut' || player.holding || current.readyAt > state.now) return false;
    player.holding = { ...current.item, step: current.item.step + 1 };
    state.jobs[id] = null;
    return true;
  }

  const item = player.holding;
  if (!item?.ingredient || INGREDIENTS[item.ingredient].steps[item.step] !== type) return false;
  const timing = { startedAt: state.now, readyAt: state.now + WORK_TIME[type] };
  state.jobs[id] = type === 'cut' ? { ...timing, role } : { ...timing, item };
  if (type === 'cook') player.holding = null;
  return true;
}

function exchange(slot, index, player) {
  const held = player.holding;
  const waiting = slot[index];
  if (Boolean(held) === Boolean(waiting)) return false;
  slot[index] = held;
  player.holding = waiting;
  return true;
}

function assemble(state, player, index) {
  const plate = state.plates[index];
  const item = player.holding;
  if (!item && plate.length) {
    player.holding = { plate };
    state.plates[index] = [];
    return true;
  }

  if (item?.plate && !plate.length) {
    state.plates[index] = item.plate;
  } else if (item?.ingredient && item.step === INGREDIENTS[item.ingredient].steps.length && plate.length < 4) {
    plate.push(item.ingredient);
  } else {
    return false;
  }
  player.holding = null;
  return true;
}

function serve(state, player) {
  const plate = player.holding?.plate;
  if (!plate) return false;
  const index = state.orders.findIndex(order => {
    const expected = RECIPES[order.recipe].ingredients;
    return expected.length === plate.length && expected.every(ingredient => plate.includes(ingredient));
  });
  if (index < 0) return false;

  const [order] = state.orders.splice(index, 1);
  const stage = orderStage(order, state.now);
  const base = RECIPES[order.recipe].points;
  const points = base * { early: 1.5, normal: 1, late: 0.5 }[stage];
  state.score += points;
  state.notice = { stage, points, recipe: order.recipe, at: state.now };
  player.holding = null;
  return true;
}

export function apply(state, role, action, now) {
  advance(state, now);
  if (state.phase !== 'playing' || !Object.hasOwn(state.players, role)) return false;
  const player = state.players[role];
  const cutting = activeCut(state, role);
  if (action?.type === 'release') {
    if (!cutting) return false;
    state.jobs[cutting] = null;
    return true;
  }
  if (action?.type === 'move' && typeof action.dir === 'string' && Object.hasOwn(DIRECTIONS, action.dir)) {
    if (cutting) state.jobs[cutting] = null;
    const [dx, dy] = DIRECTIONS[action.dir];
    player.facing = action.dir;
    const x = player.x + dx;
    const y = player.y + dy;
    if (x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT && !state.stations.some(station => station.x === x && station.y === y)) {
      player.x = x;
      player.y = y;
      player.movedAt = state.now;
    }
    return true;
  }
  if (action?.type !== 'use' || cutting) return false;
  const station = action.id === undefined
    ? nearbyStation(state, role)
    : state.stations.find(candidate => candidate.id === action.id);
  if (!station || distance(player, station) !== 1) return false;

  switch (station.type) {
    case 'supply':
      if (player.holding) return false;
      player.holding = { ingredient: station.id, step: 0 };
      return true;
    case 'cut':
    case 'cook':
      return work(state, role, station);
    case 'assembly':
      return assemble(state, player, station.index);
    case 'crate':
      return !player.holding?.plate && exchange(state.crates, station.index, player);
    case 'handoff':
      return exchange(state.handoffs, station.index, player);
    case 'serve':
      return serve(state, player);
    case 'trash':
      if (!player.holding) return false;
      player.holding = null;
      return true;
    default:
      return false;
  }
}
