# Orders: the c2n reference app

A small order administration app on c2n components: Next.js, Postgres, Drizzle and Better Auth. It shows the parts a component library leaves to you: sign-in, permissions, queries over a large table, saving, and imports. It is an example to read and copy from, not a product, and it is not deployed.

## Run it

You need Node 24, pnpm and Docker. From the root of the repository:

```bash
pnpm install
pnpm exec turbo run build --filter=@c2n/reference-admin-nextjs^...
pnpm --dir apps/reference/admin-nextjs run start:local
```

Then open http://localhost:3000. The first start fills the database with 120,000 orders.

| Email                | Password          | Role                                      |
| -------------------- | ----------------- | ----------------------------------------- |
| `admin@example.com`  | `reference-app-1` | Admin of Northwind                        |
| `member@example.com` | `reference-app-1` | Member of Northwind: no import            |
| `other@example.com`  | `reference-app-1` | Admin of Southridge, another organization |

Emails (codes, invitations, password resets) are not sent. Read them at http://localhost:3000/dev/mail.

To use your own Postgres instead of Docker, copy `.env.example` to `.env`, set `DATABASE_URL` and `BETTER_AUTH_SECRET`, then run `db:migrate`, `db:seed` and `dev`.

## Where to look

| To see how to                                               | Read                                   |
| ----------------------------------------------------------- | -------------------------------------- |
| Connect `c2-table` to an API                                | `components/OrdersTable.tsx`           |
| Turn the table's query into SQL, safely                     | `lib/table-query.ts`                   |
| Keep each organization's data apart                         | `lib/access.ts`, `lib/orders.ts`       |
| Save a form with server errors and conflicting edits        | `components/OrderForm.tsx`             |
| Import a CSV or Excel file                                  | `components/ImportOrders.tsx`          |
| Sign in with a password, a code or a passkey                | `components/SignIn.tsx`, `lib/auth.ts` |
| Warn an idle user, then sign them out                       | `components/SessionGuard.tsx`          |
| Follow the links inside c2 elements with the Next.js router | `components/AppFrame.tsx`              |

## Before you put something like it online

- **Send emails.** `lib/mail.ts` throws until you write a provider there. Never set `MAIL_OUTBOX` on a server others can reach: whoever opens `/dev/mail` can sign in as anyone.
- **Do not seed.** The passwords above are public.
- **Check the client address.** Better Auth limits sign-in attempts by IP address, in the memory of one process. Behind a proxy, tell it [which header to trust](https://www.better-auth.com/docs/concepts/rate-limit), and use its database storage when you run several instances.
- **Set `BETTER_AUTH_URL`** to the public `https` address: cookies and the check of a request's origin depend on it.
- **Add the headers** your policy asks for, such as a Content Security Policy.

## Tests

They empty and refill the database `admin_test`, never the one in `.env`:

```bash
docker compose exec postgres createdb -U admin admin_test   # once
pnpm run test:integration                                   # the server code, on Postgres
pnpm run build && pnpm run test:browser                     # the screens, in Chromium
```

`TEST_DATABASE_URL` names another one. Its name must end with `_test`.

## Change the database

Edit `db/schema.ts`, then `pnpm run db:generate --name <change>` and `pnpm run db:migrate`.
