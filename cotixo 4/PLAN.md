# cotixo — Plan técnico y hoja de ruta a producción

> Documento vivo. Versión 0.2 · junio 2026
> Objetivo: llevar cotixo de prototipo a un multicotizador de seguros real y operable en México.

---

## 1. Visión y modelo de negocio

cotixo es un **comparador de seguros** (auto, hogar, vida, gastos médicos) que permite al usuario cotizar varias aseguradoras en un solo lugar, comparar y contratar. El modelo de ingresos típico de este negocio en México es:

- **Comisión de agente / broker:** cotixo opera como agente de seguros (persona moral) o en alianza con uno, y cobra comisión sobre cada póliza colocada.
- **Markup / lead-gen:** las aseguradoras o un MGA pagan por lead calificado o por póliza emitida.
- **Bundles:** descuento por paquete (auto + hogar, etc.) que mejora conversión y ticket.

El flujo mínimo viable (MVP) es **lead-gen + cotización asistida**: el usuario cotiza en línea, elige, y un asesor cierra la venta. La emisión 100% automática en línea es una fase posterior, porque depende de convenios e integraciones con cada aseguradora.

---

## 2. Arquitectura

```
                    ┌──────────────────────────────────────────────┐
                    │                  NAVEGADOR                    │
                    │   Sitio público (Next.js)   Panel admin       │
                    └───────────────┬───────────────┬──────────────┘
                                    │ HTTPS/JSON     │
                    ┌───────────────▼───────────────▼──────────────┐
                    │                API / BFF                      │
                    │     (Node + Express/Nest  ·  Auth JWT)        │
                    └───┬──────────┬──────────┬──────────┬─────────┘
                        │          │          │          │
            ┌───────────▼─┐  ┌─────▼─────┐ ┌──▼───────┐ ┌▼──────────────┐
            │ PostgreSQL  │  │  Cola/Jobs│ │  CRM API │ │ Conectores     │
            │ (datos)     │  │ (BullMQ)  │ │(HubSpot/ │ │ aseguradoras   │
            │             │  │           │ │ Zoho/SF) │ │ (APIs / MGA /  │
            └─────────────┘  └───────────┘ └──────────┘ │  RPA / tarifas)│
                                    │                    └────────────────┘
                            ┌───────▼────────┐  ┌──────────────┐
                            │ Email (Resend/ │  │ Pagos (Stripe│
                            │  Mailchimp)    │  │ /Conekta/MP) │
                            └────────────────┘  └──────────────┘
```

**Hoy (prototipo v0.2):** todo lo anterior está simulado en un único servidor Node sin dependencias, con almacén JSON y motor de cotización determinista. La arquitectura está pensada para ir sustituyendo cada bloque por su versión real sin reescribir el resto.

---

## 3. Stack tecnológico recomendado

| Capa | Prototipo (hoy) | Producción (recomendado) |
|------|-----------------|--------------------------|
| Frontend | HTML/CSS/JS (1 archivo) | **Next.js (React)** + TypeScript + Tailwind |
| Backend | Node `http` nativo | **Node + NestJS** (o Express) + TypeScript |
| Base de datos | `data/db.json` | **PostgreSQL** (Supabase/Neon/RDS) + Prisma |
| Auth | crypto nativo (HMAC) | **JWT** + refresh tokens, o Auth0/Clerk |
| Cola de trabajos | — | **BullMQ + Redis** (emails, CRM, reintentos de API) |
| Pagos | — | **Stripe** o **Conekta / Mercado Pago** (MX) |
| CRM | colección `leads` | **HubSpot / Zoho / Salesforce** vía API |
| Email | — | **Resend / Mailchimp / SendGrid** |
| Infra | localhost | **Vercel** (front) + **Render/Railway/Fly** (API) |
| Observabilidad | console.log | Sentry + Logtail + UptimeRobot |

Migrar de JS plano a TypeScript/Next/Nest es directo porque el dominio (cotización, leads, providers) ya está modelado.

---

## 4. Modelo de datos (esquema SQL)

El almacén JSON actual mapea 1:1 a estas tablas. Esquema PostgreSQL sugerido:

