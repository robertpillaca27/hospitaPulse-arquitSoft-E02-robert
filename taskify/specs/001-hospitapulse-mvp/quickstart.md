# Guía rápida de validación

Ejecutar los comandos desde la raíz del repositorio.

## Prerrequisitos

- Python 3.12 o superior.
- Node.js compatible con el frontend.
- Docker con Compose.
- Archivo `.env` derivado de `.env.example`.
- `frontend/.env.local` derivado de `frontend/.env.example`.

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
4. verificar migraciones, salud y persistencia;
5. no tratar la URL `trycloudflare.com` como dominio institucional.
