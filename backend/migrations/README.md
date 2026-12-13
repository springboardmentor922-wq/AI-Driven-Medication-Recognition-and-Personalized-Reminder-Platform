# PillSync Database Migrations

## Initial production setup

For a brand-new production PostgreSQL database with an empty `public`
schema, use:

`000_pillsync_initial_schema.sql`

This file creates the complete initial schema from the current SQLAlchemy
ORM metadata, including all 20 application tables, indexes, constraints,
and the `schema_migrations` baseline record.

### Important safety requirements

- Verify the database host and database name before applying the schema.
- Confirm that the target `public` schema is empty.
- Never execute this initial schema against an existing database containing
  application data.
- Never point production setup scripts at local development or test databases.
- Do not enable automatic table creation during application startup.

## Historical incremental migrations

The SQL files numbered `004` through `010` are historical incremental
migrations intended for an older database state.

They are retained for reference and historical migration purposes.

**Do not execute migrations `004` through `010` after applying
`000_pillsync_initial_schema.sql` to a fresh database.**

The initial schema already includes the tables and indexes represented by
those incremental migrations. Some historical migration scripts also
contain data backfills that are intended for legacy databases, not a fresh
installation.

## Existing databases

An existing production database must be inspected separately before any
migration is applied.

Do not assume that the initial schema or historical migrations can safely
be applied to an existing database.

## Migration tracking

The `schema_migrations` table records the initial baseline:

`000_pillsync_initial_schema`

Future schema changes should be introduced as new, reviewed migrations
with unique version identifiers. Do not edit an already-applied migration.
