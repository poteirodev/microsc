# Micro SC en Render

El repositorio contiene una sola aplicación Next.js 16 con TypeScript. Un servicio web de Node.js atiende las siete pantallas y la API. MySQL 8.4 conserva el catálogo, los reportes, los viajes y los transbordos cuando se reinicia la web. El mapa de Santa Cruz se distribuye con la app.

**Para el grupo**. Si ya tienen MySQL accesible por internet con TLS, sigan los pasos 1 a 4. Si quieren alojar también la base en Render, revisen la opción de pago al final antes de crear servicios. El archivo principal configura únicamente la web con el plan Free. El proveedor de MySQL puede tener su propio costo.

## 1. Preparar el repositorio

1. Completen las nueve entregas o apliquen la actualización desde la versión vino. En GitHub deben verse `package.json`, `package-lock.json`, `render.yaml`, `app/`, `server/` y `db/` en la raíz de la misma rama.
2. Comprueben que los archivos de configuración privada, certificados, claves y respaldos estén fuera del repositorio. Suban solo `.env.example`. Si alguna clave llegó al historial, cámbienla en el proveedor y luego en Render.
3. Ejecuten `npm ci`, `npm test` y `npm run build` con Node 24. Estos pasos funcionan sin conectarse a MySQL. En la exposición pueden mostrar las páginas en `app/` y los manejadores GET y POST en `app/api/micro/route.ts`.

## 2. Preparar MySQL

Usen una base MySQL 8.4 vacía o una copia de su base de Micro SC. La aplicación crea las 17 tablas que falten y carga los datos de ejemplo al encontrar el catálogo vacío. El nombre de la base debe usar solo letras sin acentos, números y guion bajo. El usuario de la app necesita SELECT, INSERT, UPDATE, DELETE, CREATE, REFERENCES e INDEX sobre esa base. Reserven el usuario root para tareas administrativas.

El servidor debe poder recibir conexiones desde Render. Si el proveedor utiliza una lista de IP permitidas, autoricen únicamente las direcciones de salida indicadas en el panel del servicio de Render. Los valores 127.0.0.1 y localhost apuntan a la propia web cuando está en la nube. Para llevar los datos de una PC, hagan una copia con Workbench y restáurenla en una base vacía antes de iniciar la web. La copia de demostración privada se administra por separado.

| Variable | Qué poner en el panel |
| --- | --- |
| `MYSQL_HOST` | Dominio de MySQL que coincide con el certificado, sin protocolo, puerto ni ruta |
| `MYSQL_PORT` | Puerto indicado por el proveedor, habitualmente 3306 |
| `MYSQL_DATABASE` | Nombre de la base ya creada, por ejemplo micro_sc |
| `MYSQL_USER` | Usuario de la aplicación |
| `MYSQL_PASSWORD` | Contraseña del usuario de la aplicación |
| `MYSQL_SSL` | El Blueprint ya lo configura en true para TLS |
| `MYSQL_SSL_CA` | Solo si la entidad certificadora del proveedor es privada. Acepta el certificado CA público en PEM con saltos de línea o una ruta a un archivo secreto |

Para una CA privada, pueden agregar la variable en el panel de la web y volver a desplegar. También pueden incluir en `envVars` de `render.yaml` la entrada siguiente, con la misma sangría que las demás, antes del primer despliegue.

```yaml
      - key: MYSQL_SSL_CA
        sync: false
```

No pongan valores privados en Git, en el código cliente ni en variables con prefijo NEXT_PUBLIC_. No desactiven TLS para conectarse por internet.

## 3. Crear la web con el Blueprint

