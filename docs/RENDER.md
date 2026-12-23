# Actualizar Micro SC en Render con MySQL

## 1. Antes de integrar los commits

1. Hacé un respaldo de la base existente. Si usás Enzonic, mantené el servicio MySQL actual con TLS. Si una contraseña apareció en una captura, renovala con el proveedor y actualizá `MYSQL_PASSWORD` en Render.
2. En el servicio web actual, abrí **Environment**. Agregá `MICROSC_ADMIN_EMAIL` con un correo propio que no esté ocupado por una ficha del piloto y `MICROSC_ADMIN_PASSWORD` con una contraseña única de 12 a 128 caracteres. Guardala en un gestor privado. Opcionalmente configurá `MICROSC_ADMIN_NAME`. Si no se indica, se usa Administración.
3. Revisá los comandos indicados abajo. Si la versión anterior sigue publicada, mantené su variable `MICROSC_DEMO_PASSWORD` hasta terminar el cambio. Dejá fuera de Git los secretos, el archivo .env y los respaldos. No uses el prefijo `NEXT_PUBLIC_` para datos privados.
4. Comprobá que la rama de trabajo contenga la actualización completa y que se haya eliminado el archivo `proxy.ts` de la raíz. Probá con Node 24 mediante `npm ci --include=dev`, `npm test`, `npm run typecheck` y `npm run build`. Después integrá los cambios en la rama de despliegue. Evitá publicar una versión intermedia.

## 2. Configuración del servicio web

En **Settings** del servicio Node actual revisá los siguientes campos. Si aún no hay un servicio, también se puede usar el Blueprint de la raíz y completar las variables privadas en el panel.

