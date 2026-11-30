# Investigación y decisiones implementadas

## Autenticación local

- **Decisión**: credenciales locales con JWT en cookie HttpOnly.
- **Razón**: permite completar el MVP con control de sesión verificable.
- **Alternativas**: Keycloak/SSO fue analizado y quedó fuera de esta versión.

## Sesión absoluta

- **Decisión**: vigencia de diez minutos desde login, sin extensión por actividad.
- **Razón**: reduce el tiempo de exposición y satisface el flujo solicitado.
- **Alternativa descartada**: sesión deslizante.

## Anonimato de encuestas

- **Decisión**: separar la autorización de la persistencia; la respuesta no
  contiene usuario ni clave de correlación.
- **Razón**: evita asociar directamente una respuesta con una cuenta.
- **Límite**: metadatos, logs y contexto operativo deben revisarse antes de
  procesar datos reales.

## Umbral de privacidad

- **Decisión**: enmascarar cualquier resultado con `N < 5`.
- **Razón**: entrega una barrera simple y verificable antes de exponer agregados.
- **Límite**: `N >= 5` por sí solo no demuestra imposibilidad de reidentificación.

## Caché de indicadores

- **Decisión**: Redis con clave `hospitapulse:encuestas:indicadores:año:mes`,
  TTL configurable e invalidación al registrar respuestas.
- **Razón**: reduce lecturas repetidas sin almacenar respuestas ni identidad.
- **Alternativa**: caché en memoria; se descartó para mantener los límites entre
  procesos y permitir degradación explícita.

## Persistencia

- **Decisión**: PostgreSQL mediante SQLAlchemy y Alembic.
- **Razón**: relaciones institucionales, restricciones, transacciones y
  compatibilidad de despliegue.
- **Límite**: el MVP todavía ejecuta `create_all`; la migración debe pasar a ser
  controlada antes de producción.

## Frontend

- **Decisión**: Next.js con clientes HTTP tipados y renderizado visual
  responsable de estados.
- **Razón**: combina interfaz web responsiva, bundling y despliegue standalone.
- **Alternativa**: SPA separada; no se consideró necesaria para el MVP.

## Módulos institucionales

- **Decisión**: implementar un conjunto MVP conectado por una superficie común.
- **Razón**: comprobar valor institucional completo sin demorar funciones base.
- **Deuda aceptada**: extracción pendiente de casos de uso y repositorios.

## Asistente

- **Decisión**: Gemini se invoca exclusivamente desde el backend con una
  pregunta y sin historial.
- **Razón**: evita exponer la clave y datos internos; permite errores explícitos.
- **Límite**: la cuota del proceso no reemplaza un control distribuido.

## Despliegue

- **Decisión local**: Docker Compose con API, frontend, PostgreSQL y Redis.
- **Decisión de demostración**: ECS Fargate, ECR, ALB, Cloud Map, EFS y túnel
  temporal Cloudflare.
- **Límite**: la URL temporal y la infraestructura no sustituyen dominio,
  certificado, observabilidad, migraciones controladas ni aprobación
  institucional.