1. Entren al [panel de Render](https://dashboard.render.com/) y elijan **New → Blueprint**. Conecten la cuenta de GitHub del equipo y elijan el repositorio y la rama terminada, normalmente main.
2. Usen el archivo **render.yaml** de la raíz y completen las cinco variables que pide el formulario. Revisen el servicio web y el plan antes de aplicar. La región debería quedar cerca de su base.
3. Esperen a ver la confirmación de MySQL y el estado **Live**. El comando de inicio prepara el esquema y ejecuta Next.js escuchando en 0.0.0.0 con el puerto PORT que asigna Render.
4. Abran **Environment** en el servicio web y consulten `MICROSC_DEMO_PASSWORD`, que genera Render. Para entrar por la URL HTTPS usen el usuario **grupo** y esa contraseña. Compártanla de forma privada solo con quienes deban probar la demo. Es diferente de la contraseña de MySQL.
5. Los cambios integrados en la rama conectada activan un nuevo despliegue. Trabajen en ramas por tarea y prueben los cambios antes de integrar. Para cambiar credenciales de MySQL después del alta usen **Environment** del servicio.

### Configuración manual equivalente

Si prefieren **New → Web Service**, seleccionen el repositorio con el entorno Node. Añadan las variables de la tabla, `NODE_VERSION=24.24.0`, `NEXT_TELEMETRY_DISABLED=1` y una contraseña aleatoria propia en `MICROSC_DEMO_PASSWORD`. Dejen PORT a cargo de Render. Al usar configuración manual se omite el paso de crear el Blueprint web.

| Campo | Valor |
| --- | --- |
| Build Command | `npm ci --include=dev && npm run build` |
| Start Command | `npm run start:render` |
| Health Check Path | `/api/health` |
| Root Directory | Vacío con el proyecto en la raíz |

## 4. Probar desde dos celulares

- Abran la URL HTTPS del servicio agregando `/api/health` al final. La respuesta esperada es `{"ok":true}`. Esta ruta solo informa si MySQL responde y hay líneas cargadas.
- Abran la web sin credenciales en una ventana privada y comprueben que pida acceso. El grupo comparte una contraseña y puede alternar entre pasajero, conductor y administrador. Usen solo datos ficticios. Antes de abrirla al público habría que autenticar a cada persona y controlar cada operación por rol.
- En un teléfono abran la línea 8 y seleccionen Barrio Cooper → Subir aquí → Calle Pari. En otro prueben la recepción del pase con el perfil Conductor. El [README](../README.md) incluye los recorridos completos para accidente y fin de ruta.
- Para comprobar la persistencia, guarden un reporte ficticio, vuelvan a desplegar el mismo código y confirmen que se conserva. Mantengan copias de seguridad de MySQL antes de modificar el esquema. Volver a una versión del código deja intactos los cambios hechos en los datos.
- La web gratuita puede entrar en reposo tras 15 minutos sin tráfico. Ábranla con anticipación para la defensa.

## Si la publicación se detiene

| Mensaje o síntoma | Qué revisar |
| --- | --- |
| Falta package.json | Comprobar que el contenido de la carpeta del proyecto esté en la raíz del repositorio |
| ENOTFOUND o ETIMEDOUT | Dominio, puerto, región, disponibilidad y direcciones permitidas por el proveedor |
| ER_BAD_DB_ERROR o ER_ACCESS_DENIED_ERROR | Base creada, contraseña y permisos del usuario sobre esa base |
| Error de certificado | Host que figura en el certificado, CA pública completa y saltos de línea |
| La app no abre el puerto | Revisar primero el resultado de db:init. Si falla, Next.js aún no pudo iniciar |
| La web pide acceso | Usar grupo y la contraseña de la demo. La cuenta MySQL es exclusiva del servidor |
| Falta configurar el acceso del grupo | Definir MICROSC_DEMO_PASSWORD en Environment y volver a desplegar |

## Opción de pago para tener MySQL también en Render

El plan Free de la web tiene almacenamiento temporal. Si prefieren contratar MySQL dentro de Render, **revisen el costo del servicio privado y del disco antes de aceptar**. Este camino es independiente de la base externa. La configuración de ejemplo está pensada para un piloto con pocos datos.

1. En **New → Blueprint** elijan el mismo repositorio y, como ruta del Blueprint, `deploy/mysql.render.yaml`. Revisen el plan de pago y el disco de 1 GB montado en `/var/lib/mysql`. El servicio privado usa la imagen oficial mysql:8.4. Mantengan la base y la web en el mismo espacio y región.
2. Cuando la base esté disponible, anoten el nombre de host interno de la sección de conexiones, el puerto MySQL 3306, la base y el usuario `micro_sc`. Consulten solo `MYSQL_PASSWORD` en **Environment** del servicio privado para la web. Guarden la contraseña de administración por separado para la gestión de la base.
3. Para este piloto en red privada, abran la consola del servicio de MySQL y ejecuten `cat /var/lib/mysql/public_key.pem`. Copien únicamente la clave pública completa. No copien ninguna clave privada.
4. Creen la web con la **configuración manual** del paso 3. Usen el nombre interno y las credenciales anteriores. Para este caso privado, definan `MYSQL_SSL=false` y `MYSQL_PUBLIC_KEY` con el texto PEM de la clave pública. Dejen MYSQL_SSL_CA sin definir. Esta modalidad protege el intercambio de la contraseña con la clave pública del servidor, pero el resto del tráfico SQL circula sin TLS. Úsenla solo dentro de la red privada con datos ficticios. Si disponen de un certificado válido para el nombre interno, prefieran TLS y la CA correspondiente.
5. Nunca expongan el puerto de la base a internet. Controlen el uso del disco y hagan respaldos lógicos de MySQL. Cambiar una variable de inicialización de la imagen cuando ya existe el volumen no actualiza automáticamente las cuentas creadas.

## Referencias de Render

[Next.js](https://render.com/docs/deploy-nextjs-app) · [Blueprints](https://render.com/docs/infrastructure-as-code) · [Variables](https://render.com/docs/configure-environment-variables) · [MySQL](https://render.com/docs/deploy-mysql) · [Plan Free](https://render.com/docs/free) · [Servicio web y puertos](https://render.com/docs/web-services)
