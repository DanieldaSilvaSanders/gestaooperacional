import { getDb } from "./server/db.ts";
import { photos } from "./drizzle/schema.ts";
import { eq } from "drizzle-orm";

async function run() {
  const db = await getDb();
  if (!db) {
    console.error("DB not available");
    process.exit(1);
  }

  const allPhotos = await db.select().from(photos);
  console.log(`Total photos found: ${allPhotos.length}`);
  for (const p of allPhotos) {
    console.log(`Photo [${p.id}] entity: ${p.entityType}:${p.entityId}, url: ${p.url}, fileKey: ${p.fileKey}`);
    // Se fileKey existir, garantir url correta
    if (p.fileKey && (!p.url || p.url.startsWith("data:") || !p.url.includes(p.fileKey))) {
      await db.update(photos).set({ url: `/manus-storage/${p.fileKey}` }).where(eq(photos.id, p.id));
      console.log(`-> Fixed photo [${p.id}] URL to /manus-storage/${p.fileKey}`);
    }
  }

  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
