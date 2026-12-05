import { catalog } from './catalogo.mjs?v=controles-por-dispositivo-1';
import { createGameRuntime } from './minijuegos.mjs';

const get = id => document.getElementById(id);
const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const validCode = new RegExp('^[' + alphabet + ']{6}$');
const games = new Map(catalog.map(game => [game.id, game]));
for (const game of catalog) {
  const option = document.createElement('option');
  option.value = game.id;
  option.textContent = game.title;
  get('games').append(option);
}

function validGame(id) {
  return id === '' || games.has(id);
}
const protocol = 'juego-para-2-v1';
let session;
const runtime = createGameRuntime({
  root: get('game-root'),
  catalog,
  send(round, action) {
    session?.link?.send({ type: 'action', round, action });
  },
  onError() {
    show('No se pudo abrir el minijuego. Vuelve al menú para intentarlo de nuevo.');
  },
});

function show(status = '') {
  const ready = Boolean(session?.ready);
  const paired = Boolean(session?.paired);
  get('entry').hidden = Boolean(session);
  get('leave').hidden = !session;
  get('room').hidden = !ready;
  const activeGame = games.get(session?.active);
  const available = Boolean(games.get(session?.game)?.load);
  get('menu').hidden = !paired || Boolean(activeGame);
  get('active-game').hidden = !paired || !activeGame;
  get('game-title').textContent = activeGame?.title ?? '';
  get('play').hidden = !available;
  get('availability').hidden = available;
  get('count').textContent = paired ? '2 de 2' : '1 de 2';
  get('room-code').textContent = ready ? session.code : '';
  get('games').value = session?.game ?? '';
  get('status').textContent = status;
}

function exit(status) {
  const old = session;
  session = undefined;
  runtime.close();
  if (old) {
    clearTimeout(old.timer);
    if (old.link?.open) old.link.send({ type: 'leave' });
    old.link?.close();
    old.peer.destroy();
  }
  show(status);
}

function release(current, link, reason) {
  if (session !== current || current.link !== link) return;
  clearTimeout(current.timer);
  current.link = undefined;
  current.paired = false;
  current.game = '';
  current.active = '';
  runtime.close();
  link.close();
  if (current.host) show(reason + ' Puedes compartir el mismo código.');
  else exit(reason);
}

function sendState(current) {
  current.link.send({
    type: 'menu', game: current.game, active: current.active, round: current.round,
  });
}

function syncGame(current) {
  if (current.active) runtime.open(current.active, current.round, current.host ? 'host' : 'guest');
  else runtime.close();
}

function changeActive(current, id) {
  if (id && (current.active || current.game !== id || !games.get(id)?.load)) return;
  if (id === current.active) return;
  current.active = id;
  current.round += 1;
  sendState(current);
  syncGame(current);
  show('Ambos están conectados.');
}

function requestGame(id) {
  if (!session?.paired) return;
  if (session.host) changeActive(session, id);
  else session.link.send({ type: 'launch', id });
}

function bind(current, link) {
  if (current.link) {
    link.on('open', () => link.send({ type: 'full' }));
    return;
  }
  current.link = link;
  clearTimeout(current.timer);
  current.timer = setTimeout(() => release(current, link, 'No se pudo conectar a la otra persona.'), 15000);
  link.on('close', () => release(current, link, 'La otra persona salió o perdió la conexión.'));
  link.on('error', () => release(current, link, 'Se perdió la conexión con la otra persona.'));
  link.on('open', () => {
    if (!current.host) link.send({ type: 'join', protocol });
  });
  link.on('data', message => {
    if (session !== current || current.link !== link || !message) return;
    if (message.type === 'leave') return release(current, link, 'La otra persona salió de la sala.');
    if (!current.host && message.type === 'full') return exit('La sala ya tiene dos personas.');
    if (current.host && message.type === 'join' && message.protocol === protocol && !current.paired) {
      clearTimeout(current.timer);
      current.paired = true;
      sendState(current);
      show('Ambos están conectados.');
    }
    if (!current.host && message.type === 'menu' && validGame(message.game)) {
      const { active = '', round = 0 } = message;
      if (!validGame(active) || !Number.isSafeInteger(round) || round < current.round) return;
      clearTimeout(current.timer);
      const changed = current.round !== round;
      current.ready = current.paired = true;
      current.game = message.game;
      current.active = active;
      current.round = round;
      if (changed) syncGame(current);
      show('Ambos están conectados.');
    }
    if (current.host && current.paired && !current.active && message.type === 'choose' && validGame(message.game)) {
      current.game = message.game;
      sendState(current);
      show('Ambos están conectados.');
    }
    if (current.host && current.paired && message.type === 'launch' && typeof message.id === 'string') {
      changeActive(current, message.id);
    }
    if (current.paired && current.active && message.type === 'action') {
      runtime.receive(message.round, message.action);
    }
  });
}

function start(host, code, retries = 2) {
  if (typeof globalThis.Peer !== 'function') return show('No se cargó PeerJS. Recarga la página e inténtalo de nuevo.');
  const id = 'marzuqgallego1-juego-para-2-' + code;
  const peer = host ? new globalThis.Peer(id) : new globalThis.Peer();
  const current = { host, code, peer, game: '', active: '', round: 0 };
  session = current;
  show(host ? 'Creando sala…' : 'Buscando sala…');
  current.timer = setTimeout(() => exit('La conexión tardó demasiado. Inténtalo de nuevo.'), 15000);
  peer.on('open', () => {
    if (session !== current) return;
    if (host) {
      clearTimeout(current.timer);
      current.ready = true;
      show('Esperando a la otra persona…');
    } else {
      bind(current, peer.connect(id, { reliable: true }));
    }
  });
  peer.on('connection', link => {
    if (session === current && host) bind(current, link);
    else link.on('open', () => link.close());
  });
  peer.on('error', error => {
    if (session !== current) return;
    if (host && error.type === 'unavailable-id' && retries > 0) {
      exit();
      return start(true, makeCode(), retries - 1);
    }
    exit(error.type === 'peer-unavailable'
      ? 'No encontramos esa sala. Revisa el código con quien la creó.'
      : 'No pudimos conectar con PeerJS. Inténtalo de nuevo.');
  });
  peer.on('disconnected', () => {
    if (session === current && !current.paired) exit('Se perdió la conexión con PeerJS. Inténtalo de nuevo.');
    else if (session === current) peer.reconnect();
  });
}

function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  return Array.from(bytes, byte => alphabet[byte % alphabet.length]).join('');
}

get('create').addEventListener('click', () => start(true, makeCode()));
get('join-form').addEventListener('submit', event => {
  event.preventDefault();
  const code = get('code').value.trim().toUpperCase();
  if (!validCode.test(code)) return show('Escribe un código de seis caracteres tal como te lo compartieron.');
  start(false, code);
});
get('games').addEventListener('change', event => {
  const game = event.target.value;
  if (!session?.paired || session.active || !validGame(game)) return;
  if (session.host) {
    session.game = game;
    sendState(session);
    show('Ambos están conectados.');
  } else {
    session.link.send({ type: 'choose', game });
  }
});
get('play').addEventListener('click', () => requestGame(session?.game));
get('back').addEventListener('click', () => requestGame(''));
get('copy').addEventListener('click', async () => {
  const current = session;
  if (!current) return;
  try {
    await navigator.clipboard.writeText(current.code);
    if (session === current) show('Código copiado.');
  } catch {
    if (session === current) show('Selecciona el código de la sala para copiarlo.');
  }
});
get('leave').addEventListener('click', () => exit('Saliste de la sala.'));
addEventListener('pagehide', () => exit());
