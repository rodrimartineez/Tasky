# Roadmap · La Bestia

Diseño de referencia: artefacto «Ciclo del juego: la Bestia». Resumen del ciclo:

- **Hábitos** → 1 de energía (para jugar, máximo 3) y 1 de ADN cada uno, sea del tipo que sea.
- **ADN** → el jugador elige qué parte le crece a la bestia (garras, cuernos, alas, cola, caparazón, ojos rúnicos, cresta).
- **Racha** (días seguidos cumpliendo el reto elegido por el jugador; cada hábito diario o semanal es una unidad, el semanal como mucho una al día) →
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
  los hábitos de ese día, 60 % por defecto; diarios y semanales, el semanal como mucho una unidad al día), racha, leña (1 cada 7 días, máx. 2),
  crecimiento con peldaños (huevo 0 · cría 3 · Ascuín 7 · Dracoígneo 30 · aura 45/100/200/365) y retroceso de un
  peldaño al fallar sin leña, con recuperación al doble de ritmo.
- Pestaña Bestia a pantalla completa, con la información flotando encima, animación de evolución (parpadeo entre
  formas y destello) y aviso de retroceso. Mascota pequeña en Hoy. Laboratorio en `/habits/bestia-lab`.
- Varias bestias (2026-12-16): cada bestia tiene su propia racha, mejor racha y crecimiento; la leña es del jugador.
  Cada día cumplido cuenta solo para la activa (la que se muestra, elegida en el selector de la pestaña Bestia; se
  guarda con su día), y un fallo solo le rompe la racha y la hace retroceder a ella; las demás descansan sin ganar ni
  perder. Sin atajos: una bestia nueva empieza de cero.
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
- ~~Las cartas (arcanas)~~: retiradas el 2026-12-16.
- Pendiente: las partes (3 tamaños, huecos por etapa) pasan a la fase 4, cuando la bestia entre en las partidas.

## Fase 4 · Partidas con la bestia
- La bestia sustituye a los personajes (sprite de 48 px generado por el motor de la fase 1).
- Habilidades innatas por parte (zarpazo, embestida, esquiva, bloqueo, rayo…), reutilizando efectos existentes.
- Fragmentos para mejorar partes. Fuera oro, niveles numerados y personajes; dificultad por zona. Reequilibrio con
  los estudios de `src/habits/balance/`.

### Rediseño de la partida (2026-12-16, decidido con el usuario) ✔
- **Bucle:** hábitos → energía y ADN · pasos → avanzar en el mapa · partida (desde el botón Jugar del mapa) → superar
  el nivel y ganar ADN: 2 por nivel, +5 si tenía jefe (múltiplos de 7) y +10 el jefe del mundo (nivel 21)
  (`levelDna`, habits/core/economy.ts). El ADN se gasta en la pestaña **Mejoras** (antes «Jugar»).
- **Mejoras de ADN** (iguales para todas las bestias): Vigor (vida), Garras (daño), Agilidad (velocidad), Piel dura
  (armadura), Instinto (recogida), Ferocidad (daño del ataque de la bestia), Vínculo (duración de la furia), Hambre
  (experiencia) y Segundo aliento (revivir). Fuera las demás (área, enfriamiento, críticos, proyectiles, descartes…).
- **Huecos:** 4 armas y 4 pasivas, más el ataque de la bestia en un hueco fijo propio (no sale en las cartas ni en los
  cofres, no se purga).
- **Ataque de la bestia:** sube un nivel cada vez que sube el jugador. Su fuerza = forma (cría 1, joven 1,3, adulta
  1,6) × Ferocidad (`FORM_POWER` en content/run.ts, `syncBeast` en
  sim/upgrades.ts). Con la bestia adulta (2.ª fase), aunque acabe de llegar, la partida empieza con el ataque ya
  evolucionado (`BEAST_EVOLUTIONS`: Garra Infernal, Marea de Burbujas, Tormenta Voltaica, Terremoto, Zarzal Salvaje,
  Huracán).
