import { animal, dish, icon, ingredientIcon } from './arte.mjs?v=cocina-2';
import { HEIGHT, INGREDIENTS, LEVELS, MOVE_INTERVAL, nearbyStation, orderStage, RECIPES, WIDTH } from './reglas.mjs?v=cocina-2';

const TILE_X = 90;
const TILE_Y = 78;
const BOARD_WIDTH = TILE_X * WIDTH;
const BOARD_HEIGHT = TILE_Y * HEIGHT;

const STATION_NAMES = { cut: 'Corte', cook: 'Cocción', serve: 'Entrega', trash: 'Descarte' };
const STAGES = { early: 'A tiempo', normal: 'Bien', late: 'Retrasado', missed: 'No entregado' };
const CUSTOMERS = ['Zorro', 'Coneja', 'Gato', 'Rana', 'Oso'];

function clock(ms) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function stationName(station) {
  if (station.type === 'assembly') return `Armado ${station.index + 1}`;
  if (station.type === 'handoff') return 'Pasaplatos';
  if (station.type === 'crate') return 'Caja';
  if (station.type === 'cut' || station.type === 'cook') return `${STATION_NAMES[station.type]} ${station.id.endsWith('-2') ? 2 : 1}`;
  return INGREDIENTS[station.id]?.name ?? STATION_NAMES[station.id];
}

function stationIcon(station) {
  if (station.type === 'assembly') return 'plate';
  if (station.type === 'handoff') return 'handoff';
  if (station.type === 'cut' || station.type === 'cook') return station.type;
  return station.id;
}

function holdingName(item) {
  if (!item) return 'Manos libres';
  if (item.plate) return `Plato · ${item.plate.map(id => INGREDIENTS[id].name).join(', ')}`;
  const ingredient = INGREDIENTS[item.ingredient];
  return item.step ? `${ingredient.name} ${ingredient.steps[item.step - 1] === 'cut' ? 'en trozos' : 'cocido'}` : ingredient.name;
}

function nextStep(item) {
  const action = INGREDIENTS[item.ingredient].steps[item.step];
  return STATION_NAMES[action] ?? 'Armado';
}

function actionHint(state, role, station) {
  const { holding } = state.players[role];
  if (!station) return holding?.ingredient ? `Siguiente estación · ${nextStep(holding)}` : 'Acércate a una estación';
  switch (station.type) {
    case 'supply': return holding ? `En mano · ${holdingName(holding)}` : `Tomar ${stationName(station).toLowerCase()}`;
    case 'cut': {
      const job = state.jobs[station.id];
      if (job) return job.role === role ? 'Picando · sigue manteniendo pulsado' : 'Puesto de picado ocupado';
      return holding?.ingredient && nextStep(holding) === 'Corte' ? 'Mantén pulsado para picar' : `${stationName(station)} · estación libre`;
    }
    case 'cook': {
      const job = state.jobs[station.id];
      if (job) return job.readyAt > state.now ? 'Cocción en curso' : 'Recoger ingrediente cocinado';
      return holding?.ingredient && nextStep(holding) === 'Cocción' ? 'Poner a cocinar' : `${stationName(station)} · estación libre`;
    }
    case 'assembly':
      if (holding?.ingredient) return nextStep(holding) === 'Armado' ? `Añadir a ${stationName(station).toLowerCase()}` : `Siguiente estación · ${nextStep(holding)}`;
      if (holding?.plate) return `Dejar plato en ${stationName(station).toLowerCase()}`;
      return state.plates[station.index].length ? `Recoger plato de ${stationName(station).toLowerCase()}` : `${stationName(station)} · espacio libre`;
    case 'crate':
    case 'handoff': {
      const crate = station.type === 'crate';
      const waiting = (crate ? state.crates : state.handoffs)[station.index];
      if (waiting) return holding ? (crate ? 'Caja ocupada' : 'Pasaplatos ocupado') : `Recoger · ${holdingName(waiting)}`;
      if (crate) return holding?.ingredient ? 'Dejar ingrediente en la caja' : 'Caja libre · un ingrediente';
      return holding ? 'Dejar en el pasaplatos' : 'Pasaplatos libre';
    }
    case 'serve': return holding?.plate ? 'Entregar plato' : 'Entrega · trae un plato armado';
    case 'trash': return holding ? 'Descartar lo que llevas' : 'Descarte';
    default: return '';
  }
}

