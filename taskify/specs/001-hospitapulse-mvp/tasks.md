# Tareas: HospitaPulse MVP

**Entrada**: artefactos de `taskify/specs/001-hospitapulse-mvp/`  
**Estado**: registro retrospectivo de implementación  
**Pruebas**: incluidas porque existen en el repositorio  
**Convención**: `[x]` indica evidencia de código, prueba o documento; no implica
certificación productiva.
**Rutas**: todas las rutas de tareas son relativas a la raíz del repositorio.

## Fase 1: Preparación

- [x] T001 Crear monolito modular y router de API en `src/app/main.py`
- [x] T002 [P] Configurar dependencias Python en `requirements.txt`
- [x] T003 [P] Configurar Next.js y scripts en `frontend/package.json`
- [x] T004 [P] Externalizar configuración y CORS en `src/app/shared/config.py`
- [x] T005 Crear modelos y sesión de base de datos en `src/app/shared/database/`
- [x] T006 Crear variables de entorno de ejemplo en `.env.example`
- [x] T007 [P] Crear variables del frontend en `frontend/.env.example`

## Fase 2: Fundaciones

- [x] T008 Implementar modelo de usuario, estado, rol y hash en `src/app/modulos/usuarios/infraestructura/models.py`
- [x] T009 Implementar hash de contraseña en `src/app/modulos/auth/infraestructura/credentials.py`
- [x] T010 Implementar emisión, lectura y expiración JWT en `src/app/modulos/auth/presentacion/auth_routes.py`
- [x] T011 Implementar autorización y sesión obligatoria en `src/app/modulos/auth/presentacion/dependencies.py`
- [x] T012 Implementar cliente API con cookies en `frontend/src/lib/api/personnel.ts`
- [x] T013 Implementar shell autenticado y navegación por rol en `frontend/src/components/institutional-workspace.tsx`
- [x] T014 Implementar control visual de vencimiento en `frontend/src/components/session-expiration.tsx`
- [x] T015 [P] Implementar manejo de salud API en `frontend/src/lib/api/health.ts`
- [x] T016 [P] Implementar migración inicial en `migrations/versions/fa84176f2de7_initial_schema.py`

## Fase 3: Historia 1 — Encuesta segura (P1)

**Prueba independiente**: cambio de contraseña, obtención de encuesta y envío
anónimo sin identidad.

- [x] T017 [P] [US1] Definir encuesta y pregunta en `src/app/modulos/encuestas/dominio/encuesta.py`
- [x] T018 [P] [US1] Definir respuesta anónima en `src/app/modulos/encuestas/dominio/respuesta_anonima.py`
- [x] T019 [US1] Implementar contrato estricto de encuesta en `src/app/modulos/encuestas/presentacion/encuestas_schemas.py`
- [x] T020 [US1] Implementar registro de encuesta/respuestas sin usuario en `src/app/modulos/encuestas/infraestructura/models.py`
- [x] T021 [US1] Implementar casos de uso idempotentes en `src/app/modulos/encuestas/aplicacion/gestionar_encuesta_use_case.py`
- [x] T022 [US1] Implementar repositorio PostgreSQL en `src/app/modulos/encuestas/infraestructura/postgres_encuesta_repository.py`
- [x] T023 [US1] Exponer encuesta y envío con permisos en `src/app/modulos/encuestas/presentacion/encuestas_routes.py`
- [x] T024 [US1] Implementar cliente frontend de encuestas en `frontend/src/lib/api/surveys.ts`
- [x] T025 [US1] Implementar login, cambio de contraseña, respuestas y acuse en `frontend/src/app/encuestas/page.tsx`
- [x] T026 [US1] Validar el flujo móvil completo con Playwright en `frontend/e2e/core-flow.spec.ts`

## Fase 4: Historia 2 — Indicadores privados (P1)

**Prueba independiente**: comparar N=4 frente a N=5 y verificar cache hit,
invalidación y fallback.

