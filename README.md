# Micro SC · Next.js y MySQL

Aplicación web adaptable para consultar y administrar el servicio de micros de Santa Cruz de la Sierra. Proyecto de Sistemas de Información I.

## Cuentas independientes

Cada persona inicia sesión con su correo y su contraseña. Cada cuenta tiene **un solo rol**. El servidor consulta MySQL para identificar la sesión y controlar cada lectura y operación. La aplicación abre directamente el panel correspondiente.

| Rol | Qué puede hacer | Pantallas |
| --- | --- | --- |
| Usuario | Consultar líneas, guardar favoritas, reportar incidentes y viajar con su propio pase | Líneas, Tarifas, Micros, Reportes y Mi viaje |
| Conductor | Operar su unidad, informar accidentes, emitir pases y recibir pasajeros | Mi micro |
| Administrador | Gestionar cuentas, roles, altas y bajas de acceso, líneas, tarifas, micros, fichas y reportes | Cuentas y Servicio |

**Si ya tienen la web en Render**, lean primero [la guía de actualización](docs/RENDER.md). Antes de subir a la rama conectada preparen una copia de la base y las variables privadas `MICROSC_ADMIN_EMAIL` y `MICROSC_ADMIN_PASSWORD` para el primer administrador. El arranque de Render debe ejecutar `npm run start:render`. En local se ejecuta `npm run db:init`. Con un .env existente agreguen ambas variables antes del primer inicio de esta versión.

### Cómo gestionar el acceso

1. La primera cuenta de administración se crea una sola vez con las variables anteriores. Para cualquier otra cuenta, abrir **Registrate**, ingresar nombre y apellido, correo y una contraseña de 12 a 128 caracteres. El alta siempre asigna **Usuario** y abre la sesión.
2. El administrador entra a **Cuentas**, busca por nombre o correo y elige **Editar**. Puede elegir **Usuario**, **Conductor** o **Administrador** y cambiar el estado entre **Activa** y **Suspendida**. Antes de conceder permisos confirmen quién controla el correo. El piloto no envía correos de verificación.
3. Para un conductor, elegir una ficha libre o crear una a su nombre con su licencia. Si la ficha carece de unidad, completar la asignación en **Servicio → Micros**. Cada ficha se vincula con una sola cuenta y un solo micro. Crear una ficha en Servicio únicamente da de alta datos de la flota.
4. Al guardar un cambio se cierran las sesiones de esa persona. Al volver a entrar ve su nuevo panel. Un administrador no puede modificar su propio rol ni suspender su propia cuenta. Para cambiar de rol a un pasajero con viaje en curso, primero debe finalizar el viaje.
5. En el menú superior de la cuenta se puede cambiar la contraseña y cerrar sesión. La sesión dura hasta 12 horas. Cambiar la contraseña cierra las demás sesiones.

### Cómo se implementó

Next.js 16 usa App Router y [un diseño compartido](app/layout.tsx). Las ocho rutas son `/`, `/tarifas`, `/micros`, `/reportes`, `/mi-viaje`, `/conductor`, `/cuentas` y `/administracion`. El servidor controla la identidad con [la API de acceso](app/api/auth/route.ts), protege [las operaciones](app/api/micro/route.ts) y calcula conexiones con [el planificador](server/planner.mjs). La interfaz usa React y TypeScript. El [diagnóstico público](app/api/health/route.ts) verifica el catálogo y la disponibilidad de un administrador activo.

## Inicio en Windows con MySQL 8.4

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

La instalación automática prepara las tablas desde [schema.sql](db/mysql/schema.sql) y carga el catálogo si está vacío. Para preparar la misma base manualmente se puede seleccionar el esquema vacío en Workbench y ejecutar primero ese archivo y luego [datos.sql](db/mysql/datos.sql) una sola vez. Para ver el orden de las paradas, las conexiones y los importes usar [consultas.sql](db/mysql/consultas.sql). Si cambia el catálogo de origen, actualizar la copia SQL con `npm run db:seed:sql`.

### Importar un piloto anterior de SQLite

Cerrar el servidor anterior y guardar una copia de `data/micro.sqlite`. Preparar MySQL con una base nueva vacía. Con Docker usar `npm ci` y `npm run db:docker`. Ejecutar el importador **antes** de `db:init`, de abrir INICIAR.cmd o de cargar datos.sql.

```sh
npm run db:import -- "C:\Respaldo\micro.sqlite"
npm run db:init
npm run dev
```

