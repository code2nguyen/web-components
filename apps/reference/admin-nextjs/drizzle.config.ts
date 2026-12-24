// Read by `pnpm run db:generate`, which downloads drizzle-kit to run it: the app itself never needs it.
export default { dialect: 'postgresql', schema: ['./db/schema.ts', './db/auth-schema.ts'], out: './db/migrations' }