function stationGraphic(station) {
  const position = `translate(${station.x * TILE_X} ${station.y * TILE_Y})`;
  if (station.type === 'crate') {
    return `<g data-station="${station.id}" class="ck-station ck-obstacle" transform="${position}">
      <title>Caja para un ingrediente</title>
      <rect class="ck-wall" width="90" height="78"/>
      <rect class="ck-crate" x="6" y="6" width="78" height="66" rx="7"/>
      <path class="ck-crate-lid" d="M12 21h66m-66 17h66m-66 17h66M14 12l62 53m0-53L14 65"/>
      <g class="ck-station-item"></g>
    </g>`;
  }
  return `<g data-station="${station.id}" transform="${position}" class="ck-station ck-${station.type}">
    <title>${stationName(station)}</title>
    <rect class="ck-counter-shadow" x="4" y="10" width="82" height="66" rx="11"/>
    <rect class="ck-counter" x="4" y="4" width="82" height="66" rx="11"/>
    <path class="ck-counter-edge" d="M13 64h64"/>
    <g class="ck-station-item">${icon(stationIcon(station), 25, 7, 40)}</g>
    <text x="45" y="60" text-anchor="middle">${stationName(station)}</text>
    ${station.type === 'cook' || station.type === 'cut' ? '<g class="ck-work-progress"><rect x="12" y="64" width="66" height="4" rx="2"/><rect class="ck-work-fill" x="12" y="64" width="0" height="4" rx="2"/></g>' : ''}
  </g>`;
}

function chefGraphic(role) {
  return `<g data-chef="${role}">
    <ellipse cx="44" cy="61" rx="23" ry="7" fill="#241b23" opacity=".27"/>
    <g class="ck-avatar">
      <ellipse cx="34" cy="59" rx="7" ry="5" class="ck-foot ck-foot-left"/>
      <ellipse cx="54" cy="59" rx="7" ry="5" class="ck-foot ck-foot-right"/>
      <rect x="24" y="32" width="41" height="29" rx="12" class="ck-apron"/>
      ${animal(role === 'host' ? 0 : 1, 17, 3, 54, true)}
      <g class="ck-carry">
        <g class="ck-held"></g>
        <circle cx="34" cy="52" r="4" class="ck-paw"/>
        <circle cx="54" cy="52" r="4" class="ck-paw"/>
      </g>
    </g>
    <text class="ck-chef-label" x="44" y="75" text-anchor="middle"></text>
  </g>`;
}

function orderCard(order, now) {
  const recipe = RECIPES[order.recipe];
  const stage = orderStage(order, now);
  const progress = Math.ceil(Math.max(0, order.expiresAt - now) / 1000) / ((order.expiresAt - order.createdAt) / 1000);
  const limit = stage === 'early' ? order.earlyUntil : stage === 'normal' ? order.normalUntil : order.expiresAt;
  return `<li class="ck-ticket ck-${stage}">
    <div class="ck-ticket-top"><span>#${order.id}</span><span class="ck-customer" title="${CUSTOMERS[order.customer]}">${animal(order.customer, 0, 0, 28)}</span></div>
    <strong>${recipe.name}</strong>
    <div class="ck-ticket-status"><span>${STAGES[stage]}</span><span>${clock(limit - now)}</span></div>
    <div class="ck-order-bar"><i style="width:${progress * 100}%"></i></div>
  </li>`;
}