- [x] T027 [P] [US2] Definir indicadores en `src/app/modulos/encuestas/dominio/indicadores.py`
- [x] T028 [US2] Implementar obtención agregada y privacidad en `src/app/modulos/encuestas/aplicacion/obtener_indicadores_use_case.py`
- [x] T029 [US2] Implementar puerto de caché en `src/app/modulos/encuestas/aplicacion/indicadores_cache.py`
- [x] T030 [US2] Implementar caché Redis seguro y TTL en `src/app/modulos/encuestas/infraestructura/redis_indicadores_cache.py`
- [x] T031 [US2] Integrar invalidación con el registro de respuestas en `src/app/modulos/encuestas/aplicacion/gestionar_encuesta_use_case.py`
- [x] T032 [US2] Exponer indicadores con autorización en `src/app/modulos/encuestas/presentacion/encuestas_routes.py`
- [x] T033 [US2] Implementar cliente y periodos en `frontend/src/lib/api/indicators.ts`
- [x] T034 [US2] Mostrar agregados o supresión en `frontend/src/app/page.tsx`
- [x] T035 [US2] Probar hit, TTL, privacidad, invalidación y fallback en `tests/test_indicators_cache.py`
- [x] T036 [US2] Crear carga local restringida en `tests/load/indicators.js`
- [x] T037 [US2] Conservar evidencia de carga en `docs/evidence/k6-indicators-output.txt`

## Fase 5: Historia 3 — Gestión de personal (P1)

**Prueba independiente**: crear/importar cuentas, cambiar estado/rol y restablecer
la contraseña de otra cuenta.

- [x] T038 [P] [US3] Definir roles en `src/app/modulos/usuarios/dominio/rol_personal.py`
- [x] T039 [US3] Definir puerto y caso de uso de personal en `src/app/modulos/usuarios/aplicacion/gestionar_personal_use_case.py`
- [x] T040 [US3] Implementar repositorio PostgreSQL de personal en `src/app/modulos/usuarios/infraestructura/postgres_usuario_repository.py`
- [x] T041 [US3] Implementar bootstrap seguro en `src/app/modulos/usuarios/infraestructura/bootstrap.py`
- [x] T042 [US3] Implementar CRUD administrativo e importación en `src/app/modulos/usuarios/presentacion/usuarios_routes.py`
- [x] T043 [US3] Implementar DTO estrictos de personal en `src/app/modulos/usuarios/presentacion/usuarios_schemas.py`
- [x] T044 [US3] Implementar cliente de personal, importación y reset en `frontend/src/lib/api/personnel.ts`
- [x] T045 [US3] Implementar pantalla de personal en `frontend/src/app/personal/page.tsx`
- [x] T046 [US3] Probar restablecimiento de contraseña en `tests/test_personnel_password_reset.py`

## Fase 6: Historia 4 — Sesión controlada (P1)

**Prueba independiente**: validar identidad, expiración absoluta, logout y
menú por rol.

- [x] T047 [US4] Implementar login y respuesta sin token JSON en `src/app/modulos/auth/presentacion/auth_routes.py`
- [x] T048 [US4] Implementar consulta de sesión y logout en `src/app/modulos/auth/presentacion/auth_routes.py`
- [x] T049 [US4] Implementar cambio de contraseña y renovación de cookie en `src/app/modulos/auth/presentacion/auth_routes.py`
- [x] T050 [US4] Implementar login y sesión visual en `frontend/src/app/page.tsx`
- [x] T051 [US4] Implementar recuperación asistida en `frontend/src/app/recuperar-contrasena/page.tsx`
- [x] T052 [US4] Probar expiración y duración de sesión en `tests/test_session_duration.py`
- [x] T053 [US4] Probar acceso base y salud en `tests/test_api_root.py`

## Fase 7: Historia 5 — Módulos institucionales (P2)

**Prueba independiente**: validar permisos y privacidad de sugerencias,
planes, reconocimientos, organigrama, eventos, comunicaciones y auditoría.

