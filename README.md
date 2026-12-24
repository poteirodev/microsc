# Micro SC

**Proyecto de Sistemas de Información I · Santa Cruz de la Sierra, Bolivia**

¿Cuánto falta para que llegue mi micro? ¿Todavía tiene espacio? ¿Qué pasa con mi pasaje si el micro se accidenta a mitad del recorrido?

Con esas preguntas planteamos Micro SC, una aplicación web para consultar líneas de micros y seguir un viaje desde el celular. Además de la vista del pasajero, incluimos dos perfiles que intervienen durante el recorrido. El conductor informa lo que pasa con su unidad y el administrador coordina el servicio.

## Cómo funciona un viaje

Para explicar el proyecto usamos como ejemplo un viaje en la línea 8, desde el Mercado Abasto hasta el Centro.

1. En **Líneas** elegimos el recorrido y revisamos las paradas en el mapa.
2. En **Mi viaje** seleccionamos el micro, la parada de subida y el destino. Antes de comprar el pasaje vemos los cupos libres y el tiempo estimado de llegada.
3. Al llegar el micro a nuestra parada, aparece un aviso con el botón **Subir al bus**. La compra reserva un cupo y la subida confirma que ya estamos a bordo.
4. Durante el recorrido vemos la siguiente parada. Si queremos bajar antes, tocamos **Bajar en la siguiente parada**. El cupo se libera cuando el micro llega a ese punto.
5. Si seguimos hasta el destino elegido, la aplicación nos avisa y cierra el viaje automáticamente.

Para esta versión usamos una capacidad de **18 pasajeros por micro**. La compra es simulada y no mueve dinero real.

## Qué pasa si hay un accidente

Supongamos que el micro 08-12 reporta un accidente en el Segundo Anillo. El administrador recibe un aviso con la unidad, la parada de encuentro y la cantidad de pasajeros que necesitan continuar. Desde ahí puede confirmar el accidente y asignar otro micro de la misma línea y sentido que tenga espacio y pase por ese punto.

Cada pasajero afectado recibe un QR individual. Cuando llega el micro de apoyo, el conductor valida los pases y confirma la recogida. El viaje continúa con el mismo pasaje y sin otro cobro. En la simulación, la unidad espera en la parada hasta completar este paso.

También contemplamos el **transbordo de vuelta**. Si el pasajero lo solicita al comprar un pasaje hasta la terminal, el conductor tiene dos minutos al llegar para confirmar el fin del recorrido y habilitar el cambio a una unidad disponible.

## Perfiles del sistema

| Perfil | Funciones |
| --- | --- |
| Pasajero | Consultar líneas y tarifas, guardar favoritas, reservar un cupo, seguir el viaje y presentar su QR. |
| Conductor | Compartir su ubicación, consultar el recorrido y la próxima parada, reportar accidentes y validar transbordos. |
| Administrador | Gestionar cuentas y roles, editar líneas y tarifas, asignar micros, revisar la ocupación y coordinar la atención de accidentes. |

Cada cuenta tiene un solo rol. Al registrarnos ingresamos como pasajeros. El administrador asigna los demás permisos desde **Cuentas**.

## Cómo armamos las rutas

En **Servicio → Líneas** podemos registrar una línea o editar una existente. Marcamos las paradas sobre el mapa y la aplicación calcula por qué calles pasar. Si queremos cambiar un tramo, arrastramos la línea hacia otra calle. Para agregar una parada intermedia tocamos el trazado.

Calculamos la ida y la vuelta por separado porque una calle puede tener un solo sentido. Usamos el algoritmo A* sobre una red de calles de Santa Cruz. Los puntos blancos sirven para ajustar el recorrido sin crear paradas de pasajeros.

## Tecnologías

- **Next.js, React y TypeScript** para la interfaz y las operaciones del servidor.
- **MySQL 8.4** para las cuentas, líneas, recorridos, pasajes, transbordos y reportes.
- **OpenStreetMap** para la cartografía y la red vial.
- **Render** para alojar la aplicación web.

## Cómo ejecutar el proyecto

Usamos Node.js 24 y MySQL 8.4. Para preparar una instalación nueva con Docker Desktop abierto, ejecutamos estos comandos desde la carpeta del repositorio.

```bash
npm ci
npm run db:docker
npm run db:init
npm run dev
```

Abrimos [Micro SC en el navegador](http://localhost:3000). En la primera instalación con Docker se genera un archivo local `.env` con las credenciales del administrador en `MICROSC_ADMIN_EMAIL` y `MICROSC_ADMIN_PASSWORD`.

Si ya tenemos un servidor MySQL, copiamos `.env.example` a `.env`, completamos los datos de conexión y omitimos `npm run db:docker`. Las contraseñas quedan fuera del repositorio.

## Cómo probarlo en grupo

Para ver las tres perspectivas al mismo tiempo usamos celulares o perfiles de navegador separados. Para la prueba de accidente necesitamos dos cuentas de conductor, una para cada micro. Desde **Servicio** activamos la simulación y desde **Mi viaje** seguimos el recorrido como pasajeros. Para probar la cámara y el GPS desde un celular usamos la aplicación por HTTPS.

- `npm test` ejecuta las pruebas rápidas.
- `npm run test:mysql` prueba las operaciones en bases temporales de desarrollo. Requiere permisos para crearlas y eliminarlas.
- `npm run build` compila la aplicación.

## Alcance del proyecto

El catálogo inicial incluye **7 líneas y 62 paradas de referencia**. Usamos el mapa real de Santa Cruz, pero los recorridos, horarios y tarifas del piloto son ejemplos académicos. Los tiempos son estimaciones y la red vial puede tener cambios posteriores a la fecha del mapa.

Para más detalles dejamos la [guía de operación](docs/OPERACION.md), la [configuración de Render](docs/RENDER.md) y el [esquema de la base de datos](db/mysql/schema.sql).

Datos cartográficos de [© colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), distribuidos bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) a partir del extracto de Bolivia de [Geofabrik](https://download.geofabrik.de/south-america/bolivia.html).
