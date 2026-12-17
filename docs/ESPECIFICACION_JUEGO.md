# Especificación · La Bestia

Documento de referencia sacado del código real (rama `la-bestia`, árbol de trabajo sin commitear, 17/12/2026). Donde el código y `docs/ROADMAP_JUEGO.md` difieren, manda el código y la diferencia se anota en la sección 6. Rutas relativas a `src/`.

---

## 1. Bucle del juego

### 1.1 Qué hace el usuario cada día

1. **Cumple hábitos** (`habits/core/habits.ts`). Cada hábito cumplido da **1 de energía y 1 de ADN** en el momento (`economy.ts: habitGainsByDay`):
   - Diario de construir: el mismo día. Diario de reducir: al cerrar el día, si no se pasó del límite.
   - Semanal de construir: cada porción registrada. Semanal de reducir: el día siguiente al cierre de la semana.
2. **Cumple el reto diario de la bestia** (`core/beast.ts`): al menos el 60 % (`GOAL_SHARE`, elegible) de los hábitos **diarios** del día. Un día cumplido = +1 de racha y +1 de crecimiento de la bestia activa. Los semanales no cuentan; un día sin hábitos diarios es neutro.
3. **Camina** (asientos `steps`, enviados por el atajo de iOS, `docs/ATAJO_PASOS_IOS.md`). Los pasos solo avanzan en el **mundo activo** y llenan el coste del siguiente nivel (`core/map.ts`).
4. **Juega** desde el botón Jugar del mapa cuando los pasos del nivel están completos y queda energía: una partida de supervivencia en el nivel siguiente del mundo activo.
5. **Gasta ADN** en la pestaña Mejoras (fuerza permanente de la bestia).

Pestañas: Hoy · Bestia · Mapa · Mejoras · Progreso (`ui/HabitsLayout.tsx`). Rutas ocultas: `bestia-lab`, `sprites` (solo con `devTools`).

### 1.2 Crecimiento de la bestia

- Al entrar por primera vez se **elige un huevo** (6 elementos) solo por su color. Se empieza de cero: todo cuenta desde ese día. Asientos `unlock:sN:beast:<n>`.
- **Escalera** (`LADDER`, en días de crecimiento): huevo 0 · cría 3 · joven 7 · adulta 30 · aura 45 / 100 / 200 / 365 (rojo, azul, morado, blanco).
- El huevo eclosiona a los 3 días seguidos; fallar con huevo reinicia la cuenta. Mientras es huevo no se puede jugar. Tras eclosionar, lo más bajo es la cría.
- **Fallar un día** sin leña: racha a 0 y la bestia baja un peldaño; mientras recupera lo perdido, cada día cuenta doble.
- **Leña**: 1 cada 7 días cumplidos (máx. 2). Un día fallado la gasta y la racha sigue (día marcado `saved`).
- **Varias bestias**: cada una tiene su racha, mejor racha y crecimiento. Solo crece la activa (la elegida en el selector); las demás descansan sin ganar ni perder. La leña es del jugador. Nuevos huevos se obtienen al abrir mundos.
- Formas por elemento (joven / adulta): fuego Ascuín / Dracoígneo · agua Ondulín / Leviamar · eléctrica Voltín / Tronarca · piedra Cantorín / Basaltón · planta Retoñín / Silvano · viento Brisín / Vendaval. Nombres iniciales: Foxy, Marea, Chispa, Roca, Brote, Céfiro (editables).
- **Esencias** (`essenceOf`): 1 por cada nivel superado en el mundo de esa bestia **después** del jefe del 21. Cada una da +5 % de daño al ataque propio de la bestia (`ESSENCE_POWER`).

### 1.3 El mapa