export function createView(root, role) {
  root.innerHTML = `<article class="ck-game" style="--ck-step: ${MOVE_INTERVAL}ms" aria-label="Cocina a contrarreloj">
    <header class="ck-header">
      <div><p class="ck-kicker">COCINA COOPERATIVA · DOS JUGADORES</p><h2>Cocina a contrarreloj</h2></div>
      <dl class="ck-metrics">
        <div><dt>Nivel</dt><dd data-ui="level">1 / ${LEVELS}</dd></div>
        <div><dt>Puntos / meta</dt><dd data-ui="score">0 / 130</dd></div>
        <div class="ck-shift"><dt>Cierre</dt><dd data-ui="time">2:30</dd></div>
      </dl>
    </header>
    <section class="ck-queue" aria-label="Comandas">
      <div class="ck-section-heading"><h3>Comandas</h3><span data-ui="notice"></span></div>
      <ol class="ck-tickets"></ol>
    </section>
    <div class="ck-workspace">
      <section class="ck-play" aria-label="Cocina">
        <div class="ck-board">
          <svg class="ck-map" viewBox="0 0 ${BOARD_WIDTH} ${BOARD_HEIGHT}" aria-label="Cocina vista desde arriba">
            <defs><pattern id="ck-floor-${role}" width="180" height="156" patternUnits="userSpaceOnUse">
              <path fill="#d5b291" d="M0 0h180v156H0z"/><path fill="#e4c5a7" d="M0 0h90v78H0zm90 78h90v78H90z"/>
              <path fill="none" stroke="#926950" stroke-opacity=".19" d="M0 0h180v156H0zM90 0v156M0 78h180"/>
            </pattern></defs>
            <rect width="${BOARD_WIDTH}" height="${BOARD_HEIGHT}" fill="url(#ck-floor-${role})"/>
            <g class="ck-stations"></g>
            <g class="ck-chefs">${chefGraphic('host')}${chefGraphic('guest')}</g>
          </svg>
          <div class="ck-cover">
            <div class="ck-cover-card">
              <div class="ck-pair">${animal(0, 0, 0, 58, true)}${animal(1, 0, 0, 58, true)}</div>
              <h3 data-ui="cover-title"></h3><p data-ui="cover-text"></p>
              <button class="ck-start" type="button"></button>
            </div>
          </div>
        </div>
        <p class="ck-traffic" data-ui="traffic" hidden></p>
        <div class="ck-console">
          <div class="ck-hands"><small>EN MANO</small><strong data-ui="holding">Manos libres</strong><span data-ui="hint"></span></div>
          <div class="ck-controls" aria-label="Controles de cocina">
            <div class="ck-arrows">
              <button type="button" data-dir="left" aria-label="Mover a la izquierda">←</button>
              <button type="button" data-dir="up" aria-label="Mover hacia arriba">↑</button>
              <button type="button" data-dir="down" aria-label="Mover hacia abajo">↓</button>
              <button type="button" data-dir="right" aria-label="Mover a la derecha">→</button>
            </div>
            <button class="ck-act" type="button">Usar <kbd>E</kbd></button>
          </div>
        </div>
        <p class="ck-keys">Flechas o WASD para moverte · E o espacio para usar · mantén pulsado para picar</p>
      </section>
      <aside class="ck-recipe-book" aria-label="Recetario">
        <h3>Recetario</h3>
        <ul class="ck-recipes">${Object.values(RECIPES).map(recipe => `<li>
          ${dish(recipe.ingredients)}<div><strong>${recipe.name}</strong>
          <span>${recipe.ingredients.map(id => INGREDIENTS[id].name).join(' · ')}</span></div>
          <b aria-label="${recipe.points} puntos">${recipe.points}</b>
        </li>`).join('')}</ul>
        <dl class="ck-prep">
          ${Object.values(INGREDIENTS).map(item => `<div><dt>${item.name}</dt><dd>${item.steps.map(id => STATION_NAMES[id]).join(' → ')}</dd></div>`).join('')}
        </dl>
      </aside>
    </div>
  </article>`;

  const game = root.querySelector('.ck-game');
  const ui = Object.fromEntries([...game.querySelectorAll('[data-ui]')].map(element => [element.dataset.ui, element]));
  const stations = game.querySelector('.ck-stations');
  const tickets = game.querySelector('.ck-tickets');
  const cover = game.querySelector('.ck-cover');
  const start = game.querySelector('.ck-start');
  const controls = game.querySelectorAll('.ck-controls button');
  const chefs = [...game.querySelectorAll('[data-chef]')];
  let shownLevel;
  let shownShift;
  let lastTickets;
  let lastStationItems = new Map();

  function render(state, ready, preview, feedback) {
    const model = state ?? preview;
    const playing = state?.phase === 'playing';
    const continuing = playing && shownShift === model.startedAt;
    shownShift = state?.startedAt;
    const current = playing ? nearbyStation(state, role) : null;
    const player = model.players[role];
    if (shownLevel !== model.level) {
      stations.innerHTML = model.stations.map(stationGraphic).join('');
      lastStationItems = new Map();
      shownLevel = model.level;
      const divided = model.handoffs.length === 2;
      game.classList.toggle('ck-divided', divided);
      ui.traffic.textContent = divided
        ? 'Cocina dividida · un ingrediente por caja · platos por los pasaplatos'
        : 'Un ingrediente por caja · mantén pulsado Usar para picar';
      ui.traffic.hidden = false;
    }

    for (const station of model.stations) {
      const marker = stations.querySelector(`[data-station="${station.id}"]`);
      marker.classList.toggle('ck-near', station.id === current?.id);
      if (station.type === 'supply' || station.type === 'serve' || station.type === 'trash') continue;

      const job = model.jobs[station.id];
      const jobReady = Boolean(job && job.readyAt <= model.now);
      let item;
      if (station.type === 'crate') item = model.crates[station.index];
      if (station.type === 'handoff') item = model.handoffs[station.index];
      if (station.type === 'cut' && job) item = model.players[job.role].holding;
      if (station.type === 'cook' && job) item = jobReady ? { ...job.item, step: job.item.step + 1 } : job.item;

      const plate = station.type === 'assembly' ? model.plates[station.index] : item?.plate;
      const contents = plate?.length ? dish(plate, 24, 6, 42)
        : item?.ingredient ? ingredientIcon(item, 27, station.type === 'crate' ? 20 : 9, 36)
        : station.type === 'crate' ? '' : icon(stationIcon(station), 25, 7, 40);
      if (lastStationItems.get(station.id) !== contents) {
        marker.querySelector('.ck-station-item').innerHTML = contents;
        lastStationItems.set(station.id, contents);
      }
      const label = marker.querySelector('text');
      if (label) label.textContent = jobReady ? 'Listo' : job ? (station.type === 'cut' ? 'Picando' : 'Cocinando') : stationName(station);
      marker.classList.toggle('ck-job-ready', jobReady);
      marker.classList.toggle('ck-handoff-full', station.type === 'handoff' && Boolean(item));
      marker.classList.toggle('ck-crate-full', station.type === 'crate' && Boolean(item));
      marker.classList.toggle('ck-working', Boolean(job));
      if (job) {
        const fraction = Math.min(1, Math.max(0, (model.now - job.startedAt) / (job.readyAt - job.startedAt)));
        marker.querySelector('.ck-work-fill').setAttribute('width', 66 * fraction);
      }
    }

    const overlap = model.players.host.x === model.players.guest.x && model.players.host.y === model.players.guest.y;
    for (const chef of chefs) {
      const side = chef.dataset.chef;
      const { x, y, holding, movedAt } = model.players[side];
      const offset = overlap ? (side === 'host' ? -12 : 12) : 0;
      chef.classList.toggle('ck-glide', Boolean(continuing));
      chef.classList.toggle('ck-walking', Boolean(playing && movedAt !== null && model.now - movedAt < MOVE_INTERVAL + 65));
      chef.classList.toggle('ck-carrying', Boolean(holding));
      chef.style.transform = `translate(${x * TILE_X + offset}px, ${y * TILE_Y}px)`;
      chef.querySelector('text').textContent = side === role ? 'TÚ' : 'PAREJA';
      const held = chef.querySelector('.ck-held');
      const itemKey = holdingName(holding);
      if (held.dataset.item !== itemKey) {
        held.dataset.item = itemKey;
        held.innerHTML = holding?.plate ? dish(holding.plate, 30, 40, 28)
          : holding ? ingredientIcon(holding, 30, 38, 29) : '';
      }
    }

    ui.level.textContent = `${model.level} / ${LEVELS}`;
    ui.score.textContent = `${model.score} / ${model.goal}`;
    ui.time.textContent = clock(model.closesAt - model.now);
    game.classList.toggle('ck-closing', playing && model.closesAt - model.now <= 15_000);
    ui.holding.textContent = holdingName(player.holding);
    ui.hint.textContent = playing ? (feedback || actionHint(state, role, current)) : '';
    const notice = model.notice;
    ui.notice.textContent = notice && model.now - notice.at <= 6500
      ? `${STAGES[notice.stage]}${notice.count > 1 ? ` ×${notice.count}` : ''} · ${notice.points > 0 ? '+' : '−'}${Math.abs(notice.points)} puntos`
      : `${state?.orders.length ?? 0} en espera`;
    const orderMarkup = state?.orders.map(order => orderCard(order, state.now)).join('') || '<li class="ck-no-orders">Sin pedidos pendientes</li>';
    if (lastTickets !== orderMarkup) {
      tickets.innerHTML = orderMarkup;
      lastTickets = orderMarkup;
    }

    controls.forEach(button => { button.disabled = !playing; });
    cover.hidden = playing;
    if (playing) return;
    const finished = state?.phase === 'won' && state.level === LEVELS;
    ui['cover-title'].textContent = !state ? 'Abran la cocina' : finished ? '¡Servicio completo!' : state.phase === 'won' ? '¡Meta alcanzada!' : 'Cocina cerrada';
    ui['cover-text'].textContent = !state
      ? 'Preparen las comandas en equipo antes del cierre.'
      : `Consiguieron ${state.score} puntos. La meta era ${state.goal}.`;
    if (role === 'guest') ui['cover-text'].textContent += ' El anfitrión inicia el turno.';
    else if (!ready) ui['cover-text'].textContent += ' Esperando a tu pareja.';
    start.hidden = role !== 'host';
    start.disabled = !ready;
    start.textContent = !state ? 'Abrir cocina' : finished ? 'Volver al nivel 1' : state.phase === 'won' ? 'Siguiente nivel' : 'Reintentar nivel';
  }

  return { game, start, render };
}
