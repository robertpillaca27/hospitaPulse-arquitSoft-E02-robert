# Estructura vigente e integración backend-frontend

> **Proyecto:** HospitaPulse — Hospital Regional de Ayacucho
> **Estado:** estructura ejecutable verificada al 30 de noviembre de 2026
> **Tipo:** aplicación fullstack con backend y frontend desplegables por separado

## 1. Estructura real del repositorio

```text
.
├── .github/workflows/                 # CI, E2E, contenedores y despliegue AWS
├── docs/                              # análisis, arquitectura, diseño, C4 y specs
│   ├── 01-analisis-de-sistema/
│   ├── 02-arquitectura-software/
│   ├── 03-diseño-de-software/
│   ├── 04-modelo-c4/
│   ├── evidence/                      # resultados de k6 y Playwright
│   └── specs/                         # specs, informe, presentación y operación
├── frontend/                          # aplicación Next.js
│   ├── e2e/                           # Playwright
│   ├── src/
│   │   ├── app/                       # App Router y páginas
│   │   ├── components/                # componentes compartidos
│   │   └── lib/api/                   # clientes HTTP y validación runtime
│   └── tests/                         # Vitest y pruebas de empaquetado
├── migrations/                        # Alembic
│   └── versions/
├── scripts/                           # respaldo/restauración PostgreSQL
├── src/app/                           # API FastAPI
│   ├── api/v1/                        # composición de routers y errores
│   ├── modulos/                       # dominios funcionales
│   └── shared/                        # configuración y acceso a base de datos
├── taskify/                           # entorno Spec Kit independiente
│   ├── .specify/
│   └── specs/001-hospitapulse-mvp/
├── tests/                             # pytest y carga k6
├── compose.yaml                       # API, frontend, PostgreSQL y Redis local
├── Dockerfile                         # contenedor backend
└── README.md
```

No existe una raíz de monorepo npm ni un paquete Python instalable. Backend y
frontend tienen ciclos de dependencias y comandos separados.

## 2. Backend vigente

La API registra únicamente cinco familias públicas bajo `/api/v1`:

| Familia | Prefijo | Estado |
|---|---|---|
| Asistente | `/asistente` | implementado |
| Autenticación | `/auth` | implementado |
| Encuestas e indicadores | `/encuestas` | implementado |
| Módulos institucionales | `/institucional` | implementado como MVP |
| Gestión de personal | `/personal` | implementado |

La composición ocurre en `src/app/api/v1/router.py`; la aplicación se crea en
`src/app/main.py`.

### Módulos con comportamiento implementado

```text
src/app/modulos/
├── auth/                   # credenciales, JWT, cookie, dependencias de rol
├── usuarios/               # personal, importación y repositorio PostgreSQL
├── encuestas/              # dominio, casos de uso, repositorio y caché
├── asistente/              # contrato y ruta Gemini
└── institucional/          # sugerencias, planes, reconocimientos, organigrama,
                            # eventos, comunicaciones y auditoría
```

`encuestas`, `usuarios` y parcialmente `auth` siguen límites de dominio,
aplicación, infraestructura y presentación. El módulo `institucional` conserva
deuda documentada: sus rutas coordinan directamente modelos SQLAlchemy.

### Scaffolding no implementado

Los directorios siguientes contienen únicamente paquetes iniciales o un
`index.py` vacío y no exponen routers:

- `areas/`
- `auditoria/`
- `notificaciones/`
- `reportes/`
- `supresion/`

Su presencia representa evolución arquitectónica futura. No deben contarse como
funcionalidades implementadas. La auditoría actual vive dentro de
`institucional/`; la regla de supresión de `N >= 5` vive en el flujo de
`encuestas/`; los indicadores actuales no constituyen un módulo `reportes`
independiente.

## 3. Frontend vigente

```text
frontend/src/
├── app/
│   ├── page.tsx
│   ├── encuestas/page.tsx
│   ├── personal/page.tsx
│   ├── recuperar-contrasena/page.tsx
│   └── modulos/[module]/page.tsx
├── components/
│   ├── help-chatbot.tsx
│   ├── institutional-workspace.tsx
│   └── session-expiration.tsx
└── lib/
    ├── api/
    │   ├── base.ts
    │   ├── health.ts
    │   ├── indicators.ts
    │   ├── institutional.ts
    │   ├── personnel.ts
    │   └── surveys.ts
    └── help-assistant.ts
```

El frontend usa Next.js App Router. No existen actualmente las carpetas
`features/`, `types/`, `public/` ni clientes generados desde OpenAPI. Los
contratos TypeScript se mantienen en clientes HTTP validados manualmente.

La ruta dinámica `/modulos/[module]` atiende los módulos institucionales
conectados; el shell común adapta navegación y acciones según el rol devuelto
por la API.

## 4. Pruebas y evidencia

```text
tests/
├── load/indicators.js
├── test_api_root.py
├── test_assistant.py
├── test_indicators_cache.py
├── test_institucional.py
├── test_personnel_password_reset.py
└── test_session_duration.py

frontend/tests/
frontend/e2e/core-flow.spec.ts
docs/evidence/
```

CI ejecuta pytest con PostgreSQL, typecheck/build/tests de frontend, Playwright
con Compose y builds de ambas imágenes.

## 5. Spec Kit

`taskify/` es un proyecto Spec Kit independiente dentro del repositorio principal.
Esta ubicación es deliberada para mantener sus plantillas y `.specify/`
separados. Su artefacto activo es
`taskify/specs/001-hospitapulse-mvp/`, que documenta retrospectivamente el
trabajo y referencia código de la raíz.

Los Markdown históricos y de presentación viven en `docs/specs/`; no deben
duplicarse dentro de `taskify/specs/`.

## 6. Criterios de higiene estructural

- Archivos `.DS_Store` no forman parte del producto.
- `.env`, task definitions ECS, `.tsupgrader/`, cobertura y salidas de pruebas
  son artefactos locales o sensibles y están ignorados.
- `tecnologia/` no contiene código ejecutable y no es una capa del sistema.
- Los cambios de estructura deben reflejarse también en este documento,
  `README.md`, los documentos de `docs/specs/` y el plan Spec Kit.
