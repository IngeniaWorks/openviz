# Database Migrations

Database schema is managed with Drizzle ORM and PostgreSQL.

```bash
pnpm run db:push       # Quick local iteration only — pushes the schema, bypassing migrations
pnpm run db:generate   # Generate a migration after schema changes
pnpm run db:migrate    # Apply committed migrations
pnpm run db:studio     # Open Drizzle Studio
```

Committed SQL migrations live in `drizzle/` and are the source of truth: `pnpm run setup` applies them via `db:migrate`, so a broken migration fails at setup time. Review generated SQL before committing it. Never commit credentials or production database configuration.