La importación lee la copia en modo de solo lectura, rechaza un destino con filas y copia las tablas relacionadas en una transacción. Acepta los pilotos de 15 y 17 tablas. Se mantienen identificadores, tarifas, horarios, reportes y, si ya existían, viajes y pases. Después amplía los recorridos del piloto que conservan su orden original. Si el equipo ya personalizó una línea, puede incorporar sus paradas en Administrador. No hay sincronización posterior con SQLite ni con la demo web.

### Trabajo en equipo

Subir `.env.example`, el esquema y los datos ficticios. Mantener fuera de Git las claves, `.env`, `data/`, los módulos y la compilación. Si cada uno inicia su propio MySQL, tendrá datos independientes. Para una defensa con varios celulares se puede dejar una computadora con la aplicación y MySQL y conectar los teléfonos a su servidor web por Wi-Fi. Solo la aplicación necesita acceder al motor de datos.


## Probar en el celular

La vista se adapta al ancho disponible y sitúa la navegación al pie en celulares. Para probar en teléfono y computadora con la misma base, usar una red Wi-Fi privada de confianza. Con la interfaz compilada, detener el servidor anterior y ejecutar el siguiente comando.

```sh
npm run start:lan
```

Abrir en el teléfono la dirección de la red Wi-Fi que aparece en la consola. En la red local por HTTP usen solo cuentas ficticias y claves desechables. Para la presentación con cámara prefieran la dirección HTTPS de Render. Por defecto el servidor solo escucha en la computadora.

## Probar viajes con el grupo

Usen celulares, perfiles de navegador o navegadores distintos. Dos pestañas del mismo perfil comparten la sesión. Para probar sin mantener abierta la administración, pueden cerrar esa sesión después de habilitar las cuentas.

1. Registren un pasajero y dos compañeros. El administrador vincula a uno con **Andrea Suárez · 08-12** y al otro con **Diego Rojas · 08-17**. Ambos vuelven a iniciar sesión como conductores. Revisen que ambos micros estén en servicio. Una unidad sin cuenta de conductor activa queda fuera de las opciones de viaje.
2. El pasajero puede buscar Segundo Anillo, guardar la línea 8 y registrar un cobro de Bs 4,00 con tarifa general de ejemplo de Bs 2,50. El administrador revisa el caso en **Servicio → Reportes**. El pasajero ve la actualización en **Mis reportes**.
3. En **Mi viaje** el pasajero elige **08-12**, sentido **Ida**, desde **Mercado Abasto** hasta **Centro** e inicia el viaje.
4. En **Mi micro**, el conductor del 08-12 selecciona el viaje activo, elige **Accidente**, marca **Segundo Anillo** y toca **Confirmar accidente y emitir pase**. Queda un reporte, el micro sale de servicio y el pasajero recibe su QR en **Mi viaje**.
5. El conductor del 08-17 usa **Escanear QR** o escribe los diez caracteres del pase y toca **Validar pase**. El cobro adicional simulado es de Bs 0,00. El pasajero finaliza el viaje. Para repetir la prueba, el conductor del 08-12 puede volver a poner su unidad en servicio.
6. Para probar **Fin de ruta**, habiliten además una cuenta con la ficha de **Luis Vega · 21-12**. Inicien en 08-12 desde Mercado Abasto hacia Plan 3000 con conexión en Centro. El conductor del 08-12 confirma el fin del recorrido y el del 21-12 valida el pase hacia Plan 3000 en Vuelta.

### Reglas y límites

- Cada cuenta de usuario puede tener un viaje activo y consultar los cinco últimos finalizados. Se conserva el pasaje inicial. La vigencia de 15 minutos es una regla del piloto.
- Cada conductor gestiona los viajes de su unidad. La autorización se emite por pasajero. Para un accidente se indica una parada anterior a la bajada dentro del tramo en curso. Para fin de ruta debe existir una conexión planificada en la terminal. No se permite prolongar el viaje si ya se llegó al destino registrado.
- Se consideran micros en servicio con conductor asignado que pasen por la parada y cubran el tramo en el sentido correcto. Se prioriza llegar al destino sin otro cambio, conservar la línea y recorrer menos paradas. El orden no estima distancias, tiempos de llegada, capacidad, tráfico ni horarios en vivo. Si falta un reemplazo, se puede actualizar la consulta después de habilitar otra unidad compatible.
- El QR y el código representan el mismo pase. Solo se acepta una validación y el servidor vuelve a comprobar la compatibilidad. El conductor de origen puede renovar el pase vencido. Cerrar el viaje cancela el pase pendiente.
- En dos dispositivos conectados a la misma instancia, el receptor puede pulsar **Escanear QR** y luego **Validar pase**. La cámara requiere permiso y un contexto compatible, como HTTPS. En la red local por HTTP o sin permiso, ingresar el código manualmente. La app procesa los fotogramas en el navegador.
- La tabla VIAJE conserva origen, destino, tramo actual e importe simulado. TRANSBORDO registra el motivo, la parada, la autorización, el vencimiento y la validación o cancelación. Para accidentes, el reporte enlaza con INCIDENTE. El esquema agrega dos tablas a las quince del piloto mediante el esquema de MySQL. La migración 0001 se conserva para la variante SQLite. No hace falta borrar la base anterior.

