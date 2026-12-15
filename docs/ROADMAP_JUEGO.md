# Roadmap · La Última Lumbre (definitivo)

Fusión del juego actual, el roadmap anterior y la propuesta Lumbre. Es el documento de referencia para implementar
fase a fase: cada fase se puede publicar y usar sola. Propuesta visual: artefacto «La Última Lumbre».

---

## 0. Decisiones tomadas

| Tema | Decisión |
|---|---|
| Arte | **Todo lo dibuja Claude** (sin presupuesto). Nada de packs de pago |
| Edificios | **Sí dan ventaja en las partidas**, moderada |
| Personajes | **Se rescatan en el mapa**. No se compran con oro (salvo el inicial, que es gratis) |
| Progreso del juego | **Temporada nueva desde cero**: niveles, oro, personajes, escenarios y partidas |
| Mejoras de pasos | **Se conservan**: los pasos siguen dando puntos para las mejoras permanentes (el mapa no los gasta) |
| Hábitos | **Se conservan** hábitos, historial y rachas. Nada de esto se toca |
| Intentos | Máximo 3 guardados; lo que sobra, **llaves** (3 llaves = 1 cofre) |
| Racha | **Días de paz**: cuenta un día si cumples tu reto (N hábitos diarios elegidos por ti; los semanales no cuentan). Leña = días libres. Si fallas sin leña, bajas al **inicio del escalón anterior** |
| Racha y poder | La racha da **aura, cambios en la aldea y suerte en los cofres**, nunca daño ni vida |
| Cofres | Cuatro rarezas, cada una con su aspecto y su apertura, cada vez más espectaculares |
| Partidas | **Rápida** (5 min, botín) y **completa** (15 min, sube de nivel) |
| Menú | **5 pestañas**: Hoy · Aldea · Mapa · Botín · Progreso |
| Calidad visual | Pulido de verdad: luz dinámica, bruma, partículas, animación, transiciones. Nada de formas geométricas sueltas |
| Oro | Se gana mucho (~100.000 por partida en niveles altos): los precios van en «partidas de oro» (`G`) |

## 1. Visión

> Tu juego de siempre, dentro de una aldea que vive de tus hábitos. Las partidas de supervivencia se quedan;
> alrededor crece un mundo que se ilumina cuando eres constante y que la bruma invade cuando lo dejas.

```
Hábitos ──┬─► Edificios encendidos ──► Ventajas en la partida
          ├─► Intentos (máx. 3) ──► Partida ──► Cofre de botín ──► Reliquias
          │        └─ sobrante ──► Llaves (3 = cofre)
          └─► Días de paz ──► Aldea viva + aura + suerte en cofres
Pasos ────┬─► Puntos ──► Mejoras permanentes (como ahora)
          └─► Mapa de la bruma ──► Oro, cofres, santuarios, regiones, personajes rescatados
Semanales ──► Luna llena (jefe del domingo)
```

Un día: por la mañana el explorador revela lo que caminaste → durante el día cada hábito enciende su edificio →
por la tarde una salida a la bruma (rápida o completa) → cofre → por la noche, un día más de paz (o aviso si peligra).

## 2. Fases

| Fase | Contenido | Tamaño |
|---|---|---|
| 0 | Temporada nueva, datos y medición del oro | Pequeño |
| 1 | Motor visual: luz, bruma, partículas y guía de arte | Medio |
| 2 | Menú de 5 pestañas, intentos con tope y llaves | Medio |
| 3 | La aldea y los días de paz | Grande |
| 4 | Edificios en las partidas y partidas rápidas | Medio |
| 5 | Cofres de botín y reliquias | Grande |
| 6 | Mapa de la bruma y rescate de personajes | Grande |
| 7 | Luna llena, aviso nocturno y secretos | Medio |

---

## Fase 0 · Temporada nueva, datos y oro

### 0.1 Temporada 1
`src/habits/core/release.ts` ya separa el juego por temporadas: los asientos de otra temporada se ignoran, y los
puntos y mejoras **no dependen de la temporada**. Al lanzar:
- `GAME_BUILD.season = 1` y `startsOn = <día de lanzamiento>`.
- Se reinician: nivel, oro, partidas, personajes y escenarios desbloqueados.
- Se conservan: puntos de pasos y mejoras permanentes, hábitos, registros, recompensas y rachas.
- **Arranque**: empiezas con **3 intentos**, y los intentos disponibles que tuvieras en la temporada 0 pasan a ser
  **llaves** 1 a 1 (así empiezas con cofres que abrir). *Supuesto: si prefieres empezar sin llaves, se quita.*
