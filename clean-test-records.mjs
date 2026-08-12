import { getDb } from "./server/db.ts";
import { tools, vehicles, maintenances, epis } from "./drizzle/schema.ts";
import { inArray, eq } from "drizzle-orm";

async function run() {
  const db = await getDb();
  if (!db) {
    console.error("DB not available");
    process.exit(1);
  }

  // O usuário informou que o estado original correto era:
  // - 3 ferramentas originais (IDs 1, 2, 420001 ou por nome/criterio do usuário)
  // Vamos inspecionar e manter apenas as ferramentas, veículos e EPIs legítimos.
  // Pela listagem:
  // Tools legítimas do usuário: [1] Furadeira, [2] Caixa de Ferramentas, [420001] Martelo. Os IDs 1470001, 1470002, 1500001, 1500002, 1530001, 1530002 são duplicatas criadas por testes anteriores.
  // Vehicles legítimos do usuário: [420001] VW SAVEIRO, [1410001] Fiat - MOBI. Os IDs 1500001, 1530001, 1560001 são duplicatas.
  // EPIs legítimos do usuário: [1] Capacete, [570001] Luva Tátil. Os IDs 1500001, 1530001, 1560001 são duplicatas.
  // Manutenções: 0 legítimas (já está 0).

  const toolIdsToRemove = [1470001, 1470002, 1500001, 1500002, 1530001, 1530002];
  const vehicleIdsToRemove = [1500001, 1530001, 1560001];
  const epiIdsToRemove = [1500001, 1530001, 1560001];

  for (const id of toolIdsToRemove) {
    await db.delete(tools).where(eq(tools.id, id));
  }
  for (const id of vehicleIdsToRemove) {
    await db.delete(vehicles).where(eq(vehicles.id, id));
  }
  for (const id of epiIdsToRemove) {
    await db.delete(epis).where(eq(epis.id, id));
  }

  console.log("Cleanup completed successfully! Removed artificial test records.");
  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
