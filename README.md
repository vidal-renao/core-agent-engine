# Core Agent Engine — Multi-Agent Code Quality Gate with Claude (Next.js, TypeScript)

![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js-16-000000?logo=nextdotjs&logoColor=white)
![Anthropic](https://img.shields.io/badge/Anthropic-Claude-D97757?logo=anthropic&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-telemetry-3ECF8E?logo=supabase&logoColor=white)
![Husky](https://img.shields.io/badge/Husky-git%20hooks-FF9800)
![GitHub Actions](https://img.shields.io/badge/GitHub_Actions-CI-2088FF?logo=githubactions&logoColor=white)

> A multi-agent pipeline that audits code at commit time and in CI: a Claude executor proposes code, a Claude auditor approves or rejects it, and every iteration is recorded.

**Resumen (ES):** Pipeline de agentes de IA (ejecutor y auditor con Claude) que revisa el código en cada commit y en CI, con un bucle de hasta 3 iteraciones y telemetría guardada en Supabase. Automatización con IA aplicada a la calidad de código.

## How it works

1. A trigger starts an audit: a Husky pre-commit hook (local), GitHub Actions (cloud) or a direct call to `POST /api/v1/audit`.
2. The API authenticates the request with an `x-api-key` and opens an audit session.
3. **Executor** (Claude Sonnet) generates code; **Auditor** (Claude Haiku) returns `APPROVED` or `REJECTED` with a review and a list of errors, validated with Zod.
4. If rejected, the feedback goes back to the executor. The loop runs at most 3 iterations.
5. Each iteration (code, verdict, review, errors) and the session outcome are stored in Supabase tables (`cae_projects`, `cae_audit_sessions`, `cae_audit_logs`).

Requirements are discovered by naming convention: `src/user.ts` maps to `reqs/user-reqs.md`.

## Integration options

| Option | Description |
|---|---|
| Local git hook | Husky audits modified `src/**/*.ts` files on every commit |
| Cloud | GitHub Actions workflow `cae-cloud-audit.yml` on push and pull request to `main` |
| Direct API | `POST /api/v1/audit` |

## Tech stack

| Layer | Technology |
|---|---|
| Language and framework | TypeScript, Next.js 16 (App Router API route) |
| AI | Anthropic Claude (Sonnet executor, Haiku auditor), Vercel AI SDK |
| Validation | Zod |
| Persistence | Supabase (PostgreSQL) |
| Automation | Husky, GitHub Actions |
| Hosting | Vercel |

## Getting started

```bash
npm install
npm test                 # pipeline smoke test
npm run test:integration # full integration test (needs Supabase and Claude credentials)
npm run audit            # manually audit src/demo.ts against reqs/demo-reqs.md
npm run dev              # start the Next.js server
```

Environment variables: `ANTHROPIC_API_KEY`, `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` are required. The database schema is in `scripts/setup-db.sql`. Never commit real values.

## Project status

Working prototype. No performance, cost or approval-rate figures are claimed here because none are backed by measurements in the repository.

## Author

Built by **Vidal Reñao Lopelo** · [Portfolio](https://vidal-pro-portfolio.vercel.app/en) · [LinkedIn](https://www.linkedin.com/in/vidalrenao/)

## License

© VIDAL ECOSYSTEM. All rights reserved.
