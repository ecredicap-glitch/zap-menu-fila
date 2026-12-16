# FilaPronta

- This repository is the source of truth; local development and deployment do not require Lovable.
- Keep server credentials in environment secrets. Never expose service keys or AI keys through `VITE_` variables or browser bundles.
- Apply database changes as reviewed Drizzle SQL migrations; do not make untracked production schema changes.
- Keep the public order flow, WhatsApp webhook, and staff panel consistent with the same order records and status transitions.
- Run TypeScript/lint/build checks when requested or when changing production paths.
