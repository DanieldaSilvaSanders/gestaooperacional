import fs from "node:fs";

const routerPath = "server/routers.ts";
let text = fs.readFileSync(routerPath, "utf8");
const edits = [
  [
    `      if (ctx.user.role !== "admin") {\n        conditions.push(eq(epis.technicianId, ctx.user.id));\n      }`,
    `      const scope = resourceScope(ctx.user, epis.managerId, epis.technicianId);\n      if (scope) conditions.push(scope);`,
  ],
  [
    `    })).mutation(async ({ input }) => {\n      const db = await getDb();\n      if (!db) return { success: false };\n      const techId = input.technicianId && input.technicianId > 0 ? input.technicianId : 0;`,
    `    })).mutation(async ({ input, ctx }) => {\n      const db = await getDb();\n      if (!db) return { success: false };\n      const techId = input.technicianId && input.technicianId > 0 ? input.technicianId : 0;\n      await ensureTeamTechnician(db, ctx.user, techId);`,
  ],
  [
    `      const res = await db.insert(epis).values({\n        technicianId: techId,`,
    `      const res = await db.insert(epis).values({\n        managerId: managerTenantId(ctx.user),\n        technicianId: techId,`,
  ],
  [
    `      if (techId > 0) {\n        await db.insert(itemLogs).values({\n          itemType: "epi",`,
    `      if (techId > 0) {\n        await db.insert(itemLogs).values({\n          managerId: managerTenantId(ctx.user),\n          itemType: "epi",`,
  ],
  [
    `      } else {\n        await db.insert(itemLogs).values({\n          itemType: "epi",`,
    `      } else {\n        await db.insert(itemLogs).values({\n          managerId: managerTenantId(ctx.user),\n          itemType: "epi",`,
  ],
  [
    `      const item = (await db.select().from(epis).where(eq(epis.id, input.id)).limit(1))[0];\n      if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado." });`,
    `      const scope = resourceScope(ctx.user, epis.managerId, epis.technicianId);\n      const item = (await db.select().from(epis).where(scope ? and(eq(epis.id, input.id), scope) : eq(epis.id, input.id)).limit(1))[0];\n      if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado nesta equipe." });`,
  ],
  [
    `      const { id, technicianId, ...data } = input;\n      if (technicianId && isUnavailableStockState(item.status))`,
    `      const { id, technicianId, ...data } = input;\n      await ensureTeamTechnician(db, ctx.user, technicianId ?? 0);\n      if (technicianId && isUnavailableStockState(item.status))`,
  ],
  [
    `        await db.insert(itemLogs).values({\n          itemType: "epi",\n          itemId: id,`,
    `        await db.insert(itemLogs).values({\n          managerId: managerTenantId(ctx.user),\n          itemType: "epi",\n          itemId: id,`,
  ],
  [
    `      await db.update(epis).set(updateData).where(eq(epis.id, id));`,
    `      await db.update(epis).set(updateData).where(scope ? and(eq(epis.id, id), scope) : eq(epis.id, id));`,
  ],
];
for (const [from, to] of edits) {
  if (!text.includes(from)) throw new Error(`Pattern not found: ${from.slice(0, 80)}`);
  text = text.replace(from, to);
}
fs.writeFileSync(routerPath, text);
