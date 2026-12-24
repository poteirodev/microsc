# Inicio en Windows con MySQL 8.4

El servidor de la app trabaja con MySQL. Las consultas salen de Node.js y las credenciales quedan fuera del navegador. Se necesitan Node.js 24 o posterior y una instancia de MySQL 8.4. Se puede usar Docker Desktop con Compose para crearla o conectar un servidor instalado.

**Si ya tienen datos de una versión anterior**, antes de crear el catálogo lean la sección de importación. Para un piloto nuevo con Docker Desktop abierto, extraigan el ZIP y hagan doble clic en **INICIAR.cmd**. Acepten preparar MySQL. El primer arranque descarga dependencias y la imagen de MySQL. La ventana del servidor debe quedar abierta.

### Con Docker desde la terminal

Desde la raíz del proyecto, ejecutar en orden.

```sh
npm ci
npm run db:docker
npm run db:init
npm run build
npm start
```

En una instalación nueva con Docker, consulten el correo del primer administrador y su contraseña aleatoria en las dos variables MICROSC_ADMIN del archivo local privado `.env`. Abrir [Micro SC en la computadora](http://127.0.0.1:3000). El comando `db:docker` crea credenciales aleatorias en `.env` la primera vez y copia la clave pública del servidor a `data/public_key.pem`. El puerto de MySQL queda en 127.0.0.1, puerto 3307. Para consultar el catálogo en Workbench usar el usuario `micro_sc`, la contraseña de `MYSQL_PASSWORD` y la base `micro_sc`. Conservar el archivo privado y el volumen de datos. Si se pierde la contraseña, recrear solo el archivo no cambia las credenciales del volumen.

Para detener Node presionar Ctrl+C y para detener MySQL usar `docker compose stop`. Al volver, ejecutar `npm run db:docker` y `npm start`. Después de modificar la interfaz usar `npm run dev` para recompilar y abrir el servidor. Después de actualizar el código, repetí npm run build antes de npm start. El ZIP lleva el código fuente y el archivo de versiones de las dependencias.

### Con MySQL instalado y MySQL Workbench

1. Abrir Workbench en el servidor de desarrollo. Crear una base vacía y un usuario propio para este proyecto. Sustituir el ejemplo de contraseña antes de ejecutar estas sentencias. Para una cuenta existente usar sus propios datos y permisos sobre la base vacía.
2. Copiar `.env.example` a `.env` en la raíz. En Windows se puede usar `copy .env.example .env` en CMD. Completar el servidor, puerto, usuario, contraseña y nombre de base. Añadir el correo y la contraseña inicial de administración en MICROSC_ADMIN_EMAIL y MICROSC_ADMIN_PASSWORD. Para un servidor local, copiar **solo** su archivo público `public_key.pem` del directorio de datos de MySQL a `data/public_key.pem` en el proyecto. La ruta se configura con `MYSQL_PUBLIC_KEY`. Si el servidor ofrece TLS, se puede configurar `MYSQL_SSL_CA` con el certificado de su CA y un nombre de host que coincida con el certificado.
3. Ejecutar `npm ci`, después `npm run db:init` y luego `npm run dev`. Para una importación sustituir el segundo comando según la sección siguiente. En Windows también se puede abrir INICIAR.cmd después de preparar el archivo de configuración.

```sql
CREATE DATABASE micro_sc CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE USER 'micro_sc'@'localhost' IDENTIFIED BY 'SUSTITUIR_CON_UNA_CLAVE_PROPIA';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES, INDEX
  ON micro_sc.* TO 'micro_sc'@'localhost';
SELECT @@datadir;
```

La instalación automática prepara las tablas desde [schema.sql](../db/mysql/schema.sql) y carga el catálogo si está vacío. Para preparar la misma base manualmente se puede seleccionar el esquema vacío en Workbench y ejecutar primero ese archivo y luego [datos.sql](../db/mysql/datos.sql) una sola vez. Para ver el orden de las paradas, las conexiones y los importes usar [consultas.sql](../db/mysql/consultas.sql). Si cambia el catálogo de origen, actualizar la copia SQL con `npm run db:seed:sql`.

### Importar un piloto anterior de SQLite

Cerrar el servidor anterior y guardar una copia de `data/micro.sqlite`. Preparar MySQL con una base nueva vacía. Con Docker usar `npm ci` y `npm run db:docker`. Ejecutar el importador **antes** de `db:init`, de abrir INICIAR.cmd o de cargar datos.sql.

```sh
npm run db:import -- "C:\Respaldo\micro.sqlite"
npm run db:init
npm run dev
```

La importación lee la copia en modo de solo lectura, rechaza un destino con filas y copia las tablas relacionadas en una transacción. Acepta los pilotos de 15, 17 y 18 tablas. Se mantienen identificadores, tarifas, horarios, reportes y, si ya existían, viajes y pases. Después amplía los recorridos del piloto que conservan su orden original. Si el equipo ya personalizó una línea, puede incorporar sus paradas en Administrador. No hay sincronización posterior con SQLite ni con la demo web.

### Trabajo en equipo

Subir `.env.example`, el esquema y los datos ficticios. Mantener fuera de Git las claves, `.env`, `data/`, los módulos y la compilación. Si cada uno inicia su propio MySQL, tendrá datos independientes. Para una defensa con varios celulares se puede dejar una computadora con la aplicación y MySQL y conectar los teléfonos a su servidor web por Wi-Fi. Solo la aplicación necesita acceder al motor de datos.


## Probar en el celular

La vista se adapta al ancho disponible y sitúa la navegación al pie en celulares. Para probar en teléfono y computadora con la misma base, usar una red Wi-Fi privada de confianza. Con la interfaz compilada, detener el servidor anterior y ejecutar el siguiente comando.

```sh
npm run start:lan
```

Abrir en el teléfono la dirección de la red Wi-Fi que aparece en la consola. En la red local por HTTP usen solo cuentas ficticias y claves desechables. Para la presentación con cámara prefieran la dirección HTTPS de Render. Por defecto el servidor solo escucha en la computadora.
