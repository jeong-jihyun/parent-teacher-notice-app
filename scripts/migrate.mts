/** 배포 빌드 전에 DB 스키마를 최신으로 맞춘다. DB 주소가 없으면(로컬 빌드) 건너뛴다. */
import { Pool } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import { migrate } from "drizzle-orm/neon-serverless/migrator";

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) {
  console.log("[migrate] DATABASE_URL 없음 — 건너뜀");
  process.exit(0);
}
async function main(connectionString: string) {
  const pool = new Pool({ connectionString });
  await migrate(drizzle({ client: pool }), { migrationsFolder: "./drizzle" });
  await pool.end();
  console.log("[migrate] 완료");
}
main(url).catch((e) => {
  console.error(e);
  process.exit(1);
});
