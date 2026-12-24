# porlasramasonido.com

Sitio de **PORLASRAMAS SONIDO** con las reservas de **Música Inmersiva**.

| Dirección | Qué es |
|---|---|
| `porlasramasonido.com` | La web: producciones, servicios, equipamiento, sobre mí y contacto |
| `porlasramasonido.com/inmersiva` | Música Inmersiva: funciones, butacas, sesión personalizada |
| `porlasramasonido.com/admin` | Panel de reservas de Música Inmersiva (pide contraseña) |
| `porlasramasonido.com/admin/web` | Panel de la web: textos, producciones, fotos y CV (misma contraseña) |

Las reservas, discos, funciones, códigos, fotos y ajustes se guardan en **Netlify Blobs**, la base de datos de Netlify. No hace falta crear nada aparte: se activa sola la primera vez que alguien entra a la web.

---

## 1. Subir el código a GitHub

1. Entrá a <https://github.com/new>.
2. Nombre del repositorio: `porlasramasonido`. Dejalo **Private** si querés. No marques "Add a README".
3. Tocá **Create repository**.
4. En la página que aparece, tocá **uploading an existing file**.
5. Descomprimí el zip y arrastrá **todo el contenido de la carpeta `porlasramasonido`** (las carpetas `public` y `netlify`, y los archivos `netlify.toml`, `package.json`, `README.md`, `.gitignore`). No arrastres la carpeta en sí, sino lo que tiene adentro.
   - Si `.gitignore` no aparece en tu explorador de archivos es porque está oculto. No pasa nada si no se sube.
6. Abajo, tocá **Commit changes**.

Para cambios futuros: entrás al archivo en GitHub, tocás el lápiz, editás y **Commit changes**. Netlify publica solo cada cambio en un minuto.

## 2. Publicar en Netlify

1. Entrá a <https://app.netlify.com> e iniciá sesión con tu cuenta de GitHub.
2. **Add new site → Import an existing project → GitHub**.
3. Autorizá a Netlify y elegí el repositorio `porlasramasonido`.
4. En la configuración no cambies nada: el archivo `netlify.toml` ya le dice a Netlify qué publicar.
   - Build command: vacío · Publish directory: `public` · Functions: `netlify/functions`
5. Tocá **Deploy**.

### Contraseña del panel

1. En Netlify: **Site configuration → Environment variables → Add a variable → Add a single variable**.
2. Key: `ADMIN_PASSWORD` · Value: la contraseña que quieras (larga, que no uses en otro lado).
3. Guardá y después **Deploys → Trigger deploy → Deploy site** para que tome la contraseña.
4. Entrá a `tu-sitio.netlify.app/admin` y probá.

Para cambiarla, editás esa variable y volvés a hacer **Trigger deploy**.

### Avisos por mail de cada reserva (opcional)

Los manda Netlify, sin cuentas ni claves aparte.

1. En Netlify, entrá al sitio y abrí **Forms**. Tocá **Enable form detection**.
2. Publicá de nuevo: **Deploys → Trigger deploy → Deploy site**. En **Forms** tiene que aparecer el formulario `reservas`.
3. En **Forms → Submission notifications** agregá una notificación por mail (*Email notification*) para nuevos envíos, con tu mail y el formulario `reservas`.
4. Si el mail no es el de tu cuenta de Netlify, te llega un pedido de confirmación: abrilo y tocá **Confirm**.
5. En `/admin → Precios y ajustes` tocá **Enviar aviso de prueba**.

Netlify filtra spam: si falta un aviso, buscalo en **Forms → reservas → Spam** y marcalo como verificado. La lista completa y segura de reservas es siempre la del panel.

## 3. Conectar el dominio de Namecheap

### En Netlify
1. **Domain management → Add a domain** → escribí `porlasramasonido.com` → **Verify** → **Add domain**.
2. Netlify te va a ofrecer usar **Netlify DNS** y te muestra **4 servidores de nombres** (nameservers), algo como `dns1.p01.nsone.net`. Copialos.

### En Namecheap
1. Entrá a <https://ap.www.namecheap.com> → **Domain List** → al lado de `porlasramasonido.com` tocá **Manage**.
2. En **Nameservers**, cambiá *Namecheap BasicDNS* por **Custom DNS**.
3. Pegá los 4 nameservers de Netlify, uno por renglón, y tocá el tilde verde ✔ para guardar.

El cambio tarda entre unos minutos y 24 horas (a veces hasta 48). Cuando Netlify detecta el dominio, activa solo el **HTTPS** (certificado gratuito). Lo ves en **Domain management → HTTPS**. Si no se activa solo, tocá **Verify DNS configuration** y después **Provision certificate**.

`www.porlasramasonido.com` también funciona y redirige a `porlasramasonido.com`.

> **Alternativa sin cambiar los nameservers:** en Namecheap → **Advanced DNS**, borrá los registros que vienen por defecto (*URL Redirect* y *CNAME parkingpage*) y agregá:
> - Registro **A** · Host `@` · Value `75.2.60.5`
> - Registro **CNAME** · Host `www` · Value `tu-sitio.netlify.app`
>
> Revisá en Netlify (**Domain management**) que te pida esos mismos valores, por si cambiaron.

## 4. Primer uso del panel

