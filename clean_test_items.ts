import { getDb } from './server/db';
import { tools, vehicles, epis } from './drizzle/schema';
import { or, like } from 'drizzle-orm';

async function run() {
  const db = await getDb();
  if (!db) {
    console.log('DB unavailable');
    return;
  }
  const tDel = await db.delete(tools).where(or(like(tools.name, 'Test'), like(tools.name, 'Ferramenta')));
  const vDel = await db.delete(vehicles).where(or(like(vehicles.model, 'Test'), like(vehicles.model, 'Veículo')));
  const eDel = await db.delete(epis).where(or(like(epis.name, 'Test'), like(epis.name, 'EPI')));
  console.log('Limpeza concluída com sucesso.');
}

run().catch(console.error);
