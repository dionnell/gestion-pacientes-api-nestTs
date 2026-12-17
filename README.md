# Pacientes API

API de gestión de pacientes y citas para kinesiólogos y psicólogos.
**NestJS + TypeScript + Prisma + PostgreSQL (Neon)**, desplegada en Railway.

## Requisitos

- Node.js 20 o superior
- Una base de datos PostgreSQL en [Neon](https://neon.tech) (región São Paulo, `aws-sa-east-1`)

## Puesta en marcha

```bash
npm install                      # también ejecuta "prisma generate"
cp .env.example .env             # completa DATABASE_URL, DIRECT_URL, FRONTEND_URL y JWT_ACCESS_SECRET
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
├── common/
│   ├── auth/                  # guards (JWT y roles), decoradores (@Public, @Roles, @CurrentUser)
│   ├── domain/                # roles y profesiones
│   └── security/              # hash de contraseñas y firma de tokens
└── modules/
    ├── auth/                  # registro, login, refresh, logout (Fase 1)
    ├── users/                 # equipo de la organización (Fase 1)
    ├── patients/              # pacientes y consentimiento informado (Fase 2)
    ├── audit/                 # registro de auditoría (Fase 2)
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

## Autenticación, roles y organizaciones (Fase 1)

| Ruta | Acceso | Qué hace |
| --- | --- | --- |
| `POST /api/auth/register` | público | Crea una organización y su administrador |
| `POST /api/auth/login` | público | Inicia sesión |
| `POST /api/auth/refresh` | cookie | Renueva la sesión (rota el refresh token) |
| `POST /api/auth/logout` | cookie | Cierra la sesión |
| `GET /api/auth/me` | autenticado | Usuario y organización actuales |
| `GET/POST /api/users` | ADMIN | Lista y crea usuarios de la organización |
| `PATCH /api/users/:id/activate` y `/deactivate` | ADMIN | Activa o desactiva usuarios |

Cómo funciona:

- **Access token (JWT, 15 min)** en el header `Authorization: Bearer`. **Refresh token** opaco (30 días) en una cookie `httpOnly`; en la base de datos solo se guarda su hash. Cada refresh lo rota, y si alguien reutiliza uno ya usado se cierran todas las sesiones del usuario.
- **Todo es privado por defecto**: los guards globales exigen token salvo en rutas marcadas con `@Public()`. Los permisos por rol se declaran con `@Roles('ADMIN')`.
- **Aislamiento por organización centralizado:** los repositorios usan `prisma.forTenant(organizationId)`, un cliente que agrega `organization_id` a toda consulta y a todo dato creado (`infrastructure/database/tenant-scope.ts`). Las operaciones que no puede acotar (como `upsert`) se rechazan. Las consultas globales (login, correo único) usan el cliente normal de forma explícita.
- Contraseñas con bcrypt (costo 12), mínimo 10 caracteres. Límite de peticiones: 5/min en registro, 10/min en login.

### Recuperación de contraseña

| Ruta | Qué hace |
| --- | --- |
| `POST /api/auth/forgot-password` | Envía un enlace por correo. Responde **204 siempre**, exista o no el correo |
| `POST /api/auth/reset-password` | Cambia la contraseña con el token del enlace (`{ token, password }`) |

- El enlace (`FRONTEND_URL/reset-password#token=...`) **vale 30 minutos y se usa una sola vez**. El token va en el fragmento (`#`), que el navegador no envía al servidor, y en la base de datos solo se guarda su hash.
- No revela qué correos están registrados: la respuesta y el tiempo son los mismos. El envío del correo no se espera.
- Un solo correo por minuto por cuenta; un enlace nuevo anula los anteriores; límite de 3 solicitudes por minuto por IP.
- Al cambiar la contraseña se **cierran todas las sesiones abiertas** del usuario.
- El correo es genérico: solo contiene el enlace, nunca datos clínicos.

**Correo con Resend:** crea una API key en [resend.com](https://resend.com) y define `RESEND_API_KEY` y `EMAIL_FROM` (ej: `Pacientes <no-reply@tudominio.cl>`). Para enviar a cualquier destinatario hay que **verificar tu dominio** en Resend (registros SPF y DKIM); mientras tanto, con `onboarding@resend.dev` solo llegan correos a tu propia cuenta de Resend. Sin `RESEND_API_KEY`, en desarrollo el enlace se imprime en la consola y en producción no se envía nada.

Migración de esta parte (tabla `password_reset_tokens`):

```bash
npx prisma migrate dev --name password_reset_tokens
```

Pendiente: borrar periódicamente los tokens vencidos (tarea programada) y, más adelante, un "cambiar contraseña" para quien ya tiene sesión.

### Variables de entorno nuevas

| Variable | Descripción |
| --- | --- |
| `JWT_ACCESS_SECRET` | Secreto para firmar los access tokens (32 caracteres o más) |
| `COOKIE_SAME_SITE` | `lax` en local. En producción con front (Vercel) y API (Render) en dominios distintos: `none` |
| `ACCESS_TOKEN_TTL_MINUTES` / `REFRESH_TOKEN_TTL_DAYS` | Opcionales (15 y 30 por defecto) |
| `RESEND_API_KEY` / `EMAIL_FROM` | Envío de correos (recuperación de contraseña) |
| `PASSWORD_RESET_TTL_MINUTES` | Vigencia del enlace de recuperación (30 por defecto) |

### Migración

Esta fase agrega la tabla `refresh_tokens`:

```bash
npx prisma migrate dev --name auth_refresh_tokens
```

Sube la carpeta `prisma/migrations` al repositorio: en producción se aplica con `prisma migrate deploy`.

### Limitaciones conocidas

- **Safari y cookies entre dominios distintos:** con front y API en dominios distintos, Safari bloquea la cookie de refresh y la sesión se pierde al recargar. La solución definitiva es usar un dominio propio para ambos (por ejemplo `app.tudominio.cl` y `api.tudominio.cl`) con `COOKIE_SAME_SITE=lax`.
- Si se abren varias pestañas a la vez, dos renovaciones simultáneas pueden cerrar la sesión (por la detección de reutilización). Se puede resolver más adelante con un período de gracia.
- Pendiente de la Fase 1: 2FA para profesionales.

## Pacientes y consentimiento (Fase 2)

| Ruta | Roles | Qué hace |
| --- | --- | --- |
| `GET /api/patients?search=&status=&page=&pageSize=` | todos | Búsqueda rápida y paginada (nombre, apellido, correo, teléfono) |
| `POST /api/patients` | todos | Registra un paciente y, opcionalmente, los consentimientos que aceptó |
| `GET /api/patients/:id` | todos | Ficha con consentimientos y su estado (queda auditado) |
| `PATCH /api/patients/:id` | todos | Edita datos; enviar `""` o `null` borra un dato opcional |
| `POST /api/patients/:id/archive` y `/restore` | ADMIN, PROFESSIONAL | Archiva o restaura (los pacientes nunca se borran) |
| `POST /api/patients/:id/consents` | todos | Registra la aceptación de la versión **vigente** de un consentimiento |
| `GET /api/patients/:id/audit` | ADMIN | Quién consultó o modificó la ficha y cuándo |
| `GET /api/consent-templates` | todos | Textos y versión vigente de los consentimientos |

Cómo funciona:

- **Consentimiento con fecha y versión:** cada aceptación es un registro nuevo (no se sobrescribe) con tipo, versión, fecha y quién lo registró. La versión la define siempre el servidor (`modules/patients/domain/consent-templates.ts`); el cliente no puede enviarla. Si cambias un texto, sube su versión: quienes aceptaron la anterior quedan como **Desactualizado** (`VALID` / `OUTDATED` / `MISSING`).
- **Los textos de los consentimientos son una base genérica**: deben ser revisados por un abogado especialista antes del lanzamiento.
- **Auditoría:** se registra crear, consultar, editar, archivar, restaurar y consentimientos. La auditoría guarda solo nombres de campos, nunca el contenido clínico.
- **Archivar, no borrar:** un paciente archivado no aparece en la lista por defecto y no se puede editar ni registrar consentimientos hasta restaurarlo.
- Todo usa `prisma.forTenant(organizationId)`: una organización no puede ver ni modificar pacientes de otra.

### Migración

Esta fase agrega valores a `AuditAction`, la columna `recorded_by_id` en `consents` y un índice en `patients`:

```bash
npx prisma migrate dev --name patients_consent_audit
```

Sube la carpeta `prisma/migrations` al repositorio.

### Limitaciones conocidas

- La búsqueda ignora mayúsculas pero **no acentos** ("Perez" no encuentra "Pérez"). Se puede resolver más adelante con la extensión `unaccent` de PostgreSQL.
- Crear un paciente con consentimientos, y su registro de auditoría, son operaciones consecutivas, no una sola transacción. Si una falla a medias, el paciente queda creado y el consentimiento se puede registrar desde su ficha.
- Los datos del paciente aún no están cifrados a nivel de campo (previsto en la Fase 7).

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
