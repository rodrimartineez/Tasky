# Roadmap · La Bestia

Diseño de referencia: artefacto «Ciclo del juego: la Bestia». Resumen del ciclo:

- **Hábitos** → 1 de energía (para jugar, máximo 3) y 1 de ADN cada uno, sea del tipo que sea.
- **ADN** → el jugador elige qué parte le crece a la bestia (garras, cuernos, alas, cola, caparazón, ojos rúnicos, cresta).
- **Racha** (días seguidos cumpliendo el reto de N hábitos diarios elegido por el jugador; los semanales no cuentan) →
  evoluciones a los 3, 7 y 30 días; después, la racha hace crecer el **aura** de la forma final (una gran
  y luego una llama detrás que cambia de color: rojo → azul → morado → blanco; por ejemplo a 45, 100, 200 y 365 días). **Leña**: 1 cada 7 días (máx. 2), salva un día fallado. Fallar sin leña:
  retrocede una etapa (recuperarla cuesta la mitad de días).
- **Pasos** → avanzan por un mapa; casillas más caras cuanto más lejos (2.000 → 12.000+ pasos). Zonas = escenarios actuales.
- **Partidas** → el juego de supervivencia de siempre (armas, evoluciones, enemigos, jefes intactos) jugado con la
  bestia. Sus partes son habilidades innatas. Dan **fragmentos** (mejoran partes) y **huevos** de mascotas nuevas en los jefes de zona.
- **Árbol** (decidido el 2026-12-15, más simple): huevo → cría (3) → joven (7) → forma final (30) y luego solo aura.
  Pocas evoluciones pero cada una se nota; la forma final cambia de postura y gana llamas, no colas ni alas.
  Los hábitos, además de energía, dan **fuerza** a la bestia (más poder en la partida), no solo aspecto.
  Primera mascota hecha: zorro de fuego (cría → Ascuín → Dracoígneo).
- **Mascotas por huevos** (decidido el 2026-12-15, sustituye a las ramas y los núcleos): cada mascota es una criatura
  distinta con su cría, su joven y su forma final. Son cinco (decidido el 2026-12-15): fuego (el zorro), agua,
  electricidad (amarillo), blanco y negro (umbrío). Musgón y Cuarcín quedan descartados.
  Al empezar eliges un huevo; los demás se encuentran en el mapa (zonas y jefes). La racha es una sola para todas,
  pero cada mascota cuenta sus días desde que eclosiona: una recién encontrada empieza como huevo aunque lleves
  100 días. Una mascota activa te acompaña en la pantalla y en las partidas.

Se conserva: hábitos, historial, rachas, todo el motor de partidas. Desaparece: 30 personajes, niveles numerados,
oro y mejoras permanentes por pasos. El juego empieza una temporada nueva (`release.ts`).

**Huevo inicial y nombre** (decidido el 2026-12-15):
- La primera vez que se entra en Bestia se elige un huevo entre los cinco, solo por su color: no se ve qué sale.
- Se empieza de cero: se conservan los hábitos, pero no la racha ni los días anteriores. Todo cuenta desde el día en
  que se elige el huevo.
- El huevo eclosiona tras 3 días seguidos cumpliendo el reto (un día de racha = un día con el reto cumplido). Fallar
  un día con el huevo vuelve a empezar la cuenta. Mientras sea huevo no se puede jugar.
- Tras eclosionar ya nunca se vuelve al huevo: lo más bajo es la cría.
- Cada bestia tiene un nombre inicial (el zorro, «Foxy») que se puede cambiar pulsándolo en Bestia; la forma (cría,
  Ascuín…) sale debajo del nombre.
- El huevo, el nombre y el reto se guardan en el historial del juego (asientos `unlock:sN:beast:…`), así se
  sincronizan sin tocar el esquema de Supabase.

**La bestia es la pieza clave**: tiene que verse increíble y animarse bien. Es la fase a la que más tiempo se dedica.

---

## Fase 1 · La bestia (arte y animación) ← en curso
- Motor de dibujo propio (`src/game/beast/`): las partes se dibujan como formas y se convierten en pixel art fino
  (sombreado por rampas de color con luz fija, tramado, contorno selectivo). Permite animar por partes
  (respirar, parpadear, mover la cola, saltar) sin dibujar cada fotograma a mano.
- Tamaños: 128 px en la pantalla de la bestia, 48 px en la partida (mismo dibujo, otra resolución).
- Hecho: huevo, cría, Ascuín, Dracoígneo y sus 4 colores de aura. Falta: las 7 partes en 3 tamaños →
  animaciones de andar, atacar y evolucionar.
- Se revisa en la pestaña Bestia (de momento, laboratorio). Interfaz ya con Hoy · Bestia · Mapa · Jugar · Progreso
  (Mapa vacío; Mejoras, Logros y Catálogo fuera del menú pero con su ruta). Todo este trabajo va en la rama `la-bestia`; main sigue siendo lo publicado.
- **Criterio para seguir**: que al usuario le encante. Si no, se itera aquí antes de tocar nada más.

