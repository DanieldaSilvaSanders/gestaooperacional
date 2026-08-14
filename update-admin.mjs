import { getDb } from "./server/db.js";
import { hash } from "bcrypt";
import { users, adminCredentials } from "./drizzle/schema.js";
import { eq, ne } from "drizzle-orm";

async function run() {
  const db = await getDb();
  if (!db) {
    console.error("DB not available");
    process.exit(1);
  }
  const passHash = await hash("Da12ni23", 10);
  const adminUsers = await db.select().from(users).where(eq(users.role, "admin"));
  if (adminUsers.length === 0) {
    console.error("No admin found");
    process.exit(1);
  }
  const admin = adminUsers[0];

  // Limpar eventual conflito de login 'daniel' em outros registros
  await db.delete(adminCredentials).where(eq(adminCredentials.email, "daniel"));

  await db.update(users).set({ login: "daniel", name: "Daniel" }).where(eq(users.id, admin.id));

  const creds = await db.select().from(adminCredentials).where(eq(adminCredentials.userId, admin.id));
  if (creds.length > 0) {
    await db.update(adminCredentials).set({ email: "daniel", passwordHash: passHash }).where(eq(adminCredentials.userId, admin.id));
  } else {
    await db.insert(adminCredentials).values({ userId: admin.id, email: "daniel", passwordHash: passHash });
  }
  console.log("Gestor credentials successfully updated to login: daniel for user ID:", admin.id);
  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
