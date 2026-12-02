# Modelo de datos: HospitaPulse MVP

## Identidad y sesión

### Usuario (`usuarios_personal`)

- `id`: UUID textual, clave primaria.
- `username`: cadena única, 1–64.
- `nombre_completo`: texto requerido.
- `email`: correo institucional opcional/normalizado según importación.
- `password_hash`: hash bcrypt; nunca contraseña en claro.
- `rol`: `staff`, `supervisor` o `admin`.
- `activo`: booleano.
- `debe_cambiar_password`: booleano.
- `email_respaldo`: correo alternativo opcional para recuperación.
- `foto` y `foto_content_type`: imagen de perfil opcional.

**Relaciones**: autor o responsable institucional cuando el módulo lo admite.
Los envíos y las sugerencias no conservan una FK al usuario; la marca separada
de participación sí relaciona usuario y encuesta, no usuario y envío.

**Transiciones**: creado/activo con cambio temporal → password cambiado →
activo sin cambio pendiente → desactivado sin eliminación física.

### Token de recuperación

- Hash único del token, usuario, expiración, fecha de uso y fecha de creación.
- Solo puede utilizarse antes de expirar y una vez.

### Identidad institucional

- Registro único `principal` con logo binario y tipo de contenido.
- Solo el administrador puede modificarlo; su lectura es pública.

## Encuestas

### Encuesta (`encuestas`)

- `id`, `anio`, `mes`, `tipo`, `titulo`, `descripcion`, `estado`.
- `tipo`: `bienestar` o `equipo`; restricción única de año + mes + tipo.

### Pregunta (`preguntas_encuesta`)

- `id`, `encuesta_id`, `orden`, `dimension`, `texto`, `invertida`, `grupo`.
- `grupo`: tema de `bienestar` o `equipo`, incluso en encuestas integradas.
- Restricción única de encuesta + orden.

### Envío anónimo (`respuestas_encuesta`)

- `id`, `encuesta_id`, `enviada_en`.
- No contiene `usuario_id`, IP ni identificador de sesión.

### Participación (`participaciones_encuesta`)

- Clave única de usuario y encuesta, sin enlace directo al envío.
- Limita los nuevos envíos a uno por persona y encuesta. Las respuestas
  históricas sin marca no se pueden atribuir. No garantiza anonimato absoluto.

### Configuración (`configuracion_encuestas`)

- Modo automático o manual, formato de clima independiente o integrado y
  próximo periodo pendiente de generación automática.

### Respuesta (`respuestas_likert`)

- `id`, `respuesta_id`, `pregunta_id`, `valor`.
- `valor` es entero estricto de 1 a 5.
- Debe apuntar a una pregunta de la encuesta seleccionada.

### Indicadores

No existe como tabla persistida. Es un valor agregado temporal compuesto por:

- `anio`, `mes`, `enmascarado`.
- `total_respuestas` y `promedio_general`, nulos si está enmascarado.
- `dimensiones`, vacío si está enmascarado.

Solo esta representación segura puede entrar en Redis. El tipo `bienestar`
usa caché por periodo; `equipo` consulta la base sin esa caché.

## Participación institucional

### Sugerencia

- `id`, `categoria`, `titulo` opcional, `detalle`, `estado`,
  `respuesta_publica`, `creada_en`, `actualizada_en`.
- No contiene actor, usuario, IP ni sesión.

### Plan de mejora

- `id`, `titulo`, `objetivo`, `dimension`, `responsable`, `acciones`, `estado`,
  `progreso`, `fecha_inicio`, `fecha_fin`, fechas de auditoría.
- `acciones` se representan como JSON.
- La referencia a indicadores se limita a agregados divulgables.

### Reconocimiento

- `id`, `nominador_id`, `destinatario_id`, `categoria`, `motivo`, `estado`,
  `consentimiento`, `publicado_en`, marcas temporales.
- Publicado únicamente tras moderación y consentimiento.

### Nodo organizacional

- `id`, `nombre`, `tipo`, `cargo_referencia`, `padre_id`, `activo`.
- La jerarquía debe ser acíclica.

### Evento

- `id`, `titulo`, `descripcion`, `inicio`, `fin`, `ubicacion`, `audiencia`,
  `estado`, `cupo`, `creador_id`.
- `estado`: borrador, publicado o cancelado según el flujo.

### Asistencia a evento

- `id`, `evento_id`, `usuario_id`, `creada_en`.
- Restricción única evento + usuario.
- Separada de las respuestas anónimas y usada solo para operación del evento.

### Comunicación

- `id`, `titulo`, `contenido`, `audiencia`, `prioridad`, `estado`, `autor_id`,
  `aprobado_por`, vigencia y fecha de creación.
- Solo aparecen registros vigentes/publicados para la audiencia.

### Evento de auditoría

- `id`, `actor_id` opcional, `accion`, `resultado`, `recurso`, `detalle`
  minimizado, `creada_en`.
- No almacena secretos, JWT, contraseñas, respuestas individuales ni el texto
  completo de sugerencias.

## Reglas de integridad

- Encuesta: máximo una por año, mes y tipo; el grupo de equipo no se duplica
  entre una encuesta integrada y otra independiente del mismo periodo.
- Pregunta: orden único dentro de encuesta.
- Asistencia: máximo una por evento/usuario.
- Respuesta: pregunta perteneciente a la encuesta y valor 1–5.
- Organigrama: no se admiten ciclos en `padre_id`.
- Reconocimiento: publicación exige consentimiento.
- Comunicación: publicación exige rol administrador.
- Usuario: nombre de usuario único y último administrador protegido frente a
  desactivación o degradación no segura.
