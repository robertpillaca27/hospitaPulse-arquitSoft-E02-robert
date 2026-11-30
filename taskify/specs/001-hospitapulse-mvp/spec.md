# Especificación de funcionalidad: HospitaPulse MVP

**Rama**: `principal`  
**Creada**: 2026-11-30  
**Estado**: Implementado como MVP; pendiente de certificación para producción  
**Entrada**: Reconstrucción retrospectiva del código, pruebas y documentación
implementados en el repositorio de HospitaPulse.

## Contexto

HospitaPulse permite medir y gestionar el clima organizacional del Hospital
Regional de Ayacucho. El MVP entrega acceso por roles, encuestas mensuales
anónimas, indicadores agregados protegidos, administración de personal, un
asistente de preguntas abiertas y módulos institucionales de participación.

Esta especificación describe lo ya implementado. No convierte el MVP en sistema
de producción ni afirma cumplimiento institucional de privacidad o seguridad.

## Escenarios de usuario y pruebas

### Historia de usuario 1 — Participar de una encuesta segura (Prioridad: P1)

Como personal del hospital, quiero iniciar sesión, cambiar mi contraseña
temporal cuando corresponda y responder la encuesta mensual para aportar al
clima organizacional sin que mi identidad se vincule con mis respuestas.

**Por qué tiene prioridad**: Es el flujo central que entrega valor al participante.

**Prueba independiente**: Con una cuenta `staff`, iniciar sesión, completar el
cambio de contraseña, responder los cinco valores Likert y comprobar el acuse
anónimo y la persistencia sin identidad.

**Escenarios de aceptación**:

1. **Dado** un usuario anónimo, **cuando** abre la aplicación, **entonces** ve el
   acceso antes de las funciones protegidas.
2. **Dado** un `staff` con contraseña temporal, **cuando** accede, **entonces**
   debe cambiarla antes de utilizar el menú.
3. **Dado** un `staff` autorizado, **cuando** envía respuestas Likert válidas,
   **entonces** recibe `201` y las respuestas no guardan `usuario_id`.
4. **Dado** un valor fuera de 1 a 5, un valor no entero o una lista vacía,
   **cuando** envía la solicitud, **entonces** se rechaza con `422`.
5. **Dado** un envío confirmado, **cuando** vuelve al menú, **entonces** no se
   vuelve a forzar la encuesta.
6. **Dado** un usuario `admin` o `supervisor`, **cuando** intenta responder,
   **entonces** el backend lo rechaza.

### Historia de usuario 2 — Consultar indicadores sin exponer grupos pequeños (Prioridad: P1)

Como administrador o supervisor, quiero consultar los resultados del periodo
para orientar decisiones sin divulgar grupos o valores que comprometan la
privacidad.

**Prueba independiente**: Consultar un periodo con `N=4` y otro con `N=5`,
verificando que el primero se enmascara y el segundo expone agregados.

**Escenarios de aceptación**:

1. **Dado** una muestra menor de cinco, **cuando** se consultan indicadores,
   **entonces** no se devuelve conteo, promedio general ni dimensiones.
2. **Dado** una muestra de cinco o más, **cuando** se consultan indicadores,
   **entonces** se devuelven conteo y promedios agregados.
3. **Dado** un resultado seguro en caché, **cuando** se vuelve a consultar,
   **entonces** se evita una lectura de base de datos.
4. **Dado** una nueva respuesta, **cuando** se consulta el mismo periodo,
   **entonces** se invalida el caché.
5. **Dado** Redis no disponible, **cuando** se consultan indicadores,
   **entonces** el sistema continúa desde la base de datos con la misma regla
   de privacidad.

### Historia de usuario 3 — Administrar acceso del personal (Prioridad: P1)

Como administrador, quiero crear, importar, activar, desactivar, cambiar el rol
y restablecer contraseñas para mantener el acceso institucional.