- **6 mundos**, uno por elemento. El primero es el del huevo elegido; después, en orden fuego, agua, electricidad, piedra, planta, viento (`worldsFor`). Se abre el siguiente al **superar el nivel 21 (jefe final)** del anterior, y con él su huevo.
- Cada mundo es un camino de niveles ("nodos"): 1–20 normales, **7 y 14 santuarios/jefe de hito**, **21 jefe final del mundo**, y el **22 es un contador infinito** (niveles 22+). Medallas de maestría en los niveles 30, 50, 75, 100, 150, 200, 300 y 500 (Bronce … Leyenda).
- **Pasos por nivel** (`nodeCost`): `2.500 + 500·mundo + 300·min(nivel,40) + 120·max(0,nivel−40)`, ×1,5 en el jefe del 21. Lo que sobra al llenar el nivel **se pierde** hasta superarlo en partida.
- Cambiar de mundo activo guarda los pasos que ya llevaba ese día en el anterior (`unlock:sN:active:<n>`).
- Mundos: Tierras de Ceniza (fuego), Lagos Cantores (agua), Cumbres de Tormenta (eléctrico), Picos de Cuarzo (piedra), Bosque Raíz (planta), Islas del Viento (viento). Vista general con niebla densa; al vencer al jefe final la niebla se retira.
- Jefes: **cada 7 niveles** (7, 14, 28, 35…) sale el **jefe de hito**; en el **21** el **jefe del mundo**. El nivel 21 abre el siguiente mundo.

### 1.4 La partida (survivor)

- Duración: **15 minutos reales** (`RUN_SECONDS`). Las tablas de contenido están escritas para 30 min y el reloj corre ×2 (`TIMELINE`).
- Se empieza **sin armas**, solo con el **ataque propio de la bestia** (hueco fijo, no se purga ni se ofrece). 4 huecos de arma + 4 de pasiva (`MAX_WEAPONS/PASSIVES`), más extras por santuario.
- **Subir de nivel**: 3 opciones (arma nueva/mejora, pasiva, o curación si todo está al máximo). Las armas pueden pasar de su máximo (hasta 999) con mejoras de "sobrenivel" (dorado +1, celeste +10, prismático +25). El ataque de la bestia sube un nivel cada vez que sube el jugador.
- **Evoluciones**: arma al nivel máximo + pasiva(s) de la receta (a cualquier nivel, al máximo, o fusión con otra arma). Se evoluciona **al abrir un cofre**.
- **Cofres** (`CHEST`): los dan élites (tipo 1), jefes (tipo 2, doble si el jefe está enfurecido) y el jefe de hito/mundo (tipo 3). Al abrirlos, evolucionan lo que esté listo y, si no, mejoran objetos que ya se llevan; 1 mejora (68 %) o 2/3/4/5 (17/10/5/3 %); curan el 30 %. Nunca ocupan hueco nuevo.
- **Santuarios** (`SHRINES`): 4 por partida (entre 75 s y 14 min), duran 45 s; al pisarlos se elige una oferta con ventaja y coste (ver 3.6). Dos ofertas raras dan huecos extra o una evolución libre.
- **Modificador de partida** (uno al azar de 7) y **sucesos** (lluvia de meteoritos, eclipse con élites).
- **Furia** (`FURY`, por racha de bajas, no de días): tras 250 bajas seguidas (300 desde el min. 4, 350 desde el 7; recibir daño reinicia) se activa 6 s (se alarga +10 % por cada furia encadenada, máx. ×2): daño ×1,5, velocidad ×1,2, **inmune**, y el **ataque de la bestia hace ×3 de daño y ×3 de área** (`BEAST_FURY`).
- **Jefes de escenario** (`MAP_BOSSES`): 4–7 por partida entre los min. 2 y 14 (máx. 2 vivos; en el min. 10+ pueden coincidir); pueden salir enfurecidos o con escolta (17 % cada uno).
- **Veteranos** (champions) desde el min. 8 de tabla (1/8 de la población, ×3 vida). Élites cada 75 s de tabla; algunos con rasgo.
- **Fin**: al llegar al min. 15 sale **la Muerte** (no recibe daño, 2,2× tu velocidad, mata de un tajo cada 0,8 s, ignora defensas y anula revivir). **Se supera el nivel al llegar a ese punto** (y, en niveles de jefe, haber vencido al jefe y abierto su cofre: la Muerte no sale antes). Después la Muerte te mata, pero el nivel ya cuenta.
- **Perder** (morir antes del min. 15): la energía queda gastada y no se gana nada.

### 1.5 Qué se gana