1. Entrá a `porlasramasonido.com/admin` con la contraseña.
2. **Funciones:** cargá las fechas (fecha, hora, disco y precio por butaca). La web muestra las próximas 8.
3. **Dónde:** título, descripción, dirección, link de Google Maps y fotos del lugar.
4. **Fotos:** subí las fotos reales de la sala (las placas grises desaparecen solas).
5. **Precios y ajustes:** revisá el alias de pago, el WhatsApp y creá códigos de descuento.

Valores con los que arranca la base (todos se cambian desde el panel):
- Sesión personalizada (sala completa): **$90.000** · seña 50%
- Precio sugerido por butaca: **$12.000**
- Alias de pago: **porlasramas.bna**
- Tiempo entre sesiones: **30 min**
- 10 discos cargados

### Panel de la web
1. Entrá a `porlasramasonido.com/admin/web` con la misma contraseña, o tocá **Panel de la web** desde el panel de reservas.
2. Cambiá lo que quieras. Queda como borrador en ese navegador hasta que tocás **Publicar cambios**.
3. **Volver a la versión anterior** deshace la última publicación (aparece desde la segunda).
- **Producciones:** pegás el link de YouTube y la miniatura sale sola. El orden de la lista es el orden de la web; hasta 5 destacadas pasan en grande.
- **Fotos:** se achican solas a 2000 píxeles. **CV:** PDF de hasta 4,5 MB.

El contenido inicial está en `public/contenido.json`. Desde la primera publicación manda lo guardado en el panel, y ese archivo deja de usarse.

### Códigos e invitaciones
En **Precios y ajustes → Códigos de descuento** cada código tiene porcentaje, tope de personas (opcional) y si vale para todo o solo para funciones. Con **100%** es una invitación: la reserva se confirma sola y la persona ve y descarga su ticket al terminar. El botón **Preparar invitación** completa los datos: 100%, tope de 2 personas y solo funciones.

También podés cargar vos la invitación: **Reservas → Nueva invitación**.

### Cómo funciona una reserva
1. La persona reserva y ve el alias y el monto.
2. Tiene **30 minutos** (se cambia en Precios y ajustes) para mandar el comprobante por WhatsApp (el mensaje ya sale armado). Mientras tanto el lugar queda tomado.
3. En **/admin → Reservas** tocás **Confirmar pago**. Si no confirmás en ese tiempo, el lugar se libera solo y la reserva pasa a "Vencidas" (todavía la podés confirmar si el lugar sigue libre).
4. Desde la reserva confirmada: **Avisar confirmación**, **Recordar saldo** y **Saldo recibido** (sesiones personalizadas).
5. En **Lista del evento** elegís la función o sesión y ves nombres, teléfonos y butacas:
   - **Casilla:** la tildás cuando llega cada reserva. Queda guardada y se ve igual en todos los celulares con el panel abierto.
   - **No llegó · Escribir:** abre WhatsApp con el mensaje para esa persona.
   - **Avisar a todos:** para el día anterior. WhatsApp solo permite abrir un chat por vez, así que el panel te va pasando de una reserva a la siguiente y lleva la cuenta.
   - **Descargar PNG / Compartir lista:** la lista como imagen vertical para el celular.

### Ticket y mensaje de confirmación
- En cada reserva confirmada: **Descargar ticket** (PNG vertical para el celular) y **Enviar confirmación** (abre WhatsApp con el mensaje ya armado; adjuntás el ticket). Desde el celular aparece además **Compartir ticket**, que manda la imagen y el mensaje juntos.
- El texto del mensaje se edita en la pestaña **Mensajes** (confirmación, un día antes y no llegó), con palabras como `{nombre}`, `{codigo}`, `{fecha}` que se reemplazan solas.

### Acceso directo al panel en el celular
Abrí `porlasramasonido.com/admin` en Chrome → menú ⋮ → **Agregar a la pantalla principal** (o **Instalar app**). Se crea el acceso **Panel MI** que abre directo el panel. Si ya tenías uno viejo que abría la web, borralo y crealo de nuevo.

## Reglas fijas (en el código)

Están en `public/js/core.js`, en el bloque `R` del principio:

| Regla | Valor |
|---|---|
| Anticipación mínima de la sesión personalizada | 2 días |
| Horario de inicio de la sesión personalizada | 14:00 a 22:30, cada 30 min |
| Funciones visibles | 8 |
| Seña de la sesión personalizada | 50% |
| Saldo | hasta 24 h antes |
| Butacas | 9 |
| Tiempo para mandar el comprobante | 30 min al empezar; se cambia en el panel |

## Estructura

```
porlasramasonido/
├── netlify.toml               configuración de Netlify
├── package.json               dependencia: @netlify/blobs
├── netlify/functions/api.mjs  servidor: reservas, panel, fotos (/api/...)
├── netlify/functions/web.mjs  servidor: contenido y archivos de la web (/web-api/...)
└── public/                    lo que se ve en la web
    ├── index.html             la web
    ├── contenido.json         contenido inicial de la web
    ├── css/web.css            diseño de la web
    ├── js/web.js              arma las secciones
    ├── js/ramas.js            ramas animadas de la portada
    ├── archivos/              CV
    ├── admin/web/             panel de la web
    ├── img/                   logo e imágenes del inicio
    ├── js/core.js             reglas compartidas por la web, el panel y el servidor
    ├── inmersiva/             página de Música Inmersiva
    └── admin/                 panel de administración
```

## Copias de seguridad

Los datos quedan en Netlify aunque vuelvas a publicar el sitio. Para tener una copia de los asistentes, descargá las listas PNG desde el panel.
