import path from "path";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is required for migrations");
}

const client = new Client({ connectionString });
await client.connect();

try {
  const db = drizzle(client);
  const migrationsFolder = path.resolve(import.meta.dirname, "../drizzle");
  console.log(`Applying migrations from ${migrationsFolder}...`);
  await migrate(db, { migrationsFolder });
  console.log("Migrations applied successfully!");
} finally {
  await client.end();
}