**Prueba independiente**: Crear una cuenta de prueba, verificar la credencial
temporal, cambiar su rol o estado y restablecerla desde otra cuenta
administrativa.

**Escenarios de aceptación**:

1. **Dado** un administrador autenticado, **cuando** crea una cuenta,
   **entonces** recibe una contraseña temporal una sola vez y se guarda solo su
   hash.
2. **Dado** un archivo XLSX válido, **cuando** se importa, **entonces** cada fila
   se crea u omite independientemente y se informa el resultado.
3. **Dado** otra cuenta, **cuando** el administrador restablece su contraseña,
   **entonces** se emite una credencial temporal y se exige cambio al ingresar.
4. **Dado** la propia cuenta del administrador, **cuando** intenta restablecerse
   a sí mismo, **entonces** el sistema rechaza la operación.
5. **Dado** una cuenta inactiva, **cuando** intenta iniciar sesión, **entonces**
   recibe un error genérico y no puede acceder.

### Historia de usuario 4 — Mantener una sesión controlada (Prioridad: P1)

Como usuario autenticado, quiero navegar según mi rol, cerrar sesión y no
permanecer autenticado después del vencimiento absoluto.

**Prueba independiente**: Autenticar cada rol, revisar la navegación visible,
cerrar sesión y comprobar que al cumplirse diez minutos desaparece el acceso.

**Escenarios de aceptación**:

1. **Dado** una autenticación válida, **cuando** responde la API, **entonces**
   establece una cookie HttpOnly y devuelve identidad segura sin token JSON.
2. **Dado** una cuenta activa, **cuando** transcurren diez minutos desde login,
   **entonces** la sesión deja de ser válida aunque haya actividad.
3. **Dado** una sesión activa, **cuando** se cierra voluntariamente,
   **entonces** se elimina la cookie y se muestra el acceso.
4. **Dado** un `staff`, `supervisor` o `admin`, **cuando** abre el menú,
   **entonces** ve solo las rutas disponibles para su rol.

### Historia de usuario 5 — Usar módulos institucionales (Prioridad: P2)

Como integrante autenticado, quiero participar mediante sugerencias, planes,
reconocimientos, organigrama, eventos y comunicaciones; los administradores
y supervisores deben gestionar cada módulo según permisos.

**Prueba independiente**: Recorrer las rutas institucionales con cuentas de
`staff`, `supervisor` y `admin`, y validar lectura, escritura y moderación.

**Escenarios de aceptación**:

1. **Dado** un envío de sugerencia, **cuando** se almacena, **entonces** no
   persiste actor, cuenta, sesión ni IP asociada.
2. **Dado** un plan publicado, **cuando** lo consulta personal, **entonces** ve
   información institucional sin datos individuales.
3. **Dado** un reconocimiento pendiente, **cuando** falta consentimiento,
   **entonces** no se publica.
4. **Dado** un evento vigente con cupo, **cuando** un usuario confirma asistencia,
   **entonces** la operación es idempotente y se audita separadamente.
5. **Dado** una comunicación vigente para su audiencia, **cuando** el usuario
   consulta, **entonces** la obtiene; un supervisor solo prepara borradores y
   un administrador publica.
6. **Dado** un organigrama, **cuando** se modifica, **entonces** solo `admin`
   puede hacerlo y se rechazan relaciones cíclicas.

### Historia de usuario 6 — Consultar asistencia y preguntas abiertas (Prioridad: P2)

Como visitante o usuario, quiero hacer preguntas abiertas sin transmitir
historial ni datos internos y recibir un error claro cuando el proveedor no
esté disponible.

**Prueba independiente**: Enviar una pregunta válida y comprobar que solo se
transmite el texto actual; probar falta de clave, cuota, modelo no disponible y
errores del proveedor.

**Escenarios de aceptación**:

1. **Dado** Gemini configurado, **cuando** se envía una pregunta válida,
   **entonces** se devuelve una respuesta sin persistirla.
