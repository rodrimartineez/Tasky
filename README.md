# Tasky

Gestor personal de proyectos, tareas, ideas y hábitos. Funciona como aplicación de escritorio en Windows y como web instalable (PWA) en el iPhone, sin conexión y con los datos sincronizados entre dispositivos. Incluye un servidor MCP para gestionar proyectos y tareas hablando con Claude, y un pequeño juego que convierte los hábitos cumplidos en progreso.

## Funcionalidades

- **Proyectos, tareas e ideas:** estados de proyecto, grupos y fases, orden manual con arrastrar y soltar, tareas programadas y con fecha límite, vista «Hoy».
- **Hábitos:** diarios y semanales, positivos o de reducción, con rachas, historial y recordatorios.
- **Juego de hábitos:** cumplir hábitos da intentos y puntos para mejorar a un personaje en un juego de supervivencia en pixel art.
- **Sin conexión:** la app funciona completa sin Internet y sincroniza los cambios al recuperar la red.
- **Sincronización y colaboración:** cuentas, proyectos e ideas compartidos con otras personas y cambios en tiempo real.
- **Integración con Claude (MCP):** consultar y modificar proyectos y tareas desde claude.ai o la app del móvil.
- **Notificaciones push** en el iPhone para tareas del día, fechas límite y recordatorios de hábitos.

## Tecnologías

| Parte | Tecnologías |
| --- | --- |
| Interfaz | React 19, TypeScript, Vite, CSS Modules, dnd-kit |
| Escritorio | Tauri 2 (Rust) |
| Móvil | PWA con service worker e IndexedDB, publicada en Cloudflare Pages |
| Servidor | Supabase: PostgreSQL con seguridad a nivel de fila, Auth, Realtime y Edge Functions |
| Juego | PixiJS 8, Web Audio |
| IA | Servidor MCP (Model Context Protocol) con OAuth |
| Calidad | Vitest, ESLint, Zod |

## Arquitectura

```
                 ┌──────────────────────────────┐
                 │  src/core  (lógica pura, TS) │  ← modelo, reglas y fusión de cambios
                 └──────────────┬───────────────┘
            ┌───────────────────┼────────────────────┐
     src/adapters          src/state              src/ui
  (archivo local, IndexedDB,  (estado de la app)   (componentes React)
   Supabase)
            │
            ▼
   Supabase (PostgreSQL + Realtime) ◄── Edge Functions: MCP, notificaciones, cuentas
```

- **Lógica separada de la plataforma.** `src/core` no depende de React, Tauri ni Supabase. Define interfaces (`ports.ts`) que implementan los adaptadores de cada plataforma, así que el mismo código funciona en escritorio, en la web y en el servidor MCP.
- **Primero en local, después sincronizar.** Cada dispositivo trabaja con su copia de los datos y envía los cambios al servidor cuando hay conexión. Los conflictos se resuelven por la última modificación, los borrados son lógicos y el orden usa índices fraccionales, para que reordenar una tarea no modifique las demás.
- **Realtime como aviso.** Supabase Realtime solo avisa de que hay cambios y la app descarga lo nuevo con la misma lógica de siempre, así que hay un único camino de sincronización.
- **PWA en lugar de app nativa para iOS.** Evita la cuenta de pago de Apple Developer y permite instalarla desde Safari con funcionamiento sin conexión.
- **Juego determinista.** La simulación (`src/game/sim`) no depende del dibujado, así que se puede probar en tests, reanudar partidas exactamente y simular meses de juego para equilibrar la economía.

## Estructura

```
src/
  core/       Modelo de datos, reglas de proyectos y tareas, sincronización (con tests)
  adapters/   Almacenamiento local (Tauri / IndexedDB) y Supabase
  state/      Estado de la aplicación
  ui/         Interfaz de Proyectos
  habits/     Modo Hábitos: núcleo, economía, estudios de equilibrio e interfaz
  game/       Juego: simulación, contenido, render con PixiJS y audio
  mcp/        Servidor MCP
  notify/     Planificación de notificaciones push
src-tauri/    Aplicación de escritorio (Rust)
supabase/     Edge Functions y migraciones SQL
docs/         Guías de configuración
```

## Desarrollo

```bash
npm install
npm run tauri dev     # app de escritorio con recarga en caliente
npm run dev           # solo navegador (datos en IndexedDB)
npm test              # tests con Vitest
npm run lint
npm run build         # comprobación de tipos y build de producción
```

Las variables de entorno necesarias están en [.env.example](.env.example).

## Instalar en Windows

1. Genera el instalador con `npm run tauri build`. Queda en `src-tauri\target\release\bundle\nsis\`.
2. Ejecútalo. Se instala solo para tu usuario y no pide permisos de administrador. Como no está firmado, Windows puede mostrar el aviso de SmartScreen: *Más información → Ejecutar de todas formas*.
3. Para actualizar, genera un instalador nuevo y ejecútalo. Conserva los datos.

**Datos:** `%APPDATA%\com.tasky.app\` (`tasky.json`, `habits.json` y copias de seguridad diarias de los últimos 14 días). También se pueden exportar e importar copias desde el menú de la cabecera.

## iPhone (PWA)

1. En Safari, abre la web publicada → *Compartir → Añadir a pantalla de inicio*.
2. Abre Tasky desde el icono e inicia sesión. Funciona también sin conexión.

Cada push a `main` publica automáticamente una versión nueva en Cloudflare Pages.

Para contar los pasos del iPhone en el modo Hábitos, sigue [docs/ATAJO_PASOS_IOS.md](docs/ATAJO_PASOS_IOS.md).

## Sincronización y cuentas

- **Escritorio:** icono de nube de la cabecera → *Activar sincronización…*. Sin sesión, Tasky funciona solo en local.
- **Web e iPhone:** el inicio de sesión es obligatorio.
- **Cuentas:** el registro público está desactivado. Las cuentas las crea el administrador desde la propia app (Edge Function `tasky-signup`).
- **Compartir:** menú «···» de un proyecto o idea → *Compartir…* con el nombre de usuario de otra persona.

## Claude (conector MCP)

El servidor MCP es una Edge Function de Supabase (`tasky-mcp`) con autorización OAuth. Todas las lecturas y escrituras pasan por las reglas de seguridad de la base de datos.

- **Conectar:** en claude.ai, *Customize → Connectors → Add custom connector* con la URL de la función `tasky-mcp`, inicia sesión en Tasky y pulsa *Autorizar*.
- **Usar:** por ejemplo «Añade una tarea a Wynot para optimizar las fotos» o «¿Qué tengo pendiente?».
- **Publicar cambios:** `npm run mcp:deploy`.

## Notificaciones (iPhone)

Función `tasky-notify` (lógica en `src/notify/`), ejecutada cada 5 minutos por pg_cron. Avisa de las tareas de hoy, de las fechas límite del día siguiente y de los recordatorios de hábitos pendientes. Para instalarla, configura las claves VAPID de la función, ejecuta `npm run notify:deploy` y aplica [supabase/migrations_notificaciones.sql](supabase/migrations_notificaciones.sql).
