# Plan de implementación: HospitaPulse MVP

**Rama**: `principal`  
**Fecha**: 2026-11-30  
**Especificación**: [spec.md](./spec.md)

## Resumen

Se implementó un monolito modular de clima organizacional con una API y un
frontend web. El flujo principal protege la autenticación, el anonimato de
encuestas y la divulgación de indicadores. Los módulos institucionales ofrecen
un MVP operativo, mientras la infraestructura permite desarrollo local,
contenedores, integración continua y una demostración AWS.

## Contexto técnico

**Lenguaje/versión**: Python 3.12+; TypeScript 5.8  
**Dependencias principales**: FastAPI, Pydantic v2, SQLAlchemy, PostgreSQL,
Redis, bcrypt/PyJWT, Google Gemini SDK, Next.js 15, React 19  
**Persistencia**: PostgreSQL para cuentas, encuestas y módulos; Redis solo para
agregados de indicadores  
**Pruebas**: pytest, Vitest, Playwright y k6  
**Plataforma destino**: aplicación web responsiva; contenedores Linux  
**Tipo de proyecto**: API + frontend, en monolito modular  
**Objetivos de rendimiento**: prueba local de indicadores con 50 VU por dos
minutos, menos de 1 % de errores y p95 menor a 500 ms  
**Restricciones**: cookie HttpOnly; expiración absoluta de 10 minutos; N >= 5;
contraseñas solo como hash; secretos fuera del cliente  
**Escala/alcance**: MVP para una institución y entorno de demostración

## Revisión de la Constitución

### Antes del diseño

- **Privacidad por diseño**: cumplimiento parcial en encuestas. Los envíos no
  enlazan directamente con usuarios, pero la marca de participación por
  cuenta/encuesta y los metadatos pueden permitir correlaciones; esta tensión
  con el principio I requiere revisión institucional. Los indicadores aplican
  supresión y las sugerencias no almacenan actor.
- **Autorización en servidor**: CUMPLE en rutas principales y MVP institucional.
- **Arquitectura modular**: CUMPLE parcialmente. Encuestas y personal utilizan
  dominio/casos de uso/puertos; las rutas institucionales mantienen deuda por
  coordinar SQLAlchemy directamente.
- **Contratos estrictos**: CUMPLE en DTO Pydantic y clientes tipados.
- **Evidencia**: CUMPLE. Existen pruebas, CI configurado, E2E local y evidencia
  k6. Los resultados se documentan con sus límites.

### Después del diseño

- La caché no recibe datos individuales; la marca de participación se documenta
  como tensión pendiente con la garantía estricta de privacidad.
- La deuda del módulo institucional queda aislada y trazada como limitación.
- No se declara cumplimiento productivo hasta resolver migraciones controladas,
  observabilidad, restauración, retención y aprobación.

## Estructura del proyecto

```text
../
├── src/app/                    # API FastAPI y módulos del backend
├── frontend/src/               # Next.js, clientes API y experiencia web
├── frontend/tests/             # Vitest
├── frontend/e2e/               # Playwright
├── tests/                      # pytest y prueba k6
├── migrations/                 # migración inicial Alembic
├── scripts/                    # respaldo/restauración y utilidades
├── .github/workflows/          # CI y despliegue AWS configurado
└── docs/                       # especificaciones, evidencia y operación

taskify/specs/001-hospitapulse-mvp/
├── spec.md
├── plan.md
├── research.md
├── data-model.md
├── quickstart.md
├── contracts/http-api.md
├── tasks.md
└── implementation-status.md
```

**Decisión de estructura**: monolito modular con frontend separado. Las rutas de
la API se agrupan bajo `/api/v1`; los dominios principales usan adaptadores de
persistencia. La ubicación `taskify/` contiene los artefactos Spec Kit, mientras
el código fuente sigue en la raíz del repositorio.

**Scaffolding detectado**: `areas`, `auditoria`, `notificaciones`, `reportes` y
`supresion` no exponen routers ni comportamiento implementado. No forman parte
de las tareas completadas. `auditoria` e indicadores/supresión existen
operativamente dentro de `institucional` y `encuestas`, respectivamente.

## Diseño de implementación realizado

### API y sesión

1. `app.main` crea FastAPI, CORS, ciclo de vida y router principal.
2. Auth valida credenciales con hash, crea JWT y cookie HttpOnly.
3. Dependencias centralizadas extraen sesión, rol, estado activo y requisito de
   cambio de contraseña.
4. El backend devuelve identidad segura; el frontend no lee ni almacena JWT.

### Encuestas e indicadores

1. El administrador elige modo y formato; el programador recupera periodos
   pendientes en hora de Lima y copia las últimas preguntas por grupo.
2. Se garantiza una encuesta por año, mes y tipo y se evita duplicar el tema de
   equipo entre formatos integrado e independiente.
3. La validación exige responder todas las preguntas con valores Likert estrictos.
   Una marca separada limita nuevos envíos por persona y encuesta.
4. El caso de uso aplica N >= 5 por encuesta antes de entregar agregados.
5. Redis conserva solo indicadores seguros de bienestar y degrada a PostgreSQL
   si falla; equipo consulta la base directamente.
6. El frontend crea un PDF con agregados, prioridades y recomendaciones no
   clínicas, sin exportar respuestas individuales.

### Personal

1. El puerto de personal permite crear, listar, cambiar rol/estado y
   restablecer credenciales.
2. La contraseña temporal se genera y devuelve una única vez.
3. La importación procesa XLSX sin conservar el archivo.
4. La cuenta inicial se obtiene desde configuración externa.

### Módulos institucionales

1. Sugerencias preservan anonimato al no contener actor.
2. Planes, reconocimientos, organigrama, eventos, comunicaciones y auditoría
   utilizan entidades SQLAlchemy y contratos tipados.
3. Cada ruta aplica la política de roles del contrato.
4. El MVP registra auditabilidad administrativa seleccionada.

### Frontend

1. La pantalla inicial valida sesión y presenta login cuando corresponde.
2. La navegación y las acciones se adaptan al rol.
3. Encuestas, indicadores y personal consumen clientes HTTP tipados.
4. `InstitutionalWorkspace` integra los módulos MVP mediante una experiencia
   común.
5. El chatbot envía solamente la pregunta corriente.
6. La gestión permite crear encuestas manuales y consultar su historial; el
   personal puede elegir periodos y el administrador elegir periodo y tipo.

### Entrega y validación

1. Docker Compose publica loopback para desarrollo y coordina los cuatro
   servicios.
2. Las imágenes separan API y frontend; el frontend usa modo standalone y
   usuario no root.
3. GitHub Actions contiene CI de backend, frontend, E2E y contenedores.
4. El workflow AWS construye imágenes y actualiza servicios ECS cuando se
   habilita.
5. La demostración usa EFS, Cloud Map, ALB y un túnel temporal Cloudflare. La
   generación mensual corresponde a la API; el túnel solo proporciona acceso.
6. La base local y la desplegada son independientes. Una migración de datos
   requiere autorización, respaldo, comprobación y verificación explícitos.

## Seguimiento de complejidad

| Excepción | Justificación | Alternativa descartada |
|---|---|---|
| Rutas institucionales coordinan SQLAlchemy | Reducir el costo del MVP manteniendo contratos y permisos | Extraer todos los casos de uso antes de validar los flujos prolongaba la entrega; queda registrado para remediación |
| `create_all` al iniciar además de Alembic | Facilidad local y primera migración disponible | Exigir migración controlada desde el inicio bloqueaba el entorno de demostración; no se considera apto para producción |