| Recompensa | Origen |
|---|---|
| 1 energía + 1 ADN | cada hábito cumplido |
| ADN por nivel | `levelDna`: 2 por nivel superado, +5 si es múltiplo de 7, +10 extra el nivel 21 |
| Crecimiento / racha | día con el reto cumplido |
| Progreso en el mapa | pasos + superar el nivel en partida |
| Huevo nuevo + mundo | vencer el jefe del 21 |
| Esencias | niveles superados tras el 21 |
| Medallas | niveles 30, 50, 75… del mundo |

---

## 2. Recursos y sistemas

| Sistema | Para qué sirve | Reglas clave | Código |
|---|---|---|---|
| **Energía** | Gasolina de las partidas | Máx. 3 (`ENERGY_MAX`); empieza en 3; cada partida empezada gasta 1; el sobrante diario se puede gastar ese día | `economy.ts: energyOf` |
| **ADN** | Moneda de mejoras permanentes (por temporada) | 1 por hábito + `levelDna`; se gasta en Mejoras | `economy.ts`, `content/upgrades.ts` |
| **Pasos** | Mover a la bestia por el mapa | Solo el mundo activo; tope en el coste del nivel | `map.ts` |
| **Racha** | Medida de constancia; crece la bestia | Reto 60 %; fallo = a 0 y baja un peldaño | `beast.ts` |
| **Leña** | Salva un día fallado | 1 cada 7 días, máx. 2 | `beast.ts` |
| **Ayuda de vuelta** | Reenganchar tras una pausa | Pausa ≥ 14 días sin cumplir nada; fuerza 40 %→100 % (a los 60 días); 5 partidas con retirada 100/80/60/40/20 %; caduca a los 7 días; máx. +30 % XP y +20 % vida (solo en partida) | `comeback.ts` |
| **Afinidad** | Premia llevar armas de tu elemento | Armas (y sus evoluciones) del elemento de la bestia ×1,25 de daño; el ataque propio no | `elements.ts`, `sim/core.ts` |
| **Forma de la bestia** | Fuerza del ataque propio | ×1 cría, ×1,2 joven, ×1,4 adulta (`FORM_POWER`); la adulta arranca con el ataque ya evolucionado | `content/run.ts` |
| **Esencias** | Fuerza extra del ataque propio | +5 % cada una | `run.ts`, `map.ts` |
| **Furia** | Pico de poder por racha de bajas | Ver 1.4 | `variety.ts`, `sim/core.ts` |
| **Dificultad por mundo** | Escala el reto | Vida ×(1 + índice de mundo): ×1 … ×6; el daño sube solo un tercio de lo que sube la vida | `run.ts`, `difficulty.ts` |
| **Dificultad por nivel** | Escala el reto | `levelHp = 0,716·(1+L/47,2)^0,84·(1+(L−1)/90)^0,9`; el daño y la densidad (máx. ×1,3) salen de la vida | `difficulty.ts` |
| **Temporada** | Reinicia la progresión | `GAME_BUILD.season = 0` (desarrollo); al publicar, 1 | `release.ts` |

### Mejoras de ADN (`content/upgrades.ts`, todas hasta nivel 999)

Coste `3·base·nivel^exp`: nivel 1 cuesta 9–15, el 5 unos 130, el 10 unos 380.

| Mejora | Efecto por nivel |
|---|---|
| Vigor | +5 % vida máxima |
| Garras | +5 % daño |
| Agilidad | +velocidad con rendimiento decreciente (tope +50 %) |
| Piel dura | −0,5 de daño por golpe |
| Instinto | +8 % alcance de recogida |
| Ferocidad | +8 % daño del ataque de la bestia |
| Vínculo | +4 % duración de la furia |
| Hambre | +4 % experiencia |
| Segundo aliento | +1 resurrección por partida (coste exponencial ×4) |

Estadísticas base de la partida: vida 110, velocidad 62, recogida 30, crítico 5 % ×2.

---

## 3. Contenido

### 3.1 Ataques propios de la bestia (`content/weapons.ts: BEAST_DEFS`)