- Los días de paz se calculan con **todo tu historial** de hábitos: si ya llevas racha, empiezas con ella.

### 0.2 Medir el oro
Sacar de `habit_ledger` (asientos `run_result`) el oro por partida según el nivel (mediana y percentil 90) y las
partidas por semana. Con eso se define **`G` = oro de referencia de una partida en tu nivel**
(`levelGold(nivel)` × oro base medido). Todos los precios nuevos van en `G` y se redondean a números bonitos.

Estudio `src/habits/balance/gold.study.test.ts` (2 partidas al día): en 1 mes, 3.er hueco de reliquia y ~3
reliquias en ★3; todas al máximo, más de 1 año; siempre algo que comprar en los próximos 2–5 días.

### 0.3 Datos (una migración, idempotente)
```sql
alter table public.habits        add column if not exists building text;            -- tipo de edificio
alter table public.habit_profile add column if not exists streak_goals jsonb not null default '[]';
alter table public.habit_profile add column if not exists relics text[] not null default '{}';
alter table public.habit_profile add column if not exists map_target text;           -- casilla destino del explorador
alter table public.habit_profile add column if not exists decor jsonb not null default '{}';
alter table public.habit_profile add column if not exists streak_cache jsonb;        -- para el aviso nocturno
alter table public.habit_ledger drop constraint if exists habit_ledger_kind_check;
alter table public.habit_ledger add constraint habit_ledger_kind_check check (kind in (
  'habit_reward','run_start','run_result','upgrade','unlock','steps','chest_open','relic_upgrade','map_claim'));
```
- `src/habits/core/model.ts`: `habit.building` (enum, nullable: sin elegir = se deduce del nombre o «Hogar»),
  `profile.streakGoals` (`{since, value}[]`, como los objetivos: cambiarlo no reescribe el pasado),
  `profile.relics`, `profile.mapTarget`, `profile.decor`, `profile.streakCache`; tipos nuevos del ledger.
- `src/habits/adapters/supabaseHabits.ts`: leer y escribir lo nuevo. Revisar `supabase/functions/tasky-mcp`.
- Todos los ids nuevos llevan la temporada: `chest:s1:…`, `relicup:s1:…`, `map:s1:…`.

---

## Fase 1 · Motor visual y guía de arte

Todo el arte lo hago yo, así que el acabado depende de **un estilo coherente** y de **un motor de efectos** que se
use en todas partes. Esta fase no añade juego: prepara las herramientas.

### 1.1 Guía de arte (`docs/ARTE.md`, corta)
- **Pixel art** en el formato actual (texto en `src/game/sprites/art/*.ts`, rasterizado a atlas).
- Tamaños: personajes y monstruos como ahora (16–28 px); **edificios 48×48**; casillas del mapa 24×24 (hexágonos);
  cofres 32×32; iconos de reliquia 16×16; marcos de interfaz en 9 trozos.
- **Paleta**: ampliar `PALETTE` (`src/game/sprites/data.ts`) con **rampas de material** de 4–5 tonos (madera,
  piedra, tejado, hierba, bruma, oro, obsidiana) y una luz fija desde arriba a la izquierda: cada forma con tono
  base, sombra, brillo y contorno.
- **Animación**: 2–4 fotogramas en lo vivo (banderas, humo, llamas, aldeanos), parpadeo de ventanas.
- Herramienta de revisión: `SpritesPage` (ya existe) con fondo claro/oscuro, ×4 y la luz aplicada.

