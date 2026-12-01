# Geek Slides — Entrega 1

Presentaciones interactivas: el presentador importa un JSON, abre una sesión con código y QR, los participantes se unen desde el móvil, el panel navega, el proyector (Reveal.js) lo sigue, y las actividades de opción múltiple muestran resultados publicados o en vivo. Todo corre contra la **Firebase Emulator Suite** (proyecto `demo-geek-slides`); no se usa ningún recurso real.

Documentos: diseño aprobado en `docs/superpowers/specs/2026-11-30-geek-slides-entrega-1-design.md`, plan en `docs/superpowers/plans/`.

## Requisitos

- Node.js >= 22.12 (probado con 22.23.4 vía nvm), npm 10.
- Java >= 21 (los emuladores de Firestore/Database lo necesitan; probado con OpenJDK 25).
- Firebase CLI: se instala como **devDependency local** (`firebase-tools` ^15); no hace falta el binario global. Ver «Decisiones».
- Para pruebas e2e: navegador de Playwright (`npx playwright install chromium`).

## Instalación

```bash
npm install
cp .env.example .env     # valores de demostración, sin secretos
npx playwright install chromium   # solo para e2e
```

`.env` (todas opcionales; valores por defecto en `.env.example`):

| Variable | Uso |
|---|---|
| `VITE_FIREBASE_PROJECT_ID` | `demo-geek-slides` (el prefijo `demo-` impide tocar recursos reales) |
| `VITE_FIREBASE_API_KEY` | `demo-api-key` |
| `VITE_USE_EMULATORS` | `true` por defecto; `false` desactiva la conexión a emuladores |
| `VITE_EMULATOR_HOST` | host de los emuladores (por defecto `localhost`) |
| `VITE_PUBLIC_BASE_URL` | base de las URLs/QR de unión (por defecto `location.origin`) |

## Ejecutar en local

