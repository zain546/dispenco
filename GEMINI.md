# GEMINI.md — Project Instructions for Dispenco

@./AGENTS.md

> **Canonical Source of Truth**: Keep all brand, engineering, SEO/GEO, and verification rules in sync with [AGENTS.md](./AGENTS.md). Always read and follow `AGENTS.md` before making changes in this repository.

## Quick Sync Reference

- **Product & Voice**: **Dispenco** (`https://dispenco.com`) — multi-tenant pharmacy inventory, POS billing, and business management SaaS for pharmacies and medical stores in Pakistan. Tagline: *"Run your pharmacy, not your paperwork."*
- **Pricing**: 30-day free trial (`PKR 0` first month, no card required), then **PKR 1,500 / month** (`STARTER_PLAN` in `packages/types/src/subscription.ts` & `apps/web/src/components/marketing/config.ts`). Never hardcode pricing or contact details (`contact@dispenco.com`, `+923186942546`).
- **Stack**: `pnpm@11.22.0` + Turborepo monorepo (`Next.js 16.3.2` App Router + `React 19.2.8` + `Tailwind CSS v4` + `shadcn/ui` / `Radix UI` in `apps/web`; `NestJS 11` + `Prisma 7` in `apps/api`).
- **UI & Design Tokens**: Reuse `<PublicPage>`, `publicPageMetadata`, `<SectionHeading>`, `<Wordmark>`, `<CtaButtons>`, `<SpotlightCard>`, and `@/components/ui/*`. Use semantic CSS tokens from `apps/web/src/app/globals.css` (and `.marketing-shell` in `apps/web/src/app/(marketing)/marketing.css`); avoid hardcoded hex colors or arbitrary Tailwind values.
- **SEO & GEO**: Export complete `metadata` (`title`, `description`, `alternates.canonical`, `openGraph`, `twitter`), enforce a single `<h1>`, emit JSON-LD (`SoftwareApplication`, `FAQPage`, `Article`, `BreadcrumbList`), add 40–60 word direct-answer summaries + HTML comparison tables on informational/blog pages, and include internal links to `/#pricing`, `/signup`, and related feature pages.
- **Verification Before Completion**:
  - Confirm `apps/web/src/app/sitemap.ts` includes all public routes.
  - Run `pnpm --filter @dispenco/web lint`, `pnpm --filter @dispenco/web typecheck`, and `pnpm --filter @dispenco/web build`.
