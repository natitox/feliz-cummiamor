# Avisos de Nuestro rincón

El sitio estático pide permiso en **Más → Notificaciones**, por dispositivo. En iPhone se abre desde la pantalla de inicio. El envío usa Web Push, el servicio de notificaciones de cada navegador y un Worker con un único Durable Object SQLite. No requiere claves de administrador de Firebase ni un plan de pago de Firebase.

El Worker valida la sesión de Firebase del proyecto `cartasnupi`. Para un aviso inmediato comprueba la autoría y la fecha de creación del registro en Firestore con los permisos de quien lo creó. Para las cápsulas solo solicita la hora de apertura. El navegador comunica los eventos al confirmar la escritura, así que cerrar la app al instante o perder la conexión puede impedir el envío. Las cápsulas pendientes se vuelven a sincronizar al abrir la app con sus avisos activos.

El objeto conserva las claves de entrega, suscripciones y preferencias, los identificadores de eventos recientes y las fechas de apertura pendientes. No guarda los tokens de Firebase ni el contenido de los mensajes. No elimines el objeto al actualizar el código, ya que perderías las suscripciones. El día 26 se calcula a las 19:00 en America/Santiago con el mismo módulo de tiempo de la página.

## Actualizar

En esta carpeta, con Node 24 y una sesión autorizada de Wrangler en la cuenta de la app, ejecuta `npm ci`, `npm test` y `npm run deploy`. Conserva el nombre y la migración del objeto. Si cambias de dominio, revisa el origen autorizado en `worker.js`, el contacto de Web Push en `servicio.js` y la dirección fija en `../../avisos.js`.

Para verificar, usa **Enviar prueba a este dispositivo**. El aviso se dirige únicamente a esa suscripción. Verifica la recepción en el teléfono antes de darla por confirmada. Al cambiar de navegador o reinstalar la app hay que activarla de nuevo.

## Dibujitos

El mismo buzón guarda los dibujos en SQLite y verifica la identidad de las dos cuentas con Firebase antes de aceptar envíos, listar la galería, crear códigos o revocar el acceso. El envío admite un PNG cuadrado de hasta 180 000 caracteres en base64. Un identificador por envío evita duplicados si se pierde la respuesta.

Cada persona abre **Más → Dibujitos → Widget**, copia el script en Scriptable y genera un código de un solo uso que vence en diez minutos. Al canjearlo, Scriptable guarda en el llavero un permiso de lectura para el último dibujo recibido. El servidor solo conserva resúmenes de los códigos y permisos. Un nuevo canje invalida el anterior de esa cuenta. **Desvincular mi widget** cancela también el código pendiente. iOS determina cuándo se refresca la imagen.

Solo quien envió un dibujo puede eliminarlo de la galería compartida. El servidor comprueba la identidad y la referencia original antes de borrarlo. Las respuestas enviadas son dibujos independientes.

Publica primero el Worker y luego la web. El script se copia desde la web. Si lo modificas, quienes ya lo tengan deben volver a copiarlo. El permiso de Scriptable sigue vigente hasta que se desvincule o se reemplace.