2. **Dado** una pregunta vacía, con más de 1200 caracteres o campos extra,
   **cuando** se envía, **entonces** se responde `422` sin llamar al proveedor.
3. **Dado** falta de clave o modelo no disponible, **cuando** se consulta,
   **entonces** se muestra un error de servicio sin respuesta simulada.
4. **Dado** más de 12 preguntas por minuto, **cuando** se continúa,
   **entonces** se responde `429`.

### Historia de usuario 7 — Auditar operaciones administrativas (Prioridad: P2)

Como administrador, quiero consultar un registro de solo lectura de cambios
administrativos relevantes sin exponer secretos ni contenido confidencial.

**Prueba independiente**: Ejecutar operaciones institucionales y consultar el
registro filtrando por acción, resultado, actor y fecha.

**Escenarios de aceptación**:

1. **Dado** un administrador, **cuando** consulta auditoría, **entonces** puede
   filtrar y leer eventos.
2. **Dado** otro rol, **cuando** consulta auditoría, **entonces** es rechazado.
3. **Dado** un evento registrado, **cuando** se representa, **entonces** no
   contiene contraseña, token, respuesta de encuesta ni texto completo de
   sugerencia.
4. **Dado** cualquier usuario, **cuando** intenta editar o eliminar auditoría,
   **entonces** no existe un endpoint para hacerlo.

## Casos límite

- Sesión ausente, inválida, expirada o asociada a una cuenta inactiva.
- Solicitudes simultáneas de la encuesta del mismo mes.
- Redis temporalmente no disponible.
- Muestras con exactamente cero, cuatro o cinco respuestas.
- Restablecimiento de la cuenta administrativa que originó la solicitud.
- Archivos XLSX no válidos, mayores de 5 MB o filas individualmente erróneas.
- Evento sin cupo disponible y registro repetido de asistencia.
- Contenido con campos inesperados de identidad.
- Proveedor Gemini sin clave, sin cuota, con modelo inexistente o respuesta
  inválida.
- Origen frontend distinto o URL temporal del túnel HTTPS.

## Requisitos

### Requisitos funcionales

- **FR-001**: El sistema DEBE mostrar el acceso antes del contenido protegido.
- **FR-002**: El sistema DEBE autenticar contra cuentas activas, emitir una
  cookie HttpOnly JWT y evitar enumeración de usuarios.
- **FR-003**: La sesión DEBE expirar de forma absoluta a los diez minutos.
- **FR-004**: El sistema DEBE exigir cambio de contraseña temporal antes de
  habilitar funciones protegidas.
- **FR-005**: Solo `staff` DEBE poder obtener y responder la encuesta mensual.
- **FR-006**: Las respuestas DEBEN validarse como enteros estrictos de 1 a 5 y
  persistirse sin identidad de participante.
- **FR-007**: La creación de encuesta mensual DEBE ser idempotente.
- **FR-008**: Solo `admin` y `supervisor` DEBEN consultar indicadores.
- **FR-009**: Con `N < 5` el sistema DEBE enmascarar conteos y promedios.
- **FR-010**: Los indicadores seguros DEBEN poder cachearse e invalidarse por
  periodo, con degradación a base de datos.
- **FR-011**: Solo `admin` DEBE administrar cuentas, roles y estado de acceso.
- **FR-012**: Las contraseñas temporales DEBEN mostrarse una sola vez y
  almacenarse únicamente como hash.
- **FR-013**: La importación de personal DEBE procesar XLSX de hasta 5 MB y
  reportar resultados por fila.
- **FR-014**: El menú y las vistas DEBEN adaptarse al rol de la sesión.
- **FR-015**: Las sugerencias DEBEN almacenarse sin actor ni metadatos
  identificables y solo moderarse por roles autorizados.
- **FR-016**: Los planes DEBEN admitir lectura publicada y edición por
  `admin`/`supervisor`.
