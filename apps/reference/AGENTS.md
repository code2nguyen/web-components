# Reference apps

Guidance for `apps/reference/*`: complete applications with a server and a database, to find out what c2n is missing when it is used for real. The repo-wide rules are in the root `AGENTS.md`. Paths are relative to the repository root.

- **Not an example app.** `apps/examples/*` are static builds embedded in the docs site. A reference app needs a database, is not deployed, and is not part of `ui:build` or the root `build`. Its checks run in `.github/workflows/reference-app.yml`.
- **`admin-nextjs`** is order administration on Next.js, Postgres, Drizzle and Better Auth. Its `README.md` says how to run it and which file shows what; `docs/planning/APPLICATION-INTEGRATION.md` says why it exists.
- **A gap is a finding.** When a component or `@c2n/data` makes something hard, fix it there, or mark the workaround `c2n-workaround: <reason>` and add an entry to `COMPONENT-FEEDBACK.md`.
- **It must look great.** Follow `docs/agents/ui-design.md`: the `ui-designer` subagent reviews a new screen as a mock before the code, and the result on screenshots before the pull request.
- **The server decides.** Each route handler and page asks for the viewer (`lib/access.ts`, `lib/page-access.ts`) and every query is limited to their organization. A layout is not enough: Next.js does not run it again between its pages. A new route comes with a test for no session, a wrong role and another organization (`test/integration/access.test.ts`).
- **A query is untrusted.** `lib/table-query.ts` allow-lists fields and operators and binds every value. `test/integration/table-query.test.ts` compares its rows with those the table's own filter model keeps, so add a case there when `@c2n/core/filter-model.js` gets an operator.
- **Sessions are prolonged only by `/api/auth`.** Pages and routes read the session with `disableRefresh`, because they cannot renew its cookie.
- **Locally**, `db:generate` downloads drizzle-kit instead of declaring it: as a dependency it changes the versions of esbuild the rest of the workspace resolves.
