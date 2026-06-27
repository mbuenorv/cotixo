# 🚀 Subir cotixo a internet (guía sencilla, sin tecnicismos)

Vas a necesitar **2 cuentas gratis** (y una tercera opcional):
- **GitHub** → para guardar el código.
- **Render** → para "encender" la página en internet (gratis, sin tarjeta).
- **Resend** (opcional) → para que te llegue un correo cada vez que entra un cliente.

> Tiempo: ~30 min la primera vez. Nadie tiene que escribir código. Yo te acompaño en cada clic — solo ve haciendo una etapa y dime "listo".

---

## Etapa 1 · Guardar el código en GitHub

1. Entra a **github.com** y crea una cuenta gratis (o inicia sesión).
2. Arriba a la derecha, botón **+** → **New repository**.
3. Nombre: `cotixo`. Déjalo en **Public**. Clic en **Create repository**.
4. En la página que aparece, clic en **"uploading an existing file"**.
5. **Descomprime** el archivo `cotixo.zip` en tu compu, abre la carpeta `cotixo` y **arrastra TODO lo de adentro** a esa ventana de GitHub.
6. Abajo, clic en **Commit changes**. ✅ Listo, tu código ya está guardado.

## Etapa 2 · Encender la página en Render

1. Entra a **render.com** y crea cuenta → elige **"Sign in with GitHub"** (más fácil).
2. Clic en **New +** → **Web Service**.
3. Conecta y elige tu repositorio **cotixo**.
4. Revisa que diga:
   - **Build Command:** `npm install`
   - **Start Command:** `node server/index.js`
   - **Instance Type:** **Free**
5. Clic en **Create Web Service** y espera ~2 minutos.
6. Te dará un link tipo **`https://cotixo.onrender.com`**. ¡Esa es tu página en vivo!
   - Tu panel está en ese mismo link + `/admin` (entra con `admin@cotixo.mx` / `cotixo123`).

## Etapa 3 · Activar el aviso de "nuevo cliente" por correo

1. Entra a **resend.com**, crea cuenta gratis y copia tu **API Key** (empieza con `re_...`).
2. En **Render**, abre tu servicio cotixo → pestaña **Environment** → **Add Environment Variable** y agrega:
   - `COTIXO_RESEND_KEY` = tu API key de Resend
   - `COTIXO_AGENT_EMAIL` = tu correo (donde quieres los avisos)
3. Guarda. Render se reinicia solo.
4. Prueba: entra a tu página, cotiza y elige una opción → **te llega un correo** con los datos del cliente. 📩

> 💡 Importante: con el aviso por correo **ningún cliente se te pierde**, aunque el panel se reinicie. Por eso vale la pena la Etapa 3.

## Etapa 4 · (Opcional) Tu propio dominio

Cuando quieras verte más profesional, compra `cotixo.mx` (en GoDaddy, Namecheap, etc.) y en Render → **Settings → Custom Domain** lo conectas. Te guío cuando llegues aquí.

---

### Cosas que conviene saber
- En el plan **gratis** de Render, si nadie entra por 15 min la página "se duerme" y el primer visitante espera ~1 min a que despierte. Para quitar eso, más adelante se cambia a un plan de pago bajito.
- Cambia la contraseña del admin (en `server/seed.js`) antes de usarlo en serio.

¿Atorado en algún paso? Dime en cuál y lo resolvemos. 💪
