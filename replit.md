# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

## Artifacts

### `mahalaxmi-boutiques` (react-vite, served at `/`)

Single-page premium landing site for "Mahalaxmi Boutiques" — a women's tailoring and embroidery boutique.

- Sections: Hero, About, Services (Computer Embroidery featured + Custom Blouse Stitching, Designer Wear, Alterations), Why Choose Us, Testimonials, Contact.
- Sticky navbar with smooth-scroll anchor links + mobile menu, scroll-to-top button, Framer Motion scroll reveals.
- Fonts: Playfair Display (headings) + Poppins (body). Palette: ivory + dusty rose + blush + rich gold.
- Imagery: AI-generated boutique/embroidery photos in `attached_assets/{hero,about,embroidery}.png` (aliased as `@assets/...`).
- Contact form uses `@emailjs/browser`. Configure via secrets:
  - `VITE_EMAILJS_SERVICE_ID`
  - `VITE_EMAILJS_TEMPLATE_ID`
  - `VITE_EMAILJS_PUBLIC_KEY`
  - When any are missing, the form gracefully simulates a send so the demo always works.

#### Upload Your Design feature

A standalone section (`#upload-design`) where customers can submit a custom embroidery design.

- Client (`src/components/sections/upload-design.tsx`):
  - Drag-and-drop image upload (JPG / PNG / SVG, < 5 MB) with live preview.
  - Form: name, phone, optional email, design description, fabric type dropdown, placement dropdown, AI Enhancement toggle.
  - Client-side image optimisation using a `<canvas>`: longest edge resized to 1600 px, re-encoded as JPEG @ 0.85. When AI Enhancement is on, contrast/saturation are lifted and a light unsharp mask is applied.
  - Submit flow: optimise image → POST `/api/storage/uploads/request-url` → PUT file to returned GCS presigned URL → POST `/api/orders` with metadata → send EmailJS notification with the order ID and a clickable design link.
- Server: routes added in `artifacts/api-server/src/routes/`:
  - `storage.ts` — `POST /api/storage/uploads/request-url` and `GET /api/storage/objects/*` (Replit object storage; uses `lib/objectStorage.ts`).
  - `orders.ts` — `POST /api/orders`. Validates with Zod, generates a human-readable order ID via `nanoid` (e.g. `MB-7K2X9PQR`) and stores order JSON to `<PRIVATE_OBJECT_DIR>/orders/<orderId>.json` in GCS.
- Object storage was provisioned with `setupObjectStorage()`; `DEFAULT_OBJECT_STORAGE_BUCKET_ID`, `PUBLIC_OBJECT_SEARCH_PATHS`, `PRIVATE_OBJECT_DIR` are set automatically.
- Server deps added: `@google-cloud/storage`, `google-auth-library`, `zod`, `nanoid`.
- Email notifications reuse the same EmailJS template as the contact form, packing all order details and a `window.location.origin + designUrl` link into the `message` field. Sent to whatever address you configured as the template's "to email" (currently `tailorwebsite09@gmail.com`).

#### Supabase persistence

Both the contact form and design orders are also persisted to Supabase via the API server.

- Secrets used (server-side only): `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
- Server lib: `artifacts/api-server/src/lib/supabase.ts` exports a singleton `SupabaseClient` configured with the service role key. `isSupabaseConfigured` is `false` if either secret is missing — endpoints degrade gracefully (contacts return 202, orders still complete, just not mirrored to the DB).
- Routes:
  - `POST /api/contact` — validates with Zod and inserts into `public.contacts`.
  - `POST /api/orders` — also inserts into `public.orders` (in addition to the GCS JSON snapshot).
- Schema lives in `artifacts/api-server/supabase-schema.sql` — run once in the Supabase SQL Editor. Tables are `public.contacts` and `public.orders`, both with RLS enabled (service role bypasses RLS).
- Frontend contact form (`sections/contact.tsx`) now POSTs to `/api/contact` in parallel with the EmailJS notification.

#### Routing (multi-page)

The site is now multi-page using `wouter` (already a dependency):

- `pages/home.tsx` — `/` — Hero + About + Services + Why Us
- `pages/upload.tsx` — `/upload-design` — UploadDesign section (with `pt-20` to clear the fixed navbar)
- `pages/contact.tsx` — `/contact` — Contact section (with `pt-20`)
- `App.tsx` defines a `Layout` (Navbar + Footer + ScrollToTop) that wraps the `<Switch>` so chrome is shared across routes.
- `components/route-scroll-reset.tsx` lives inside `<WouterRouter>` and scrolls the window to top on every `useLocation()` change so each page lands at its top.
- `Navbar` and `Footer` use wouter `<Link>`. Navbar shows only **Home / Upload Design / Contact**, with `text-primary` highlighting the active route (matched via `useLocation()`). About / Services / Why Us are no longer top-level — they remain as sections inside Home.
- The Services section "Begin a Commission" CTA navigates to `/contact` via `<Link href="/contact">` instead of in-page scroll.
- The Hero "Explore Services" button still uses `scrollIntoView("#services")` since Services is on the same page.

#### Admin-controlled designs catalogue

A simple password-protected admin tool lets the boutique owner publish designs (image + price) that appear in a homepage grid; tapping a design opens WhatsApp pre-filled with an enquiry.

- Secrets used (server-side only): `ADMIN_PASSWORD` (the login password) and `SESSION_SECRET` (already present, used to derive admin session tokens).
- Server pieces:
  - `lib/adminAuth.ts` — constant-time password check + HMAC-SHA256 token (`HMAC(SESSION_SECRET, "mahalaxmi:admin")`). `requireAdmin` middleware validates `Authorization: Bearer <token>`. Rotate `SESSION_SECRET` to invalidate every issued token.
  - `lib/supabaseStorage.ts` — `ensureProductsBucket()` runs on startup and idempotently creates a public `products` Supabase Storage bucket (10 MB image limit). Also exposes `getProductsPublicUrl()`.
  - `routes/admin.ts` — `POST /api/admin/login` { password } → `{ token }`.
  - `routes/products.ts`:
    - `GET /api/products` — public list, ordered newest first.
    - `POST /api/admin/products` — admin only, multipart (`image` + `price`); uploads to Supabase Storage via `multer.memoryStorage()`, inserts a row, returns `{ product }`. On insert failure the uploaded image is removed to avoid orphans.
    - `DELETE /api/admin/products/:id` — admin only, removes the storage object first (best-effort), then deletes the row.
- `multer` (memory storage) is used for multipart parsing — installed in api-server.
- Frontend pieces:
  - `lib/api.ts` — shared `apiBase` helper (`${BASE_URL}api`).
  - `lib/admin-auth.ts` — `localStorage` token storage helpers (`mb-admin-token`).
  - `pages/admin.tsx` — `/admin` route. Renders `LoginForm` until the token is in localStorage, then `AdminDashboard` (image picker + price input + grid of existing designs with delete). 401 responses auto-clear the token and bounce back to login.
  - `components/sections/designs.tsx` — homepage grid (added between Services and Why Us). Cards show image + ₹price. Click handler builds `https://api.whatsapp.com/send?phone=917993364017&text=<encoded>` with the message `"Hello, I am interested in this design.\nPrice: ₹{price}"` and uses `window.location.href` so mobile devices hand off cleanly to the WhatsApp app.
- `App.tsx` short-circuits the layout for `/admin` so the admin tool renders without the public navbar/footer.
- Database schema: `public.products` (id bigserial, image_url text, price numeric, created_at timestamptz). Defined in `artifacts/api-server/supabase-schema.sql` — must be created once in the Supabase SQL Editor (RLS enabled; service-role bypasses).