- **Frenesí = furia:** al activarse, la bestia se transforma (más grande, con destellos) y solo su ataque hace ×3 de
  daño y ×3 de área.
- **Afinidad de elemento:** solo las armas tienen elemento; las del elemento de la bestia hacen un 25 % más de daño
  (las evoluciones heredan el de su base). Las pasivas no tienen elemento: solo dan estadísticas y sirven para
  evolucionar armas. Tabla en content/elements.ts:
  - Fuego: Látigo, Llamas Rúnicas, Mecha Detonante, Aura.
  - Agua: Varita Arcana, Agua Bendita, Reloj de Escarcha, Pez Cambiante, Esferas de Agua (antes Biblia; evol. Géiser
    Orbital).
  - Eléctrico: Anillo de Rayos, Arco Voltaico, Láser Pulsante, Dados Voltaicos (evol. Jackpot Voltaico).
  - Piedra: Ariete Rúnico, Martillo Sísmico, Égida Espejo.
  - Planta: Aguijones de Ámbar, Laurel, Hojas Cortantes (antes Munición; evol. Tormenta de Hojas, ahora con el Tomo).
  - Viento: Viento Cortante, Singularidad, Almas en Pena, Tajo Vendaval (antes Espada Triunfal; evol. Ojo del Huracán),
    Corriente Ascendente (antes Haz de Maná; evol. Tornado Celeste).
  - Pentáculo eliminado. Efectos e iconos rehechos con el aspecto de su elemento.
- Ataque de bestia: halo y partículas de su elemento en cada disparo e iconos con marco del elemento. Furia propia de
  cada bestia: aura, partículas, color, tamaño y forma distintos (el agua tiembla, el viento se inclina, la piedra
  crece más).
- **Retirado:** escenarios, enemigos y jefes clásicos (y sus tests), modos espejo e infinito, arcanas, oro, personajes
  y récords. Armas y pasivas se mantienen.
- Pendiente: enemigos nuevos por mundo; en modo de pruebas ya no se elige nivel ni bestia (se juega
  el siguiente nivel del mundo que se mire y con la bestia actual).

## Fase 5 · Los seis mundos ✔ (rehecha el 2026-12-16; sustituye a los mundos por zonas y la bruma)
- Avance (2026-12-16): cada mundo tiene sus niveles. Los pasos llenan lo que cuesta el nivel siguiente y ahí se
  paran (lo que sobra se pierde); para seguir hay que superarlo en una partida, que solo se puede empezar con esos
  pasos completos. Cada partida guarda los pasos que llevaba el día para ordenar la victoria frente a ellos.
- Mapa interior (2026-12-16): un solo camino de 21 niveles; el 21 es el jefe final (arena con pilares y runas) y el 22
  es un contador infinito que muestra el nivel. Recompensa visual por seguir: medallas en los niveles 30, 50, 75, 100,
  150, 200, 300 y 500, que tiñen el contador. Con los seis mundos abiertos la niebla se despeja entre las islas y las
  sigue rodeando.
- Crías de las seis bestias (`beast/beasts.ts`; la de fuego es el zorro): ajolote de agua, pollito de rayos,
  armadillo de roca con cristal, cervatillo de musgo y planeador sobre una nube. En partida ya se juega con la cría
  (`beast/runSprite.ts`). Joven y forma final de cada una (Ondulín/Leviamar, Voltín/Tronarca, Cantorín/Basaltón,
  Retoñín/Silvano, Brisín/Vendaval), con aura propia de su elemento y sus cuatro niveles.
- Seis bestias y seis huevos, cada uno con su dibujo propio: fuego (llamas y ascuas), agua (olas y burbujas),
  electricidad (rayo que parpadea), piedra (placas de roca y cristal), planta (hojas, enredadera y flor) y viento
  (remolinos y plumas). El huevo blanco antiguo pasa a ser el de viento; el negro desaparece (pasa a fuego).
- **Mapa general** (`ui/map/Overview.tsx`): archipiélago sin bordes con los seis mundos repartidos sin filas ni
  columnas, cada uno con su bioma y su monumento. Los cerrados, bajo una niebla densa e irregular; al vencer un jefe
  final la niebla se retira despacio y la cámara viaja al mundo nuevo. Zoom y arrastre; al tocar un mundo se entra.
