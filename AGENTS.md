# PlaylistIQ development guide

Work in yt_length with PowerShell and npm. Read PROJECT_STATUS.md and ROADMAP.md when changing phases. Deliver only the requested phase.

## Architecture and conventions

Use Next.js App Router, strict TypeScript and Tailwind. Keep layout, calculator components and shadcn-style UI primitives under src/components. Keep public types, hooks, constants, pure utilities and services in their existing directories. Put YouTube calls in server modules reachable from the API route. The client receives normalized metadata only.

Use playlist item IDs as row identities. Preserve original playlist order and duplicate video IDs. Store durations as seconds. Use null when duration is unknown. Keep demo data deterministic and independent of credentials. Validate untrusted input using Zod.

## Design

Preserve the existing red accent, spacing, color tokens, dark mode, mobile layout, labels, keyboard focus and reduced-motion support. Show features in navigation when usable. Distinguish YouTube metadata from PlaylistIQ estimates. Keep localStorage limited to user data, preferences and expiring playlist previews. Exclude API metadata and credentials from progress backups.

## Workflow

Use npm run dev locally. Run npm run lint, npm run typecheck, npm test and npm run build before handoff. Exercise changed flows, including missing credentials and demo fallback. Keep credentials out of source, logs and client bundles. Record actual checks, outstanding limitations and next-phase entry points in PROJECT_STATUS.md.
