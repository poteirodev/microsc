# Editor de rutas de Santa Cruz

En **Servicio → Líneas** elegí **Registrar línea** o **Editar**. Tocar el mapa agrega una parada al final del sentido visible. Tocar el trazo agrega una parada intermedia. Para cambiar el nombre de una parada nueva, seleccioná su número. Podés reutilizar una parada del catálogo. Mover una parada guardada crea una referencia para esta línea y conserva la ubicación compartida de las demás.

Arrastrá el trazo para agregar un punto de paso sin recoger pasajeros. Arrastrá el punto blanco para cambiarlo o tocalo para quitarlo. La vuelta invierte las paradas y calcula el recorrido de forma independiente. Cada sentido conserva sus propios desvíos. Se admiten de 2 a 32 paradas y hasta 64 puntos de paso por línea. Revisá ambos sentidos antes de guardar.

El archivo comprimido `public/red-sc.bin` contiene una red vial derivada del mismo extracto de OpenStreetMap que el plano. Se carga al abrir el editor. El navegador y el servidor calculan los tramos con A*. Se favorecen avenidas y se usan los sentidos de circulación, accesos y restricciones simples de giro con un nodo intermedio disponibles en esa versión. Pueden faltar restricciones por horario, giros de varias vías, obras o cambios posteriores. Los recorridos son propuestas para el piloto académico.

El arranque con `npm run start:render` crea TRAZADO automáticamente. En desarrollo ejecutá `npm run db:init` antes de iniciar el servidor actualizado. La regeneración del archivo vial es opcional y requiere Python, osmium y networkx. Desde la raíz se ejecuta `python scripts/red_vial.py bolivia.osm.pbf public/red-sc.bin`. Verificá los trazados existentes si cambiás el extracto.

## Mapa de Santa Cruz de la Sierra

En celular, entrar en Líneas y tocar Mapa o el nombre de una línea. En el mapa, el ícono de capas permite ver una línea, las siete juntas o la ciudad completa. Usar dos dedos para cambiar la escala o los controles + y −. El botón de las cuatro esquinas vuelve al recorrido seleccionado. Tocar una parada para ver la secuencia y el horario.

El archivo [santacruz.json](../public/santacruz.json) contiene la cartografía simplificada, con calles, anillos, cursos de agua y puntos de referencia. Se sirve desde la propia app, sin claves de API ni solicitudes a servidores externos de mapas. El servidor de Micro SC debe estar disponible.

La base geográfica deriva de [© colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright). Se distribuye bajo [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Se usó el [extracto de Bolivia de Geofabrik](https://download.geofabrik.de/south-america/bolivia.html) del 21 de diciembre de 2026.

Las 62 ubicaciones son referencias aproximadas del piloto. Para cada par ordenado de paradas se calculó un trayecto por las calles de la ciudad, con preferencia por vías principales y teniendo en cuenta el sentido de circulación indicado en los datos. El recorrido de una línea se arma uniendo esos tramos. Estos ejemplos no certifican las rutas, las paradas de abordaje ni los giros permitidos para micros. No usar para planificar un viaje real.

Las coordenadas geográficas están en points, por identificador de parada, en orden de latitud y longitud WGS84. Las columnas x e y del primer diseño se conservan por compatibilidad con bases anteriores. Para el catálogo de ejemplo el mapa usa las coordenadas del archivo JSON. Las paradas creadas en el editor usan las coordenadas locales x e y guardadas en MySQL. Los tramos en paths usan metros locales aproximados, con el eje vertical positivo hacia el sur. La proyección está en [Cartography.ts](../src/Cartography.ts).

### Actualizar la cartografía (opcional)

El mapa ya está incluido. Solo para regenerar sus datos, descargar el extracto de Bolivia en formato .osm.pbf de Geofabrik y guardarlo fuera del repositorio. Para cambiar una ubicación de las 19 originales, editar refs en [generar_mapa.py](../design/generar_mapa.py). Las otras 43 se definen en [stations.json](../server/stations.json). Usar un entorno de Python 3.12 o 3.13 con los paquetes indicados y ajustar la ruta del extracto.

```sh
python -m pip install osmium==4.4.0 shapely==2.2.0 networkx==3.7
python design/generar_mapa.py ../bolivia-latest.osm.pbf ../santacruz-nuevo.json
```

El generador prepara una copia nueva y deja intacta la original. Revisar la salida, reemplazar public/santacruz.json por la copia nueva, actualizar la fecha del extracto en este documento, ejecutar npm test y volver a compilar con npm run build. Conservar la atribución y la licencia de los datos.
