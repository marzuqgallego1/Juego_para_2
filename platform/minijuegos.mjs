export function createGameRuntime({ root, catalog, send, onError }) {
  let current;

  function close() {
    const previous = current;
    current = undefined;
    previous?.instance?.destroy();
  }

  async function open(id, round, role) {
    close();
    const entry = catalog.find(game => game.id === id);
    const game = { round, pending: [] };
    current = game;

    try {
      if (!entry?.load) throw new Error('El minijuego aún no está disponible.');
      const { mount } = await entry.load();
      if (current !== game) return;

      game.instance = mount({
        root,
        role,
        send(action) {
          if (current === game) send(round, action);
        },
      });

      for (const action of game.pending) game.instance.receive(action);
      game.pending = [];
    } catch (error) {
      if (current !== game) return;
      close();
      onError(error);
    }
  }

  function receive(round, action) {
    if (current?.round !== round) return;
    if (current.instance) current.instance.receive(action);
    else if (current.pending.length < 256) current.pending.push(action);
  }

  return { open, receive, close };
}
