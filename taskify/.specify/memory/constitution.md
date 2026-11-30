# Constitución de HospitaPulse

## Principios fundamentales

### I. Privacidad por diseño
Toda decisión de producto y arquitectura DEBE minimizar datos personales. Las
respuestas de encuesta y sugerencias no se vincularán con cuentas, direcciones
IP, sesiones ni identificadores recuperables. Los indicadores se divulgarán
únicamente cuando la muestra alcance `N >= 5`; la regla se aplicará antes de
cachear, serializar o mostrar resultados.

### II. Autorización en el servidor
Los permisos por rol se validarán en el backend para cada operación protegida.
Ocultar navegación en el cliente es una mejora de experiencia, nunca un control
de seguridad. Las cuentas inactivas y las sesiones que requieren cambio de
contraseña quedarán bloqueadas para funciones normales.

### III. Arquitectura modular con límites explícitos
El dominio expresará reglas de negocio sin depender de FastAPI, SQLAlchemy,
Next.js ni proveedores externos. Los casos de uso dependerán de puertos y los
adaptadores implementarán persistencia, caché e integraciones. Las excepciones
existentes del MVP institucional se registrarán como deuda, no como patrón
válido.

### IV. Contratos estrictos y errores explícitos
Las entradas externas usarán DTO tipados, validación estricta, rangos explícitos
y rechazo de campos no declarados. Los errores de validación, autenticación,
autorización, disponibilidad y proveedor se traducirán a respuestas claras sin
fingir éxito ni exponer secretos o existencia de cuentas.

### V. Evidencia antes de afirmar completitud
Una capacidad solo se declarará implementada si existe código accesible y una
evidencia verificable: prueba, contrato, ejecución local, documento de
despliegue o artefacto de validación. Las pruebas locales no certifican
seguridad, privacidad ni capacidad de producción.

## Restricciones de seguridad y operación

- Las contraseñas se almacenarán únicamente como hash y las credenciales
  temporales se mostrarán una sola vez.
- Las claves, tokens y secretos residirán en configuración externa y nunca en el
  código cliente, repositorio, imágenes o logs.
- La sesión actual usará una cookie HttpOnly y JWT con expiración absoluta.
- El acceso de recuperación sin correo configurado se ofrecerá como flujo
  asistido; no se simulará un envío.
- Producción requerirá HTTPS, gestión segura de secretos, migraciones
  controladas, respaldos, restauración probada, monitoreo y aprobación
  institucional.

## Flujo de calidad

1. La especificación define valor, actores, escenarios, restricciones y
   criterios medibles sin depender de frameworks.
2. El plan documenta decisiones técnicas y su relación con requisitos.
3. Los contratos, modelo de datos y quickstart reflejan el comportamiento real.
4. Las tareas se organizan por historia y trazan los archivos modificados.
5. La validación cubre backend, tipos/build frontend, pruebas E2E y cargas solo
   cuando el entorno corresponde.
6. Toda afirmación sobre AWS, privacidad, seguridad o escalabilidad identifica
   la evidencia y sus límites.

## Gobierno

Esta constitución prevalece sobre preferencias locales de implementación.
Cambiar un principio requiere documentar la justificación, fecha de vigencia y
el impacto en especificación, plan y tareas. La complejidad adicional debe
justificarse frente a una alternativa más simple.

**Versión**: 1.0.0 | **Ratificada**: 2026-11-30 | **Última modificación**: 2026-11-30
