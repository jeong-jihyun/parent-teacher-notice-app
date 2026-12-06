import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import * as schema from "@/db/schema";
import type { Db } from "@/db";

export async function makeDb() {
  const client = new PGlite();
  const db = drizzle({ client, schema, casing: "snake_case" });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return db as unknown as Db;
}

export async function addUser(db: Db, id: string, isOperator = false) {
  await db.insert(schema.users).values({ id, name: id, email: `${id}@example.test`, isOperator });
  return id;
}
