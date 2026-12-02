# Estado de implementación y trabajo realizado

## Resumen ejecutivo

HospitaPulse contiene un MVP funcional con API, frontend, persistencia, caché,
módulos institucionales, pruebas automatizadas, contenedores y una
configuración de demostración AWS. El repositorio incluye evidencia local para
pruebas de backend, frontend, Playwright y k6.

## Implementado con evidencia en el repositorio

### Plataforma

- API FastAPI modular bajo `src/app/`.
- Frontend Next.js responsivo bajo `frontend/`.
- PostgreSQL, Redis, Docker Compose y volumen persistente local.
- Migraciones Alembic iniciales y de gestión/tipos de encuestas.
- Scripts manuales de respaldo y restauración.

### Seguridad y acceso

- Login local por usuario y contraseña.
- JWT en cookie HttpOnly con expiración absoluta de diez minutos.
- Verificación de cuentas activas y cambio obligatorio de contraseña.
- Autorización backend para `staff`, `supervisor` y `admin`.
- Creación, rol, estado, importación XLSX y restablecimiento administrativo.
- Contraseñas temporales de una sola lectura y persistencia únicamente hash.
- Perfil autenticado con foto, nombre visible y correo de respaldo.
- Cambio de contraseña propio y recuperación SMTP con token de un solo uso.
- Logo institucional actualizable únicamente por administradores.

### Encuestas

- Encuestas de bienestar y clima de equipo, integradas o independientes, con
  unicidad por año, mes y tipo.
- Creación automática por la API y manual desde administración; recuperación
  de periodos pendientes y copia de preguntas previas por grupo.
- Plantillas iniciales y preguntas manuales configurables.
- Validación estricta 1–5.
- Envíos sin identificador directo de usuario y marca separada que limita los
  nuevos envíos a uno por persona y encuesta.
- Selección de meses anteriores y aviso ante una respuesta repetida.
- Acuse de recibo y navegación posterior.

### Indicadores

- Cálculo por año, mes y tipo, con dimensiones y preguntas invertidas.
- Supresión total con `N < 5`.
- Agregados divulgables con `N >= 5`.
- Caché Redis de bienestar por periodo con TTL y fallback; equipo no usa esa
  caché. Invalidación al registrar una respuesta de bienestar.
- PDF administrativo con indicadores y recomendaciones generales no clínicas.
- Prueba k6 local documentada: 57.173 solicitudes, 0 % de errores y p95
  182,64 ms.

### Módulos institucionales

- Sugerencias anónimas y moderación.
- Planes de mejora con progreso y estado.
- Reconocimientos con moderación/consentimiento.
- Organigrama con jerarquía y control de ciclos.
- Eventos, publicación, cupo y asistencia idempotente.
- Comunicaciones con audiencia y vigencia.
- Auditoría administrativa de solo lectura.

### Asistente

- Chat con Gemini desde backend.
- Solo se transmite la pregunta actual.
- Límite de 12 solicitudes por minuto por cliente/proceso.
- Errores explícitos para clave ausente, cuota, modelo y proveedor.
- Sin persistencia de preguntas en HospitaPulse.

### Pruebas y automatización

- pytest para API, personal, asistente, sesión, caché y módulos.
- Vitest para clientes del frontend.
- Playwright móvil para login/salud, administrador/indicadores y encuesta.
- GitHub Actions con CI, contenedores y E2E.
- Workflow AWS condicionado para construcción y actualización ECS.
- Validación de manifiestos del bundle standalone.

### Demostración desplegada

La demostración usa ECS Fargate, ECR, ALB, Cloud Map, EFS y Cloudflare Quick
Tunnel. Las migraciones de encuestas se aplicaron tras validarlas sobre una copia
restaurada y se conservó un respaldo privado cifrado. También se verificaron
servicios y rutas públicas del túnel. Es evidencia puntual, no una certificación
productiva ni una prueba continua de acceso autenticado.