- [x] T054 [P] [US5] Definir entidades institucionales en `src/app/modulos/institucional/infraestructura/models.py`
- [x] T055 [P] [US5] Definir DTO institucionales estrictos en `src/app/modulos/institucional/presentacion/schemas.py`
- [x] T056 [US5] Implementar sugerencias anónimas y moderación en `src/app/modulos/institucional/presentacion/institucional_routes.py`
- [x] T057 [US5] Implementar planes de mejora en `src/app/modulos/institucional/presentacion/institucional_routes.py`
- [x] T058 [US5] Implementar reconocimientos y consentimiento en `src/app/modulos/institucional/presentacion/institucional_routes.py`
- [x] T059 [US5] Implementar directorio mínimo y organigrama en `src/app/modulos/institucional/presentacion/institucional_routes.py`
- [x] T060 [US5] Implementar eventos, publicación y asistencia idempotente en `src/app/modulos/institucional/presentacion/institucional_routes.py`
- [x] T061 [US5] Implementar comunicaciones y vigencia en `src/app/modulos/institucional/presentacion/institucional_routes.py`
- [x] T062 [US5] Implementar auditoría administrativa en `src/app/modulos/institucional/presentacion/institucional_routes.py`
- [x] T063 [US5] Implementar cliente institucional tipado en `frontend/src/lib/api/institutional.ts`
- [x] T064 [US5] Implementar navegación y pantallas MVP en `frontend/src/app/modulos/[module]/page.tsx`
- [x] T065 [US5] Integrar el espacio institucional común en `frontend/src/components/institutional-workspace.tsx`
- [x] T066 [US5] Probar anonimato, permisos, asistencia y vigencia en `tests/test_institucional.py`

## Fase 8: Historia 6 — Asistente de preguntas (P2)

**Prueba independiente**: solo la pregunta actual sale al proveedor; errores de
entrada, cuota, configuración y proveedor se distinguen.

- [x] T067 [P] [US6] Definir contrato de chat en `src/app/modulos/asistente/presentacion/asistente_schemas.py`
- [x] T068 [US6] Implementar proveedor, privacidad y rate limit en `src/app/modulos/asistente/presentacion/asistente_routes.py`
- [x] T069 [US6] Implementar cliente del asistente en `frontend/src/lib/help-assistant.ts`
- [x] T070 [US6] Implementar widget de ayuda en `frontend/src/components/help-chatbot.tsx`
- [x] T071 [US6] Probar contrato del backend en `tests/test_assistant.py`
- [x] T072 [US6] Probar envío mínimo y errores del cliente en `frontend/tests/help-assistant.test.ts`

## Fase 9: Historia 7 — Auditoría (P2)

**Prueba independiente**: un administrador filtra eventos; otros roles no
obtienen acceso y no existen operaciones de modificación.

- [x] T073 [US7] Registrar operaciones institucionales seleccionadas en `src/app/modulos/institucional/infraestructura/models.py`
- [x] T074 [US7] Exponer consulta filtrada de solo lectura en `src/app/modulos/institucional/presentacion/institucional_routes.py`
- [x] T075 [US7] Mostrar filtros y eventos a administradores en `frontend/src/app/modulos/[module]/page.tsx`

## Fase 10: Entrega, operación y validación

- [x] T076 [P] Definir backend en contenedor y usuario no root en `Dockerfile`
- [x] T077 [P] Definir frontend standalone en `frontend/Dockerfile`
- [x] T078 Crear despliegue local en `compose.yaml`
- [x] T079 [P] Crear respaldo y restauración manual en `scripts/db-backup.sh` y `scripts/db-restore.sh`
- [x] T080 Crear CI backend, frontend, E2E y contenedores en `.github/workflows/ci.yml`
- [x] T081 Crear workflow AWS condicionado en `.github/workflows/deploy-aws.yml`
- [x] T082 [P] Documentar especificación maestra en `docs/specs/spec.md`
- [x] T083 [P] Documentar backend y evidencia en `docs/specs/spec-backend.md`
- [x] T084 [P] Documentar frontend y límites en `docs/specs/spec-frontend.md`
- [x] T085 Documentar inicio, pruebas y demostración en `README.md`
- [x] T086 [P] Conservar evidencia de Playwright en `docs/evidence/playwright-junit.xml`
- [x] T087 [P] Validar empaquetado servidor Next.js en `frontend/tests/server-bundle-manifests.test.mjs`
- [x] T088 [US4] Permitir edición autenticada de perfil, correo de respaldo y
  foto en `src/app/modulos/auth/presentacion/auth_routes.py` y
  `frontend/src/app/perfil/page.tsx`
- [x] T089 [US4] Implementar recuperación SMTP con token de un solo uso en
  `src/app/modulos/auth/infraestructura/password_recovery.py`
- [x] T090 [US4] Permitir a administradores gestionar el logo institucional en
  `src/app/modulos/institucional/presentacion/branding_routes.py`
- [x] T091 [US4] Persistir perfil, branding y tokens mediante
  `migrations/versions/7c2b8d0f4a11_add_profile_branding_and_password_recovery.py`
