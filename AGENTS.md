# AGENTS.md — Engineering, Brand & SEO Playbook for Dispenco

This document is the permanent instruction manual for AI coding agents working in the **Dispenco** (`dispenco.com`) repository. Read and follow these standards before creating, editing, or reviewing code.

---

## 1. Project Overview & Brand Identity

- **Product**: **Dispenco** (`https://dispenco.com`) — a modern, multi-tenant pharmacy inventory, POS billing, and business management SaaS built specifically for retail pharmacies and medical stores in Pakistan.
- **Core Capabilities**:
  - **Fast Barcode & Keyboard POS Billing**: High-speed counter checkout with keyboard shortcuts (`F2` search/POS, `F4` payment mode, `F8` cash tender, `F9` complete sale, `Esc` dismiss), USB/Bluetooth 1D & 2D barcode scanner support, and thermal (58mm/80mm) or A4 tax invoice PDF receipts.
  - **Offline POS Resilience**: Local-first queue backed by IndexedDB (`Dexie`) that records sales when internet connectivity drops and syncs automatically once back online.
  - **FEFO Batch & Expiry Tracking**: Automated First-Expired, First-Out batch prioritization at sale time, 30/60/90-day distributor return alerts, batch-level purchase cost/margin tracking, and audited expiry write-offs.
  - **Purchases & Supplier Balances**: Purchase order recording, supplier ledger balances, returns tracking, and AI-assisted invoice/prescription digitization.
  - **Digital Khata & Customer Credit Ledger**: Built-in customer credit/Khata accounting replacing manual paper registers, with itemized balance histories and payments.
  - **Multi-Store Chain Management**: Organization-wide overview, branch switching (`StoreSwitcher`), inter-store stock transfers, role-based access control (RBAC), and Counter Privacy Mode (`Alt+V` to mask sensitive sales/profit numbers).
  - **Catalog Import & Digital Billing**: Excel/CSV bulk catalog import (with downloadable templates and validation) and Safepay digital subscription payments (`PKR`).
- **Pricing & Offer** *(Source of truth: `packages/types/src/subscription.ts` & `apps/web/src/components/marketing/config.ts`)*:
  - **Free Trial**: **30-day free trial** (`PKR 0` for the first month, no credit card required).
  - **Starter Plan** (`STANDARD_MONTHLY`): **PKR 1,500 / month** after the trial, cancel anytime.
- **Target Audience & Brand Voice**:
  - **Audience**: Retail pharmacy owners, medical store managers, counter pharmacists, and multi-branch pharmacy chains across Pakistan.
  - **Voice & Tagline**: Clear, practical, trustworthy, and action-oriented. Never write vague hype or unverified claims. Core brand tagline: **"Run your pharmacy, not your paperwork."**
  - **Contact & Support**: `contact@dispenco.com`, WhatsApp `+923186942546` (defined centrally in `apps/web/src/components/marketing/config.ts`).

---

## 2. Tech Stack & Codebase Conventions

### Monorepo Architecture
- **Package Manager & Orchestrator**: `pnpm@11.22.0` workspaces (`apps/*`, `packages/*`) orchestrated via **Turborepo** (`turbo 2.10.11`).
- **Shared Packages** *(must be built via `pnpm --filter @dispenco/types build && pnpm --filter @dispenco/utils build` before typechecking/building apps cleanly)*:
  - `@dispenco/types`: Shared TypeScript contracts, `STARTER_PLAN`, permissions, anomaly/audit schemas (`zod ^4.4.3`).
  - `@dispenco/utils`: Shared pure utility helpers.
  - `@dispenco/ui`: Shared React UI primitives.
  - `@dispenco/config`: Shared ESLint, TypeScript (`tsconfig.react.json`, `tsconfig.nest.json`), and PostCSS configs.

### Frontend (`apps/web`, `@dispenco/web`)
- **Framework**: **Next.js `16.3.2`** using the **App Router** (`apps/web/src/app/`), **React `19.2.8`**, and **TypeScript `^5.7.3`** (strict configuration extending `@dispenco/config/tsconfig.react.json`, path alias `@/*` -> `./src/*`).
- **Routing Structure**:
  - `src/app/(marketing)/`: Public website & SEO pages wrapped in `MarketingLayout` (`Navbar`, skip-to-content link, `<main id="main-content">`, `Footer`). Includes home (`/`), `/features/*` (`/features/batch-expiry-tracking`, `/features/pharmacy-pos-billing`, `/features/customer-khata-ledger`), `/support` & `/support/[slug]`, `/contact`, `/privacy`, and `/terms`.
  - `src/app/(auth)/`: Authentication flows (`/login`, `/signup`, `/onboarding`).
  - `src/app/(dashboard)/`: Authenticated SaaS workspace (`/dashboard`, `/pos`, `/inventory`, `/purchases`, `/suppliers`, `/customers`, `/prescriptions`, `/reports`, `/returns`, `/transfers`, `/chain`, `/settings`).
  - `src/app/api/`: Route handlers (`/api/backend/[...path]`, `/api/safepay/return`).