```sql
-- Aseguradoras / proveedores
CREATE TABLE providers (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT NOT NULL,
  short        TEXT,
  color        TEXT,
  rating       NUMERIC(2,1),
  ramos        TEXT[] NOT NULL,         -- {auto,hogar,vida,gmm}
  active       BOOLEAN DEFAULT true,
  rate_config  JSONB,                   -- tarifas / credenciales de API
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- Usuarios (clientes y staff)
CREATE TABLE users (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name         TEXT,
  email        TEXT UNIQUE NOT NULL,
  password     TEXT NOT NULL,           -- hash (bcrypt/scrypt)
  role         TEXT DEFAULT 'customer', -- customer | admin | superadmin
  phone        TEXT,
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- Cotizaciones generadas (auditoría / analítica)
CREATE TABLE quotes (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  ramo         TEXT NOT NULL,
  inputs       JSONB NOT NULL,          -- respuestas del usuario
  provider_id  UUID REFERENCES providers(id),
  premium_annual  INTEGER,
  premium_monthly INTEGER,
  coverage     TEXT,
  raw_response JSONB,                    -- respuesta cruda de la API aseguradora
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- Leads (solicitud + póliza seleccionada)
CREATE TABLE leads (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  folio        TEXT UNIQUE,
  user_id      UUID REFERENCES users(id),
  ramo         TEXT NOT NULL,
  provider_id  UUID REFERENCES providers(id),
  quote_id     UUID REFERENCES quotes(id),
  plan         TEXT,
  premium_annual  INTEGER,
  premium_monthly INTEGER,
  applicant    JSONB,                    -- datos personales
  status       TEXT DEFAULT 'nuevo',     -- nuevo|contactado|cotizado|vendido|perdido
  bundle       BOOLEAN DEFAULT false,
  crm_id       TEXT,                     -- id del lead en el CRM externo
  purchased_at TIMESTAMPTZ,
  created_at   TIMESTAMPTZ DEFAULT now()
);

-- CMS
CREATE TABLE content (
  id     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug   TEXT UNIQUE, title TEXT, body TEXT,
  status TEXT DEFAULT 'borrador'
);
```

---

## 5. API (contrato)

El prototipo ya implementa estas rutas (ver `server/api.js`). En producción se versiona bajo `/api/v1`:

- **Público:** `GET /catalog`, `POST /quotes`, `POST /leads`, `POST /leads/:id/purchase`, `POST /auth/register`, `POST /auth/login`.
- **Cliente:** `GET /auth/me` (perfil + pólizas).
- **Admin:** `GET /admin/stats`, `GET/PATCH /admin/leads`, `GET /admin/customers`, `GET/PATCH /admin/providers`, `GET/POST /admin/content`.

---

## 6. Integración con aseguradoras (el corazón del producto) ⭐

Este es el punto más importante y el más difícil. En México **la mayoría de las aseguradoras no expone una API pública** de cotización. Estrategias realistas, de menor a mayor esfuerzo:

1. **Lead-gen + cotización manual asistida (MVP).** El usuario cotiza con tarifas aproximadas (como hoy) y un asesor confirma el precio final con la aseguradora. Cero integraciones; lanzas rápido. *Recomendado para empezar.*

2. **Convenios directos (agente/broker).** cotixo se da de alta como agente de cada aseguradora y obtiene acceso a sus **portales de cotización o web services** (muchas tienen "emisor" para agentes). Cada una es un conector distinto. Esfuerzo alto pero da precios reales y comisión.

3. **MGA / agregador / "multicotizador" como servicio.** Existen plataformas y MGAs en LATAM que ya integran a varias aseguradoras y exponen **una sola API**. Conectas una vez y obtienes varias compañías. Acelera muchísimo; implica compartir comisión.

4. **Tarifas propias (rate tables).** Para ramos simples (ej. vida término), cargas las tablas de tarifas de cada compañía y cotizas localmente. Preciso y sin API, pero hay que mantener las tablas.

5. **RPA / automatización de portales** (último recurso). Bots que cotizan en los portales de agente. Frágil y con riesgo contractual; úsalo solo como puente temporal.

**Diseño técnico:** cada aseguradora se modela como un **conector** con una interfaz común:

```ts
interface InsurerConnector {
  ramos: Ramo[];
  quote(ramo: Ramo, inputs: QuoteInputs): Promise<QuoteResult>;
  // opcional: emit(), status(), renew()
}
```

El `quoteEngine` actual ya tiene esa forma: hoy todos los conectores usan el cálculo demo; mañana cada uno llama a su API/tarifa real. El resto del sistema (comparación, leads, admin) no cambia.

> **Acción clave de negocio:** definir con qué 2–3 aseguradoras o qué MGA arrancar, y conseguir el alta de agente / la documentación de API. Esto destraba todo lo demás.

---

## 7. Pagos

- Para cobrar la póliza en línea (fase de emisión): **Stripe**, **Conekta** o **Mercado Pago** (estos dos con mejor cobertura local y métodos MX: OXXO, SPEI, MSI).
- En el MVP de lead-gen normalmente **no se cobra en el sitio**: la aseguradora emite y cobra. cotixo factura su comisión.

---

## 8. CRM y notificaciones

- Al crear/seleccionar un lead, el sistema debe: (a) guardar en BD, (b) **enviar correo** de confirmación al cliente, (c) **empujar el lead al CRM** del equipo comercial.
- CRM sugeridos: **HubSpot** (free tier potente), **Zoho CRM** (económico), **Salesforce** (si ya lo usan). El prototipo deja el `crm_id` listo en la tabla `leads`.
- Implementar con **cola de trabajos** (BullMQ) para reintentos: si el CRM falla, no se pierde el lead.

---