- [x] T092 [US4] Probar foto, logo y recuperación en
  `tests/test_profile_recovery_branding.py`

## Fase 11: Gestión mensual, reportes y despliegue de demostración

**Prueba independiente**: seleccionar modo y formato, consultar encuestas por
periodo, rechazar un segundo envío y obtener indicadores y PDF solo con N ≥ 5.

- [x] T093 [US8] [REQ-001] Persistir modo, formato y marcas de participación en
  `src/app/modulos/encuestas/infraestructura/models.py` y
  `migrations/versions/1e9c2a78b341_survey_management.py`
- [x] T094 [US8] [REQ-002] Recuperar periodos pendientes y copiar plantillas por
  grupo en `src/app/modulos/encuestas/infraestructura/programacion_encuestas.py`
  y programar la revisión en `src/app/main.py`
- [x] T095 [US8] [REQ-003] Exponer gestión administrativa y preguntas manuales
  en `src/app/modulos/encuestas/presentacion/encuestas_routes.py` y
  `frontend/src/app/gestion-encuestas/page.tsx`
- [x] T096 [US8] [REQ-004] Diferenciar tipo y grupo y garantizar unicidad por
  periodo y tipo en `migrations/versions/2d4b8c17a521_survey_types.py` y
  `src/app/modulos/encuestas/infraestructura/postgres_encuesta_repository.py`
- [x] T097 [US1] [REQ-005] Consultar el historial y rechazar un segundo envío
  con marca separada en `frontend/src/app/encuestas/page.tsx` y
  `src/app/modulos/encuestas/infraestructura/postgres_encuesta_repository.py`
- [x] T098 [US2] [REQ-006] Seleccionar periodo y tipo con protección por muestra
  en `frontend/src/app/page.tsx` y
  `src/app/modulos/encuestas/presentacion/encuestas_routes.py`
- [x] T099 [US2] [REQ-007] Generar PDF no clínico con agregados y recomendaciones
  en `frontend/src/lib/monthly-report.ts`
- [x] T100 [US8] [REQ-001] [REQ-002] [REQ-004] [REQ-005] Probar programación,
  formatos, duplicados y privacidad en `tests/test_encuestas_mensuales.py`
- [x] T101 [US2] [REQ-006] [REQ-007] Probar reporte y flujos mensuales en
  `frontend/tests/monthly-report.test.ts` y `frontend/e2e/monthly-surveys.spec.ts`
- [x] T102 [US4] [REQ-008] Usar el origen HTTPS del túnel y documentar el
  aislamiento de entornos en `frontend/src/lib/api/base.ts` y
  `taskify/specs/001-hospitapulse-mvp/quickstart.md`; excluir archivos locales
  de las imágenes mediante `.dockerignore` y `frontend/.dockerignore`
- [ ] T103 [US8] Revisar institucionalmente el riesgo de correlación de marcas,
  metadatos y envíos históricos frente al principio I de
  `taskify/.specify/memory/constitution.md`
- [ ] T104 Automatizar respaldos, migraciones controladas y restauraciones
  verificadas para el entorno de despliegue en `.github/workflows/deploy-aws.yml`

## Dependencias y orden

1. Preparación y fundaciones preceden a todas las historias.
2. Encuesta, indicadores y personal comparten sesión y persistencia.
3. Indicadores dependen de respuestas para invalidar caché.
4. Módulos institucionales dependen de sesión y roles, no de encuestas.
5. Asistente puede validarse públicamente y no depende de datos internos.
6. CI, contenedores y despliegue se validan después de las funciones.
7. El PDF depende de indicadores divulgables; la creación automática depende de
   la configuración persistida, las plantillas y la disponibilidad de API/base.

## Oportunidades paralelas realizadas

- Backend y frontend de una misma historia pudieron avanzar en paralelo una vez
  fijado el contrato.
- Las pruebas de caché, asistente y módulos fueron independientes.
- Build, pruebas Python y pruebas frontend se ejecutan como jobs separados.

## Estrategia de entrega

El MVP se consolidó en este orden práctico:

1. sesión y arquitectura base;
2. encuesta anónima;
3. indicadores y privacidad;
4. administración de personal;
5. módulos institucionales;
6. asistente;
7. contenedores, pruebas y demostración AWS.

La documentación actual conserva esa trazabilidad mediante tareas `[x]` y un
estado separado de capacidades pendientes.