- **Styling & UI System**:
  - **Tailwind CSS v4 (`^4.3.3`)** via `@tailwindcss/postcss` + `tw-animate-css`.
  - **shadcn/ui** (`shadcn ^4.19.0`) on top of **Radix UI** (`radix-ui ^1.6.7`), `class-variance-authority`, `clsx`, `tailwind-merge`, and `lucide-react` icons.
  - **Typography & Theme**: Local `Inter` variable font (`src/app/fonts/inter-latin.woff2` mapped to `--font-sans`) and `next-themes` (`light`, `dark`, `system`).
  - **Design Tokens**: All colors, surfaces, borders, radii, and semantic tones (`--background`, `--foreground`, `--primary` `#007492`, `--card`, `--muted`, `--border`, `--success`, `--warning`, `--destructive`) live in `apps/web/src/app/globals.css`. Public marketing pages layer directional spotlight and high-contrast tokens inside `.marketing-shell` in `apps/web/src/app/(marketing)/marketing.css`.

### Backend (`apps/api`, `@dispenco/api`)
- **Framework**: **NestJS 11** + **Express 5** + **Prisma 7** (`PostgreSQL` with `@prisma/adapter-pg`), **BullMQ / ioredis**, **Meilisearch**, and **Resend**.

### Reuse & Component Rules for Agents
1. **Reuse Existing Public Wrappers & Blocks**: When creating new marketing, feature, or informational pages inside `apps/web/src/app/(marketing)/`, wrap them in `<PublicPage>` (`@/components/marketing/public-page`) or compose with `<SectionHeading>`, `<Wordmark>`, `<CtaButtons>` (`@/components/marketing/shared`), and `<SpotlightCard>` (`@/components/marketing/spotlight-card`).
2. **Reuse Shared Commercial Constants**: Never hardcode plan prices, trial duration, WhatsApp links, or support emails — import from `marketingConfig` (`@/components/marketing/config`) and `STARTER_PLAN` (`@dispenco/types`).
3. **Reuse Design System Primitives & Tokens**: Use components from `@/components/ui/*` (`Button`, `Badge`, `Card`, `StatCard`, `Accordion`, `Table`, etc.) and CSS semantic classes (`bg-card`, `text-muted-foreground`, `border-border/80`, `text-primary`). **Do not introduce hardcoded hex colors or arbitrary spacing values** (e.g., avoid `mt-[13px]`, `#007492`) when design tokens exist.
4. **Keep App & Marketing Scopes Separated**: Keep marketing-specific CSS scoped inside `.marketing-shell` (`marketing.css`) so authenticated POS/dashboard screens remain unaffected.

---

## 3. SEO & GEO (Generative Engine Optimization) Standards

Every public page in `src/app/(marketing)/` must be optimized both for traditional search engines (Google) and AI answer engines (Google AI Overviews, ChatGPT, Perplexity, Claude):

1. **Complete Per-Route Metadata**:
   - Every new or updated public route **MUST** export a `metadata` object (or async `generateMetadata`) containing:
     - `title` (concise, keyword-rich, appended with `| Dispenco`)
     - `description` (compelling 140–160 character summary)
     - `alternates: { canonical: '<path>' }` (resolved against `metadataBase: new URL(marketingConfig.url)`)
     - `openGraph` (`title`, `description`, `url`, `siteName: 'Dispenco'`, `type: 'website'` or `'article'`, `locale: 'en_PK'`)
     - `twitter` (`card: 'summary_large_image'`, `title`, `description`)
   - Use `publicPageMetadata(title, description, path)` from `@/components/marketing/public-page` as the baseline helper, extending it with `openGraph.type: 'article'` / `keywords` when building blog/article pages.
   - Naturally target high-intent Pakistani pharmacy queries such as:
     - *"pharmacy software in Pakistan"*
     - *"medical store software Pakistan"*
     - *"medical store POS billing software"*
     - *"medicine expiry tracking software"* / *"FEFO batch tracking"*
     - *"pharmacy Khata ledger software"*
     - *"offline pharmacy POS"*