### 1.2 Motor de luz y atmósfera (`src/game/fx/light.ts`, `atmosphere.ts`)
Lo mismo que se ve en el artefacto, reutilizable en la aldea, el mapa, los cofres y las partidas:
- **Capa de oscuridad** con huecos de luz radiales (hogueras, faroles, aura, hechizos) y **brillo aditivo** de color.
- **Bruma**: bandas que se desplazan en capas (parallax), más densa lejos de la luz.
- **Partículas**: chispas, brasas, luciérnagas, polvo, confeti, con un presupuesto por dispositivo.
- **Cielo**: degradado, estrellas que titilan, luna, auroras.
- **Juice**: temblor de pantalla, destellos, aparición con rebote, números que saltan.
- En las partidas: luz alrededor del héroe y de los efectos de las armas en los escenarios de noche (opcional por escenario).
- Rendimiento: detectar FPS y bajar partículas; `prefers-reduced-motion` = sin temblor y animaciones cortas.

### 1.3 Interfaz
- Marcos y botones en pixel art (9 trozos), tipografía Pixelify Sans (ya está), iconos propios.
- Transiciones entre pestañas, contadores que suben animados, insignias que laten.

---

## Fase 2 · Menú de 5 pestañas, intentos con tope y llaves

### 2.1 Pestañas

| Pestaña | Ruta | Contenido | Sale de |
|---|---|---|---|
| **Hoy** | `/habits` | Hábitos de hoy y de la semana. Arriba, franja con la aldea en pequeño, días de paz, «Hoy 5/7», intentos y llaves | Hábitos |
| **Aldea** | `/habits/village` | La aldea a pantalla completa (fase 3) y la **salida a la bruma**: elegir personaje, reliquias, tipo de partida y jugar | Jugar |
| **Mapa** | `/habits/map` | Mapa de la bruma (fase 6) y, debajo, las **mejoras permanentes** (todo lo que dan los pasos) | Mejoras |
| **Botín** | `/habits/loot` | Cofres por abrir, colección de reliquias, mejoras de reliquias, decoración de la aldea | nueva |
| **Progreso** | `/habits/progress` | Subpestañas: Hábitos (historial y días de paz), Logros, Récords, Secretos, Enciclopedia | Progreso + Logros + Catálogo |

- Redirecciones: `play` → `village`, `upgrades` → `map`, `records` → `progress?tab=logros`, `catalog` → `progress?tab=enciclopedia`.
- Insignias: Botín (cofres sin abrir), Mapa (casillas por recoger o mejora asequible), Aldea (intentos disponibles).
- Archivos: `HabitsApp.tsx`, `HabitsLayout.tsx`; `RecordsPage`/`CatalogPage` pasan a subpestañas de `ProgressPage`;
  `UpgradesPage` → dentro de `MapPage`; `PlayPage` → `VillagePage`. Borrar lo que quede sin uso.
- Mientras no existan la aldea y el mapa, sus pestañas muestran lo que ya hay (jugar, mejoras).

### 2.2 Intentos y llaves (`src/habits/core/economy.ts`)
- `MAX_ATTEMPTS = 3`. Se ganan igual que ahora (+1 por diario cumplido y por porción semanal, al cerrarse el día).
- Con el depósito lleno, cada intento nuevo es **1 llave**. **3 llaves = 1 cofre de llaves** (fase 5).
- Implementación: reproducción en orden de *concesiones* (inicio del día siguiente, en la zona del perfil) y
  *gastos* (`run_start`), aplicando el tope en cada concesión. Sin saldos guardados.
- `Economy` gana `keys`, `keysEarned`, `keysUsed`. El modo de pruebas no aplica el tope.
- Tests: 10 hábitos y 0 partidas → 3 + 7 llaves; conversión de arranque; dos dispositivos, mismo resultado.

---

## Fase 3 · La aldea y los días de paz

### 3.1 Cada hábito es un edificio
Al crear o editar un hábito se elige su tipo (se propone uno según el nombre):

| Tipo | Edificio | Ventaja en la partida (fase 4) |
|---|---|---|
| Cuerpo | **Forja** | +4 % de daño por nivel |
| Mente | **Biblioteca** | +5 % de experiencia por nivel |
| Calma | **Jardín** | +0,2 de vida por segundo por nivel |
| Hogar | **Taller** | Torreta aliada (más daño por nivel) |
| Social | **Taberna** | Compañero que lucha contigo (más fuerte por nivel) |
| Creatividad | **Estudio** | +1 cambio de cartas cada 2 niveles |
| Reducir | **Muralla** | +0,5 de armadura por nivel |

