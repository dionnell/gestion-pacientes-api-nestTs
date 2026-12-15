# Pacientes API

API de gestión de pacientes y citas para kinesiólogos y psicólogos.
**NestJS + TypeScript + Prisma + PostgreSQL (Neon)**, desplegada en Railway.

## Requisitos

- Node.js 20 o superior
- Una base de datos PostgreSQL en [Neon](https://neon.tech) (región São Paulo, `aws-sa-east-1`)

## Puesta en marcha

```bash
npm install                      # también ejecuta "prisma generate"
cp .env.example .env             # y completa DATABASE_URL, DIRECT_URL y FRONTEND_URL
npx prisma migrate dev --name init   # crea las tablas en Neon
npm run start:dev
```

- API: `http://localhost:3000/api`
- Healthcheck: `GET /api/health` (responde 503 si la base de datos no está disponible)
- Documentación Swagger: `http://localhost:3000/docs` (desactivada en producción)

> Funciona igual con pnpm (`pnpm install`, `pnpm start:dev`, etc.).

## Scripts

| Script | Qué hace |
| --- | --- |
| `npm run start:dev` | Servidor con recarga automática |
| `npm run build` / `npm run start:prod` | Compila y ejecuta `dist/main` |
| `npm run lint` / `lint:fix` | ESLint (+ Prettier) |
| `npm run typecheck` | Revisa tipos sin compilar |
| `npm test` / `npm run test:e2e` | Tests unitarios y e2e |
| `npm run prisma:migrate:dev` | Crea y aplica una migración en desarrollo |
| `npm run prisma:migrate:deploy` | Aplica migraciones en producción |

## Arquitectura

Monolito modular con capas por módulo (inspirado en clean architecture). La regla de dependencia apunta hacia adentro: `presentation → application → domain`, y `infrastructure` implementa los puertos del dominio.

```
src/
├── main.ts                    # arranque: CORS, helmet, Swagger
├── app.setup.ts               # configuración compartida con los tests e2e
├── app.module.ts
├── config/                    # validación de variables de entorno (zod)
├── infrastructure/
│   └── database/              # PrismaService y PrismaModule (global)
└── modules/
    └── health/                # módulo de ejemplo
        ├── domain/            # tipos y puertos (sin dependencias de Nest ni Prisma)
        ├── application/       # casos de uso (un archivo por acción)
        ├── infrastructure/    # adaptadores: implementan los puertos (Prisma)
        ├── presentation/      # controladores y DTOs
        └── health.module.ts
```

Reglas del proyecto:

1. **El controlador no tiene lógica**: valida la entrada, llama a un caso de uso y devuelve el resultado.
2. **Los casos de uso dependen de puertos** (clases abstractas en `domain/`), nunca de Prisma directamente. Así se testean con un fake, sin base de datos (ver `check-health.use-case.spec.ts`).
3. **Prisma solo se usa en `infrastructure/`.**
4. **Multi-tenant:** toda consulta de negocio debe filtrar por `organizationId`.
5. Un archivo, una responsabilidad; nombres que expliquen la intención.

### Cómo agregar un módulo (ejemplo: `patients`)

```
modules/patients/
├── domain/            patient.entity.ts, patient.repository.ts (puerto)
├── application/       create-patient.use-case.ts, search-patients.use-case.ts
├── infrastructure/    prisma-patient.repository.ts
├── presentation/      patients.controller.ts, dto/create-patient.dto.ts
└── patients.module.ts   # { provide: PatientRepository, useClass: PrismaPatientRepository }
```

Luego impórtalo en `AppModule`.

## Base de datos

El esquema está en `prisma/schema.prisma` (tablas y columnas en snake_case). La **constraint anti solapamiento de citas** no se puede expresar en Prisma: está en `prisma/sql/fase-3-appointments-no-overlap.sql`, con las instrucciones para aplicarla en la Fase 3.

Las fechas se guardan en UTC (`timestamptz`) y se muestran en `America/Santiago`.

## Despliegue en Railway

1. Crea un servicio desde este repositorio.
2. Variables: `DATABASE_URL` (pooled), `DIRECT_URL` (directa), `FRONTEND_URL` (dominio de Vercel) y `NODE_ENV=production`.
3. `railway.json` ya define el comando de inicio (aplica migraciones y arranca) y el healthcheck en `/api/health`.

## Notas

- Las notas privadas (`private_note`) deben protegerse con un guard en el backend, no solo ocultarse en el frontend.
- Datos de salud = datos sensibles: nunca enviar información clínica por correo; usar enlaces seguros con vencimiento.
