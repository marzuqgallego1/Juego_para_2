# Integrar un minijuego

La sala conserva la conexión cuando ambos jugadores abren un juego o vuelven al menú. Quien crea la sala coordina qué juego está abierto. Los datos del juego solo viven durante la sesión.

1. Crea `juegos/<id>/index.mjs` y exporta la función síncrona `mount({ root, role, send })`.
2. En `platform/catalogo.mjs`, añade o actualiza la entrada con un identificador único, el título y `load: () => import('../juegos/<id>/index.mjs')`. Una entrada sin `load` aparece en el menú como pendiente.
3. Prueba abrir el juego desde ambos lados, enviar una acción, volver al menú y abrirlo otra vez.

`root` es el contenedor que la sala entrega al juego. `role` vale `host` para quien creó la sala y `guest` para quien se unió. `send(action)` envía datos serializables al otro jugador. Para una acción local, actualiza tu vista explícitamente si corresponde. La sala entrega las acciones remotas en `receive(action)`.

`mount` debe devolver `{ receive, destroy }`. Valida los datos en `receive` según las reglas del juego. Para Tres en raya, el anfitrión puede validar las solicitudes de jugada y enviar el tablero resultante al invitado. Usa `destroy()` para retirar los elementos del juego, cancelar temporizadores y quitar manejadores de eventos. La sala lo ejecuta al volver al menú o perder la conexión.

Sirve el proyecto por HTTP para cargar los módulos. Por ejemplo, ejecuta `python3 -m http.server 8000` y abre `http://localhost:8000`. Las pruebas automatizadas se ejecutan desde la raíz con `node --test tests/*.test.*`.
