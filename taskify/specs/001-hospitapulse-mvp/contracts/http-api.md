# Contratos HTTP implementados

Prefijo común: `/api/v1`.

## Salud y sesión

| Método | Ruta | Acceso | Resultado principal |
|---|---|---|---|
| GET | `/health` | Público | `200` con estado del servicio |
| POST | `/auth/login` | Público | Identidad segura + cookie JWT HttpOnly |
| GET | `/auth/me` | Sesión | Identidad, rol y cambio obligatorio |
| POST | `/auth/logout` | Sesión | `204`, elimina cookie |
| PATCH | `/auth/password` | Sesión | Cambia hash y renueva sesión |

### `POST /auth/login`

Entrada estricta: `username` (1–64) y `password` (1–128). Respuestas: `200`,
`401`, `422`, `503`. El JWT no se devuelve en JSON.

### `PATCH /auth/password`

Entrada estricta: `password_actual` y `password_nueva`. La nueva contraseña
requiere entre 12 caracteres y 72 bytes UTF-8, y debe ser distinta.

## Encuestas e indicadores

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/encuestas/actual` | `staff` | Encuesta del mes, creación idempotente |
| POST | `/encuestas/{id}/respuestas` | `staff` | `201`, recibo anónimo |
| GET | `/encuestas/indicadores?anio=&mes=` | `admin`, `supervisor` | Agregados o resultado enmascarado |

`respuestas` no puede estar vacío. Cada elemento acepta solo `pregunta_id` y
`valor`; `valor` debe ser entero 1–5. El resultado de indicadores nunca expone
conteo ni promedios con `N < 5`.

## Personal

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| GET | `/personal` | `admin` | Lista de cuentas |
| POST | `/personal` | `admin` | Cuenta + credencial temporal |
| POST | `/personal/importar` | `admin` | Resultado por fila del XLSX |
| PATCH | `/personal/{id}/rol` | `admin` | Rol actualizado |
| PATCH | `/personal/{id}/estado` | `admin` | Activo/inactivo |
| POST | `/personal/{id}/restablecer-password` | `admin` | Credencial temporal |

El archivo de importación se limita a 5 MB y no se almacena. Restablecer la
propia cuenta devuelve `409`; una cuenta inexistente devuelve `404`.

## Asistente

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| POST | `/asistente/chat` | Público | Respuesta de Gemini |

Entrada estricta: `pregunta` recortada de 1–1200 caracteres. `422` para entrada
inválida; `429` por frecuencia; `503` por configuración, cuota o modelo;
`502` por proveedor/respuesta inválida.

## Módulos institucionales

Todas las rutas siguientes dependen de sesión válida sin cambio pendiente.

| Familia | Operaciones implementadas | Permisos destacados |
|---|---|---|
| `/institucional/sugerencias` | POST, GET, PATCH | `staff` envía; `admin`/`supervisor` modera |
| `/institucional/planes-mejora` | GET, POST, PATCH | lectura autenticada; gestión por `admin`/`supervisor` |
| `/institucional/reconocimientos` | GET, POST, PATCH, POST consentimiento | nominación autenticada; moderación y consentimiento protegidos |
| `/institucional/directorio` | GET | directorio mínimo autenticado |
| `/institucional/organigrama` | GET, POST, PATCH | escritura solo `admin` |
| `/institucional/eventos` | GET, POST, publicación, PATCH, PUT/DELETE asistencia | gestión por `admin`/`supervisor`; asistencia autenticada |
| `/institucional/comunicaciones` | GET, POST, publicación, PATCH | supervisor prepara; `admin` publica/archiva |
| `/institucional/auditoria` | GET | solo `admin`; filtros de fecha, acción, resultado y actor |

## Reglas transversales

- Los DTO rechazan campos no declarados cuando el contrato lo exige.
- Las solicitudes protegidas usan cookie con `credentials: include`.
- Los errores públicos no revelan contraseñas, claves, JWT ni existencia de
  cuentas.
- La UI no recalcula indicadores suprimidos.