## 9. Cumplimiento legal y regulatorio (México) ⚖️

> ⚠️ Informativo, no es asesoría legal. Valida cada punto con un abogado y/o un despacho especializado en seguros.

- **Intermediación de seguros:** vender o intermediar seguros en México requiere autorización ante la **CNSF** (Comisión Nacional de Seguros y Fianzas) como **agente** (persona física o moral) o **alinearse con un agente/broker autorizado**. Un comparador que sólo genera leads y deriva a un agente autorizado tiene menos carga, pero conviene confirmarlo.
- **Protección al consumidor:** **CONDUSEF** regula publicidad, contratos de adhesión y la transparencia de las comparaciones.
- **Datos personales:** **LFPDPPP** — necesitas **aviso de privacidad**, consentimiento, y buenas prácticas de seguridad (los datos de cotización son sensibles).
- **Facturación/fiscal:** alta en SAT, CFDI por comisiones.

Recomendación: arrancar el MVP como **generador de leads en alianza con un agente/broker ya autorizado**, y en paralelo evaluar el alta propia ante CNSF.

---

## 10. Seguridad y privacidad

- HTTPS obligatorio; `COTIXO_SECRET` y credenciales fuera del código (variables de entorno / secrets manager).
- Hash de contraseñas (bcrypt/scrypt — ya implementado), rate-limiting en `/auth`, validación de entrada (zod), CORS restringido.
- Cifrado en reposo de datos personales; políticas de retención; registro de accesos del admin.
- Respaldos automáticos de la BD.

---

## 11. Hosting y DevOps

- **Front (Next.js):** Vercel. **API:** Render / Railway / Fly.io. **BD:** Supabase / Neon. **Redis:** Upstash.
- CI/CD con GitHub Actions (lint + test + deploy). Entornos `dev` / `staging` / `prod`.
- Dominio + correo profesional; monitoreo (Sentry, UptimeRobot).

---

## 12. Hoja de ruta por fases

| Fase | Alcance | Entregable | Tiempo aprox.* |
|------|---------|-----------|----------------|
| **0 — Prototipo** ✅ | Sitio + flujo + admin + leads (demo) | *Hecho (esta entrega)* | — |
| **1 — MVP lead-gen** | Migrar a Next/Nest + Postgres; auth de clientes; CRM + emails; aviso de privacidad; deploy | Producto en línea capturando leads reales | 4–6 semanas |
| **2 — Cotización real** | Conectar 2–3 aseguradoras (convenio o MGA); tarifas reales; panel de tarifas | Precios reales en tiempo real | 6–10 semanas |
| **3 — Emisión y pago** | Contratación en línea + pasarela de pago + póliza/CFDI | Compra 100% digital | 8–12 semanas |
| **4 — Cuenta y postventa** | Mis pólizas, renovaciones, siniestros, reportes avanzados | Portal de cliente completo | 6–10 semanas |

\* Estimaciones con 1–2 desarrolladores; varían según convenios con aseguradoras (el cuello de botella suele ser comercial/legal, no técnico).

---

## 13. Equipo y presupuesto orientativo

> Rangos muy aproximados para México; dependen de seniority y modalidad.

- **Equipo mínimo:** 1 full-stack (Next/Nest), 0.5 diseño UX/UI, 0.5 producto/comercial (convenios), apoyo legal puntual.
- **Costo de construcción (Fases 1–3):** suele ubicarse en **MXN $300k–$900k** según alcance y si se usa MGA.
- **Operación mensual (infra):** **USD $50–$300** al inicio (Vercel + Postgres + Redis + email + monitoreo) y escala con tráfico.

---

## 14. Estado actual (qué ya está construido)

- ✅ Sitio público estilo Lemonade (salmón + gris, ilustraciones sketch), responsivo.
- ✅ Flujo de cotización conversacional para 4 ramos, con bundle discount.
- ✅ Motor de cotización en servidor (demo determinista) con la **interfaz lista para conectores reales**.
- ✅ API REST: catálogo, cotizaciones, leads, auth de clientes, admin.
- ✅ Captura **real** de leads desde el sitio (persisten en BD y aparecen en el admin).
- ✅ Panel de administración: métricas, leads con cambio de estatus, clientes, aseguradoras (activar/desactivar), contenido.
- ✅ Auth con hash de contraseña + tokens firmados.

## 15. Próximos pasos inmediatos (sugeridos)

1. **Negocio:** elegir las primeras 2–3 aseguradoras o un MGA y conseguir el alta de agente / documentación de API.
2. **Legal:** confirmar el esquema de intermediación (agente propio vs. alianza) y publicar aviso de privacidad.
3. **Técnico:** migrar el prototipo a Next.js + NestJS + PostgreSQL (el dominio ya está modelado) y desplegar el MVP de lead-gen.
4. **Producto:** conectar CRM + emails y empezar a medir conversión por ramo y por aseguradora.

---

cotixo · Hecho con cariño en México 🇲🇽
