# Velli Pro

SaaS multi-tenant para estudios de belleza de una o varias especialidades
(peluquería, barbería, uñas, cejas y pestañas): atención con cotizador de
costos y comisiones, fichero de clientes (CRM), agenda, vitrina pública,
reportes y PDF con la marca del estudio. PWA mobile-first.

**Stack:** Next.js 16 · React 19 · TypeScript · Tailwind 4 · Supabase (Auth,
Postgres con RLS, Storage) · Upstash Redis (rate limit) · Bold (suscripciones
prepago) · Sentry. El análisis capilar con IA se retiró: la app no usa
proveedores de IA.

## Desarrollo

```bash
npm install
npm run dev
```

Abre [http://localhost:3000](http://localhost:3000). Variables de entorno en
`.env.local`: copia `.env.local.example` (Supabase, Upstash y Bold).

Antes de dar una tarea por terminada: `npm run typecheck`, `npm test` y
`npx next build --webpack`. En Windows el build local va con `--webpack`
porque Turbopack falla por un bloqueo de puertos de WinNAT (ver `AGENTS.md`).

## Documentación interna

- `AGENTS.md` / `CLAUDE.md` — convenciones para agentes de código.
- `supabase/README.md` — schema, migraciones aplicadas y cómo regenerar
  `schema.sql`.
- `PAGOS.md` — modelo de suscripciones prepago con Bold.
- `docs/AUDITORIA_INTEGRAL_POST_PASO5.md` — auditoría posterior al Paso 5 y
  blindaje previo a la Ola D2.

## Deploy

Push a `main` despliega a producción vía Vercel (proyecto `velli`). Las
migraciones SQL (`supabase/migration-*.sql`) se aplican a mano en el SQL
Editor de Supabase **antes** del deploy correspondiente.