- **Mundos** (`core/map.ts`, `ui/map/WorldMap.tsx`): el primero es el del huevo elegido; después, el resto en orden
  (fuego, agua, electricidad, piedra, planta, viento). Tierras de Ceniza, Lagos Cantores, Cumbres de Tormenta, Picos de
  Cuarzo, Bosque Raíz e Islas del Viento. Cada uno es un recorrido de niveles sin final, en todas direcciones, que se
  genera a medida que se avanza (16 niveles por delante); cada 7 niveles el camino se abre en 2–3 carriles y se vuelve
  a juntar (se elige tocando; asientos `unlock:sN:route:<n>`). Niebla del color del mundo que solo deja ver lo
  recorrido y lo que se abre delante.
- Niveles 7 y 14: santuarios. Nivel 21: **jefe final de mundo** (abre el siguiente mundo y su huevo). Después, el
  mismo jefe vuelve cada 7 niveles (28, 35…) como modo infinito; el mundo nunca se cierra.
- Coste: 2.500 + 500·mundo pasos, 300 más por nivel hasta el 40 y 120 más desde ahí; los jefes, ×1,5. Unos 125.000
  pasos hasta el jefe final del primer mundo y 180.000 en el sexto (unos cuatro meses a 8.000 pasos diarios).
- **Mundo activo**: los pasos solo avanzan en el mundo elegido (asientos `unlock:sN:active:<n>` con los pasos que ya
  llevaba ese día, que se quedan en el anterior). Cada mundo guarda su progreso. Las partidas se juegan en el
  escenario del mundo activo.
- Mientras no haya combates, los jefes se superan con pasos. **Escenarios** (`game/content/worlds.ts`): seis nuevos,
  con su suelo, adornos y partículas, marcados `peaceful`: sin enemigos de ningún tipo; se explora con la bestia y
  sus armas y se sale desde la pausa.
- Modo desarrollador (panel «Dev · mapa»): abrir mundos, cambiar el activo, entrar en cualquiera, pasos de más,
  completar nivel, vencer al próximo jefe, repetir la niebla y las celebraciones, y explorar cualquier escenario
  (también desde Jugar).

## Fase 6 · Resto de bestias
- Agua, electricidad, piedra, planta y viento: cría, joven y forma final con su aura, y sus efectos elementales en
  las partidas. Hasta entonces, todos los huevos eclosionan en el zorro. Pantalla para cambiar de bestia activa.

## Fase 6b · Enemigos de los seis mundos (después de la fase 6)
Por mundo: 3 enemigos normales (los habituales), 2 élite (más grandes y peligrosos), 1 jefe de nivel y 1 jefe final
de mundo exclusivo. Al llegar, los escenarios dejan de ser `peaceful` y los jefes del mapa pasan a exigir ganarles.

Reglas actuales de aparición, que se respetarán (comprobadas en el código, sin cambiarlas):
- **Jefe de escenario** (`stage.boss`, el futuro jefe de nivel): `MAP_BOSSES` en `sim/world.ts`: de 4 a 7 por partida
  (sorteado con la semilla), en segundos al azar entre el minuto 2 y el 14; antes del minuto 10, dos no salen a menos
  de 60 s. Como mucho 2 vivos a la vez. En el modo infinito (tras el minuto 15), de 12 a 18 por vuelta y hasta 3 vivos.
- **Jefe de ciclo** (cada 7 niveles de partida, `isBossLevel` en `content/bosses.ts`): uno por partida, en un segundo
  al azar entre el minuto 8 y el 13, rotando entre 10 jefes. Su papel lo tomará el jefe final de mundo.
- La Muerte aparece en el minuto 15 (en los niveles de jefe, tras abrir su cofre).

## Fase 7 · Pulido
- Aviso nocturno (racha en peligro), logros, sonidos de evolución, ajustes finales.

## Cambios del 2026-12-17

