# Atajo de iOS: medir el tiempo de uso del iPhone en Tasky

El hábito especial **Tiempo de uso del móvil** (siempre el primero en *Hábitos*) se rellena solo con lo que envía el
iPhone. Si al cerrar el día no has pasado del límite (6 h por defecto, se cambia con el botón **Límite**), recibes
**1 intento y 2.000 puntos de habilidad**. Si lo superas, nada. Un día sin ningún dato no se puede comprobar y no da
recompensa.

## Por qué así (investigación, 01/12/2026)

- **Apple no deja leer el total de Tiempo de uso.** No hay acción de Atajos para ello, y en las apps nativas la API de
  Screen Time (`DeviceActivityReport`) solo *pinta* los datos dentro de una extensión aislada: no los puede leer ni
  enviar la propia app (Apple lo confirmó en sus foros de desarrolladores). `DeviceActivityMonitor` solo avisa al
  cruzar umbrales, de forma poco fiable, y exige app nativa, cuenta de desarrollador, permiso especial de Apple
  (*Family Controls*) y un Mac para compilar.
- **Lo viable con Tasky (PWA + Supabase) es medirlo con Atajos:** dos automatizaciones personales, «al abrir» y «al
  cerrar» las apps. Al abrir se apunta la hora; al cerrar se envía la sesión a Supabase (`ingest_screen_time`). Tasky
  la recibe al instante por la sincronización en tiempo real, así que el tiempo del hábito se actualiza cada vez que
  sales de una app (mucho más a menudo que cada hora).
- **Limitaciones:** solo cuenta las apps que marques en las automatizaciones (márcalas todas las que uses); las
  sesiones de más de 3 h seguidas se descartan (casi siempre es el móvil bloqueado con una app abierta); y puede
  desviarse algo del dato de Ajustes. Para eso está **Corregir hoy**: copias el total de *Ajustes → Tiempo de uso* y
  sustituye lo medido hasta ese momento (lo que llegue después se sigue sumando).

---

## 0. Antes de empezar (una vez)

1. **Actualiza la base de datos:** Supabase → *SQL Editor* → pega `supabase/schema.sql` completo → *Run* (no borra
   nada). Crea la función `ingest_screen_time`.
2. **Ten a mano la clave pública y tu código personal.** Son los mismos que usa el Atajo de pasos
   (`ATAJO_PASOS_IOS.md`): abre el atajo **Pasos a Tasky** y copia el valor de `apikey` y de `p_token`.

La dirección es:

```
https://yfcidccclkndbqhqpmzp.supabase.co/rest/v1/rpc/ingest_screen_time
```

## 1. Atajo «Uso · abrir»

1. *Atajos* → **+** → renómbralo `Uso · abrir`.
2. Acción **Fecha actual**.
3. Acción **Formatear fecha** → *Formato de fecha* **ISO 8601** (activa *Incluir hora*).
4. Acción **Guardar archivo** → guarda *Fecha formateada*; desactiva **Preguntar dónde guardar**; carpeta
   `Shortcuts`; ruta `tasky_uso.txt`; activa **Sobrescribir si existe**.

## 2. Atajo «Uso · cerrar»

1. *Atajos* → **+** → renómbralo `Uso · cerrar`.
2. Acción **Obtener archivo** → carpeta `Shortcuts`, ruta `tasky_uso.txt`; desactiva *Mostrar selector* y *Error si no
   se encuentra*.
3. Acción **Si** → *Archivo* **tiene algún valor**. Dentro del *Si*:
   1. **Obtener texto de la entrada** (*Archivo*).
   2. **Fecha actual** → **Formatear fecha** → **ISO 8601** con hora.
   3. **Obtener contenido de URL** (la dirección de arriba), *Método* **POST**, cabeceras `apikey` (tu clave pública) y
      `Content-Type: application/json` (y `Authorization: Bearer <clave>` si la clave empieza por `eyJ`). Cuerpo
      **JSON**:
      - `p_token` (Texto) → tu código personal.
      - `p_start` (Texto) → la variable **Texto** (la hora de apertura guardada).
      - `p_end` (Texto) → la variable **Fecha formateada** (ahora).
   4. **Eliminar archivo** → *Archivo* (desactiva *Confirmar antes de eliminar*), para no enviar dos veces la misma
      sesión. (Aunque se enviara, el servidor la ignora: cada sesión tiene un id fijo.)
4. Pruébalo: ejecuta `Uso · abrir`, espera un minuto, ejecuta `Uso · cerrar` (añade temporalmente *Mostrar
   resultado*): debe responder `{"ok": true, "seconds": 60…}` y el hábito sumará 1 min.

## 3. Automatizaciones

1. *Atajos* → **Automatización** → **+** → **App** → **Elegir**: marca **todas las apps que uses** (redes, navegador,
   mensajería, vídeo, juegos…). Marca solo **Se abre**. **Ejecutar inmediatamente** y desactiva **Notificar al
   ejecutarse**. Acción: *Ejecutar atajo* → `Uso · abrir`.
2. Otra automatización **App** con las mismas apps y solo **Se cierra** → `Uso · cerrar`.

Al pasar de una app a otra, iOS ejecuta primero «se cierra» de la anterior y luego «se abre» de la nueva, así que cada
sesión queda medida por separado.

## Problemas frecuentes

| Síntoma | Solución |
|---|---|
| `Could not find the function public.ingest_screen_time` | Ejecuta `supabase/schema.sql` actualizado (paso 0.1). |
| `Código del Atajo no válido` | Usa el mismo `p_token` que el atajo de pasos. |
| `Fecha no válida` | El formato de fecha debe ser **ISO 8601 con hora**. |
| `"ignored": "más de 3 h seguidas"` | Sesión descartada a propósito (móvil bloqueado con la app abierta). |
| El tiempo es bastante menor que en Ajustes | Faltan apps en las automatizaciones, o usa **Corregir hoy**. |