- **FR-017**: Los reconocimientos DEBEN requerir moderación y consentimiento
  antes de publicación.
- **FR-018**: El organigrama DEBE permitir lectura autenticada y escritura
  administrativa sin ciclos.
- **FR-019**: Los eventos DEBEN permitir publicación, audiencia, cupo y
  confirmación/cancelación idempotente de asistencia.
- **FR-020**: Las comunicaciones DEBEN respetar audiencia, vigencia y permisos de
  publicación.
- **FR-021**: El registro de auditoría DEBE ser de solo lectura, filtrable y
  restringido a `admin`.
- **FR-022**: El asistente DEBE enviar solo la pregunta actual a Gemini, limitar
  frecuencia y reportar errores explícitamente.
- **FR-023**: La recuperación visible DEBE explicar el proceso asistido mientras
  no exista correo institucional configurado.
- **FR-024**: Los clientes DEBEN incluir credenciales en llamadas protegidas y no
  almacenar JWT en JavaScript.

### Entidades clave

- **Usuario de personal**: identidad, rol, estado activo, correo institucional
  y condición de cambio de contraseña.
- **Encuesta mensual**: periodo único, estado y cinco preguntas Likert.
- **Respuesta anónima**: envío y valores Likert, sin vínculo de usuario.
- **Indicadores mensuales**: conteo, promedio general, dimensiones y estado de
  enmascaramiento.
- **Sugerencia**: categoría, contenido, estado y respuesta pública, sin actor.
- **Plan de mejora**: objetivo, responsable, acciones, progreso y estado.
- **Reconocimiento**: nominador autorizado, destinatario, motivo, moderación y
  consentimiento.
- **Nodo organizacional**: unidad, cargo, padre y estado activo.
- **Evento**: horario, audiencia, ubicación, cupo, publicación y asistentes.
- **Comunicación**: contenido, audiencia, prioridad, vigencia y aprobación.
- **Evento de auditoría**: actor opcional, acción, resultado, recurso, fecha y
  detalle minimizado.

## Criterios de éxito

- **SC-001**: Un `staff` nuevo completa cambio de contraseña y encuesta sin
  intervención técnica.
- **SC-002**: El 100 % de resultados con menos de cinco respuestas omite
  conteos y promedios.
- **SC-003**: Una consulta con caché vigente evita la lectura de base de datos.
- **SC-004**: Redis caído no interrumpe la consulta de indicadores.
- **SC-005**: Ningún flujo de encuesta o sugerencia persiste un identificador
  de participante junto con el contenido.
- **SC-006**: Las tres suites E2E principales — salud/acceso, administrador e
  indicadores, y encuesta de personal — pasan en un entorno local preparado.
- **SC-007**: La prueba local de indicadores cumple menos de 1 % de errores
  HTTP y p95 menor a 500 ms con 50 usuarios virtuales durante dos minutos.
- **SC-008**: Cada rol obtiene únicamente las operaciones permitidas, con
  rechazo verificable para operaciones denegadas.
- **SC-009**: Un despliegue local completo puede iniciarse y atender frontend,
  API, PostgreSQL y Redis.

## Supuestos y límites

- Existe un único espacio de trabajo: Hospital Regional de Ayacucho.
- La autenticación local no implementa Keycloak/SSO.
- El envío automático de invitaciones y recuperación por correo no está
  habilitado en el MVP; se usa recuperación asistida por administrador.
- Los módulos institucionales son MVP y no cubren programación avanzada,
  calendarios, filtros analíticos, notificaciones o exportaciones completas.
- La auditoría actual no registra todos los intentos de login/logout y no aplica
  todavía retención inmutable.
- La prueba k6 documentada es evidencia local, no capacidad certificada.
- AWS ECS y Cloudflare Quick Tunnel fueron usados para demostración; no
  constituyen producción institucional aprobada.