## Paradas intermedias

Las siete líneas comparten 62 paradas distintas. En el piloto se añadieron 43 referencias cerca de barrios, centros de salud, mercados, universidades, parques y cruces. La selección busca acortar los tramos entre paradas y aprovechar conexiones entre líneas. No se midió demanda real. Los puntos deben validarse en campo y con los operadores antes de usarlos fuera de la clase.

| Línea | Total por sentido | Intermedias | Ejemplo para buscar |
| --- | ---: | ---: | --- |
| 8 | 8 | 6 | Barrio Cooper |
| 21 | 12 | 10 | Hospital Obrero de la Villa |
| 34 | 11 | 9 | Las Hamacas |
| 35 | 12 | 10 | Universidad Franz Tamayo |
| 42 | 10 | 8 | Plaza Oruro |
| 72 | 9 | 7 | Colegio Isabel Saavedra |
| 96 | 20 | 18 | Mercado 25 de Mayo |

1. Entrá a la línea 8 en sentido Ida. Tocá el marcador 2 o abrí **Ver 8 paradas** y elegí **Barrio Cooper**. También pasa la 96.
2. Pulsá **Subir aquí**. En **Mi viaje**, elegí **Calle Pari** de destino. Desplegá **4 paradas intermedias** para ver Piraí y Segundo Anillo, Segundo Anillo, La Ramada y Av. Cañoto.
3. Para planear desde el destino, elegí una parada en la lista y tocá **Bajar aquí**. El formulario conserva la línea y el sentido. Solo permite bajadas posteriores a la subida en el tramo directo.
4. Si se corta el viaje en Av. Cañoto, la 42 puede recoger al pasajero para Calle Pari si hay una unidad en servicio con chofer. Compartir parada no garantiza un transbordo. El sistema verifica el sentido, el destino y el pase. El fin de ruta sigue requiriendo llegar a la terminal con una conexión prevista.
5. En **Servicio → Líneas** se pueden agregar, quitar o reordenar con las flechas entre 2 y 32 paradas diferentes del catálogo por recorrido. La vuelta invierte el orden. Se conservan los itinerarios que ya había personalizado el grupo al actualizar la versión anterior.

Los puntos nuevos se ubican sobre el trazado de cada sentido de circulación. El catálogo de referencias y sus secuencias está en `server/stations.json`. El mapa conserva 3.782 trayectos dirigidos para combinar otras paradas si se edita una línea. Al alejarse, los números más juntos pasan a ser puntos. La lista sigue mostrando el orden completo.

## Mapa de Santa Cruz de la Sierra

En celular, entrar en Líneas y tocar Mapa o el nombre de una línea. En el mapa, el ícono de capas permite ver una línea, las siete juntas o la ciudad completa. Usar dos dedos para cambiar la escala o los controles + y −. El botón de las cuatro esquinas vuelve al recorrido seleccionado. Tocar una parada para ver la secuencia y el horario.

El archivo [santacruz.json](public/santacruz.json) contiene la cartografía simplificada, con calles, anillos, cursos de agua y puntos de referencia. Se sirve desde la propia app, sin claves de API ni solicitudes a servidores externos de mapas. El servidor de Micro SC debe estar disponible.

