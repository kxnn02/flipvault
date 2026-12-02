import { Pool } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type FlipVaultDb = NeonDatabase<typeof schema>;

let cachedDb: FlipVaultDb | null = null;

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL?.trim());
}

export function getDb(): FlipVaultDb {
  if (cachedDb) return cachedDb;
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error("DATABASE_URL is not configured.");
  }
  const pool = new Pool({ connectionString: url });
  cachedDb = drizzle(pool, { schema });
  return cachedDb;
}