| Elemento | Ataque | Evolución (bestia adulta) | Daño base → evol. |
|---|---|---|---|
| Fuego | Aliento de Brasa: cono continuo, deja el suelo ardiendo | Aliento del Volcán | 6 → 15 |
| Agua | Gran Ola: ola que arrastra | Maremoto | 20 → 38 |
| Eléctrico | Jaula Tesla: pilones con vallas de rayos | Jaula de Tormenta | 10 → 24 |
| Piedra | Espinas de Cuarzo: pinchos en abanico | Estrella de Cuarzo | 26 → 44 |
| Planta | Raíces Voraces: atrapan y drenan vida | Jardín Voraz | 8 → 16 |
| Viento | Ojo del Tifón: cúpula que repele e implosiona | Corazón del Tifón | 10 → 24 |

### 3.2 Armas base (24) con su elemento (`content/elements.ts`) y evolución

| Elem. | Arma | Evolución | Receta |
|---|---|---|---|
| Fuego | Látigo | Látigo Carmesí | Corazón de roble |
| Fuego | Llamas Rúnicas | Círculo Infernal | Caja de engranajes al máx. |
| Fuego | Mecha Detonante | Sendero Volcánico | Piedra de afilar |
| Fuego | Aura | Aura Devoradora | Hierba vital |
| Agua | Varita Arcana | Varita Celeste | Reloj de arena |
| Agua | Agua Bendita | Marea Sagrada | Piedra imán |
| Agua | Reloj de Escarcha | Fin de los Tiempos | Sortija lunar + solar al máx. |
| Agua | Esferas de Agua | Géiser Orbital | Vela eterna |
| Agua | Pez Cambiante (6 formas) | Banco de Peces | sin pasiva, al máx. de su forma |
| Eléctrico | Anillo de Rayos | Tormenta Eléctrica | Cuerno gemelo |
| Eléctrico | Arco Voltaico | Juicio en Cadena | Cuerno gemelo |
| Eléctrico | Láser Pulsante | Tempestad Láser | Reloj de arena al máx. |
| Eléctrico | Dados Voltaicos | Jackpot Voltaico | Corazón volátil |
| Piedra | Ariete Rúnico | Prensa de Runas | Lente ancha |
| Piedra | Martillo Sísmico | Cataclismo Solar | Coraza de escamas |
| Piedra | Égida Espejo | Bastión Prismático | Coraza de escamas |
| Planta | Aguijones de Ámbar | Colmena Estallante | Pluma de halcón |
| Planta | Laurel | Manto Escarlata | Medalla del ocaso + aurora al máx. |
| Planta | Hojas Cortantes | Tormenta de Hojas | Tomo de sabiduría al máx. |
| Viento | Viento Cortante | Danza del Vendaval | fusión con Látigo Carmesí |
| Viento | Tajo Vendaval | Ojo del Huracán | Caja de engranajes al máx. |
| Viento | Almas en Pena | Legión de Ánimas | Pastel de Miel al máx. |
| Viento | Singularidad | Horizonte de Sucesos | Piedra imán |
| Viento | Corriente Ascendente | Tornado Celeste | Tótem maldito |

Cada arma tiene 7 niveles de mejora más sobrenivel; las evoluciones no tienen niveles.

### 3.3 Pasivas (19, `content/passives.ts`)

| Pasiva | Efecto (nivel 1) | Máx. |
|---|---|---|
| Piedra de afilar | +10 % daño | 5 |
| Reloj de arena | ataques −8 % de enfriamiento | 5 |
| Lente ancha | +10 % área | 5 |
| Corazón de roble | +20 % vida | 5 |
| Hierba vital | +0,2 vida/s | 5 |
| Piedra imán | +50 % recogida (+25 % luego) | 5 |
| Tomo de sabiduría | +8 % experiencia | 5 |
| Coraza de escamas | +1 armadura, +10 % daño devuelto | 5 |
| Pluma de halcón | +10 % vel. proyectiles | 5 |
| Vela eterna | +10 % duración | 5 |
| Cuerno gemelo | +1 proyectil por arma | 2 |
| Corazón volátil | +7 % de que los abatidos estallen | 5 |
| Tótem maldito | +10 % maldición (enemigos más duros) | 5 |
| Pastel de Miel | +1 resurrección (media vida) | 2 |
| Sortija lunar / solar | área+duración / maldición, desde nv. 2 | 9 |
| Medalla del ocaso / aurora | vida+regen / maldición, desde nv. 2 | 9 |
| Caja de engranajes | +4 % daño, área, duración y vel.; al nv. 5, +100 % maldición | 5 |