| Campo | Valor |
| --- | --- |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:render` |
| Health Check Path | `/api/health` |
| Root Directory | Vacío con el proyecto en la raíz |

Usá Node 24. El archivo `render.yaml` fija la versión 24.24.0. Dejá que Render asigne el puerto de la web. El puerto de MySQL se configura aparte.

## 3. Servidor de datos

El nombre de la base debe usar letras sin acentos, números o guion bajo. Para Enzonic, si tu panel muestra `main` como base, ese es el valor de `MYSQL_DATABASE`. La cuenta SQL requiere SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES e INDEX sobre la base de la aplicación. Si el proveedor limita las IP de acceso, permití las direcciones de salida de tu servicio de Render.

| Variable | Qué poner en el panel |
| --- | --- |
| `MYSQL_HOST` | Dominio de MySQL que coincide con el certificado, sin protocolo, puerto ni ruta |
| `MYSQL_PORT` | Puerto indicado por el proveedor, habitualmente 3306 |
| `MYSQL_DATABASE` | Nombre de la base ya creada, por ejemplo micro_sc |
| `MYSQL_USER` | Usuario de la aplicación |
| `MYSQL_PASSWORD` | Contraseña del usuario de la aplicación |
| `MYSQL_SSL` | El Blueprint ya lo configura en true para TLS |
| `MYSQL_SSL_CA` | Solo si la entidad certificadora del proveedor es privada. Acepta el certificado CA público en PEM con saltos de línea o una ruta a un archivo secreto |

## 4. Primer ingreso

El comando `npm run start:render` ejecuta `npm run db:init` y después inicia Next.js. Crea las tablas ausentes y, si CUENTA está vacía, prepara el primer administrador con las dos variables privadas. La actualización agrega CUENTA, SESION y FAVORITA a las 17 tablas anteriores. Si el catálogo ya existe, conserva los registros y las líneas personalizadas. No vuelvas a cargar el SQL de ejemplo. Los viajes y reportes que usaban el pasajero compartido quedan como históricos. Finalizá las demostraciones en curso antes de actualizar.

1. En el primer arranque buscá en los registros el mensaje de creación del administrador y **MySQL listo**. Consultá `/api/health` en la URL del servicio para comprobar que responda `{"ok":true}`.
2. Abrí la URL HTTPS. Entrá con el correo y la contraseña inicial de administración. La pantalla inicial debe ser **Cuentas y permisos**. Desde el menú superior elegí **Cambiar contraseña** y guardá la nueva en un lugar seguro. Podés retirar del entorno las dos variables iniciales una vez probado el acceso y quitar la variable antigua `MICROSC_DEMO_PASSWORD`. La cuenta ya está en MySQL. Modificar las variables iniciales después del alta no restablece la contraseña.
3. En otro navegador, usá **Registrate** para crear una cuenta de prueba. En el panel de administración, tocá **Actualizar cuentas → Editar**, elegí **Conductor**, asigná una ficha libre y guardá. Una ficha con micro habilita viajes cuando la unidad está en servicio. El conductor debe volver a ingresar.
4. Para dar acceso administrativo a otra persona, confirmá su identidad antes de seleccionar **Administrador**. Cada administrador tiene su propia cuenta. La recuperación automática de contraseñas y la verificación por correo quedan fuera de esta versión.
5. Seguí el [ejemplo de Segundo Anillo](../README.md#probar-viajes-con-el-grupo) con distintos dispositivos o perfiles de navegador. Usá cuentas y datos ficticios para la demostración.

## Si algo falla

| Síntoma | Qué revisar |
| --- | --- |
| La web abre una ventana de autenticación del navegador | Revisar la rama publicada, el despliegue y si quedó el antiguo proxy.ts |
| Falta configurar el primer administrador | Corregir ambas variables privadas y usar `npm run start:render` |
| Error de correo duplicado en la primera configuración | Usar un correo sin ficha previa en la tabla USUARIO |
| No hay micros para viajar | En Cuentas, comprobar que exista un conductor activo con ficha. En Servicio → Micros, revisar asignación y estado |
| La persona sigue viendo el panel anterior | Verificar el correo editado y volver a iniciar sesión con esa cuenta |
| Un pasajero no puede cambiar de rol | Pedirle que finalice su viaje antes de guardar el cambio |
| No conecta con MySQL | Verificar host, puerto, permisos, contraseña, certificado y acceso desde Render |
| Error de canal seguro | Verificar el nombre del servidor y la CA del proveedor. Usar TLS con la base externa |

## Opción de pago para tener MySQL también en Render

El plan Free de la web tiene almacenamiento temporal. Si prefieren contratar MySQL dentro de Render, **revisen el costo del servicio privado y del disco antes de aceptar**. Este camino es independiente de la base externa. La configuración de ejemplo está pensada para un piloto con pocos datos.

1. En **New → Blueprint** elijan el mismo repositorio y, como ruta del Blueprint, `deploy/mysql.render.yaml`. Revisen el plan de pago y el disco de 1 GB montado en `/var/lib/mysql`. El servicio privado usa la imagen oficial mysql:8.4. Mantengan la base y la web en el mismo espacio y región.
2. Cuando la base esté disponible, anoten el nombre de host interno de la sección de conexiones, el puerto MySQL 3306, la base y el usuario `micro_sc`. Consulten solo `MYSQL_PASSWORD` en **Environment** del servicio privado para la web. Guarden la contraseña de administración por separado para la gestión de la base.
3. Para este piloto en red privada, abran la consola del servicio de MySQL y ejecuten `cat /var/lib/mysql/public_key.pem`. Copien únicamente la clave pública completa. No copien ninguna clave privada.
4. Creen la web con la configuración web del paso 2 y las variables de administración del paso 1. Usen el nombre interno y las credenciales anteriores. Para este caso privado, definan `MYSQL_SSL=false` y `MYSQL_PUBLIC_KEY` con el texto PEM de la clave pública. Dejen MYSQL_SSL_CA sin definir. Esta modalidad protege el intercambio de la contraseña con la clave pública del servidor, pero el resto del tráfico SQL circula sin TLS. Úsenla solo dentro de la red privada con datos ficticios. Si disponen de un certificado válido para el nombre interno, prefieran TLS y la CA correspondiente.
5. Nunca expongan el puerto de la base a internet. Controlen el uso del disco y hagan respaldos lógicos de MySQL. Cambiar una variable de inicialización de la imagen cuando ya existe el volumen no actualiza automáticamente las cuentas creadas.

## Referencias de Render

[Next.js](https://render.com/docs/deploy-nextjs-app) · [Blueprints](https://render.com/docs/infrastructure-as-code) · [Variables](https://render.com/docs/configure-environment-variables) · [MySQL](https://render.com/docs/deploy-mysql) · [Plan Free](https://render.com/docs/free) · [Servicio web y puertos](https://render.com/docs/web-services)