## Fase 2 · Pantalla de la bestia, racha y evolución ✔
- `src/habits/core/beast.ts` (con tests) deduce todo del historial, sin datos nuevos: reto diario (parte elegible de
  los hábitos diarios de ese día, 60 % por defecto; los semanales no cuentan), racha, leña (1 cada 7 días, máx. 2),
  crecimiento con peldaños (huevo 0 · cría 3 · Ascuín 7 · Dracoígneo 30 · aura 45/100/200/365) y retroceso de un
  peldaño al fallar sin leña, con recuperación al doble de ritmo.
- Pestaña Bestia a pantalla completa, con la información flotando encima, animación de evolución (parpadeo entre
  formas y destello) y aviso de retroceso. Mascota pequeña en Hoy. Laboratorio en `/habits/bestia-lab`.
- Pendiente: guardar la exigencia del reto en el perfil (ahora se recuerda por dispositivo) cuando se añada la columna.

## Modo desarrollador
- `GAME_BUILD.devTools` (release.ts) está a `true` en la rama la-bestia: menú «Dev» en la cabecera de Hábitos con
  «Todo desbloqueado» y «Hábitos de demostración» (40 días de hábitos de ejemplo solo en memoria: no se guardan ni se
  sincronizan, y al apagarlo vuelven los datos reales). Todo desbloqueado y sin requisitos, y cada pantalla trae sus controles para simular la progresión (en
  Bestia, crecimiento, evolucionar, retroceder y repetir la evolución). Cada fase nueva (mapa, energía…) debe añadir
  los suyos. **Ponerlo a `false` antes de publicar.**

## Fase 3 · Energía y ADN ✔
- Intentos → energía (máx. 3, cada partida gasta 1). Cada hábito cumplido da 1 de energía y 1 de ADN al momento.
- La fuerza de la bestia (las mejoras de siempre) se paga con ADN y es por temporada; las compras antiguas con puntos
  ya no cuentan. Jugar y Progreso rehechos con la bestia, la energía, el ADN y los pasos.
- Las cartas (arcanas) se desbloquean con la mejor racha de la bestia: 5, 10, 20, 30, 45, 70, 100 y 150 días.
- Pendiente: las partes (3 tamaños, huecos por etapa) pasan a la fase 4, cuando la bestia entre en las partidas.

## Fase 4 · Partidas con la bestia
- La bestia sustituye a los personajes (sprite de 48 px generado por el motor de la fase 1).
- Habilidades innatas por parte (zarpazo, embestida, esquiva, bloqueo, rayo…), reutilizando efectos existentes.
- Fragmentos para mejorar partes. Fuera oro, niveles numerados y personajes; dificultad por zona. Reequilibrio con
  los estudios de `src/habits/balance/`.

## Fase 5 · Mundos por pasos y huevos ✔ (hecha antes que la 4)
- Los pasos desde que se elige el huevo mueven a la bestia (`core/map.ts`, calculado, sin guardar nada).
- Un mundo por huevo (decidido el 2026-12-15): el primero es el del huevo elegido; después, los de los otros cuatro;
  al final, la bruma profunda, sin final. Tierras de Ceniza, Mar Hundido, Cumbres de Tormenta, Glaciar Blanco y Bosque Umbrío.
- Cada mundo: 4 zonas (escenarios, cada mundo empieza uno más difícil) de 10 casillas = 40 casillas; cuestan de
  2.000 + 1.000·mundo a 10.000 más (unos 35–55 días por mundo a 8.000 pasos diarios). La última casilla de cada zona
  es un jefe: los pasos se guardan hasta ganar una partida en esa zona. El guardián del final abre el mundo siguiente
  y da su huevo (criarlo, en la fase 6).
- Mapa en un lienzo infinito (sin bordes): terreno en píxeles generado por mundo y ambientado en su poder (lava y
  ascuas, mar e islas, pizarra con grietas y rayos, nieve y cristales, ciénagas y setas que brillan, bruma gris).
  Los caminos serpentean en distintas direcciones y cada zona se abre en 2–3 caminos que se juntan ante el jefe;
  en cada bifurcación se toca el camino a seguir (asientos gratis `unlock:sN:route:<n>`; si no, sigue de frente).
  Todos los caminos tienen las mismas casillas: elegir cambia lo que se descubre, no los pasos.
- Zoom (rueda, pellizco, botones) y arrastre; niebla densa que solo deja ver lo recorrido, la casilla actual
  y los caminos que se abren delante. Los mundos recorridos se pueden volver a mirar. Modo desarrollador: pasos de más y jefes vencidos solos.
- Pendiente con la fase 4: que el jefe de la partida sea el de la zona y su dificultad dependa de ella.

## Fase 6 · Resto de mascotas
- Agua, electricidad, blanco y negro: cría, joven y forma final con su aura. Hasta entonces, todos los huevos
  eclosionan en el zorro.
- Sus huevos repartidos por las zonas del mapa; pantalla para cambiar de mascota activa.

## Fase 7 · Pulido
- Aviso nocturno (racha en peligro), logros, sonidos de evolución, ajustes finales.
