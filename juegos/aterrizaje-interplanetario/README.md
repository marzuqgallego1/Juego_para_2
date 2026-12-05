# Aterrizaje Interplanetario

Versión cooperativa para dos jugadores. En la sala del proyecto aparece como **Aterrizaje interplanetario**.

- `index.html` contiene el juego y sus controles de teclado y pantalla táctil.
- `index.mjs` conecta los controles y el estado del juego con la sala por código.

## Publicación en GitHub Pages

Conserva esta carpeta en `juegos/aterrizaje-interplanetario/` dentro de `Juego_para_2`. Incluye también su entrada en `platform/catalogo.mjs` y los estilos de pantalla completa para `.aterrizaje-root` y `.aterrizaje-frame` en el `index.html` de la raíz. Esos archivos ya incluyen la integración local.

Para el modo a distancia, ambos jugadores deben entrar por la página principal del proyecto, unirse a la misma sala y elegir **Aterrizaje interplanetario** desde el menú.

Desde la raíz del proyecto puedes comprobar la integración con `node --test tests/aterrizaje-interplanetario.test.mjs tests/sala.test.cjs`.
