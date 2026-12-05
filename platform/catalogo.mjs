// Añade load: () => import('../juegos/<id>/index.mjs') cuando el juego esté listo.
export const catalog = [
  { id: 'cocina', title: 'Cocina a contrarreloj' },
  { id: 'puentes', title: 'Puentes de bolsillo' },
  { id: 'tres', title: 'Tres en raya', load: () => import('../juegos/tres/index.mjs') },
  { id: 'orbita', title: 'Órbita de rescate', load: () => import('../juegos/aterrizaje-interplanetario/index.mjs') },
];
