import { Pool } from "@neondatabase/serverless";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { drizzle } from "drizzle-orm/neon-serverless";
import * as schema from "./schema";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const g = globalThis as unknown as { __db?: Db };

/** Neon(운영) DB. 처음 쓸 때 연결한다. 테스트는 setDb로 PGlite를 꽂는다. */
export function getDb(): Db {
  if (!g.__db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL이 없습니다");
    if (url.startsWith("pglite:") && !process.env.VERCEL) {
      // 로컬 시험용(내 컴퓨터 안 DB). 운영에서는 쓰지 않는다.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { PGlite } = require("@electric-sql/pglite") as typeof import("@electric-sql/pglite");
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { drizzle: local } = require("drizzle-orm/pglite") as typeof import("drizzle-orm/pglite");
      g.__db = local({ client: new PGlite(url.slice(7)), schema, casing: "snake_case" }) as unknown as Db;
      return g.__db;
    }
    g.__db = drizzle({ client: new Pool({ connectionString: url }), schema, casing: "snake_case" }) as unknown as Db;
  }
  return g.__db;
}

export function setDb(db: Db) {
  g.__db = db;
}

export { schema };
