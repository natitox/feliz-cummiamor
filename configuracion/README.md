# Nuestro rincón

La página sigue usando HTML, CSS y JavaScript estáticos. La portada se abre después de la carta final. El botón **Más** reúne el panel, el editor del autor, la música, la sorpresa y la opción para volver a jugar. El acceso directo conserva el PIN que ya existe.

El contador parte el **26 de marzo de 2026 a las 19:00 de Valdivia** y utiliza la zona `America/Santiago`. El aniversario es un evento anual de día completo. Cada persona puede elegir una foto del álbum como portada en su propio navegador.

## Antes de publicar

1. En Firebase Authentication, comprobar los UID de las dos cuentas existentes. En Firestore crear el documento `rincon_config/pareja` con dos campos de tipo texto, `natito` y `snupi`, cada uno con su UID correspondiente. Mantener el documento restringido a la administración del proyecto.
2. Integrar el fragmento de `reglas-rincon.txt` dentro del bloque de documentos de las reglas actuales sin reemplazar las reglas de fotos, lista, chat ni editor. Revisar cualquier permiso general que alcance las colecciones nuevas. Una autorización más amplia también permitiría la lectura de un mensaje cerrado.
3. Probar con ambas cuentas y una cuenta ajena en el simulador. Solo los dos UID deben poder leer los favoritos, comentarios, lugares, fechas y recuerdos. La ruta `rincon_capsules/{id}/private/message` debe negar la lectura hasta el momento de apertura del servidor, incluso al autor. La portada y los archivos de imagen ya presentes en el repositorio siguen siendo públicos.
4. Publicar la versión completa con sus recursos estáticos una vez comprobados esos permisos. No se necesitan cambios en el formato de las fotos antiguas. El mapa usa Leaflet y teselas de OpenStreetMap, requiere conexión y se inicia al abrir Mapa.

## Calendario del iPhone

Con **Añadir al calendario del iPhone** se obtiene un archivo de eventos. Se puede importar desde Mail. Es una copia de las fechas en ese momento. Para no duplicarlas, elegir entre importación y suscripción.

La suscripción privada es opcional. Para activarla, usar una cuenta con permisos de despliegue en el proyecto de Firebase, con Cloud Functions habilitado. Revisar el plan y el costo antes de desplegar. En esta carpeta `configuracion`, con Node.js 22 y Firebase CLI, ejecutar

```powershell
Push-Location calendario
npm ci
Pop-Location
firebase deploy --only functions:rincon-calendario --project ID_DEL_PROYECTO
```

El paso previo copia el generador de calendarios a la carpeta de la función. La función está configurada para el origen de GitHub Pages de natitox. Si el dominio es otro, ajustar el origen en `calendario/index.js`.

Tras comprobar el despliegue, añadir la línea siguiente en `index.html` justo antes de cargar `recuerdos.js`, sustituyendo el identificador por el del proyecto.

```html
<script>window.RINCON_CALENDAR_URL = 'https://southamerica-east1-ID_DEL_PROYECTO.cloudfunctions.net/calendarioRincon'</script>
```

Cada persona puede usar **Suscribirme a las actualizaciones** desde su cuenta y confirmar en el iPhone. Quien tenga el enlace podrá leer los títulos y fechas. El enlace se puede revocar desde la misma pantalla. Los cambios se hacen en la página y se reflejan cuando Calendario vuelve a consultar la suscripción.

## Comprobaciones locales

Desde la raíz del proyecto, `node --test pruebas/tiempo.test.cjs` comprueba la fecha de inicio, los aniversarios, la hora de Chile, los eventos anuales y el formato del archivo iCalendar. El navegador y el inicio de sesión requieren servir la página por HTTP o HTTPS desde un origen autorizado en Firebase.
