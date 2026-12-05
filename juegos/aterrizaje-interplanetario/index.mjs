const channel = 'aterrizaje-interplanetario';

export function mount({ root, role, send }) {
  const panel = root.closest('#active-game');
  const frame = document.createElement('iframe');
  const url = new URL('./index.html', import.meta.url);
  url.searchParams.set('room', role);
  url.searchParams.set('v', 'interfaz-movil-1');
  frame.src = url.href;
  frame.title = 'Aterrizaje interplanetario';
  frame.className = 'aterrizaje-frame';

  let ready = false;
  const pending = [];
  const outgoing = role === 'host' ? ['state', 'banner'] : ['ready', 'input', 'command'];
  const incoming = role === 'host' ? ['ready', 'input', 'command'] : ['state', 'banner'];
  function forward(action) {
    frame.contentWindow?.postMessage({ channel, action }, url.origin);
  }
  function fromFrame(event) {
    if (event.source !== frame.contentWindow || event.origin !== url.origin ||
        event.data?.channel !== channel) return;
    if (event.data.loaded && !ready) {
      ready = true;
      frame.focus({ preventScroll: true });
      pending.splice(0).forEach(forward);
    }
    if (outgoing.includes(event.data.action?.type)) send(event.data.action);
  }

  window.addEventListener('message', fromFrame);
  panel?.classList.add('aterrizaje-active');
  root.classList.add('aterrizaje-root');
  root.append(frame);

  return {
    receive(action) {
      if (!incoming.includes(action?.type)) return;
      if (ready) forward(action);
      else if (pending.length < 32) pending.push(action);
    },
    destroy() {
      window.removeEventListener('message', fromFrame);
      frame.remove();
      root.classList.remove('aterrizaje-root');
      panel?.classList.remove('aterrizaje-active');
    },
  };
}
