# Tasky

Gestor personal de proyectos, tareas e ideas. App de escritorio para Windows (Tauri 2), sin conexión y sin inicio de sesión. Documentación completa: [TASKY_GUIDE.md](TASKY_GUIDE.md).

## Instalar en Windows

1. **Generar el instalador** (solo hace falta tras cambiar el código):
   ```bash
   npm run tauri build
   ```
   El instalador queda en `src-tauri\target\release\bundle\nsis\Tasky_<versión>_x64-setup.exe`.
2. **Instalar:** doble clic en el instalador → *Instalar* → *Terminar*. No pide permisos de administrador: se instala solo para tu usuario en `%LOCALAPPDATA%\Tasky`.
   - Si aparece «Windows protegió su PC» (SmartScreen, porque el instalador no está firmado), pulsa *Más información* → *Ejecutar de todas formas*.
3. **Abrir desde el buscador:** tecla Windows → escribe `tasky` → Enter.
4. **Anclar a la barra de tareas:** con Tasky abierto, clic derecho en su icono de la barra de tareas → *Anclar a la barra de tareas*. (También: buscador → clic derecho en Tasky → *Anclar a la barra de tareas* / *Anclar a Inicio*.)

## Actualizar

Genera un instalador nuevo y ejecútalo: reemplaza la versión instalada y **conserva tus datos**. No hace falta desinstalar antes.

## Tus datos

- Archivo: `%APPDATA%\com.tasky.app\tasky.json` (pega la ruta en el Explorador).
- Copias automáticas diarias (las 14 últimas) en `%APPDATA%\com.tasky.app\backups\`.
- Copia manual: menú *Copias de seguridad* de la cabecera → *Exportar copia* (va a Descargas) / *Importar copia…*.
- Desinstalar Tasky (Configuración → Aplicaciones) **no borra** tus datos, salvo que marques la casilla de eliminar los datos de la aplicación en el desinstalador.

## Desarrollo

```bash
npm install
npm run tauri dev     # app de escritorio con recarga en caliente
npm run dev           # solo navegador (datos en IndexedDB)
npm test              # tests
npm run lint
```

## iPhone (PWA)

1. En Safari abre **https://tasky-2dd.pages.dev** → *Compartir → Añadir a pantalla de inicio*.
2. Abre Tasky desde el icono e inicia sesión con tu cuenta. Funciona también sin conexión.

Cada vez que se sube código a la rama `main` de GitHub, Cloudflare Pages publica la versión nueva sola; la app instalada se actualiza al abrirla.

## Sincronización (Supabase)

- **Escritorio:** icono de nube de la cabecera → *Activar sincronización…* → tu email y contraseña. Sin sesión, Tasky funciona solo en local como siempre.
- **Web/iPhone:** el acceso es obligatorio. *Cerrar sesión* borra los datos de ese dispositivo (siguen en el servidor).
- La única cuenta se crea en el panel de Supabase (*Authentication → Users*); el registro público está desactivado y la cuenta debe estar en la lista blanca (ver el final de [supabase/schema.sql](supabase/schema.sql)).
- Plan gratuito: si el proyecto de Supabase se pausa tras 7 días sin uso, reactívalo desde el panel; mientras tanto Tasky sigue funcionando en local.

## Modo Hábitos

Selector *Proyectos · Hábitos* en la cabecera. Diseño y estado: [HABITS_GUIDE.md](HABITS_GUIDE.md).
- Datos propios: `%APPDATA%\com.tasky.app\habits.json` en escritorio (IndexedDB en web), independientes de `tasky.json`.
- Para sincronizarlos, vuelve a ejecutar [supabase/schema.sql](supabase/schema.sql) en el SQL Editor de Supabase (es idempotente: añade las tablas de Hábitos sin tocar las de Proyectos).

## Notificaciones (iPhone)

- **Activar:** abre Tasky desde el icono de la pantalla de inicio → nube de la cabecera → *Activar notificaciones* (o añade un recordatorio a un hábito).
- **Tareas:** si tienes tareas para hoy, un aviso entre las 10:30 y las 13:30; si a las 18:00–21:00 sigue quedando alguna, otro. El día antes de una fecha límite, un aviso por la tarde (16:00–17:30).
- **Hábitos:** en la página del hábito, *Recordatorios* → añade las horas que quieras; solo avisa si aún no está cumplido.
- **Servidor:** función `tasky-notify` (lógica en `src/notify/`), llamada por pg_cron cada 5 minutos. Instalación: secretos `VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` de la función, `npm run notify:deploy` y [supabase/migrations_notificaciones.sql](supabase/migrations_notificaciones.sql) en el SQL Editor.

## Cuentas y compartir

- **Cuentas:** solo el administrador las crea, desde el menú de sincronización (*Crear cuenta para otra persona…*). Cada una entra con su usuario y contraseña y tiene sus propios proyectos, ideas y hábitos, privados.
- **Compartir:** menú «···» de un proyecto o de una idea general → *Compartir…* con el nombre de usuario. Todos los participantes pueden editarlo; los cambios llegan al momento y la campana avisa de lo que hacen los demás.
- **Dejar de compartir:** en el mismo diálogo, *Quitar* (quien lo creó) o *Salir* (el resto). Desaparece de las cuentas y dispositivos de quien sale.
- **Orden:** el orden manual de Inicio es personal; los proyectos compartidos van detrás, por nombre.
- **Servidor:** sección «Colaboración» de `supabase/schema.sql` y función `tasky-signup` (`npx supabase@latest functions deploy tasky-signup --no-verify-jwt --use-api --remote=yfcidccclkndbqhqpmzp`).

## Claude (conector MCP)

Gestiona Tasky hablando con Claude (claude.ai o la app del iPhone, con el ordenador apagado). Detalles en la guía, §7.7.

- **Conectar (una vez, desde claude.ai en el navegador):** Customize → Connectors → Add custom connector → URL `https://yfcidccclkndbqhqpmzp.supabase.co/functions/v1/tasky-mcp` → OAuth client «Register automatically» → inicia sesión en Tasky y pulsa *Autorizar*.
- **Usar:** pide cosas como «Añade una tarea a Wynot para optimizar las fotos» o «¿Qué tengo pendiente?». En el iPhone, usa el micrófono de **dictado**.
- **Publicar cambios del servidor** (tras cambiar `src/core/` o `src/mcp/`): `npm run mcp:deploy` (requiere `npx supabase@latest login` una vez).

## Probar la PWA en red local (desarrollo)

```bash
npm run build
npx vite preview --host --port 4173
```

Abre en Safari `http://<IP del PC>:4173`. Por HTTP no hay modo sin conexión (requiere HTTPS).