La base geográfica deriva de [© colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright). Se distribuye bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Se usó el [extracto de Bolivia de Geofabrik](https://download.geofabrik.de/south-america/bolivia.html) del 21 de diciembre de 2026.

Las 62 ubicaciones son referencias aproximadas del piloto. Para cada par ordenado de paradas se calculó un trayecto por las calles de la ciudad, con preferencia por vías principales y teniendo en cuenta el sentido de circulación indicado en los datos. El recorrido de una línea se arma uniendo esos tramos. Estos ejemplos no certifican las rutas, las paradas de abordaje ni los giros permitidos para micros. No usar para planificar un viaje real.

Las coordenadas geográficas están en points, por identificador de parada, en orden de latitud y longitud WGS84. Las columnas x e y del primer diseño se conservan por compatibilidad con bases anteriores. El mapa usa las coordenadas del archivo JSON. Los tramos en paths usan metros locales aproximados, con el eje vertical positivo hacia el sur. La proyección está en [Cartography.ts](src/Cartography.ts).

### Actualizar la cartografía (opcional)

El mapa ya está incluido. Solo para regenerar sus datos, descargar el extracto de Bolivia en formato .osm.pbf de Geofabrik y guardarlo fuera del repositorio. Para cambiar una ubicación de las 19 originales, editar refs en [generar_mapa.py](design/generar_mapa.py). Las otras 43 se definen en [stations.json](server/stations.json). Usar un entorno de Python 3.12 o 3.13 con los paquetes indicados y ajustar la ruta del extracto.

```sh
python -m pip install osmium==4.4.0 shapely==2.2.0 networkx==3.7
python design/generar_mapa.py ../bolivia-latest.osm.pbf ../santacruz-nuevo.json
```

El generador prepara una copia nueva y deja intacta la original. Revisar la salida, reemplazar public/santacruz.json por la copia nueva, actualizar la fecha del extracto en este documento, ejecutar npm test y volver a compilar con npm run build. Conservar la atribución y la licencia de los datos.

## Organización

| Carpeta | Responsabilidad |
| --- | --- |
| src | Interfaz React con TypeScript, búsqueda y mapa interactivo |
| app | Páginas y API de Next.js con App Router |
| server/accounts.mjs y server/http.mjs | Contraseñas, sesiones, permisos y filtrado por persona |
| server/connection.ts | Reserva compartida de conexiones a MySQL |
| server/service.mjs | Validación, registro de operaciones y actualización atómica |
| server/read.mjs y server/pilot.mjs | Consultas y carga inicial de ejemplo |
| server/mysql.mjs | Conexiones y transacciones de MySQL |
| db/mysql | Esquema, datos de ejemplo y consultas SQL de MySQL |
| scripts | Instalación de MySQL, importación y pruebas |
| server/sqlite.mjs, db/schema.ts y drizzle | Esquema heredado y adaptador de las pruebas rápidas |
| design y public | Generador de la cartografía, datos geográficos, ícono e Inter con su licencia |
| tests | Casos reproducibles con el módulo de pruebas de Node |

La interfaz envía GET y POST a /api/micro. El servidor Node usa mysql2 con consultas parametrizadas. Las 20 tablas de InnoDB incluyen 36 claves foráneas. PARADA representa un sitio, RECORRIDO identifica el sentido de una línea y DETALLE_RECORRIDO guarda el orden de cada parada. Dos líneas pueden compartir una parada sin duplicarla en el catálogo. VIAJE conserva la subida, la bajada y el importe. TRANSBORDO vincula el viaje con la parada del cambio de micro. El piloto admite un horario por línea, precios con dos decimales y una secuencia inversa de vuelta.

La instalación agrega CUENTA, SESION y FAVORITA mediante `CREATE TABLE IF NOT EXISTS`. CUENTA fija el único rol vigente. Las fichas PASAJERO, CONDUCTOR y ADMINISTRADOR permiten conservar las relaciones históricas. Las contraseñas se guardan con scrypt y sal aleatoria. El navegador recibe una cookie HttpOnly y en SESION se almacena una huella del token. Las migraciones de Drizzle corresponden a SQLite.

## Alcance

Los horarios, georreferencias de paradas, tarifas, pagos y estados son ejemplos académicos. La aplicación no incorpora seguimiento GPS, control de ocupación, recuperación de contraseña por correo ni comprobación automática de identidad. Usen datos ficticios. Los reportes anteriores siguen disponibles para la administración. Los viajes del perfil compartido y las favoritas locales anteriores quedan sin atribuir a personas nuevas.

Esta versión corresponde a Next.js y MySQL. La demostración D1 es independiente.

## Verificación

- `npm test` ejecuta la prueba rápida en SQLite temporal y comprueba la geometría del mapa.
- `npm run test:mysql` ejecuta 36 casos, incluidos seis de cuentas y permisos. Usa bases temporales de nombre aleatorio con prefijo `microsc_test_` y elimina exclusivamente las que crea. Para esta prueba usar una instancia de desarrollo y una cuenta de pruebas con permisos para crear y eliminar esas bases. Se puede especificar en `.env` con `MYSQL_TEST_USER` y `MYSQL_TEST_PASSWORD`. La cuenta normal de la aplicación está limitada a su base.
- `npm run typecheck` valida los tipos. Después de compilar e iniciar en local, `npm run test:http` en otra terminal revisa las ocho pantallas, la conexión, el mapa y el bloqueo de solicitudes anónimas a los datos.
- [Registro de pruebas](docs/PRUEBAS.md) incluye entradas, resultados y limitaciones.
