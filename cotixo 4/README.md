# cotixo — multicotizador de seguros

Prototipo **full-stack** del comparador de seguros cotixo (mercado mexicano), inspirado en el UX/UI de Lemonade. Incluye sitio público, captura real de leads, autenticación y panel de administración. **Cero dependencias**: corre solo con Node.js.

---

## 🚀 Cómo correrlo

Necesitas [Node.js](https://nodejs.org) 18 o superior.

```bash
cd cotixo
npm start
```

Luego abre en tu navegador:

| Qué | URL |
|-----|-----|
| Sitio público | http://localhost:3000 |
| Panel admin | http://localhost:3000/admin |
| API (salud) | http://localhost:3000/api/health |

**Acceso admin de demo:** `admin@cotixo.mx` / `cotixo123`

> No se necesita `npm install` (no hay dependencias externas). La base de datos es un archivo `data/db.json` que se crea y siembra solo en el primer arranque.

Comandos útiles:

```bash
npm start          # arranca el servidor
npm run seed       # siembra datos (si está vacío)
npm run reset      # reconstruye la base con datos demo
```

---

## 🧭 Cómo probar el flujo completo

1. Abre el **sitio** y cotiza un seguro (ej. Auto).
2. Elige una cotización y completa tus datos → se crea un **lead real**.
3. Opcional: pulsa **"Contratar ahora"** → el lead pasa a *vendido*.
4. Abre el **panel admin** → verás el lead en *Leads* y los números en *Dashboard*. Cambia su estatus.

---

## 📁 Estructura

```
cotixo/
├── package.json          # scripts (sin dependencias)
├── README.md
├── PLAN.md               # plan técnico y hoja de ruta a producción
├── data/db.json          # "base de datos" (se crea sola)
├── server/
│   ├── index.js          # servidor HTTP + router + archivos estáticos
│   ├── api.js            # todas las rutas de la API REST
│   ├── db.js             # almacén JSON (reemplazable por Postgres)
│   ├── quoteEngine.js    # motor de cotización (demo determinista)
│   ├── auth.js           # hash de contraseña + tokens (crypto nativo)
│   └── seed.js           # datos iniciales (aseguradoras, admin, demo)
├── public/               # sitio del cliente
│   ├── index.html        # el sitio cotixo (estilo Lemonade)
│   └── cotixo-api.js     # conecta el sitio con el backend (leads)
└── admin/
    └── index.html        # panel de administración (SPA)
```

---

## 🔌 API (resumen)

| Método | Ruta | Descripción | Auth |
|--------|------|-------------|------|
| GET | `/api/catalog` | Ramos y aseguradoras | — |
| POST | `/api/quotes` | Cotizar `{ramos, answers}` | — |
| POST | `/api/leads` | Crear lead | — |
| POST | `/api/leads/:id/purchase` | Marcar como contratado | — |
| POST | `/api/auth/register` · `/login` | Cuenta de cliente | — |
| GET | `/api/auth/me` | Perfil + mis pólizas | cliente |
| GET | `/api/admin/stats` | Métricas | admin |
| GET | `/api/admin/leads` · PATCH `/:id` | Leads + estatus | admin |
| GET | `/api/admin/customers` | Clientes | admin |
| GET | `/api/admin/providers` · PATCH `/:id` | Aseguradoras | admin |
| GET·POST | `/api/admin/content` | CMS | admin |

---

## ⚠️ Importante

- Las **primas son de demostración** (generadas por `quoteEngine.js`). Para precios reales en tiempo real se requiere integración/convenio con cada aseguradora — ver **PLAN.md**.
- El almacén JSON es para desarrollo. Para producción, migra a PostgreSQL (esquema en PLAN.md).
- Cambia `COTIXO_SECRET` (variable de entorno) y las credenciales del admin antes de desplegar.

---

Hecho con cariño en México 🇲🇽 · cotixo v0.2