2. **Strict Semantic HTML Hierarchy**:
   - **Exactly one `<h1>` per page** (`PublicPage` renders `<h1>` automatically via `#public-page-title`; `Hero` renders `<h1>` on `/`). Never render a second `<h1>` inside children.
   - Follow a logical, non-skipping heading outline (`<h1>` -> `<h2>` -> `<h3>`).
   - Provide descriptive `alt` text on all content `<Image>` tags; add `aria-hidden="true"` to decorative icons and SVGs.
   - Use `<article>`, `<section>`, `<aside>`, `<table>`, and `<dl>` semantically.

3. **Structured Data (JSON-LD)**:
   - Public pages must include valid `<script type="application/ld+json">` payloads escaped cleanly with `.replace(/</g, '\\u003c')`:
     - Product/Feature pages: `SoftwareApplication` (referencing `@id: https://dispenco.com/#organization`, `PKR 1500` offer, feature list) + `BreadcrumbList` (and `FAQPage` if FAQs are included).
     - Blog/Guide articles: `Article` (or `TechArticle`) + `BreadcrumbList` (+ `FAQPage` when Q&A sections exist).
     - Support/FAQ pages: `FAQPage` / `HowTo` + `BreadcrumbList`.

4. **GEO-Ready Content Formatting (AI Citation Optimization)**:
   - For all informational, guide, or blog pages, place a **concise 40–60 word direct-answer summary block** near the top of the article (immediately answering the primary search question clearly and factually without fluff).
   - Include **clean semantic HTML comparison tables** (`<table>` with `<thead>`, `<tbody>`, `<th scope="col">`) comparing workflows (e.g., *Paper Register / Legacy Tool vs. Dispenco*, *FEFO vs. FIFO*, or pricing/feature breakdowns) so AI crawlers can extract structured facts reliably.
   - State concrete numbers accurately (e.g., 30-day free trial, PKR 1,500/month Starter plan, 30/60/90-day expiry alerts, 58mm/80mm thermal receipts). Never invent fake customer statistics or unverified testimonials.

5. **Internal Linking & Crawlability**:
   - Every blog post, guide, or feature page **must** include natural internal links to:
     - Pricing (`/#pricing`) and/or the free-trial signup flow (`marketingConfig.trialHref` -> `/signup`).
     - At least 2 related public pages (e.g., `/features/batch-expiry-tracking`, `/features/pharmacy-pos-billing`, `/features/customer-khata-ledger`, `/support`, `/contact`).
   - Ensure `apps/web/src/app/robots.ts` allows crawling of all public marketing/feature/blog routes (`allow: '/'`) while keeping `/api/`, auth routes, and dashboard app routes disallowed.

---

## 4. Performance & Verification Rules

1. **Core Web Vitals & Server-First Rendering**:
   - Keep public SEO, marketing, feature, and blog routes as **React Server Components (RSC)** by default. Only isolate tiny interactive leaves (e.g., search inputs, accordions, auth-aware CTA buttons) in `'use client'` child components.
   - Use `next/image` (`<Image>`) for all raster assets with explicit `width`/`height` (or `fill` with responsive `sizes`) so Next.js automatically serves AVIF/WebP (`images.formats: ['image/avif', 'image/webp']` in `next.config.ts`) and prevents Cumulative Layout Shift (CLS).
   - Never add heavy chart libraries, POS IndexedDB modules, or large client bundles to static public pages.

2. **Mandatory Pre-Completion Checklist**:
   Before concluding any task that adds, renames, or updates public routes:
   - [ ] **Sitemap Sync**: Verify `apps/web/src/app/sitemap.ts` (served at `/sitemap.xml`) includes every new or modified public route with appropriate `lastModified`, `changeFrequency`, and `priority`, and remove the corresponding `CORE_ROUTES` entry whenever a core route is renamed or deleted.
   - [ ] **ESLint Check**: Run `pnpm --filter @dispenco/web lint` (which validates Next.js Core Web Vitals, accessibility, and strict TypeScript rules across `(marketing)`, `components/marketing`, `sitemap.ts`, and `robots.ts`) and confirm 0 errors/warnings.
   - [ ] **TypeScript Check**: Run `pnpm --filter @dispenco/web typecheck` (or `pnpm typecheck` after building `@dispenco/types` and `@dispenco/utils`) and confirm 0 errors.
   - [ ] **Production Build Check**: Run `pnpm --filter @dispenco/web build` (or `pnpm build:web` from root) and verify all static/dynamic routes compile cleanly without Next.js build errors.
