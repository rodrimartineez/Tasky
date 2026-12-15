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
  bestia. Sus partes son habilidades innatas. Dan **fragmentos** (mejoran partes) y **núcleos** de jefe (abren ramas).
- **Árbol** (decidido el 2026-12-15, más simple): huevo → cría (3) → joven (7) → forma final (30) y luego solo aura.
  Pocas evoluciones pero cada una se nota; la forma final cambia de postura y gana llamas, no colas ni alas.
  Los hábitos, además de energía, dan **fuerza** a la bestia (más poder en la partida), no solo aspecto.
  Ramas: de momento solo Fuego (zorro: cría → Ascuín → Brasador).

Se conserva: hábitos, historial, rachas, todo el motor de partidas. Desaparece: 30 personajes, niveles numerados,
oro y mejoras permanentes por pasos. El juego empieza una temporada nueva (`release.ts`).

**La bestia es la pieza clave**: tiene que verse increíble y animarse bien. Es la fase a la que más tiempo se dedica.

---

## Fase 1 · La bestia (arte y animación) ← en curso
- Motor de dibujo propio (`src/game/beast/`): las partes se dibujan como formas y se convierten en pixel art fino
  (sombreado por rampas de color con luz fija, tramado, contorno selectivo). Permite animar por partes
  (respirar, parpadear, mover la cola, saltar) sin dibujar cada fotograma a mano.
- Tamaños: 128 px en la pantalla de la bestia, 48 px en la partida (mismo dibujo, otra resolución).
- Hecho: huevo, cría, Ascuín, Brasador y sus 4 colores de aura. Falta: las 7 partes en 3 tamaños →
  animaciones de andar, atacar y evolucionar.
- Se revisa en la pestaña Bestia (de momento, laboratorio). Interfaz ya con Hoy · Bestia · Mapa · Jugar · Progreso
  (Mapa vacío; Mejoras, Logros y Catálogo fuera del menú pero con su ruta). Todo este trabajo va en la rama `la-bestia`; main sigue siendo lo publicado.
- **Criterio para seguir**: que al usuario le encante. Si no, se itera aquí antes de tocar nada más.

## Fase 2 · Pantalla de la bestia, racha y evolución
- Reto diario elegible, leña, etapas y retroceso (funciones puras sobre el historial de hábitos; sin datos nuevos
  salvo el reto en el perfil).
- Pantalla principal de la bestia: grande, animada, con su racha y la próxima evolución. Cinemática de evolución
  y de retroceso.
- Menú: Hoy · Bestia · Mapa · Jugar · Progreso.

## Fase 3 · Energía, ADN y partes
- Temporada nueva. Intentos → energía (máx. 3). ADN por hábito cumplido.
- Comprar partes con ADN y hacerlas crecer (3 tamaños); huecos por etapa (1/2/3/4).

## Fase 4 · Partidas con la bestia
- La bestia sustituye a los personajes (sprite de 48 px generado por el motor de la fase 1).
- Habilidades innatas por parte (zarpazo, embestida, esquiva, bloqueo, rayo…), reutilizando efectos existentes.
- Fragmentos para mejorar partes. Fuera oro, niveles numerados y personajes; dificultad por zona. Reequilibrio con
  los estudios de `src/habits/balance/`.

## Fase 5 · Mapa por pasos y núcleos
- Mapa con coste por distancia, zonas = escenarios, jefes → núcleos, bruma profunda sin final.
- Fuera las mejoras permanentes por pasos.

## Fase 6 · Resto de ramas
- Bosque, Sombra, Cristal y Tormenta (joven y forma final, con su propia aura), si se mantienen las ramas.

## Fase 7 · Pulido
- Aviso nocturno (racha en peligro), logros, sonidos de evolución, ajustes finales.
