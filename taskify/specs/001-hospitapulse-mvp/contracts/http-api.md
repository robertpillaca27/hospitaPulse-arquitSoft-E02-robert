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
| GET | `/encuestas/actual?tipo=` | `staff` | Encuesta actual del tipo elegido; `404` si falta en modo manual |
| GET | `/encuestas/lista` | `staff` | Encuestas por mes y disponibilidad |
| GET, PUT | `/encuestas/configuracion` | `admin` | Consultar o elegir modo y formato de clima |
| GET, POST | `/encuestas/gestion` | `admin` | Listar o crear encuesta manual |
| POST | `/encuestas/{id}/respuestas` | `staff` | `201`, recibo anónimo |
| GET | `/encuestas/indicadores?anio=&mes=&tipo=` | `admin` | Agregados del tipo elegido o resultado enmascarado |

`tipo` admite `bienestar` y `equipo` y, si se omite, usa `bienestar`.
La configuración acepta `modo` (`automatico` o `manual`) y `formato_clima`
(`independiente` o `integrada`). La creación acepta año, mes, tipo, título,
descripción y entre 1 y 30 preguntas con dimensión, texto, grupo e inversión.
En automático solo se crean manualmente periodos futuros. Una encuesta ya
existente del mismo tipo y mes o un clima de equipo duplicado devuelve `409`.

`respuestas` no puede estar vacío. Cada elemento acepta solo `pregunta_id` y
`valor`; `valor` debe ser entero 1–5. El resultado de indicadores nunca expone
conteo ni promedios con `N < 5`.
Una respuesta a una encuesta futura, cerrada o ya contestada devuelve `409`.
Las marcas históricas se respetan; una respuesta anterior sin marca no permite
detectar a su participante. N cuenta respuestas, no personas distintas, y el
umbral no garantiza anonimato ni representatividad. Las preguntas manuales incluyen
dimensión y `invertida` para normalizar la escala.
La generación del PDF ocurre en el frontend con agregados autorizados; no existe
un endpoint de exportación PDF ni se incluyen respuestas individuales.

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

## Perfil, identidad y recuperación

| Método | Ruta | Acceso | Resultado |
|---|---|---|---|
| PATCH | `/auth/profile` | Sesión | Nombre y correo de respaldo |
| PUT/GET/DELETE | `/auth/photo` | Sesión | Foto propia |
| GET/POST | `/auth/password-recovery` | Público | Estado y solicitud genérica |
| POST | `/auth/password-reset` | Público con token | Nueva contraseña |
| GET | `/branding/logo` | Público | Logo institucional |
| PUT/DELETE | `/branding` | `admin` | Actualizar o restaurar logo |

Imágenes permitidas: JPG, PNG y WebP, máximo 2 MB. Los enlaces de recuperación
se almacenan como hash, caducan a los 30 minutos y son de un solo uso.

## Módulos institucionales

Todas las rutas siguientes dependen de sesión válida sin cambio pendiente.

| Familia | Operaciones implementadas | Permisos destacados |
|---|---|---|
| `/institucional/sugerencias` | POST, GET, PATCH | `staff` envía; `admin` modera |
| `/institucional/planes-mejora` | GET, POST, PATCH | lectura autenticada; gestión por `admin` |
| `/institucional/reconocimientos` | GET, POST, PATCH, POST consentimiento | nominación autenticada; moderación y consentimiento protegidos |
| `/institucional/directorio` | GET | directorio mínimo autenticado |
| `/institucional/organigrama` | GET, POST, PATCH | escritura solo `admin` |
| `/institucional/eventos` | GET, POST, publicación, PATCH, PUT/DELETE asistencia | gestión por `admin`; asistencia autenticada |
| `/institucional/comunicaciones` | GET, POST, publicación, PATCH | solo `admin` prepara, publica o archiva |
| `/institucional/auditoria` | GET | solo `admin`; filtros de fecha, acción, resultado y actor |

## Reglas transversales

- Los DTO rechazan campos no declarados cuando el contrato lo exige.
- Las solicitudes protegidas usan cookie con `credentials: include`.
- Los errores públicos no revelan contraseñas, claves, JWT ni existencia de
  cuentas.
- La UI no recalcula indicadores suprimidos.