- **Cierre diario:** la racha, el crecimiento (evoluciones) y el ADN de los hábitos se procesan al cerrarse el día
  (00:00, o al abrir la app después). Todo se recalcula desde el historial, así que un día nunca cuenta dos veces.
- **Reto:** cada hábito diario o semanal es una unidad; un semanal aporta como mucho una al día.
- **Escudos:** también en los semanales (3 semanas completas seguidas → 1 escudo, máx. 1).
- **ADN:** 1 por hábito diario cumplido y 1 por día en que se registra alguna porción de un semanal. Cofres: el 15 %
  (antes 30 %; ver «Balance») da de 1 a 5 al azar, sin relación con el enemigo (tope 15 por partida). Niveles: 2; el 7 y el 14, 7; el 21, 17.
- **Mundos:** terminan en el 21 (se quitan el contador del 22, las medallas y la esencia). Los pasos van solo al
  mundo activo; al completar el mundo activo y abrirse otro, los pasos pasan solos al nuevo.
- **Isla del Infinito** (src/game/content/island.ts): se abre al vencer al jefe del sexto mundo. Altar de 999 niveles
  sin pasos, cada uno en un mundo al azar; dureza según la curva de los mundos (ver «Balance»); cada 7 niveles, jefes
  (de 1 a 6, como mucho 3 a la vez). ADN por nivel: de 2 a 5 al azar, +5 cada 7.

## Balance del 2026-12-17

Medido con el bot (frontera = dureza a la que gana la mitad de las veces) y con un modelo en papel del jugador típico:
4 ADN/día de hábitos, 1–2 partidas al día (energía: 1 por hábito, máx. 3), ~6 pasos de 8.000 al día.

- **Dentro de la partida:** igual que en main (sim/core.ts `RAMP`, oleadas, élites, jefes de ciclo). Con 4 armas
  la bestia (que sube con el nivel) hace ~80 % del daño, así que no hacía falta tocar la curva por minutos.
- **Entre partidas:** una sola curva, H = 1·(1 + A/10)^0,42, con A = 21·mundo + nivel (isla: 126 + 1,25·nivel).
  Vida ×H, daño ×(1 + (H−1)/3). De 1,0 en el primer nivel a ~3,3 al final del sexto mundo y ~6,3 en el nivel 500 de
  la isla. Sustituye al ×1…×6 por mundo, que dejaba los dos primeros triviales y los últimos imposibles.
- **Mundos y bestias:** cada escenario y cada bestia tienen su factor (worlds.ts `HARDNESS`, run.ts
  `BEAST_HARDNESS`), medido con el bot, porque costaban hasta 3,7 veces más unos que otros.
- **Jefes:** vida 22.000 (hito) y 18.000 (jefe del mundo; sale en su vuelta 1, +25 %: 22.500); antes 330.000/480.000, que el bot
  no tumbaba ni a un cuarto de dureza. Los niveles con jefe llevan ×0,5 de dureza (`BOSS_HARDNESS`) y aun así quedan más
  duros que uno normal. En la isla los jefes se reparten la vida (6 jefes = 1,7 veces uno), +1 jefe cada 140
  niveles y vuelta 1 como mucho.
- **Mejoras de ADN:** vida +8 %, poder +8 %, garra +12 %, armadura +0,6; coste ~12 el primero, ~110 el quinto,
  ~270 el décimo (exponente 1,35–1,4). Su efecto en la frontera es ~raíz cuadrada (la partida se pierde por aguante).
- **ADN:** se mantienen las reglas (niveles 2/7/17, isla 2–5 y +5 cada 7, cofres tope 15); solo baja la
  probabilidad de ADN en cofre al 15 % (≈5–6 por partida ganada, ~2 en perdida), en línea con los hábitos.
- **Calendario esperado:** cada mundo ~18–21 días (lo marcan los pasos), fin del sexto ~día 120; isla nivel 100
  ~día 260, 300 ~día 620, 500 ~3 años. Niveles normales a ~75–80 % de la frontera del jugador típico (se ganan
  ~8 de cada 10 jugando bien); los de jefe, más justos.

