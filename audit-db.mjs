import { getDb } from "./server/db.ts";
import { tools, vehicles, maintenances, epis } from "./drizzle/schema.ts";

async function run() {
  const db = await getDb();
  if (!db) {
    console.error("DB not available");
    process.exit(1);
  }
  const t = await db.select().from(tools);
  const v = await db.select().from(vehicles);
  const m = await db.select().from(maintenances);
  const e = await db.select().from(epis);

  console.log("=== TOOLS ===");
  t.forEach(x => console.log(`[${x.id}] name: ${x.name}, code: ${x.code}, techId: ${x.technicianId}, status: ${x.status}`));

  console.log("=== VEHICLES ===");
  v.forEach(x => console.log(`[${x.id}] model: ${x.model}, plate: ${x.plate}, techId: ${x.technicianId}, status: ${x.status}`));

  console.log("=== MAINTENANCES ===");
  m.forEach(x => console.log(`[${x.id}] desc: ${x.description}, status: ${x.status}`));

  console.log("=== EPIS ===");
  e.forEach(x => console.log(`[${x.id}] name: ${x.name}, code: ${x.code}, techId: ${x.technicianId}, status: ${x.status}`));

  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