Las pasivas no tienen elemento. Todas las pasivas aparecen en alguna receta.

### 3.4 Enemigos por mundo (`content/worlds.ts`, comportamiento en `sim/world.ts`)

Cada mundo: 3 normales, 2 élites (dan cofre), crías opcionales, jefe de nivel, jefe de hito y jefe del mundo. Vida normal 5–28, élite 100–200; jefe de nivel ~20k; hito 330k; mundo 480k (base, antes de escalar). Todos los ataques se avisan con círculo, corona o línea.

| Mundo | Normales (mecánica) | Élites (mecánica) |
|---|---|---|
| Fuego | Chispa de ceniza (se hincha y estalla), Babosa de lava (deja charcos), Escupebrasas (bolas en parábola) | Sabueso de magma (salta a un punto marcado), Gólem de obsidiana (anillo de fuego con hueco) |
| Agua | Gotita (se parte en dos), Cangrejo (de lado y pinza), Pez globo (8 espinas) | Tiburón (se sumerge y muerde), Tortuga de coral (caparazón invulnerable al 25 %) |
| Eléctrico | Chispita (destellos), Escarabajo bobina (embiste en zigzag), Orbe estático (descarga circular) | Halcón del trueno (picado por línea avisada), Gólem tesla (rayo largo) |
| Piedra | Guijarro (rueda), Topo minero (enterrado, emerge bajo ti), Murciélago de cuarzo (muerde y huye) | Geoda viviente (cristales en cruz), Gólem de roca (pisotón con ondas) |
| Planta | Brote (emboscada), Escarabajo hoja (embiste; se parte en larvas), Vaina espinosa (nubes de esporas) | Ent joven (raíces que frenan), Planta carnívora (atrae y muerde) |
| Viento | Nubecilla (empuja), Gaviota (pasadas rasantes), Plumilla arquera (plumas boomerang) | Ciclón vivo (aparta de lado, corrientes), Grifo (vuela y cae en picado) |

### 3.5 Jefes por mundo (`content/worlds.ts`, `sim/bosses.ts`)

Ataques base de cada jefe; "avanz." se añade desde la segunda vuelta (`round ≥ 1`; el jefe del mundo ya las lleva en el 21). El jefe de hito sube +25 % de vida y +10 % de daño por vuelta (vuelta = nivel ÷ 22).

| Mundo | Jefe de nivel (4–7 por partida) | Jefe de hito (7, 14, 28…) | Jefe del mundo (nivel 21) |
|---|---|---|---|
| Fuego | Señor de la Pira: muro de fuego, erupción | Fénix Ceniciento: picado, rescoldos, renace en huevo al 30 %; avanz. llamarada | Magmarca: meteoros, suelo de lava (zona segura), géiseres; avanz. ríos de lava |
| Agua | Kraken del Lago: tentáculos, burbujas | Hidra de las Mareas: cabezas, latigazos, zambullida; avanz. colmillos | Leviaria: ola, gravedad, espiral; avanz. aguacero |
| Eléctrico | Centinela Voltio: prisma, arco | Mago de la Tormenta: clones, teletransporte, descargas; avanz. pararrayos | Voltarca: láser, relojería, tormenta de rayos; avanz. eco |
| Piedra | Rey Gárgola: muro, pasillo | Coloso de Granito: terremoto, pisotones, puñetazo; avanz. jaula | Gólmorak: esquirlas, desprendimiento, agujas en damero; avanz. rocas rodantes |
| Planta | Guardián del Bosque: raíces, bellota | Madre Espora: charcos, contagio, miasma; avanz. esporas | Silvaterra: huevos, nidada, anillo de espinas; avanz. nido |
| Viento | Señor del Vendaval: barrido, cruce | Caballero del Céfiro: estocadas, espadas, ciclón; avanz. corriente descendente | Aeloria: tempestad, vendaval, burbujas lentas; avanz. rebobinado |

Variantes de jefe de nivel: enfurecido (+30 % velocidad, ataca 40 % más a menudo, +20 % vida, 2.º cofre) o con escolta (6 veteranos).

### 3.6 Variedad (`content/variety.ts`)

