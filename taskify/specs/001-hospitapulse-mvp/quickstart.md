# Guía rápida de validación

Ejecutar los comandos desde la raíz del repositorio.

## Prerrequisitos

- Python 3.12 o superior.
- Node.js compatible con el frontend.
- Docker con Compose.
- Archivo `.env` derivado de `.env.example`.
- `frontend/.env.local` derivado de `frontend/.env.example`.
- Para validar recuperación por correo: `SMTP_HOST`, `SMTP_PORT`,
  `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM` y `PASSWORD_RESET_URL`.

## Validación local de infraestructura

```bash
docker compose up -d db redis
curl http://127.0.0.1:8000/api/v1/health
```

Resultado esperado al iniciar la API: `status: ok` y servicio
`hospitaPulse-api`.

## Backend

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-dev.txt
pytest -q
```

Resultado esperado: pasan autenticación, sesión, personal, asistente,
indicadores/caché y módulos institucionales.

## Frontend

```bash
cd frontend
npm ci
npm run typecheck
npm test
npm run build
```

Resultado esperado: tipos, pruebas de cliente y build completos.

## E2E móvil

Preparar API y frontend, más variables `E2E_ADMIN_USERNAME` y
`E2E_ADMIN_PASSWORD`.

```bash
cd frontend
npx playwright install chromium
npm run test:e2e
```

Validar:

1. pantalla de login y salud pública;
2. inicio administrativo y consulta de indicadores;
3. creación de `staff`, cambio de contraseña temporal y encuesta.

Validación manual adicional:

1. abrir `/perfil`, actualizar nombre, correo de respaldo y foto;
2. cambiar contraseña conociendo la actual;
3. iniciar sesión como administrador y reemplazar/restaurar el logo;
4. solicitar recuperación y usar el enlace recibido una sola vez.

## Validación de encuestas y reporte mensual

1. Como administrador, abrir `/gestion-encuestas`, elegir modo automático o
   manual y seleccionar clima integrado o independiente.
2. Crear una encuesta de prueba con preguntas propias. En automático, usar un
   mes futuro; en manual, elegir un periodo sin encuesta del mismo tipo.
3. Como `staff`, seleccionar un periodo abierto y completar todas sus preguntas.
   Reabrirlo e intentar enviar de nuevo: debe aparecer el aviso de participación.
4. Con datos de prueba, verificar supresión con menos de cinco envíos y
   agregados por periodo y tipo con cinco o más.
5. Como administrador, descargar el PDF y revisar indicadores, dimensiones,
   recomendaciones y advertencia de informe no clínico.

Ejecutar pruebas focalizadas:

```bash
pytest -q tests/test_encuestas_mensuales.py
cd frontend
npx vitest run tests/monthly-report.test.ts
npx playwright test e2e/monthly-surveys.spec.ts
```

Los datos históricos pueden incluir respuestas repetidas y no tienen marcas
retroactivas recuperables. No añadir respuestas de prueba a datos reales.

## Prueba de carga local

Solo contra `localhost` o `127.0.0.1`, con credenciales autorizadas:

```bash
export LOAD_TEST_USERNAME="<usuario-local>"
export LOAD_TEST_PASSWORD="<clave-local>"
k6 run tests/load/indicators.js
unset LOAD_TEST_PASSWORD
```

Criterios iniciales: 50 VU durante dos minutos, menos de 1 % de errores y p95
menor a 500 ms. La evidencia del último resultado se conserva en
`docs/evidence/k6-indicators-output.txt`.

## Despliegue de demostración

El workflow `.github/workflows/deploy-aws.yml` requiere habilitación explícita
y OIDC. Antes de usarlo:

1. definir rol y permisos AWS;
2. confirmar entorno ECS/ECR/ALB/Cloud Map/EFS;
3. inyectar secretos fuera del código;
4. respaldar y verificar migraciones, salud y persistencia: el workflow no
   ejecuta migraciones automáticamente;
5. no tratar la URL `trycloudflare.com` como dominio institucional.

La creación automática ocurre en la API y requiere API y PostgreSQL disponibles;
el túnel solo proporciona acceso. Las bases y cuentas de local y AWS son
independientes y no se sincronizan automáticamente.
