# Ojo Ciudadano

Mapa ciudadano de huecos, obras inconclusas, alumbrado dañado y otros problemas de infraestructura.
Cualquier persona puede **reportar** un problema (con foto y ubicación), pero **solo se publica en el mapa
cuando un verificador del equipo va al sitio y confirma que existe**.

Stack: Next.js 15 (App Router, Server Actions) · PostgreSQL (`pg`) · fotos en disco · OpenStreetMap + Leaflet · Tailwind.

## Cómo funciona

1. **Reporte** (`/reportar`, público): categoría, título, descripción, ubicación (clic en mapa o GPS) y foto obligatoria.
   Entra con estado `pendiente` y **no es visible** públicamente.
2. **Verificación** (`/admin/dashboard`, solo admins): el verificador abre el reporte, va al lugar y lo marca como
   **verificado** (confirmando que visitó el sitio; opcionalmente con nota y foto tomada en el sitio) o lo **rechaza** con un motivo.
3. **Mapa público** (`/`): muestra únicamente los puntos `verificado`, con la fecha y la evidencia de la verificación.

Estados: `pendiente` → `verificado` | `rechazado` (se puede devolver a `pendiente`, lo que retira el punto del mapa).

## 1. Base de datos

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/schema.sql
DATABASE_URL=... node scripts/crear-admin.mjs correo@dominio.com
```

El mismo comando restablece la contraseña y el 2FA de un verificador. Para quitar el acceso, borra su fila en `admins`.

## 2. Ejecutar en local

```bash
pnpm install
cp .env.example .env.local      # completa las variables
pnpm dev
```

En local usa una carpeta propia, p. ej. `UPLOAD_DIR=./uploads`.

## Migrar desde Supabase

1. Copia los datos (con la base nueva ya creada con `db/schema.sql`):
   ```bash
   pg_dump "$SUPABASE_DB_URL" --data-only -t public.puntos -t public.contactos | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
   ```
2. Con la app desplegada, en la terminal del contenedor: `node scripts/migrar-fotos.mjs`
3. No borres el proyecto de Supabase hasta comprobar las fotos en el mapa.

Las cuentas y el 2FA de Supabase no se migran: crea cada verificador con `crear-admin.mjs`.

## 3. Subir a GitHub

```bash
git init
git add .
git commit -m "Ojo Ciudadano"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/ojo-ciudadano.git
git push -u origin main
```

`.env.local` está en `.gitignore`: nunca subas llaves al repositorio.

## 4. Deploy en Coolify

1. Crea la aplicación desde el repositorio con **Build Pack: Dockerfile**, puerto `3000`.
2. Agrega las variables de `.env.example`. Marca las `NEXT_PUBLIC_*` como variables de build.
3. En **Persistent Storage** crea un volumen montado en `/data/uploads`. Sin él, las fotos se pierden en cada despliegue.
   (Si usas un bind mount en lugar de un volumen, la carpeta debe pertenecer al UID 1000.)
4. Usa HTTPS: la cookie de sesión no funciona por HTTP en producción.
5. Haz copia de seguridad de la base **y** del volumen de fotos.

## Seguridad (OWASP)

| Control | Implementación |
|---|---|
| A01 Control de acceso | `src/middleware.ts` protege `/admin/*`; cada página y Server Action llama a `requireAdmin()`. |
| 2FA | Turnstile + contraseña (bcrypt) + TOTP. Los códigos no se pueden reutilizar. |
| A03 Inyección | Consultas parametrizadas, Zod y restricciones `CHECK`. |
| A04/A07 | Límite por IP y hora: 5 reportes, 5 mensajes, 10 intentos de login y 10 de código. |
| A05 Configuración | CSP, HSTS y demás cabeceras en `next.config.ts`. |
| A08 Integridad | JPG/PNG/WebP, máx. 5 MB, firma binaria, nombre UUID y sin sobrescritura. |

La app toma la IP de `x-forwarded-for`, que define el proxy de Coolify; no expongas el puerto 3000 directamente.

## Estructura

```
src/app/page.tsx            Mapa público (solo verificados)
src/app/reportar/           Formulario público de reporte
src/app/api/uploads/        Subida y entrega de fotos
src/app/admin/              Login, 2FA y panel de verificación
src/lib/                    db, auth, almacenamiento, validaciones
db/schema.sql               Esquema
scripts/                    Crear verificadores y migrar fotos
```
