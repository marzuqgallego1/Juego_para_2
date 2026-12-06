// Añade load: () => import('../juegos/<id>/index.mjs') cuando el juego esté listo.
export const catalog = [
  { id: 'cocina', title: 'Cocina a contrarreloj', load: () => import('../juegos/cocina/index.mjs?v=cocina-3') },
  { id: 'puentes', title: 'Puentes de bolsillo' },
  { id: 'tres', title: 'Tres en raya', load: () => import('../juegos/tres/index.mjs') },
  {
    id: 'aterrizaje-interplanetario',
    title: 'Aterrizaje interplanetario',
    load: () => import('../juegos/aterrizaje-interplanetario/index.mjs?v=interfaz-movil-1'),
  },
  { id: 'orbita-al-rescate', title: 'Órbita al rescate' },
];