## Pendiente o fuera del MVP

1. **SSO/Keycloak**: no implementado.
2. **Correo institucional**: invitaciones automáticas pendientes; la recuperación
   por token existe, pero requiere SMTP configurado y verificación operativa.
3. **Migraciones en despliegue**: Alembic existe, pero ECS no las ejecuta de
   manera controlada; la aplicación conserva `create_all`.
4. **Respaldos productivos**: hay scripts locales y respaldos puntuales privados
   en AWS; faltan programación, retención y restauraciones periódicas verificadas.
5. **Auditoría completa**: no registra todos los accesos/logout ni retención
   inmutable.
6. **Módulos institucionales**: faltan filtros/calendario, notificaciones,
   aprobación avanzada, exportación y programación de comunicaciones.
7. **Analítica avanzada**: falta ampliar tendencias y comparaciones seguras; el
   PDF mensual existente no constituye una exportación analítica completa.
8. **Clean Architecture institucional**: las rutas coordinan SQLAlchemy
   directamente y deben migrarse a casos de uso/puertos.
9. **Producción**: faltan dominio y certificado institucional, secretos
   gestionados, WAF, monitoreo, SLO, aprobación de privacidad y operación.
10. **Certificación de capacidad**: k6 local no prueba capacidad de producción.
11. **Scaffolding sin implementar**: `areas`, `auditoria`, `notificaciones`,
    `reportes` y `supresion` conservan paquetes iniciales, pero no exponen
    routers ni funcionalidad pública independiente.
12. **Privacidad de encuestas**: la marca separada y los metadatos pueden
    facilitar correlación; se requiere revisión institucional frente al
    principio I de la constitución. Los envíos históricos pueden repetirse.

## Estructura del repositorio verificada

- `src/app/`, `frontend/`, `tests/`, `migrations/` y `.github/workflows/`
  contienen la implementación ejecutable.
- `docs/specs/` contiene los seis documentos históricos y de presentación.
- `docs/01-analisis-de-sistema/` a `docs/04-modelo-c4/` contienen material
  académico y arquitectura inicial.
- `taskify/` es un proyecto Spec Kit independiente dentro del repositorio
  principal.
- Los archivos de macOS `.DS_Store`, `docs/FETCH_HEAD` y la carpeta vacía
  `tecnologia/` fueron retirados de la estructura versionada.

## Evidencia principal

- Especificaciones: `docs/specs/spec.md`, `docs/specs/spec-backend.md`,
  `docs/specs/spec-frontend.md`.
- Pruebas backend: `tests/`.
- Pruebas frontend: `frontend/tests/` y `frontend/e2e/`.
- CI/CD: `.github/workflows/`.
- Carga: `docs/evidence/k6-indicators-output.txt`.
- E2E: `docs/evidence/playwright-junit.xml`.
- Operación: `README.md` y documentación bajo `docs/`.

## Verificación de esta reconstrucción

- **Referencias estáticas**: todas las rutas de `tasks.md` existen en el
  repositorio.
- **Backend actual**: 23 pruebas aprobadas con `DATABASE_URL` deshabilitada,
  modo permitido para validar el contrato público sin PostgreSQL local.
- **Frontend actual**: no pudo ejecutarse con el Node instalado en este equipo;
  el proceso terminó con `Bad CPU type in executable`. La evidencia previa de
  Vitest, typecheck, build y Playwright se conserva en la documentación del
  proyecto, pero no fue revalidada en esta sesión.
- **Alcance del estado**: la reconstrucción distingue evidencia histórica,
  ejecución actual y pendientes; no certifica producción.
- **Ampliación mensual**: la validación previa registró 35 pruebas backend,
  10 pruebas frontend, cinco flujos móviles con API simulada y build local
  satisfactorios. Son resultados históricos de esa ejecución, no pruebas
  ejecutadas al actualizar esta documentación.