- **Modificadores** (1 por partida): Luna de sangre (+30 % daño enemigo, +30 % XP), Niebla (poca visión, +25 % XP), Bendición (cofre inicial, +15 % vida enemiga), Enjambre (+40 % enemigos, −25 % vida), Cañón de cristal (+30 % daño, −30 % vida), Gigantes (+40 % vida, +35 % XP), Frenesí (enemigos +20 % velocidad, tú +15 %).
- **Sucesos**: Lluvia de meteoritos (10 s, daña a todos) y Eclipse (20 s de oscuridad con más enemigos y 3 élites).
- **Santuarios**: 29 ofertas de "ganas X, pierdes Y" (pacto de sangre, cofre maldito, sabiduría prohibida, fuente sagrada, etc.); 3 raras (arma libre 7 %, evolución libre 2 %, hueco extra 12 %).
- **Rasgos de élite**: Acorazado, Divisible, Charcos, Saltarín, Sanador.
- **Eliminar** (purga): 1 de cada 5 partidas ofrece una vez quitar armas/pasivas (niveles 8–37).
- **Recogibles**: experiencia, corazón (cura), imán, cofre.

---

## 4. Datos y sincronización

Todo se **deduce reproduciendo el historial** (`ledger`), sin saldos guardados: energía, ADN, mundos, pasos, bestia. Los asientos del juego llevan temporada (`run:s0:5`, `upgrade:s0:might:3`, `unlock:s0:beast:2`, `unlock:s0:active:3`). Los ids son deterministas, así que dos dispositivos sin conexión generan el mismo asiento. Una partida en curso se guarda como copia local para continuar (`saveRunSnapshot`); desde otro dispositivo solo se puede "cerrar partida" (cuenta como gastada).

Modo desarrollador (`GAME_BUILD.devTools = true`): todo desbloqueado, partidas ilimitadas sin registrar, hábitos de demostración, panel de mapa.

---

## 5. Estado del contenido

Hecho: 6 mundos con enemigos, élites, jefes (3 por mundo) y sus ~60 patrones de ataque; 6 bestias con cría/joven/adulta y aura; 6 ataques propios con versión evolucionada; 24 armas con evolución; mapa general y de mundo; animaciones de entrada; sonido.

---

## 6. Lo que falta o no encaja

Prioridad **P1** = bloquea publicar o engaña al jugador; **P2** = incoherencia visible o deuda que estorba; **P3** = limpieza.

### P1

1. **Modo de desarrollo activo.** `GAME_BUILD.devTools = true` y `season = 0` (`habits/core/release.ts`). Antes de publicar: `false` y temporada 1. Sugerencia: añadir un test que falle si `devTools` es `true` en una rama de publicación.
2. **Equilibrio sin verificar.** Se borraron los estudios de `habits/balance/*` (`dps`, `ttk`, `frontier`, `pace`, `bosses`…), pero `DIFFICULTY`, `BOSS_TUNING`, `PRICE` y los comentarios de `difficulty.ts` siguen hablando de la "frontera medida" para un sistema que ya no existe (un nivel al día, intentos, oro). Además:
   - El jefe de hito tiene 330.000 de vida desde el nivel 7 y el del mundo 480.000, frente a ~20.000 del jefe de nivel.
   - Los mundos escalan la vida ×(1 + índice): el 6.º mundo es ×6 con el mismo arsenal inicial.
   - El ataque propio de la bestia sube de nivel con el jugador hasta 999 y se multiplica por forma, esencias, Ferocidad y furia ×3: es la principal fuente de daño y se detecta demasiado fuerte.
   - Sugerencia: recuperar un estudio mínimo con `sim/bot.ts` (hoy solo lo usan tests) sobre un nivel por mundo, bajar el daño base de los ataques de bestia y recalibrar `FORM_POWER`.
3. **Esencias y afinidad sin explicar en la UI.** No hay ningún texto de esencias (`ui/` no las muestra; solo se calculan en `usePlay.tsx`) ni de la afinidad del 25 %. El jugador no sabe que superar niveles tras el 21 mejora su ataque, ni que las armas de su elemento pegan más. Sugerencia: mostrar esencias en la pestaña Bestia y marcar con el elemento las ofertas de armas en la subida de nivel.
4. **Perder no da nada.** Morir antes del min. 15 gasta la energía y no da ADN ni progreso; el ADN solo llega al ganar (`finishRun` → `levelDna`). Con la dificultad actual puede ser frustrante. Sugerencia: pequeño ADN por minuto sobrevivido o por jefes de nivel derrotados, o devolver la energía si se llegó a cierto minuto.

