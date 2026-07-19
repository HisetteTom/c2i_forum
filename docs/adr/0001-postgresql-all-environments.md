# Use PostgreSQL in every environment

The forum uses PostgreSQL in development, testing, and production rather than switching to SQLite locally. This preserves Drizzle schema, Better Auth adapter, enum, query, and migration parity with the existing repository and avoids maintaining two database implementations.