Terminal 1 (compila las Functions y arranca Auth, Firestore, Database, Functions, Storage y la UI en http://localhost:4000):

```bash
npm run emulators
```

Terminal 2:

```bash
npm run dev      # http://localhost:5173 (escucha en 0.0.0.0)
```

## Recorrido manual de demostración

1. Abre http://localhost:5173/presentations. Pulsa «Inicia sesión con Google»; en el popup del emulador: «Add new account» → «Auto-generate user information» → «Sign in with Google.com».
2. «Importar presentación (JSON)» y elige `examples/presentacion-demo.json`. Aparece «Presentación importada».
3. «Crear sesión» en «IA en la educación». Llegas al panel `/control/<id>` con el código de 6 caracteres y el QR.
4. Pulsa «Abrir proyector» (o ve a `/present/<id>` en la misma sesión de navegador).
5. En otras ventanas (idealmente de móvil, o ventanas de incógnito distintas) abre `/join`, escribe el código y un alias opcional.
6. Panel: «Iniciar» (móviles: «Mira la pantalla principal») → «Siguiente» (la pregunta aparece en móviles y el proyector muestra «Entra en <url> con el código XXXXXX»).
7. Los participantes responden. El panel muestra «Respuestas: N» y «Conectados (aprox.): N».
8. «Publicar resultados» muestra las barras en el proyector. El demo trae `settings.liveResults: true`, así que las barras se actualizan solas; al apagar «Resultados en vivo en el proyector» el servidor congela en ese momento los conteos actuales (también para los móviles); desde ahí solo cambian con «Actualizar resultados».
9. «Cerrar actividad» (móviles: «La actividad se cerró») y «Finalizar» (pide confirmación; móviles: «La sesión terminó. ¡Gracias por participar!», proyector: «Gracias»).

## Scripts

| Comando | Qué hace |
|---|---|
| `npm run dev` | Vite en `0.0.0.0:5173` |
| `npm run build` | `typecheck` + `vite build` |
| `npm run build:functions` | Empaqueta las Functions con esbuild (`functions/lib/index.js`) |
| `npm run typecheck` | `tsc --noEmit` del front y de `functions` |
| `npm run test:unit` | Vitest (shared, functions, web) sin emuladores |
| `npm run test:emu` | Reglas e integración contra emuladores (`firebase emulators:exec`) |
| `npm run test:e2e` | Compila Functions y ejecuta Playwright contra emuladores (levanta Vite si no está en marcha) |
| `npm run emulators` | Emuladores en modo interactivo |

Si aparece el aviso `MetadataLookupWarning`, exporta `METADATA_SERVER_DETECTION=none`.

## Probar con teléfonos reales desde WSL2

Los móviles deben alcanzar Vite y los emuladores. Dos opciones:

1. **Red espejo (recomendada, Windows 11 22H2+):** en `%UserProfile%\.wslconfig`:
   ```ini
   [wsl2]
   networkingMode=mirrored
   ```
   Reinicia WSL (`wsl --shutdown`) y permite en el Firewall de Windows los puertos TCP **5173, 9099, 8080, 9000, 5001**.
2. **`netsh interface portproxy`** (PowerShell como administrador), por cada puerto, con la IP de WSL (`wsl hostname -I`):
   ```powershell
   netsh interface portproxy add v4tov4 listenport=5173 listenaddress=0.0.0.0 connectport=5173 connectaddress=<IP_WSL>
   New-NetFirewallRule -DisplayName "geek-slides" -Direction Inbound -Protocol TCP -LocalPort 5173,9099,8080,9000,5001 -Action Allow
   ```
   (repite `netsh` para 9099, 8080, 9000 y 5001).

Luego, en `.env`, usa la IP LAN del PC (no `localhost`):

```
VITE_EMULATOR_HOST=192.168.1.50
VITE_PUBLIC_BASE_URL=http://192.168.1.50:5173
```

Reinicia `npm run dev`. El QR del proyector apuntará a esa URL. El teléfono debe estar en la misma red.

## Despliegue futuro (NO ejecutado)

No se ha desplegado nada. Pasos previstos: crear un proyecto real de Firebase; activar el plan **Blaze** (Functions de 2.ª gen); habilitar **Google** como proveedor en Authentication y añadir los dominios autorizados; sustituir los valores `demo-*` de `.env`; `firebase deploy` (reglas, índices, Functions, Hosting). Nunca se ha ejecutado `firebase deploy` ni `firebase login`.

## Decisiones y diferencias respecto a la especificación

Diferencias del diseño (§14):

1. Sin outbox, proyección RTDB ni reconciliación: el estado público vive en Firestore y se escribe en la misma transacción (§5.2). RTDB solo para presencia.
2. Agregados recalculados desde respuestas en comandos del presentador, sin documento de agregado incremental (§6).
3. Proyector = propietario autenticado (§5.4); enlaces delegados en entregas posteriores.
4. Resultados en vivo calculados en el proyector a partir de las respuestas (§6.1); interruptor `liveResults` nuevo, no presente en la especificación.
5. Alcance reducido según §3.

Decisiones adicionales y limitaciones conocidas:

- **`firebase-tools` es devDependency local:** el binario global antepone Node 20 al `PATH` dentro de `emulators:exec` y rompe Vitest 5. Los scripts npm usan el local.
- **TypeScript 7.0.2:** se usó sin necesidad del fallback `^5.9`; typecheck y build pasan con él.
- **Cupo de sesión (300) aproximado bajo concurrencia:** el conteo agregado de miembros dentro de la transacción no bloquea inserciones concurrentes, por lo que uniones simultáneas pueden superar ligeramente el cupo.
- **Límite de intentos de código:** 10 fallos por UID en 10 minutos con ventana **fija**; en el borde de dos ventanas pueden caber hasta ~19 fallos.
- **Códigos de unión:** 6 caracteres del alfabeto `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sin 0/O/1/I), guardados como SHA-256, caducan a las 12 h o al finalizar la sesión; se normalizan (mayúsculas, sin espacios ni guiones).
- **`requestId`:** el cliente debe generar uno **nuevo por cada intento lógico** y reutilizar el mismo solo en reintentos de ese intento (así el servidor responde con el recibo previo y no duplica). Un `requestId` reutilizado para otro comando devuelve el resultado anterior.
- Un replay de `controlSession` devuelve el `publicState` de la primera ejecución; los clientes solo aplican revisiones mayores.
- Con `liveResults` apagado el proyector muestra la **instantánea publicada**, no las respuestas posteriores. Apagar el interruptor con resultados visibles **recalcula** esa instantánea en ese momento (así las barras no retroceden a números viejos); encenderlo conserva la instantánea almacenada hasta que llegan respuestas.
- **Escala:** máximo 100 pasos entre `min` y `max` (la importación lo rechaza).
- **Móviles por HTTP en la LAN:** los `requestId` no usan `crypto.randomUUID()` (solo existe en HTTPS/localhost) sino `crypto.getRandomValues`, así que funcionan en `http://192.168.x.x:5173`.
- La caducidad por `timeLimitSeconds` la aplica el servidor al recibir respuestas; los clientes no muestran temporizador en esta entrega.
- **Sin script de semilla:** la importación por la interfaz y la prueba e2e cubren ese uso.

## Pasos manuales pendientes (NO realizados)

- Prueba con teléfonos reales por LAN desde WSL2.
- Despliegue real (ver arriba).
- Prueba de carga con 100 asistentes.
- Medición de latencia p95.
- Si Chromium no arranca por librerías del sistema: `sudo npx playwright install-deps chromium` (no fue necesario en esta máquina).

## Resultados de validación

Fecha: 2026-11-30 (WSL2, Node 22.23.4, Playwright 1.65.1, Chromium 159). Salida real, resumida:

| Comando | Resultado |
|---|---|
| `npm run typecheck` | sin errores (código de salida 0) |
| `npm run test:unit` | Test Files 20 passed (20); Tests 130 passed (130) |
| `npm run test:emu` | Test Files 7 passed (7); Tests 56 passed (56) |
| `npm run test:e2e` | `✓ [chromium] › tests/e2e/flujo.spec.ts › flujo completo… (23.4s)`; 1 passed |
| `npm run build` | typecheck OK y `✓ built in 595ms`; avisos: chunk > 500 kB (`index-*.js` 1,158.50 kB, gzip 353.13 kB) y dos `INEFFECTIVE_DYNAMIC_IMPORT` en `src/lib/callFunction.ts` |

Notas: `test:e2e` usó `METADATA_SERVER_DETECTION=none`. La primera ejecución e2e falló porque Playwright 1.65 necesitaba `chromium-1255` (no estaba en caché) y se instaló con `npx playwright install chromium`.
