# Spicy Ask WebApp

Web App mobile-first **installabile come PWA** per giocare a domande piccanti e divertenti **solo dentro gruppi privati**. Chiunque nel gruppo può lanciare domande custom, rispondere, reagire e commentare le risposte altrui (che restano bloccate finché non invii la tua).

**Stack:** React 19 · Vite · TypeScript · Tailwind CSS v4 · Supabase (Auth email + password e PostgreSQL) · vite-plugin-pwa.

---

## 1. Prerequisiti

- Node.js 20 o superiore e npm
- Un progetto Supabase (piano gratuito sufficiente)
- (Opzionale) account Vercel o Netlify per il deploy

---

## 2. Avvio in locale

```bash
cd spicy-ask-webapp
npm install
cp .env.example .env
```

Apri `.env` e inserisci i valori di **Project Settings → API** del tuo progetto Supabase:

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
```

> Usa solo la **anon key** (pubblica, protetta dalle policy RLS). Non inserire mai la `service_role` key nel frontend.

Poi avvia il server di sviluppo:

```bash
npm run dev
```

Apri l'indirizzo mostrato da Vite (di solito `http://localhost:5173`).

---

## 3. Configurazione Supabase

### 3.1 Migrazioni SQL e seed

Dal **SQL Editor** del progetto Supabase esegui gli script in quest'ordine:

1. `supabase/migrations/001_schema_and_rls.sql` — crea/migra profili, gruppi, membri, domande, risposte, commenti, indici, trigger e policy RLS. È idempotente.
2. `supabase/seed_questions.sql` — carica le 20 domande ufficiali di esempio (10 Spicy e 10 non Spicy). È idempotente e puoi modificare l'elenco per usare le tue domande.

### 3.2 Autenticazione Email + Password

In **Authentication → Sign In / Providers** verifica che **Email** sia abilitato.

- Per lo sviluppo locale puoi disattivare **Confirm email** (Email → Confirm email) così la registrazione effettua subito l'accesso.
- In produzione puoi tenere la conferma email attiva.

### 3.3 URL di redirect

In **Authentication → URL Configuration** imposta:

- **Site URL:** l'URL pubblico dell'app (es. `https://spicy-ask.vercel.app`)
- **Redirect URLs:** aggiungi `http://localhost:5173/**` per lo sviluppo e `https://<tuo-dominio>/**` per la produzione.

---

## 4. PWA installabile

La PWA è configurata in `vite.config.ts` tramite `vite-plugin-pwa`:

- manifest con `name`, `short_name`, `theme_color`, `background_color`, `display: "standalone"` e `orientation: "portrait"`;
- icone in `public/icons/` (`icon-192.png`, `icon-512.png`, varianti maskable e `apple-touch-icon.png`);
- service worker che precachea solo gli asset statici dell'app shell. Le richieste a Supabase sono cross-origin e **non** vengono intercettate né messe in cache;
- meta tag mobile/iOS in `index.html` (`viewport-fit=cover`, `apple-mobile-web-app-capable`, `apple-mobile-web-app-status-bar-style`, `theme-color`).

Per installarla serve **HTTPS** (o `localhost`):

- **Android (Chrome):** menu ⋮ → *Install app* / *Aggiungi alla schermata Home*.
- **iOS (Safari):** Condividi → *Aggiungi alla schermata Home*.

---

## 5. Build di produzione

```bash
npm run build
npm run preview
```

La build genera `dist/` con `index.html`, bundle JS/CSS, `manifest.webmanifest`, `sw.js` e gli asset in `public/`. Il comando `npm run build` esegue prima il type-check (`tsc -b`) e poi Vite.

Altri comandi utili:

```bash
npm run lint   # oxlint
```

---

## 6. Deploy

Il progetto è già pronto per Vercel e Netlify (inclusi rewrite SPA e header per `sw.js` e `manifest.webmanifest`).

### 6.1 Vercel

1. Pubblica il repository su GitHub.
2. Su [vercel.com](https://vercel.com) → **Add New → Project** e importa il repository.
3. Imposta:
   - **Root Directory:** `spicy-ask-webapp` (se nel repo è presente anche la cartella `docs/`)
   - **Framework Preset:** Vite
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. In **Settings → Environment Variables** aggiungi (per Production, Preview e Development):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. Deploy. Il file `vercel.json` gestisce già i rewrite SPA e gli header corretti.
6. Aggiorna su Supabase gli **URL di redirect** con il dominio Vercel generato.

### 6.2 Netlify

1. Su [netlify.com](https://netlify.com) → **Add new site → Import an existing project** e collega il repository.
2. Imposta:
   - **Base directory:** `spicy-ask-webapp`
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
3. In **Site configuration → Environment variables** aggiungi:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. Deploy. `netlify.toml` e `public/_redirects` gestiscono rewrite SPA e header.
5. Aggiorna su Supabase gli **URL di redirect** con il dominio Netlify generato.

> Le variabili `VITE_*` vengono incorporate nel bundle client al momento della build: dopo averle modificate, rilancia un nuovo deploy.

---

## 7. Sicurezza e file esclusi da Git

- `.gitignore` esclude `node_modules`, `dist`, `.env`, `.env.local` e tutte le varianti locali; `.env.example` è l'unico template versionato e non contiene valori reali.
- La sicurezza dei dati è garantita dalle policy **Row Level Security** in `001_schema_and_rls.sql`: ogni utente vede solo i gruppi di cui è membro.
- Non committare chiavi `service_role`, token o `.env` reali.

---

## 8. Struttura del progetto

```text
spicy-ask-webapp/
├─ public/
│  ├─ icons/                 # icone PWA (PNG + SVG sorgente)
│  ├─ favicon.svg
│  └─ _redirects             # rewrite SPA per Netlify
├─ src/
│  ├─ components/            # card domanda, drawer thread, modali, avatar
│  ├─ context/AuthContext.tsx
│  ├─ hooks/useAuth.ts
│  ├─ lib/                   # supabase, gruppi, domande, interazioni
│  ├─ pages/                 # Login, Home, GroupRoom, Profile
│  ├─ types/                 # tipi database e profilo
│  ├─ App.tsx
│  ├─ index.css              # Tailwind + safe-area mobile
│  └─ main.tsx
├─ supabase/
│  ├─ migrations/001_schema_and_rls.sql
│  ├─ profiles.sql
│  └─ seed_questions.sql
├─ index.html                # meta tag PWA/iOS
├─ vite.config.ts            # React + Tailwind + vite-plugin-pwa
├─ vercel.json
├─ netlify.toml
├─ .env.example
└─ .gitignore
```