### P2

5. **Dos sistemas de rachas con reglas distintas.** El hábito tiene su "día libre" (`core/rewards.ts`, `SHIELD_EVERY = 3`, mostrado en `HabitPage`) y la bestia tiene la "leña" (7 días, máx. 2). La racha del hábito no influye en el juego. Sugerencia: eliminar el día libre del hábito o unificarlo con la leña; al menos explicar la diferencia.
6. **Energía casi decorativa.** Se gana 1 por hábito, tope 3 y el sobrante se pierde; el límite real de partidas es el coste en pasos (~1 nivel al día). Sugerencia: confirmar que la energía debe limitar algo (o subir el tope / hacerla acumulable) y explicarlo junto al botón Jugar.
10. **Elementos desiguales.** Armas base: fuego 4, agua 5, eléctrico 4, piedra 3, planta 3, viento 5. Con la afinidad del 25 %, piedra y planta tienen menos donde elegir. Sugerencia: añadir una arma a piedra y a planta o repartir mejor (p. ej. Singularidad a piedra).
11. **Roadmap desactualizado respecto al código.** `docs/ROADMAP_JUEGO.md` dice: forma ×1,3/×1,6 y +10 % por esencia (código: 1,2/1,4 y +5 %); evoluciones de bestia "Garra Infernal, Marea de Burbujas…" (código: Aliento del Volcán, Maremoto, Jaula de Tormenta…); Fase 6 y 6b como pendientes (ya hechas: bestias, ataques, enemigos); "el mismo jefe vuelve cada 7 niveles" (en el código el 28, 35… usan el **jefe de hito**, no el del mundo); caminos que se bifurcan con `unlock:sN:route` (el árbol de trabajo tiene un solo camino; HEAD sí tenía `route:` y se quitó sin commitear: confirmar que es intencionado).
13. **Comentarios de jefes con nombres antiguos** en `sim/bosses.ts` (Roble Anciano, Rey del Pantano, Señor de los Huesos, Titán de Cristal, Señor de la Plaga, Caballero Espectral, Fauces del Abismo, Tejedora del Tiempo, Dragón del Eclipse…) y la cabecera "10 jefes rotando". Y `content/bosses.ts`: `CYCLE_BOSS_WINDOW` habla de "minutos 9 a 12", pero son los segundos 8–13 min.
14. **Desajuste de calibración de ADN.** El texto de `PRICE` habla de "8–10 ADN al día con 6 hábitos": en la práctica son ~6 (hábitos) + ~2 (nivel). No es grave, pero los precios 9–15 del primer nivel y ~130 del 5.º se calcularon para el ritmo viejo.

### P3 (limpieza)

15. **Restos de la economía antigua (casi resueltos).** Ya no existen `evaluateRewards`, `points`, `totalPointsEarned`, `bestTime`, `passedLevel` ni `legacy`. Quedan por la base de datos (no se tocan): `LedgerEntry.gold`, el tipo de asiento `habit_reward` (histórico, solo se acepta al cargar) y las columnas `habit_profile.character`/`stage`, que el código ya no lee ni escribe.
19. **Nomenclatura "Frenesí".** Es a la vez un modificador de partida y, en el roadmap, el antiguo nombre de la furia. Renombrar uno para no mezclarlos.
20. **Pendiente del roadmap:** guardar la exigencia del reto en el perfil (hoy por dispositivo); aviso nocturno de racha en peligro; logros y sonidos de evolución (fase 7).

### Cosas no comprobadas

- Si el modificador de partida, los santuarios y los sucesos se explican en el HUD (no se leyó `GameScreen.tsx` entero).
- Equilibrio numérico real de cualquier arma o jefe (no se ejecutó ninguna partida ni test).
- Que todos los iconos del catálogo existan: se comprobaron por nombre en `sprites/` y `hires/` y no falta ninguno.