- Cada hábito tiene **su** edificio. Si hay dos del mismo tipo, el segundo suma la mitad, el tercero un cuarto.
- **Encendido**: el hábito está cumplido hoy o lo estuvo ayer (así se puede jugar por la mañana). Los semanales se
  encienden con la primera porción de la semana.
- **Nivel 1–5** por constancia:
  - diarios: días cumplidos en los últimos 28 → 0–3: nivel 1 · 4: 2 · 9: 3 · 15: 4 · 22: 5;
  - semanales: semanas cumplidas de las últimas 8 → 1–2: 2 · 3–4: 3 · 5–6: 4 · 7–8: 5.
  El nivel sube con la constancia y baja poco a poco si lo descuidas; nunca hace falta pagar nada.
- **Descuidado**: 3 días sin cumplirlo → la bruma lo cubre (se ve gris y frío). Al cumplirlo, animación de reavivar.
- **Jardín de cada edificio**: flores que crecen con la racha de ese hábito (las rachas por hábito ya existen en
  `habits.ts`) y se marchitan si se rompe.
- Hábito archivado → su edificio se convierte en un monumento pequeño en las afueras (recuerdo, sin efecto).
- Todo se calcula con funciones puras en `src/habits/core/village.ts` a partir de hábitos y registros.

### 3.2 Días de paz (`src/habits/core/peace.ts`)
- **Reto diario**: "cumplir al menos N hábitos diarios". Se elige la primera vez (diálogo con selector y "Tienes 9
  hábitos diarios") y después tocando el letrero de la plaza. Aplica desde hoy. Si N supera los diarios activos ese
  día, se usa ese número. Por defecto, hasta elegir: el 70 % de los diarios (mínimo 1).
- Cálculo por día, desde el primer día con hábitos diarios:
  - cumplido → +1; cada 7 días, **+1 leña** (máximo 2);
  - fallado con leña → se quema 1 y la paz sigue (día "salvado");
  - fallado sin leña → **caída al inicio del escalón anterior** (34 → 14; 9 → 3; 5 → 0).
  - Hoy suma si ya está cumplido y nunca rompe mientras sigue abierto.
- Devuelve `current`, `best`, `tier`, `wood`, `todayDone`, `todayGoal`, `nextTierAt` e historial por día.

### 3.3 Escalones

| Días | La aldea | Aura del héroe | Suerte en cofres |
|---|---|---|---|
| 0 | Silencio: casas a oscuras, bruma en las calles | — | +0 |
| 3 | Farolillos en las calles, luciérnagas | Chispas blancas | +1 |
| 7 | Llega el **mercader** y monta su puesto (ofertas del día) | Verde | +2 |
| 14 | **Festival**: guirnaldas, música, aldeanos bailando | Azul | +3 |
| 30 | El faro se vuelve monumento, **auroras** en el cielo | Violeta | +4 |
| 60 | La bruma se retira del todo: **luz eterna** | Dorada | +5 |
| 100 | Un **fénix** guarda la aldea | Prisma | +6 |

### 3.4 La pantalla de la aldea (`VillagePage`)
- Vista lateral con 4–5 capas de parallax (cielo, montes lejanos, árboles, aldea, primer plano), día/noche según la hora real.
- Plaza central con la **hoguera** y el **letrero de paz** ("14 días de paz"), el **faro** al fondo y los edificios
  repartidos en huecos fijos (hasta 12; luego, un segundo barrio).
- Aldeanos que pasean; con el festival, bailan. El héroe elegido junto a la hoguera con su aura.
- Tocar un edificio: nombre del hábito, nivel, días hasta el siguiente nivel, ventaja actual y su jardín.
- **Leña** apilada junto al faro (0–2 montones).
- **Momentos**:
  - Subida de escalón: pantalla completa, explosión de color, *"¡Festival! 14 días de paz"*, cofre de hito.
  - Leña quemada: *"Has quemado leña. La paz sigue: 23 días"*.
  - **La bruma entra**: la niebla avanza sobre la aldea, el festival se apaga, el mercader recoge y se va, y el
    letrero baja (*"La bruma ha entrado. 14 días de paz"*). Que duela, sin dramatismo excesivo.
- Hoy (cabecera): la aldea en miniatura con su luz real, "🔥 14 · Festival", "Hoy 5/7", intentos y llaves.

### 3.5 Arte de esta fase
7 edificios × 5 niveles (choza → casa → torre…) a 48×48, faro, hoguera animada, mercader y puesto, farolillos,
guirnaldas, monumento, leña, flores (3 estados), aldeanos (4 fotogramas). Luz, bruma y auroras con el motor de la fase 1.

### 3.6 Tests
Reto 7 de 9; semanales no cuentan; cambiar el reto no toca el pasado; leña (se gana, se gasta, máximo 2); caídas;
niveles de edificio por ventana de 28 días; encendido hoy/ayer.

---

## Fase 4 · Edificios en las partidas y partidas rápidas

### 4.1 Ventajas de los edificios
- `RunConfig.village: { type, level, lit }[]`; `buildRunConfig` (`src/game/content/run.ts`) aplica las de
  estadística como hace con arcanas y mejoras.
- **Taller**: torreta fija que aparece donde empiezas y dispara al enemigo más cercano (reutilizar un arma
  existente como fuente de disparos). **Taberna**: compañero que orbita y ataca (reutilizar el sistema de armas
  orbitales). **Estudio**: suma `rerolls` (ya existe en `upgrades.ts`).
- En la pantalla de salida a la bruma se ve qué edificios están encendidos y lo que dan: *"Forja Nv 3: +12 % de daño"*.
- **Reequilibrio**: los estudios de frontera (`frontier.study.test.ts`, `builds.test.ts`) suponen un jugador con
  3–4 edificios encendidos de nivel 3. Encenderlos todos se nota; ninguno rompe el juego.

### 4.2 Partidas rápidas
| | Rápida | Completa |
|---|---|---|
| Duración | 5 min | 15 min |
| Coste | 1 intento | 1 intento |
| Sube de nivel | No | Sí |
| Jefe | Del escenario, al minuto 5, con el 60 % de vida | Como ahora |
| Oro | ≈ 0,35 G | Como ahora |
| Cofre | Sí, con techo de rareza más bajo | Sí |

- `RunConfig.pace = 3`: la tabla del escenario avanza 3 veces más rápido; experiencia ×2,5 y una carta extra.
- `run_start.details.length = 'quick' | 'full'`. Estudio `quick.study.test.ts`: en el nivel frontera, la rápida se
  gana con una probabilidad parecida a la completa (±10 %).

---

## Fase 5 · Cofres de botín y reliquias

### 5.1 Fuentes
| Fuente | Rareza |
|---|---|
| Fin de cualquier partida (también si pierdes) | Según el resultado + suerte de la paz |
| 3 llaves | Solo la suerte de la paz |
| Escalón de paz alcanzado | Garantizada: 3–7 rara · 14–30 épica · 60+ legendaria |
| Jefe de ciclo (niveles múltiplos de 7) | Un grado más |
| Mapa (fase 6) y Luna llena (fase 7) | Según la casilla / el jefe |

### 5.2 Rarezas
Puntuación de la partida completa (0–10): +1 cada 3 min (máx. 5), +2 nivel superado, +1 jefe, +1 modificador
difícil. Rápida (0–8): +4 al llegar al minuto 5, +2 jefe, +1 si acabas con más del 50 % de vida, +1 modificador.
Se suma la suerte de la paz (0–6).

| Total | Común | Rara | Épica | Legendaria |
|---|---|---|---|---|
| 0–3 | 75 % | 22 % | 3 % | 0 % |
| 4–6 | 50 % | 38 % | 11 % | 1 % |
| 7–9 | 25 % | 45 % | 26 % | 4 % |
| 10–12 | 10 % | 40 % | 40 % | 10 % |
| 13+ | 0 % | 30 % | 50 % | 20 % |

Mejora sorpresa del 10 % al abrir. Seguro: 15 cofres sin épica → épica; 40 sin legendaria → legendaria.
Determinismo: rareza y contenido con semilla = hash del id del cofre; abrir = asiento `chest_open`.

### 5.3 Contenido
1 reliquia (nueva → ★1; repetida → +1 fragmento; en ★5 → oro) + oro (común 0,3 G · rara 0,6 · épica 1,2 ·
legendaria 3) + a veces una pista de secreto (épica 8 %, legendaria 20 %).

### 5.4 Aspecto y apertura
| Rareza | Cofre | Apertura |
|---|---|---|
| Común | Madera con herrajes | 1 sacudida, destello blanco |
| Rara | Hierro azulado con remaches, brillo azul | 2 sacudidas, rayo azul, chispas |
| Épica | Obsidiana con gemas y runas que laten | Flota, 3 sacudidas, runas que se encienden, columna violeta, espiral de partículas |
| Legendaria | Oro con incrustaciones, monedas cayendo | Pantalla oscura, baja del cielo, temblor, rayos dorados giratorios, confeti, fanfarria |

La carta sale girando con marco de su rareza ("¡NUEVA!" o barra de fragmentos). La mejora sorpresa se ve: el cofre
se resquebraja y cambia de material. "Abrir todos". Sonidos por rareza (`sfx.ts`). Arte: 4 cofres × 3 estados.
Se aprovecha lo que sirva de `ChestReveal.tsx`.

### 5.5 Reliquias
- 2 huecos; el 3.º se compra con oro (≈ 8 G). Se equipan en la salida a la bruma (`profile.relics`).
- Estrellas ★1–★5 con fragmentos + oro: ★2 1 frag. + 1 G · ★3 2 + 3 G · ★4 3 + 8 G · ★5 4 + 20 G, × rareza
  (común 1 · rara 1,5 · épica 2,5 · legendaria 4). Asiento `relic_upgrade`.
- 24 reliquias. Tipo de efecto entre corchetes:
  - *Comunes*: Piedra de afilar gastada [daño], Botas de cuero [velocidad], Imán oxidado [recogida], Amuleto de
    hueso [corazones al matar], Bolsa remendada [oro], Vendas [regeneración], Lupa [experiencia], Escudo de madera
    [bloqueo periódico].
  - *Raras*: Saco roto [monedas que explotan], Corazón helado [críticos congelan], Reloj de arena partido [tiempo
    parado cada X bajas], Colmillo de vampiro [vida cada X bajas], Brújula maldita [más élites y cofres, enemigos
    más duros], Espejo roto [devuelve daño], Pluma del viento [onda al subir de nivel].
  - *Épicas*: Diente de dragón [arma inicial a nivel 2–4], Corona de espinas [más daño hecho y recibido], Ojo del
    cazador [críticos], Campana de las almas [onda periódica], Cuarta carta [4 opciones al subir], Fénix de ceniza [revivir].
  - *Legendarias*: Corazón del vacío [agujeros negros al matar], Eco del héroe [clon periódico], Cáliz dorado [mucho oro, menos vida].
- Implementación: `src/game/content/relics.ts`; `RunConfig.relics`; ganchos en `src/game/sim/world.ts`
  (`onKill`, `onCrit`, `onPickup`, `onHit`, `onLevelUp`, periódico) con el RNG de la partida; iconos en `items.ts`.

### 5.6 Pantalla de Botín
Cofres por abrir (con su aspecto), llaves y "Canjear 3 llaves", colección de reliquias (siluetas de las que faltan,
"9/24"), mejorar con oro, y **decoración de la aldea** (estandartes, fuentes, estatuas, caminos de piedra; uso
cosmético del oro, precios en G).

---

## Fase 6 · Mapa de la bruma y rescate de personajes

### 6.1 El mapa
- Mapa de **casillas hexagonales** alrededor de la aldea, cubierto de bruma.
- Tocas una casilla de la frontera y el explorador va hacia ella (`profile.mapTarget`); **cada 1.000 pasos descubre
  una casilla** del camino. Sin destino, avanza hacia la región más cercana sin explorar.
- Pasos disponibles para el mapa = suma de pasos de la temporada (asientos `steps`, el mayor de cada día). No se
  gastan puntos: los puntos de mejora siguen igual.
- Recoger = asiento `map_claim` (`map:s1:<q>,<r>`; en encrucijadas, `details.choice`).

### 6.2 Qué hay en las casillas (semilla por coordenadas)
| Casilla | Prob. | Qué da |
|---|---|---|
| Nada (paisaje) | 30 % | Terreno descubierto (es parte del mapa) |
| Bolsa de oro | 20 % | 0,2–0,5 G |
| Cofre de viaje | 12 % | Cofre común o raro |
| Fragmento | 10 % | De una reliquia que tienes |
| Santuario | 9 % | Bendición para la próxima partida (+15 % de experiencia, o un arma extra a nivel 1) |
| Encrucijada | 8 % | Elegir entre dos premios |
| Emboscada | 7 % | Partida rápida gratis con un modificador fijo |
| Ruina | 4 % | Pista de secreto o reliquia rara |

### 6.3 Regiones y personajes
| Región (escenario) | Desde | Con ~7.000 pasos/día |
|---|---|---|
| Bosque Marchito | 0 casillas | Desde el principio |
| Pantano Sombrío | 100 | ~2 semanas |
| 3.ª región | 300 | ~6 semanas |
| 4.ª región | 600 | ~3 meses |
| 5.ª región | 1.000 | ~5 meses |

- Llegar a una región la desbloquea como escenario.
- **Personajes**: el inicial es gratis; los otros ~30 están **perdidos** en campamentos repartidos por las regiones
  (unos 6 por región, más lejos los más poderosos). Al llegar a uno: **partida de rescate** (rápida, gratis, con
  ese personaje como aliado que hay que proteger). Si la ganas, se une a la aldea (y se le ve paseando).
  Si la pierdes, se puede reintentar al día siguiente.
- Los precios de personajes y escenarios desaparecen (`characters.ts`, `stages.ts`, `economy.ts`).
- Distancias ajustadas con `journey.study.test.ts` (perfiles de 3.000, 7.000 y 12.000 pasos al día).

### 6.4 Pantalla del Mapa
- Mapa con zoom y arrastre; casillas descubiertas con su arte por región; la bruma animada en la frontera; el
  explorador caminando hacia su destino.
- Al abrir: el explorador **recorre** lo andado desde la última vez (2–4 s, saltable) y las casillas nuevas se
  revelan una a una.
- Arriba: "Hoy 6.240 pasos · siguiente casilla en 760". Abajo: las mejoras permanentes.
- Arte: casillas de 6 regiones (3–4 variantes cada una), campamentos, ruinas, santuarios, el explorador (4 fotogramas).

---

## Fase 7 · Luna llena, aviso nocturno y secretos

### 7.1 Luna llena (domingos)
- Partida especial disponible el domingo (gratis, no gasta intento): un jefe que sale de la bruma.
- Su vida baja un 15 % por cada hábito semanal completado esa semana (mínimo 40 %).
- Recompensa: cofre épico; legendario si lo derrotas antes del minuto 4.
- `run_start.details.kind = 'moon'`, una por semana.

### 7.2 Aviso nocturno
- Hora configurable (21:30 por defecto); solo si hay algo en juego, en este orden: paz en peligro (*"Te faltan 2
  hábitos para mantener 13 días de paz. Mañana empieza el festival"*), escalón a la vista, llave a punto, edificio a
  punto de cubrirse de bruma, cofres sin abrir, casilla a menos de 500 pasos.
- El cliente escribe `profile.streakCache`; `supabase/functions/tasky-notify` lo combina con los registros de hoy.

### 7.3 Secretos
- 3 personajes secretos, 3 reliquias secretas y 2 decoraciones o auras secretas. Condiciones raras (sobrevivir 15 min
  sin recoger corazones, ganar a un jefe con un solo arma, 1.000 bajas en 3 min, 3 evoluciones en una partida,
  30 días cumpliendo *todos* los diarios, 100 cofres, Luna de sangre + Niebla, 365 días de paz).
- Pistas en cofres épicos/legendarios y ruinas; libro de secretos en Progreso con "???".
- Datos necesarios en `run_result.details`; todo se deduce del ledger (como los logros de `records.ts`).

---

## Cosas a vigilar siempre
- **Determinismo**: todo es función pura de ledger + registros + perfil; ids deterministas con temporada.
- **Hábitos intocables**: ninguna fase modifica ni borra hábitos, registros o recompensas.
- **Modo de pruebas** (`release.ts`): todo disponible, nada se guarda.
- **Móvil**: presupuesto de partículas, detectar FPS; `prefers-reduced-motion`.
- **Verificación**: `tsc` + `eslint` en lo visual; tests de economía, paz, aldea, reliquias y mapa; estudios de
  equilibrio al tocar la simulación o la economía.
- **Limpieza** tras cada fase: componentes, CSS, rutas y precios que dejen de usarse.
