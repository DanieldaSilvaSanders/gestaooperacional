import { z } from "zod";
import { and, asc, desc, eq, or, like, gte, lte, lt, sql, inArray } from "drizzle-orm";
import { TRPCError } from "@trpc/server";
import { nanoid } from "nanoid";
import { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { sdk } from "./_core/sdk";
import { ENV } from "./_core/env";
import { adminProcedure, protectedProcedure, publicProcedure, router } from "./_core/trpc";
import { getOverview, listTools, listVehicles, listRequests, getDb } from "./db";
import { verifyAdminPassword } from "./auth";
import { adminCredentials, tools, vehicles, maintenances, requests, epis, photos, users, itemLogs, appSettings } from "../drizzle/schema";
import { onCall } from "../drizzle/schema";
import { storagePut } from "./storage";
import { findConsecutiveScheduleConflict, normalizeScheduleDay, startOfUtcDay } from "./oncallRules";
import { isPrimaryManager, isTechnicianRole, managerScope, managerTenantId, resourceScope, teamScope, TECHNICIAN_ROLES } from "./tenant";

const STOCK_STATES = ["Disponível", "Manutenção", "Descarte"] as const;
type StockState = (typeof STOCK_STATES)[number];

type RequestEvidence = {
  id: number;
  status: string;
  resolutionDestination: string | null;
  description: string | null;
  photos: string[];
  responseNote: string | null;
  createdAt: Date | null;
  technicianName: string | null;
};

function extractRequestEvidence(reason: string | null | undefined) {
  const raw = reason || "";
  const photos = Array.from(raw.matchAll(/\[Foto:\s*([^\]]+)\]/g))
    .map(match => match[1].trim())
    .filter(Boolean);
  const description = raw.replace(/\[Foto:\s*[^\]]+\]/g, "").trim();
  return { description: description || null, photos };
}

function normalizeRequestPhotoKey(value: string) {
  return value
    .trim()
    .replace(/^\/+/, "")
    .replace(/^manus-storage\//, "")
    .replace(/^storage\//, "");
}

function resolveRequestPhotoUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  if (/^(https?:\/\/|data:)/i.test(trimmed)) return trimmed;

  const key = normalizeRequestPhotoKey(trimmed);
  return key ? `/manus-storage/${key}` : "";
}

async function createDisplayIdMap(db: any, table: any, scope?: any) {
  const query = db.select({ id: table.id }).from(table);
  const rows = scope
    ? await query.where(scope).orderBy(desc(table.createdAt), desc(table.id))
    : await query.orderBy(desc(table.createdAt), desc(table.id));
  return new Map<number, number>(rows.map((row: { id: number }, index: number) => [row.id, index]));
}

function findDatabaseIdByDisplayId(displayIdMap: Map<number, number>, value: string) {
  const normalized = value.trim().replace(/^#/, "");
  if (!/^\d+$/.test(normalized)) return null;
  const requestedDisplayId = Number(normalized);
  const match = Array.from(displayIdMap.entries()).find(([, currentDisplayId]) => currentDisplayId === requestedDisplayId);
  return match ? match[0] : null;
}

function buildPartialSearchCondition(search: string | undefined, columns: any[]) {
  const terms = (search ?? "").trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0 || columns.length === 0) return null;
  return and(...terms.map((term) => {
    const pattern = `%${term}%`;
    return or(...columns.map((column) => sql`LOWER(COALESCE(${column}, '')) LIKE ${pattern}`));
  }));
}

async function attachRequestPhotoUrls<T extends { reason: string | null }>(item: T) {
  const evidence = extractRequestEvidence(item.reason);
  const photoUrls = evidence.photos.map(resolveRequestPhotoUrl).filter(Boolean);
  return { ...item, photoUrls };
}

function isUnavailableStockState(value: string | null | undefined) {
  return value === "Manutenção" || value === "Descarte";
}

function parseDateOnlyUtcNoon(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T12:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatUtcDate(value: Date) {
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(value);
}

async function ensureTeamTechnician(db: any, user: any, technicianId: number) {
  if (!technicianId) return;
  const teamFilter = teamScope(user, users.managerId);
  const technician = (await db.select({ id: users.id, role: users.role, active: users.active }).from(users).where(
    teamFilter
      ? and(eq(users.id, technicianId), inArray(users.role, TECHNICIAN_ROLES), eq(users.active, true), teamFilter)
      : and(eq(users.id, technicianId), inArray(users.role, TECHNICIAN_ROLES), eq(users.active, true)),
  ).limit(1))[0];
  if (!technician) throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione um técnico ativo da sua equipe." });
}

async function copyManagerSettings(tx: any, fromManagerId: number, toManagerId: number) {
  if (fromManagerId === toManagerId) return;
  const source = (await tx.select().from(appSettings).where(eq(appSettings.managerId, fromManagerId)).limit(1))[0];
  if (!source) return;
  const target = (await tx.select({ id: appSettings.id }).from(appSettings).where(eq(appSettings.managerId, toManagerId)).limit(1))[0];
  if (!target) {
    await tx.insert(appSettings).values({ managerId: toManagerId, maxPhotosPerRequest: source.maxPhotosPerRequest });
  }
}

async function transferTeamToManager(tx: any, fromManagerId: number, toManagerId: number) {
  if (fromManagerId === toManagerId) return;
  await tx.update(users).set({ managerId: toManagerId }).where(eq(users.managerId, fromManagerId));
  await tx.update(tools).set({ managerId: toManagerId }).where(eq(tools.managerId, fromManagerId));
  await tx.update(epis).set({ managerId: toManagerId }).where(eq(epis.managerId, fromManagerId));
  await tx.update(vehicles).set({ managerId: toManagerId }).where(eq(vehicles.managerId, fromManagerId));
  await tx.update(maintenances).set({ managerId: toManagerId }).where(eq(maintenances.managerId, fromManagerId));
  await tx.update(requests).set({ managerId: toManagerId }).where(eq(requests.managerId, fromManagerId));
  await tx.update(onCall).set({ managerId: toManagerId }).where(eq(onCall.managerId, fromManagerId));
  await tx.update(photos).set({ managerId: toManagerId }).where(eq(photos.managerId, fromManagerId));
  await tx.update(itemLogs).set({ managerId: toManagerId }).where(eq(itemLogs.managerId, fromManagerId));
  await copyManagerSettings(tx, fromManagerId, toManagerId);
}

async function transferTechnicianToManager(tx: any, technicianId: number, fromManagerId: number, toManagerId: number) {
  if (fromManagerId === toManagerId) return;

  const assignedTools = await tx.select({ id: tools.id }).from(tools).where(and(eq(tools.managerId, fromManagerId), eq(tools.technicianId, technicianId)));
  const assignedEpis = await tx.select({ id: epis.id }).from(epis).where(and(eq(epis.managerId, fromManagerId), eq(epis.technicianId, technicianId)));
  const assignedVehicles = await tx.select({ id: vehicles.id }).from(vehicles).where(and(eq(vehicles.managerId, fromManagerId), eq(vehicles.technicianId, technicianId)));
  const assignedMaintenances = await tx.select({ id: maintenances.id }).from(maintenances).where(and(eq(maintenances.managerId, fromManagerId), eq(maintenances.technicianId, technicianId)));

  await tx.update(tools).set({ managerId: toManagerId }).where(and(eq(tools.managerId, fromManagerId), eq(tools.technicianId, technicianId)));
  await tx.update(epis).set({ managerId: toManagerId }).where(and(eq(epis.managerId, fromManagerId), eq(epis.technicianId, technicianId)));
  await tx.update(vehicles).set({ managerId: toManagerId }).where(and(eq(vehicles.managerId, fromManagerId), eq(vehicles.technicianId, technicianId)));
  await tx.update(maintenances).set({ managerId: toManagerId }).where(and(eq(maintenances.managerId, fromManagerId), eq(maintenances.technicianId, technicianId)));
  await tx.update(requests).set({ managerId: toManagerId }).where(and(eq(requests.managerId, fromManagerId), eq(requests.technicianId, technicianId)));
  await tx.update(onCall).set({ managerId: toManagerId }).where(and(eq(onCall.managerId, fromManagerId), eq(onCall.technicianId, technicianId)));

  const photoScopes = [
    ["tool", assignedTools.map((row: { id: number }) => row.id)],
    ["epi", assignedEpis.map((row: { id: number }) => row.id)],
    ["vehicle", assignedVehicles.map((row: { id: number }) => row.id)],
    ["maintenance", assignedMaintenances.map((row: { id: number }) => row.id)],
  ] as const;
  for (const [entityType, entityIds] of photoScopes) {
    if (entityIds.length) {
      await tx.update(photos).set({ managerId: toManagerId }).where(and(eq(photos.managerId, fromManagerId), eq(photos.entityType, entityType), inArray(photos.entityId, entityIds)));
      await tx.update(itemLogs).set({ managerId: toManagerId }).where(and(eq(itemLogs.managerId, fromManagerId), eq(itemLogs.itemType, entityType), inArray(itemLogs.itemId, entityIds)));
    }
  }
  await tx.update(itemLogs).set({ managerId: toManagerId }).where(and(eq(itemLogs.managerId, fromManagerId), eq(itemLogs.technicianId, technicianId)));
  await copyManagerSettings(tx, fromManagerId, toManagerId);
}

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    gestorLogin: publicProcedure.input(z.object({
      email: z.string().min(1),
      password: z.string().min(1),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false as const, message: "Serviço indisponível." };

      const loginClean = input.email.toLowerCase().trim();
      const credentials = await db.select().from(adminCredentials)
        .where(or(eq(adminCredentials.login, loginClean), eq(adminCredentials.email, loginClean)))
        .limit(1);
      const credential = credentials[0];
      if (!credential) {
        return { success: false as const, message: "Email ou senha incorretos." };
      }

      const isValidPassword = await verifyAdminPassword(input.password, credential.passwordHash);
      if (!isValidPassword) {
        return { success: false as const, message: "Email ou senha incorretos." };
      }
      if (!credential.userId) {
        return { success: false as const, message: "A credencial não está vinculada a um usuário." };
      }

      const account = await db.select({ id: users.id, openId: users.openId, name: users.name, email: users.email, role: users.role, active: users.active, managerId: users.managerId, isPrimary: users.isPrimary })
        .from(users)
        .where(eq(users.id, credential.userId))
        .limit(1);
      const user = account[0];
      if (!user || user.role !== "admin" || user.active === false) {
        return { success: false as const, message: "A conta não possui perfil de gestor ativo." };
      }

      const sessionToken = await sdk.signSession({
        openId: user.openId,
        appId: ENV.appId,
        name: user.name ?? credential.email ?? credential.login,
      }, { expiresInMs: ONE_YEAR_MS });
      ctx.res.cookie(COOKIE_NAME, sessionToken, {
        ...getSessionCookieOptions(ctx.req),
        maxAge: ONE_YEAR_MS,
      });

      const fullUser = (await db.select().from(users).where(eq(users.id, user.id)).limit(1))[0] ?? user;
      return { success: true as const, user: fullUser, sessionToken };
    }),
    tecnicoLogin: publicProcedure.input(z.object({
      login: z.string().min(1),
      password: z.string().min(1),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false as const, message: "Serviço indisponível." };

      const loginClean = input.login.toLowerCase().trim();
      const credentials = await db.select().from(adminCredentials)
        .where(or(eq(adminCredentials.login, loginClean), eq(adminCredentials.email, loginClean)))
        .limit(1);
      const credential = credentials[0];
      if (!credential) {
        return { success: false as const, message: "Login ou senha incorretos." };
      }

      const isValidPassword = await verifyAdminPassword(input.password, credential.passwordHash);
      if (!isValidPassword) {
        return { success: false as const, message: "Login ou senha incorretos." };
      }
      if (!credential.userId) {
        return { success: false as const, message: "A credencial não está vinculada a um usuário." };
      }

      const account = await db.select({ id: users.id, openId: users.openId, name: users.name, email: users.email, role: users.role, active: users.active, managerId: users.managerId })
        .from(users)
        .where(eq(users.id, credential.userId))
        .limit(1);
      const user = account[0];
      if (!user || user.active === false) {
        return { success: false as const, message: "Esta conta está desativada ou não foi encontrada." };
      }
      if (user.managerId && user.managerId !== user.id) {
        const manager = (await db.select({ active: users.active }).from(users).where(eq(users.id, user.managerId)).limit(1))[0];
        if (manager?.active === false) return { success: false as const, message: "O acesso desta equipe está temporariamente desativado." };
      }

      const sessionToken = await sdk.signSession({
        openId: user.openId,
        appId: ENV.appId,
        name: user.name ?? loginClean,
      }, { expiresInMs: ONE_YEAR_MS });
      ctx.res.cookie(COOKIE_NAME, sessionToken, {
        ...getSessionCookieOptions(ctx.req),
        maxAge: ONE_YEAR_MS,
      });

      const fullUser = (await db.select().from(users).where(eq(users.id, user.id)).limit(1))[0] ?? user;
      return { success: true as const, user: fullUser, sessionToken };
    }),
    logout: publicProcedure.mutation(({ ctx }) => {
      ctx.res.clearCookie(COOKIE_NAME, { ...getSessionCookieOptions(ctx.req), maxAge: -1 });
      return { success: true } as const;
    }),
  }),

  dashboard: router({
    overview: protectedProcedure.input(z.object({
      managerId: z.number().int().positive().optional(),
    }).optional()).query(({ input, ctx }) => {
      const targetManagerId = (isPrimaryManager(ctx.user) && input?.managerId) ? input.managerId : undefined;
      const effectiveUser = targetManagerId ? { ...ctx.user, id: targetManagerId, role: "admin" as const, isPrimary: false } : ctx.user;
      return getOverview(effectiveUser);
    }),
  }),

  users: router({
    list: protectedProcedure.input(z.object({
      managerId: z.number().int().positive().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      const targetManagerId = (isPrimaryManager(ctx.user) && input?.managerId) ? input.managerId : undefined;
      const teamFilter = targetManagerId ? eq(users.managerId, targetManagerId) : (isPrimaryManager(ctx.user) ? undefined : teamScope(ctx.user, users.managerId));
      if (ctx.user.role === "admin") {
        const query = db.select({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          role: users.role,
          managerId: users.managerId,
          isPrimary: users.isPrimary,
          active: users.active,
          publicNote: users.publicNote,
          privateNote: users.privateNote,
          createdAt: users.createdAt,
          lastSignedIn: users.lastSignedIn,
        }).from(users);
        const list = await (teamFilter ? query.where(teamFilter) : query).orderBy(users.name);
        const creds = await db.select({ userId: adminCredentials.userId, login: adminCredentials.login, email: adminCredentials.email }).from(adminCredentials);
        const credMap = new Map(creds.map(c => [c.userId, c.login || c.email]));
        return list.map(u => ({ ...u, privateNote: u.privateNote ?? null, hasCredential: credMap.has(u.id), credentialLogin: credMap.get(u.id) || u.email || "—" }));
      }
      return db.select({ id: users.id, name: users.name, email: users.email, role: users.role, managerId: users.managerId, publicNote: users.publicNote }).from(users)
        .where(teamFilter ? and(eq(users.active, true), teamFilter, inArray(users.role, TECHNICIAN_ROLES)) : and(eq(users.active, true), inArray(users.role, TECHNICIAN_ROLES)))
        .orderBy(users.name);
    }),
    changeOwnPassword: protectedProcedure.input(z.object({
      currentPassword: z.string().min(1, "Informe a senha atual."),
      newPassword: z.string().trim().min(4, "A nova senha deve ter pelo menos 4 caracteres.").max(128, "A nova senha é muito longa."),
      confirmPassword: z.string().min(1, "Confirme a nova senha."),
    })).mutation(async ({ input, ctx }) => {
      if (!isTechnicianRole(ctx.user.role)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "A troca de senha por conta própria está disponível somente para usuários operacionais." });
      }
      if (input.newPassword !== input.confirmPassword) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A confirmação da nova senha não confere." });
      }
      if (input.currentPassword === input.newPassword) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A nova senha deve ser diferente da senha atual." });
      }
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco de dados indisponível." });
      const credential = (await db.select().from(adminCredentials).where(eq(adminCredentials.userId, ctx.user.id)).limit(1))[0];
      if (!credential) throw new TRPCError({ code: "NOT_FOUND", message: "Credencial do usuário não encontrada." });
      const isCurrentPasswordValid = await verifyAdminPassword(input.currentPassword, credential.passwordHash);
      if (!isCurrentPasswordValid) {
        throw new TRPCError({ code: "UNAUTHORIZED", message: "A senha atual está incorreta." });
      }
      const { hash } = await import("bcrypt");
      const passwordHash = await hash(input.newPassword, 10);
      const now = new Date();
      await db.transaction(async (tx: any) => {
        const updated = await tx.update(adminCredentials).set({ passwordHash, plainPassword: input.newPassword, updatedAt: now }).where(eq(adminCredentials.userId, ctx.user.id));
        if (!updated[0]?.affectedRows) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Credencial do usuário não encontrada." });
        }
        await tx.update(users).set({ updatedAt: now }).where(eq(users.id, ctx.user.id));
        await tx.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "user", itemId: ctx.user.id, technicianId: ctx.user.id, action: "Senha alterada pelo próprio usuário", note: "Senha operacional atualizada pelo usuário." });
      });
      return { success: true as const };
    }),
    create: adminProcedure.input(z.object({
      name: z.string().trim().min(2, "Informe o nome completo."),
      login: z.string().trim().min(2, "Informe o login de acesso."),
      password: z.string().trim().min(4, "A senha deve ter pelo menos 4 caracteres."),
      email: z.string().trim().email("Informe um email válido.").optional().or(z.literal("")),
      phone: z.string().trim().max(40).optional(),
      role: z.enum(["admin", "user", "auxiliar_tecnico", "tecnico_infra"]).default("user"),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
    })).mutation(async ({ input, ctx }) => {
      if (input.role === "admin" && !isPrimaryManager(ctx.user)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Somente o gestor principal (admin) pode criar novos gestores." });
      }
      const db = await getDb();
      if (!db) return { success: false as const, message: "Banco de dados indisponível." };
      const loginClean = input.login.toLowerCase().trim();
      const existingLogin = await db.select({ id: adminCredentials.id }).from(adminCredentials).where(or(eq(adminCredentials.login, loginClean), eq(adminCredentials.email, loginClean))).limit(1);
      if (existingLogin[0]) {
        throw new TRPCError({ code: "CONFLICT", message: "Já existe uma credencial com este login." });
      }
      const result = await db.insert(users).values({
        openId: `gestor:${loginClean}:${nanoid(12)}`,
        name: input.name,
        email: input.email ? input.email.toLowerCase() : null,
        phone: input.phone || null,
        role: input.role,
        managerId: input.role === "admin" ? null : managerTenantId(ctx.user),
        isPrimary: false,
        active: true,
        publicNote: input.publicNote?.trim() || null,
        privateNote: input.privateNote?.trim() || null,
        loginMethod: "gestor",
        lastSignedIn: new Date(),
      });
      const newUserId = Number(result[0].insertId);
      if (input.role === "admin") {
        await db.update(users).set({ managerId: newUserId }).where(eq(users.id, newUserId));
      }
      const { hash } = await import("bcrypt");
      const passwordHash = await hash(input.password, 10);
      await db.insert(adminCredentials).values({
        userId: newUserId,
        login: loginClean,
        email: input.email ? input.email.toLowerCase() : null,
        passwordHash,
        plainPassword: input.password,
      });
      await db.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "user", itemId: newUserId, technicianId: isTechnicianRole(input.role) ? newUserId : null, action: input.role === "admin" ? "Gestor criado" : "Usuário operacional criado", note: input.name });
      return { success: true as const, id: newUserId };
    }),
    update: adminProcedure.input(z.object({
      id: z.number().int().positive(),
      name: z.string().trim().min(2, "Informe o nome completo.").optional(),
      login: z.string().trim().min(2, "Informe o login.").optional(),
      password: z.string().trim().min(4, "A senha deve ter pelo menos 4 caracteres.").optional().or(z.literal("")),
      email: z.string().trim().email("Informe um email válido.").optional().or(z.literal("")),
      phone: z.string().trim().max(40).optional(),
      role: z.enum(["admin", "user", "auxiliar_tecnico", "tecnico_infra"]).optional(),
      active: z.boolean().optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false as const, message: "Banco de dados indisponível." };
      const targetScope = teamScope(ctx.user, users.managerId);
      const current = (await db.select().from(users).where(targetScope ? and(eq(users.id, input.id), targetScope) : eq(users.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado nesta equipe." });
      if ((input.role === "admin" || current.role === "admin") && !isPrimaryManager(ctx.user)) {
        if (input.id !== ctx.user.id) {
          throw new TRPCError({ code: "FORBIDDEN", message: "Somente o gestor principal pode gerenciar gestores." });
        }
      }
      if (input.id === ctx.user.id && input.active === false) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "O gestor atual não pode desativar a própria conta." });
      }
      if (input.id === ctx.user.id && input.role && input.role !== "admin") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "O usuário gestor atual não pode remover o próprio acesso administrativo." });
      }
      if (current.role === "admin" && input.role && input.role !== "admin" && !isPrimaryManager(ctx.user)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Somente o gestor principal pode alterar o perfil de outro gestor." });
      }
      const email = input.email ? input.email.toLowerCase() : undefined;
      const loginClean = input.login ? input.login.toLowerCase().trim() : undefined;

      if (loginClean) {
        const dupLogin = await db.select({ id: adminCredentials.id, userId: adminCredentials.userId }).from(adminCredentials).where(or(eq(adminCredentials.login, loginClean), eq(adminCredentials.email, loginClean))).limit(1);
        if (dupLogin[0] && dupLogin[0].userId !== input.id) {
          throw new TRPCError({ code: "CONFLICT", message: "Já existe uma credencial com este login." });
        }
      }

      const { id, password, login: _login, role: requestedRole, publicNote, privateNote, ...patch } = input;
      const updateValues: any = { ...patch };
      if (publicNote !== undefined) updateValues.publicNote = publicNote.trim() || null;
      if (privateNote !== undefined) updateValues.privateNote = privateNote.trim() || null;
      if (email !== undefined) updateValues.email = email || null;
      if (requestedRole) updateValues.role = requestedRole;

      await db.transaction(async (tx: any) => {
        const currentTenantId = current.managerId ?? current.id;
        const actingTenantId = managerTenantId(ctx.user);
        const roleChanged = Boolean(requestedRole && requestedRole !== current.role);
        if (roleChanged && current.role === "admin" && requestedRole !== "admin") {
          await transferTeamToManager(tx, currentTenantId, actingTenantId);
          updateValues.managerId = actingTenantId;
        } else if (roleChanged && current.role !== "admin" && requestedRole === "admin") {
          await transferTechnicianToManager(tx, id, currentTenantId, id);
          updateValues.managerId = null;
          updateValues.isPrimary = false;
        }

        await tx.update(users).set(updateValues).where(eq(users.id, id));

        if (loginClean || (password && password.length >= 4)) {
          const existingCred = (await tx.select().from(adminCredentials).where(eq(adminCredentials.userId, id)).limit(1))[0];
          const newLogin = loginClean || existingCred?.login || current.email || `user${id}`;
          if (password && password.length >= 4) {
            const { hash } = await import("bcrypt");
            const passwordHash = await hash(password, 10);
            if (existingCred) {
              await tx.update(adminCredentials).set({ login: newLogin, passwordHash, plainPassword: password }).where(eq(adminCredentials.userId, id));
            } else {
              await tx.insert(adminCredentials).values({ userId: id, login: newLogin, passwordHash, plainPassword: password });
            }
          } else if (loginClean && existingCred) {
            await tx.update(adminCredentials).set({ login: newLogin }).where(eq(adminCredentials.userId, id));
          }
        }

        await tx.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "user", itemId: input.id, technicianId: isTechnicianRole(requestedRole ?? current.role) ? input.id : null, action: roleChanged ? "Perfil do usuário alterado" : "Usuário atualizado", note: current.name ?? null });
      });
      return { success: true as const };
    }),
    setActive: adminProcedure.input(z.object({
      id: z.number().int().positive(),
      active: z.boolean(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false as const, message: "Banco de dados indisponível." };
      if (input.id === ctx.user.id && !input.active) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "O gestor atual não pode desativar a própria conta." });
      }
      const targetScope = teamScope(ctx.user, users.managerId);
      const result = await db.update(users).set({ active: input.active }).where(targetScope ? and(eq(users.id, input.id), targetScope) : eq(users.id, input.id));
      if (!result[0].affectedRows) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
      await db.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "user", itemId: input.id, technicianId: null, action: input.active ? "Acesso reativado" : "Acesso desativado" });
      return { success: true as const };
    }),
    delete: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false as const, message: "Banco de dados indisponível." };
      if (input.id === ctx.user.id) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A conta atualmente conectada não pode ser excluída." });
      }

      const targetScope = teamScope(ctx.user, users.managerId);
      const userRecord = (await db.select().from(users).where(targetScope ? and(eq(users.id, input.id), targetScope) : eq(users.id, input.id)).limit(1))[0];
      if (!userRecord) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
      if (!isTechnicianRole(userRecord.role)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "A exclusão definitiva está disponível somente para usuários operacionais." });
      }

      const technicianName = userRecord.name || `Técnico #${input.id}`;
      const stockManagerId = userRecord.managerId ?? managerTenantId(ctx.user);
      const returnNote = `Disponível. Retornou do estoque do técnico ${technicianName} (conta excluída).`;
      const stockScope = (managerColumn: any, technicianColumn: any) => and(eq(managerColumn, stockManagerId), eq(technicianColumn, input.id));

      await db.transaction(async (tx: any) => {
        const assignedTools = await tx.select({ id: tools.id }).from(tools).where(stockScope(tools.managerId, tools.technicianId));
        for (const tool of assignedTools) {
          await tx.update(tools).set({ technicianId: null, status: "Disponível", condition: "Disponível", notes: returnNote, publicNote: returnNote }).where(and(eq(tools.id, tool.id), eq(tools.managerId, stockManagerId)));
          await tx.insert(itemLogs).values({ managerId: stockManagerId, itemType: "tool", itemId: tool.id, technicianId: input.id, action: "Retorno por exclusão de usuário", note: returnNote });
        }

        const assignedEpis = await tx.select({ id: epis.id }).from(epis).where(stockScope(epis.managerId, epis.technicianId));
        for (const epi of assignedEpis) {
          await tx.update(epis).set({ technicianId: null, status: "Disponível", note: returnNote, publicNote: returnNote }).where(and(eq(epis.id, epi.id), eq(epis.managerId, stockManagerId)));
          await tx.insert(itemLogs).values({ managerId: stockManagerId, itemType: "epi", itemId: epi.id, technicianId: input.id, action: "Retorno por exclusão de usuário", note: returnNote });
        }

        const assignedVehicles = await tx.select({ id: vehicles.id }).from(vehicles).where(stockScope(vehicles.managerId, vehicles.technicianId));
        for (const vehicle of assignedVehicles) {
          await tx.update(vehicles).set({ technicianId: null, notes: returnNote, publicNote: returnNote }).where(and(eq(vehicles.id, vehicle.id), eq(vehicles.managerId, stockManagerId)));
          await tx.insert(itemLogs).values({ managerId: stockManagerId, itemType: "vehicle", itemId: vehicle.id, technicianId: input.id, action: "Retorno por exclusão de usuário", note: returnNote });
        }

        await tx.insert(itemLogs).values({ managerId: stockManagerId, itemType: "user", itemId: input.id, technicianId: input.id, action: "Usuário excluído e itens devolvidos", note: returnNote });
        await tx.delete(adminCredentials).where(eq(adminCredentials.userId, input.id));
        const deletedUser = await tx.delete(users).where(and(eq(users.id, input.id), eq(users.managerId, stockManagerId)));
        if (!deletedUser[0]?.affectedRows) {
          throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado para exclusão." });
        }
      });

      return { success: true as const };
    }),
    activity: protectedProcedure.input(z.object({
      managerId: z.number().int().positive().optional(),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(40),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { items: [], total: 0, page: 1, pageSize: 40, hasNextPage: false };
      if (!isPrimaryManager(ctx.user)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "A atividade global está disponível somente para o gestor principal." });
      }
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 40;
      const offset = (page - 1) * pageSize;
      const conditions = input?.managerId ? [eq(itemLogs.managerId, input.managerId)] : [];
      const whereClause = conditions.length ? and(...conditions) : undefined;
      const rows = whereClause
        ? await db.select().from(itemLogs).where(whereClause).orderBy(desc(itemLogs.createdAt)).limit(pageSize).offset(offset)
        : await db.select().from(itemLogs).orderBy(desc(itemLogs.createdAt)).limit(pageSize).offset(offset);
      const countRows = whereClause
        ? await db.select({ count: sql<number>`count(*)` }).from(itemLogs).where(whereClause)
        : await db.select({ count: sql<number>`count(*)` }).from(itemLogs);
      const total = Number(countRows[0]?.count || 0);
      const people = await db.select({ id: users.id, name: users.name, role: users.role }).from(users);
      const names = new Map(people.map((person) => [person.id, person]));
      return {
        items: rows.map((row) => ({
          ...row,
          managerName: names.get(row.managerId ?? 0)?.name ?? "Gestor principal",
          technicianName: row.technicianId ? names.get(row.technicianId)?.name ?? "Técnico" : null,
        })),
        total,
        page,
        pageSize,
        hasNextPage: offset + rows.length < total,
      };
    }),
    revealPassword: adminProcedure.input(z.object({
      userId: z.number().int().positive(),
      managerPassword: z.string().min(1),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco de dados indisponível." });

      // Verificar senha do gestor atual (ctx.user.id)
      const managerCred = (await db.select().from(adminCredentials).where(eq(adminCredentials.userId, ctx.user.id)).limit(1))[0];
      if (!managerCred) throw new TRPCError({ code: "FORBIDDEN", message: "Credencial do gestor não encontrada." });

      const isValid = await verifyAdminPassword(input.managerPassword, managerCred.passwordHash);
      if (!isValid) throw new TRPCError({ code: "UNAUTHORIZED", message: "Senha de acesso do gestor incorreta." });

      // Se o usuário alvo for gestor e o solicitante não for o gestor principal, proibir
      const targetUserCheck = (await db.select({ role: users.role, isPrimary: users.isPrimary }).from(users).where(eq(users.id, input.userId)).limit(1))[0];
      if (targetUserCheck?.role === "admin" && !isPrimaryManager(ctx.user)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Apenas o gestor principal pode visualizar senhas de outros gestores. Solicite ao gestor principal." });
      }

      // O gestor principal pode consultar qualquer gestor cadastrado; os demais
      // gestores continuam limitados à própria equipe operacional.
      const targetScope = teamScope(ctx.user, users.managerId);
      const targetUser = (await db.select({ id: users.id }).from(users).where(
        isPrimaryManager(ctx.user)
          ? eq(users.id, input.userId)
          : and(eq(users.id, input.userId), targetScope),
      ).limit(1))[0];
      if (!targetUser) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não pertence à sua equipe." });
      const targetCred = (await db.select().from(adminCredentials).where(eq(adminCredentials.userId, input.userId)).limit(1))[0];
      if (!targetCred) throw new TRPCError({ code: "NOT_FOUND", message: "Credencial do usuário não encontrada." });

      return { success: true as const, password: targetCred.plainPassword || "Senha não disponível (foi definida em versão anterior)" };
    }),
  }),

  settings: router({
    get: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return { maxPhotosPerRequest: 3 };
      const mId = managerTenantId(ctx.user);
      const row = (await db.select().from(appSettings).where(eq(appSettings.managerId, mId)).limit(1))[0];
      return { maxPhotosPerRequest: row ? row.maxPhotosPerRequest : 3 };
    }),
    update: adminProcedure.input(z.object({ maxPhotosPerRequest: z.number().int().min(1).max(10) })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco de dados indisponível." });
      const mId = managerTenantId(ctx.user);
      const existing = (await db.select().from(appSettings).where(eq(appSettings.managerId, mId)).limit(1))[0];
      if (existing) {
        await db.update(appSettings).set({ maxPhotosPerRequest: input.maxPhotosPerRequest, updatedAt: new Date() }).where(eq(appSettings.id, existing.id));
      } else {
        await db.insert(appSettings).values({ managerId: mId, maxPhotosPerRequest: input.maxPhotosPerRequest });
      }
      return { success: true as const };
    }),
  }),

  logs: router({
    list: protectedProcedure.input(z.object({ itemType: z.string(), itemId: z.number() })).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      const scope = managerScope(ctx.user, itemLogs.managerId);
      const itemFilter = and(eq(itemLogs.itemType, input.itemType), eq(itemLogs.itemId, input.itemId));
      return db.select({
        id: itemLogs.id,
        itemType: itemLogs.itemType,
        itemId: itemLogs.itemId,
        technicianId: itemLogs.technicianId,
        action: itemLogs.action,
        note: itemLogs.note,
        createdAt: itemLogs.createdAt,
        technicianName: users.name,
      }).from(itemLogs)
        .leftJoin(users, eq(itemLogs.technicianId, users.id))
        .where(scope ? and(itemFilter, scope) : itemFilter)
        .orderBy(desc(itemLogs.createdAt));
    }),
  }),

  tools: router({
    list: protectedProcedure.input(z.object({
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(20),
      search: z.string().optional(),
      searchId: z.string().optional(),
      managerId: z.number().int().positive().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { items: [], total: 0, page: 1, pageSize: 20, hasNextPage: false };
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 20;
      const offset = (page - 1) * pageSize;
      
      const conditions: any[] = [];
      const targetManagerId = (isPrimaryManager(ctx.user) && input?.managerId) ? input.managerId : undefined;
      const scope = targetManagerId ? eq(tools.managerId, targetManagerId) : resourceScope(ctx.user, tools.managerId, tools.technicianId);
      if (scope) conditions.push(scope);
      const displayScope = targetManagerId ? eq(tools.managerId, targetManagerId) : eq(tools.managerId, managerTenantId(ctx.user));
      const displayIdMap = await createDisplayIdMap(db, tools, displayScope);
      const partialSearch = buildPartialSearchCondition(input?.search, [tools.name, tools.serialNumber]);
      if (partialSearch) conditions.push(partialSearch);
      if (input?.searchId && input.searchId.trim() !== "") {
        const databaseId = findDatabaseIdByDisplayId(displayIdMap, input.searchId);
        conditions.push(databaseId === null ? sql`1 = 0` : eq(tools.id, databaseId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const countRes = whereClause 
        ? await db.select({ count: sql<number>`count(*)` }).from(tools).where(whereClause)
        : await db.select({ count: sql<number>`count(*)` }).from(tools);
      const total = Number(countRes[0]?.count || 0);
      
      const baseQuery = db.select().from(tools);
      const rows = whereClause
        ? await baseQuery.where(whereClause).orderBy(desc(tools.createdAt)).limit(pageSize).offset(offset)
        : await baseQuery.orderBy(desc(tools.createdAt)).limit(pageSize).offset(offset);

      // Fetch last technician name from itemLogs for each tool
      const toolIds = rows.map(r => r.id);
      const lastTechMap = new Map<number, { id: number; name: string }>();
      if (toolIds.length > 0) {
        const logs = await db.select({
          itemId: itemLogs.itemId,
          techId: itemLogs.technicianId,
          techName: users.name,
        })
        .from(itemLogs)
        .leftJoin(users, eq(itemLogs.technicianId, users.id))
        .where(and(eq(itemLogs.itemType, "tool"), inArray(itemLogs.itemId, toolIds)))
        .orderBy(desc(itemLogs.createdAt));

        for (const l of logs) {
          if (l.itemId && l.techId && l.techName && !lastTechMap.has(l.itemId)) {
            lastTechMap.set(l.itemId, { id: l.techId, name: l.techName });
          }
        }
      }

      const requestEvidenceMap = new Map<number, RequestEvidence[]>();
      if (toolIds.length > 0) {
        const requestRows = await db.select({
          id: requests.id,
          itemId: requests.itemId,
          status: requests.status,
          resolutionDestination: requests.resolutionDestination,
          reason: requests.reason,
          responseNote: requests.responseNote,
          createdAt: requests.createdAt,
          technicianName: users.name,
        })
          .from(requests)
          .leftJoin(users, eq(requests.technicianId, users.id))
          .where(and(
            eq(requests.managerId, targetManagerId ?? managerTenantId(ctx.user)),
            eq(requests.itemType, "tool"),
            inArray(requests.itemId, toolIds),
          ))
          .orderBy(desc(requests.createdAt));

        for (const request of requestRows) {
          if (!request.itemId) continue;
          const evidence = extractRequestEvidence(request.reason);
          const list = requestEvidenceMap.get(request.itemId) ?? [];
          list.push({
            id: request.id,
            status: request.status,
            resolutionDestination: request.resolutionDestination,
            description: evidence.description,
            photos: evidence.photos,
            responseNote: request.responseNote,
            createdAt: request.createdAt,
            technicianName: request.technicianName,
          });
          requestEvidenceMap.set(request.itemId, list);
        }
      }

      const items = rows.map(r => {
        const stockState = r.technicianId && r.technicianId > 0 ? "Em uso" : (r.condition === "Manutenção" || r.condition === "Descarte" ? r.condition : "Disponível");
        const candidates = requestEvidenceMap.get(r.id) ?? [];
        const destination = stockState === "Manutenção" ? "manutencao" : stockState === "Descarte" ? "descarte" : null;
        const stockRequest = candidates.find(request => request.status === "approved" && request.resolutionDestination === destination) ?? candidates[0] ?? null;
        return {
          ...r,
          displayId: displayIdMap.get(r.id) ?? null,
          privateNote: ctx.user.role === "admin" ? (r.privateNote ?? null) : null,
          lastTechnicianName: lastTechMap.get(r.id)?.name || null,
          lastTechnicianId: lastTechMap.get(r.id)?.id || null,
          stockRequest,
        };
      });
      return {
        items,
        total,
        page,
        pageSize,
        hasNextPage: offset + items.length < total,
      };
    }),
    create: adminProcedure.input(z.object({
      technicianId: z.number(),
      name: z.string().min(2),
      serialNumber: z.string().optional(),
      condition: z.string().optional(),
      publicNote: z.string().optional(),
      privateNote: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const technicianId = input.technicianId > 0 ? input.technicianId : 0;
      await ensureTeamTechnician(db, ctx.user, technicianId);
      const initialCondition = technicianId > 0 ? "Em uso" : (input.condition === "Manutenção" || input.condition === "Descarte" ? input.condition : "Disponível");
      const res = await db.insert(tools).values({
        managerId: managerTenantId(ctx.user),
        technicianId,
        name: input.name,
        serialNumber: input.serialNumber ?? null,
        condition: initialCondition,
        accessToken: nanoid(24),
        publicNote: input.publicNote ?? null,
        privateNote: input.privateNote ?? null,
      });
      const newId = Number(res[0].insertId);
      if (input.technicianId) {
        await db.insert(itemLogs).values({
          managerId: managerTenantId(ctx.user),
          itemType: "tool",
          itemId: newId,
          technicianId: input.technicianId,
          action: "Atribuído",
        });
      }
      return { success: true };
    }),
    update: adminProcedure.input(z.object({
      id: z.number(),
      technicianId: z.number().optional(),
      name: z.string().min(2).optional(),
      serialNumber: z.string().optional(),
      condition: z.string().optional(),
      publicNote: z.string().optional(),
      privateNote: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const { id, technicianId, ...data } = input;
      await ensureTeamTechnician(db, ctx.user, technicianId ?? 0);
      const scope = resourceScope(ctx.user, tools.managerId);
      const current = (await db.select().from(tools).where(scope ? and(eq(tools.id, id), scope) : eq(tools.id, id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não encontrada." });
      if (technicianId && isUnavailableStockState(current.condition)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Itens em manutenção ou descarte precisam voltar para Disponível antes de serem vinculados." });
      }
      if (current && technicianId !== undefined && technicianId !== current.technicianId) {
        const action = technicianId ? "Atribuído" : "Retirado";
        await db.insert(itemLogs).values({
          managerId: managerTenantId(ctx.user),
          itemType: "tool",
          itemId: id,
          technicianId: technicianId || null,
          action,
        });
      }
      const updateData: Record<string, unknown> = { ...data };
      if (technicianId !== undefined) {
        updateData.technicianId = technicianId;
        if (technicianId > 0) updateData.condition = "Em uso";
        else if (!isUnavailableStockState(input.condition ?? current.condition)) updateData.condition = "Disponível";
      }
      await db.update(tools).set(updateData).where(scope ? and(eq(tools.id, id), scope) : eq(tools.id, id));
      return { success: true };
    }),
    setStockState: adminProcedure.input(z.object({
      id: z.number(),
      state: z.enum(STOCK_STATES),
      note: z.string().max(500).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, tools.managerId);
      const current = (await db.select().from(tools).where(scope ? and(eq(tools.id, input.id), scope) : eq(tools.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não encontrada." });
      const note = input.note?.trim();
      const transitionNote = `Estado alterado para ${input.state}${note ? `: ${note}` : ""}`;
      const publicNote = current.publicNote ? `${current.publicNote}\n---\n${transitionNote}` : transitionNote;
      await db.update(tools).set({ technicianId: 0, condition: input.state, publicNote }).where(scope ? and(eq(tools.id, input.id), scope) : eq(tools.id, input.id));
      await db.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "tool", itemId: input.id, technicianId: null, action: transitionNote, note: note ?? null });
      return { success: true };
    }),
    returnToTechnician: adminProcedure.input(z.object({
      id: z.number(),
      technicianId: z.number().int().positive(),
      note: z.string().max(500).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await ensureTeamTechnician(db, ctx.user, input.technicianId);
      const scope = resourceScope(ctx.user, tools.managerId);
      const current = (await db.select().from(tools).where(scope ? and(eq(tools.id, input.id), scope) : eq(tools.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não encontrada." });
      const technician = (await db.select({ id: users.id, role: users.role, active: users.active }).from(users).where(eq(users.id, input.technicianId)).limit(1))[0];
      if (!technician || !isTechnicianRole(technician.role) || technician.active === false) throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione um profissional operacional ativo válido." });
      const note = input.note?.trim();
      const transitionNote = `Retornado ao técnico #${input.technicianId}${note ? `: ${note}` : ""}`;
      const publicNote = current.publicNote ? `${current.publicNote}\n---\n${transitionNote}` : transitionNote;
      await db.update(tools).set({ technicianId: input.technicianId, condition: "Em uso", publicNote }).where(scope ? and(eq(tools.id, input.id), scope) : eq(tools.id, input.id));
      await db.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "tool", itemId: input.id, technicianId: input.technicianId, action: "Retornado ao técnico", note: note ?? null });
      return { success: true };
    }),
    requestSwap: protectedProcedure.input(z.object({
      toolId: z.number(),
      reason: z.string().min(2),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, tools.managerId, tools.technicianId);
      const item = (await db.select().from(tools).where(scope ? and(eq(tools.id, input.toolId), scope) : eq(tools.id, input.toolId)).limit(1))[0];
      if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não encontrada nesta equipe." });
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode solicitar troca desta ferramenta." });
      await db.insert(requests).values({ managerId: managerTenantId(ctx.user), type: "tool", itemType: "tool", itemId: input.toolId, technicianId: ctx.user.id, reason: input.reason });
      return { success: true };
    }),
    addObservation: protectedProcedure.input(z.object({
      id: z.number(),
      note: z.string().optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
      technicianNote: z.string().max(5000).optional(),
    }).refine((value) => Boolean(value.note?.trim() || value.publicNote?.trim() || value.privateNote?.trim() || value.technicianNote?.trim()), { message: "Informe uma observação." })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, tools.managerId, tools.technicianId);
      const item = (await db.select().from(tools).where(scope ? and(eq(tools.id, input.id), scope) : eq(tools.id, input.id)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      if (ctx.user.role !== "admin" && input.privateNote !== undefined) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Somente o gestor pode registrar observações privadas." });
      }

      const updateValues: Record<string, unknown> = {};
      if (ctx.user.role !== "admin") {
        const submittedTechnician = (input.technicianNote ?? input.note ?? input.publicNote ?? "").trim();
        const existingTechnician = item.technicianNote ?? "";
        const updatedTechnician = submittedTechnician
          ? (existingTechnician ? `${existingTechnician}\n---\n${ctx.user.name ?? "Técnico"}: ${submittedTechnician}` : `${ctx.user.name ?? "Técnico"}: ${submittedTechnician}`)
          : existingTechnician;
        updateValues.technicianNote = updatedTechnician || null;
      } else {
        const existing = item.publicNote ?? "";
        const submittedPublic = input.publicNote !== undefined ? input.publicNote.trim() : null;
        const updatedPublic = submittedPublic !== null
          ? submittedPublic
          : (input.note ? (existing ? `${existing}\n---\n${ctx.user.name ?? "Gestor"}: ${input.note.trim()}` : `${ctx.user.name ?? "Gestor"}: ${input.note.trim()}`) : existing);
        updateValues.publicNote = updatedPublic || null;
        if (input.privateNote !== undefined) updateValues.privateNote = input.privateNote.trim() || null;
      }

      await db.update(tools).set(updateValues).where(scope ? and(eq(tools.id, input.id), scope) : eq(tools.id, input.id));
      return { success: true };
    }),
    delete: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, tools.managerId);
      await db.delete(tools).where(scope ? and(eq(tools.id, input.id), scope) : eq(tools.id, input.id));
      return { success: true };
    }),
  }),

  vehicles: router({
    list: protectedProcedure.input(z.object({
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(20),
      search: z.string().optional(),
      searchId: z.string().optional(),
      managerId: z.number().int().positive().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { items: [], total: 0, page: 1, pageSize: 20, hasNextPage: false };
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 20;
      const offset = (page - 1) * pageSize;

      const conditions: any[] = [];
      const targetManagerId = (isPrimaryManager(ctx.user) && input?.managerId) ? input.managerId : undefined;
      const scope = targetManagerId ? eq(vehicles.managerId, targetManagerId) : resourceScope(ctx.user, vehicles.managerId, vehicles.technicianId);
      if (scope) conditions.push(scope);
      const displayScope = targetManagerId ? eq(vehicles.managerId, targetManagerId) : eq(vehicles.managerId, managerTenantId(ctx.user));
      const displayIdMap = await createDisplayIdMap(db, vehicles, displayScope);
      const partialSearch = buildPartialSearchCondition(input?.search, [vehicles.model, vehicles.plate]);
      if (partialSearch) conditions.push(partialSearch);
      if (input?.searchId && input.searchId.trim() !== "") {
        const databaseId = findDatabaseIdByDisplayId(displayIdMap, input.searchId);
        conditions.push(databaseId === null ? sql`1 = 0` : eq(vehicles.id, databaseId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const countRes = whereClause
        ? await db.select({ count: sql<number>`count(*)` }).from(vehicles).where(whereClause)
        : await db.select({ count: sql<number>`count(*)` }).from(vehicles);
      const total = Number(countRes[0]?.count || 0);

      const baseQuery = db.select().from(vehicles);
      const items = whereClause
        ? await baseQuery.where(whereClause).orderBy(desc(vehicles.createdAt)).limit(pageSize).offset(offset)
        : await baseQuery.orderBy(desc(vehicles.createdAt)).limit(pageSize).offset(offset);

      const itemsWithDisplayId = items.map((item) => ({
        ...item,
        displayId: displayIdMap.get(item.id) ?? null,
        privateNote: ctx.user.role === "admin" ? (item.privateNote ?? null) : null,
      }));
      return {
        items: itemsWithDisplayId,
        total,
        page,
        pageSize,
        hasNextPage: offset + items.length < total,
      };
    }),
    publicByToken: publicProcedure.input(z.object({
      token: z.string().trim().min(8, "Token de acesso inválido."),
    })).query(async ({ input }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco de dados indisponível." });

      const vehicle = (await db.select({
        id: vehicles.id,
        plate: vehicles.plate,
        model: vehicles.model,
        year: vehicles.year,
        notes: vehicles.notes,
        publicNote: vehicles.publicNote,
      }).from(vehicles).where(eq(vehicles.accessToken, input.token)).limit(1))[0];
      if (!vehicle) throw new TRPCError({ code: "NOT_FOUND", message: "Veículo não encontrado ou token expirado." });

      const vehiclePhotosRaw = await db.select({
        id: photos.id,
        url: photos.url,
        fileKey: photos.fileKey,
        caption: photos.caption,
        createdAt: photos.createdAt,
      }).from(photos).where(and(eq(photos.entityType, "vehicle"), eq(photos.entityId, vehicle.id))).orderBy(desc(photos.createdAt));
      const vehiclePhotos = vehiclePhotosRaw.map(p => ({
        ...p,
        url: p.fileKey ? `/manus-storage/${p.fileKey}` : (p.url || ""),
      }));
      const vehicleMaintenances = await db.select({
        id: maintenances.id,
        status: maintenances.status,
        requestNote: maintenances.requestNote,
        scheduledAt: maintenances.scheduledAt,
        location: maintenances.location,
        serviceDescription: maintenances.serviceDescription,
        createdAt: maintenances.createdAt,
      }).from(maintenances).where(eq(maintenances.vehicleId, vehicle.id)).orderBy(desc(maintenances.createdAt));

      return { vehicle, photos: vehiclePhotos, maintenances: vehicleMaintenances };
    }),
    create: adminProcedure.input(z.object({
      technicianId: z.number(),
      plate: z.string().min(2),
      model: z.string().min(2),
      year: z.number().optional(),
      notes: z.string().optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await ensureTeamTechnician(db, ctx.user, input.technicianId);
      const accessToken = nanoid(24);
      const { publicNote, privateNote, ...vehicleInput } = input;
      const res = await db.insert(vehicles).values({
        ...vehicleInput,
        managerId: managerTenantId(ctx.user),
        accessToken,
        publicNote: publicNote?.trim() || null,
        privateNote: privateNote?.trim() || null,
      });
      const newId = Number(res[0].insertId);
      if (input.technicianId) {
        await db.insert(itemLogs).values({
          managerId: managerTenantId(ctx.user),
          itemType: "vehicle",
          itemId: newId,
          technicianId: input.technicianId,
          action: "Atribuído",
        });
      }
      return { success: true, accessToken };
    }),
    update: adminProcedure.input(z.object({
      id: z.number(),
      plate: z.string().optional(),
      model: z.string().optional(),
      year: z.number().optional(),
      technicianId: z.number().optional(),
      notes: z.string().optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await ensureTeamTechnician(db, ctx.user, input.technicianId ?? 0);
      const { id, technicianId, publicNote, privateNote, ...data } = input;
      const scope = resourceScope(ctx.user, vehicles.managerId);
      const current = (await db.select().from(vehicles).where(scope ? and(eq(vehicles.id, id), scope) : eq(vehicles.id, id)).limit(1))[0];
      if (current && technicianId !== undefined && technicianId !== current.technicianId) {
        const action = technicianId ? "Atribuído" : "Retirado";
        await db.insert(itemLogs).values({
          managerId: managerTenantId(ctx.user),
          itemType: "vehicle",
          itemId: id,
          technicianId: technicianId || null,
          action,
        });
      }
      const updateData: any = { ...data };
      if (publicNote !== undefined) updateData.publicNote = publicNote.trim() || null;
      if (privateNote !== undefined) updateData.privateNote = privateNote.trim() || null;
      if (technicianId !== undefined) updateData.technicianId = technicianId;
      await db.update(vehicles).set(updateData).where(scope ? and(eq(vehicles.id, id), scope) : eq(vehicles.id, id));
      return { success: true };
    }),
    addNote: protectedProcedure.input(z.object({
      id: z.number(),
      note: z.string().min(1).optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
      technicianNote: z.string().max(5000).optional(),
    }).refine((value) => Boolean(value.note?.trim() || value.publicNote?.trim() || value.privateNote?.trim() || value.technicianNote?.trim()), { message: "Informe uma observação." })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, vehicles.managerId, vehicles.technicianId);
      const item = (await db.select().from(vehicles).where(scope ? and(eq(vehicles.id, input.id), scope) : eq(vehicles.id, input.id)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");

      if (ctx.user.role !== "admin") {
        const submittedTechnician = (input.technicianNote ?? input.note ?? "").trim();
        const existingTechnician = item.technicianNote ?? "";
        const updatedTechnician = submittedTechnician
          ? (existingTechnician ? `${existingTechnician}\n---\n${ctx.user.name ?? "Técnico"}: ${submittedTechnician}` : `${ctx.user.name ?? "Técnico"}: ${submittedTechnician}`)
          : existingTechnician;
        await db.update(vehicles).set({ technicianNote: updatedTechnician || null }).where(scope ? and(eq(vehicles.id, input.id), scope) : eq(vehicles.id, input.id));
      } else {
        const existing = item.publicNote || item.notes || "";
        const submittedPublic = input.publicNote ?? input.note ?? "";
        const updated = submittedPublic.trim()
          ? (existing ? `${existing}\n---\n${ctx.user.name ?? "Gestor"}: ${submittedPublic.trim()}` : `${ctx.user.name ?? "Gestor"}: ${submittedPublic.trim()}`)
          : existing;
        await db.update(vehicles).set({ publicNote: updated || null, notes: updated || null, ...(input.privateNote !== undefined ? { privateNote: input.privateNote.trim() || null } : {}) }).where(scope ? and(eq(vehicles.id, input.id), scope) : eq(vehicles.id, input.id));
      }
      return { success: true };
    }),
    delete: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, vehicles.managerId);
      await db.delete(vehicles).where(scope ? and(eq(vehicles.id, input.id), scope) : eq(vehicles.id, input.id));
      return { success: true };
    }),
    getPhotos: protectedProcedure.input(z.object({ vehicleId: z.number() })).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      const vehicleScope = resourceScope(ctx.user, vehicles.managerId, vehicles.technicianId);
      const v = (await db.select().from(vehicles).where(vehicleScope ? and(eq(vehicles.id, input.vehicleId), vehicleScope) : eq(vehicles.id, input.vehicleId)).limit(1))[0];
      if (!v) return [];
      const { and: andOp } = await import("drizzle-orm");
      const photoScope = resourceScope(ctx.user, photos.managerId);
      const list = await db.select().from(photos).where(photoScope ? andOp(eq(photos.entityType, "vehicle"), eq(photos.entityId, input.vehicleId), photoScope) : andOp(eq(photos.entityType, "vehicle"), eq(photos.entityId, input.vehicleId))).orderBy(desc(photos.createdAt));
      return list.map(p => ({
        ...p,
        url: p.fileKey ? `/manus-storage/${p.fileKey}` : (p.url || ""),
      }));
    }),
    clearNotes: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, vehicles.managerId, vehicles.technicianId);
      const item = (await db.select().from(vehicles).where(scope ? and(eq(vehicles.id, input.id), scope) : eq(vehicles.id, input.id)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      await db.update(vehicles).set({ publicNote: null, notes: null }).where(scope ? and(eq(vehicles.id, input.id), scope) : eq(vehicles.id, input.id));
      return { success: true };
    }),
    maintenances: protectedProcedure.input(z.object({ vehicleId: z.number() })).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      const vehicleScope = resourceScope(ctx.user, vehicles.managerId, vehicles.technicianId);
      const v = (await db.select().from(vehicles).where(vehicleScope ? and(eq(vehicles.id, input.vehicleId), vehicleScope) : eq(vehicles.id, input.vehicleId)).limit(1))[0];
      if (!v) return [];
      const maintenanceScope = resourceScope(ctx.user, maintenances.managerId, maintenances.technicianId);
      return db.select().from(maintenances).where(maintenanceScope ? and(eq(maintenances.vehicleId, input.vehicleId), maintenanceScope) : eq(maintenances.vehicleId, input.vehicleId)).orderBy(desc(maintenances.createdAt));
    }),
    createMaintenance: protectedProcedure.input(z.object({
      vehicleId: z.number(),
      requestNote: z.string().min(2),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const vehicleScope = resourceScope(ctx.user, vehicles.managerId, vehicles.technicianId);
      const v = (await db.select().from(vehicles).where(vehicleScope ? and(eq(vehicles.id, input.vehicleId), vehicleScope) : eq(vehicles.id, input.vehicleId)).limit(1))[0];
      if (!v) throw new Error("FORBIDDEN");
      const maintenanceResult = await db.insert(maintenances).values({ managerId: managerTenantId(ctx.user), vehicleId: input.vehicleId, technicianId: ctx.user.id, requestNote: input.requestNote });
      const maintenanceId = Number(maintenanceResult[0].insertId);
      await db.insert(requests).values({
        managerId: managerTenantId(ctx.user),
        type: "maintenance",
        technicianId: ctx.user.id,
        reason: input.requestNote,
        maintenanceId,
      });
      return { success: true, maintenanceId };
    }),
    scheduleMaintenance: adminProcedure.input(z.object({
      id: z.number(),
      scheduledAt: z.string(),
      location: z.string().optional(),
      serviceDescription: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, maintenances.managerId);
      await db.update(maintenances).set({ status: "scheduled", scheduledAt: new Date(input.scheduledAt), location: input.location, serviceDescription: input.serviceDescription }).where(scope ? and(eq(maintenances.id, input.id), scope) : eq(maintenances.id, input.id));
      await db.update(requests).set({ status: "approved" }).where(scope ? and(eq(requests.maintenanceId, input.id), eq(requests.managerId, managerTenantId(ctx.user))) : eq(requests.maintenanceId, input.id));
      return { success: true };
    }),
    completeMaintenance: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, maintenances.managerId);
      await db.update(maintenances).set({ status: "completed" }).where(scope ? and(eq(maintenances.id, input.id), scope) : eq(maintenances.id, input.id));
      await db.update(requests).set({ status: "approved" }).where(scope ? and(eq(requests.maintenanceId, input.id), eq(requests.managerId, managerTenantId(ctx.user))) : eq(requests.maintenanceId, input.id));
      return { success: true };
    }),
    rejectMaintenance: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, maintenances.managerId);
      await db.update(maintenances).set({ status: "rejected" }).where(scope ? and(eq(maintenances.id, input.id), scope) : eq(maintenances.id, input.id));
      await db.update(requests).set({ status: "rejected" }).where(scope ? and(eq(requests.maintenanceId, input.id), eq(requests.managerId, managerTenantId(ctx.user))) : eq(requests.maintenanceId, input.id));
      return { success: true };
    }),
    reviewMaintenance: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, maintenances.managerId);
      await db.update(maintenances).set({ status: "review" }).where(scope ? and(eq(maintenances.id, input.id), scope) : eq(maintenances.id, input.id));
      await db.update(requests).set({ status: "review" }).where(scope ? and(eq(requests.maintenanceId, input.id), eq(requests.managerId, managerTenantId(ctx.user))) : eq(requests.maintenanceId, input.id));
      return { success: true };
    }),
  }),

  onCall: router({
    list: protectedProcedure.input(z.object({
      managerId: z.number().int().positive().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      const targetManagerId = (isPrimaryManager(ctx.user) && input?.managerId) ? input.managerId : undefined;
      const scope = targetManagerId ? eq(onCall.managerId, targetManagerId) : managerScope(ctx.user, onCall.managerId);
      const rows = await db.select().from(onCall).where(scope).orderBy(desc(onCall.day));
      return rows.map((row) => ({ ...row, privateNote: ctx.user.role === "admin" ? (row.privateNote ?? null) : null }));
    }),
    create: adminProcedure.input(z.object({
      technicianId: z.number(),
      day: z.string(),
      shift: z.string().optional(),
      notes: z.string().optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await ensureTeamTechnician(db, ctx.user, input.technicianId);
      const scheduleDay = normalizeScheduleDay(input.day);
      if (!scheduleDay) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Informe uma data válida para o sobreaviso." });
      }
      const scheduleScope = resourceScope(ctx.user, onCall.managerId);
      const nearbySchedules = await db.select({ id: onCall.id, technicianId: onCall.technicianId, day: onCall.day }).from(onCall).where(scheduleScope);
      const conflict = findConsecutiveScheduleConflict(nearbySchedules, input.technicianId, scheduleDay);
      if (conflict) {
        throw new TRPCError({ code: "CONFLICT", message: "Este técnico não pode ficar em dias consecutivos de sobreaviso. Escolha outro dia ou outro técnico." });
      }
      await db.insert(onCall).values({
        managerId: managerTenantId(ctx.user),
        technicianId: input.technicianId,
        day: scheduleDay,
        shift: input.shift ?? "Sobreaviso",
        notes: input.publicNote?.trim() || input.notes?.trim() || null,
        publicNote: input.publicNote?.trim() || input.notes?.trim() || null,
        privateNote: input.privateNote?.trim() || null,
      });
      return { success: true };
    }),
    update: adminProcedure.input(z.object({
      id: z.number(),
      technicianId: z.number().optional(),
      day: z.string().optional(),
      shift: z.string().optional(),
      notes: z.string().optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scheduleScope = resourceScope(ctx.user, onCall.managerId);
      const current = (await db.select().from(onCall).where(scheduleScope ? and(eq(onCall.id, input.id), scheduleScope) : eq(onCall.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Escala de sobreaviso não encontrada." });

      const nextTechnicianId = input.technicianId ?? current.technicianId;
      const nextDay = input.day ? normalizeScheduleDay(input.day) : new Date(current.day);
      if (!nextDay) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Informe uma data válida para o sobreaviso." });
      }
      await ensureTeamTechnician(db, ctx.user, nextTechnicianId);
      const nearbySchedules = await db.select({ id: onCall.id, technicianId: onCall.technicianId, day: onCall.day }).from(onCall).where(scheduleScope);
      const conflict = findConsecutiveScheduleConflict(nearbySchedules, nextTechnicianId, nextDay, [input.id]);
      if (conflict) {
        throw new TRPCError({ code: "CONFLICT", message: "Este técnico não pode ficar em dias consecutivos de sobreaviso. Escolha outro dia ou outro técnico." });
      }

      const { id, day, notes, publicNote, privateNote, ...rest } = input;
      const updateData: Record<string, unknown> = { ...rest };
      if (notes !== undefined || publicNote !== undefined) {
        const nextPublicNote = (publicNote ?? notes ?? "").trim();
        updateData.publicNote = nextPublicNote || null;
        updateData.notes = nextPublicNote || null;
      }
      if (privateNote !== undefined) updateData.privateNote = privateNote.trim() || null;
      if (day) updateData.day = nextDay;
      await db.update(onCall).set(updateData).where(scheduleScope ? and(eq(onCall.id, id), scheduleScope) : eq(onCall.id, id));
      return { success: true };
    }),
    delete: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, onCall.managerId);
      await db.delete(onCall).where(scope ? and(eq(onCall.id, input.id), scope) : eq(onCall.id, input.id));
      return { success: true };
    }),
    addNote: protectedProcedure.input(z.object({
      id: z.number(),
      note: z.string().optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
      technicianNote: z.string().max(5000).optional(),
    }).refine((value) => Boolean(value.note?.trim() || value.publicNote?.trim() || value.privateNote?.trim() || value.technicianNote?.trim()), { message: "Informe uma observação." })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, onCall.managerId, onCall.technicianId);
      const item = (await db.select().from(onCall).where(scope ? and(eq(onCall.id, input.id), scope) : eq(onCall.id, input.id)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      if (ctx.user.role !== "admin" && input.privateNote !== undefined) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Somente o gestor pode registrar observações privadas." });
      }

      const updateValues: Record<string, unknown> = {};
      if (ctx.user.role !== "admin") {
        const submittedTechnician = (input.technicianNote ?? input.note ?? input.publicNote ?? "").trim();
        const existingTechnician = item.technicianNote ?? "";
        const updatedTechnician = submittedTechnician
          ? (existingTechnician ? `${existingTechnician}\n---\n${ctx.user.name ?? "Técnico"}: ${submittedTechnician}` : `${ctx.user.name ?? "Técnico"}: ${submittedTechnician}`)
          : existingTechnician;
        updateValues.technicianNote = updatedTechnician || null;
      } else {
        const submittedPublic = input.publicNote !== undefined ? input.publicNote.trim() : (input.note ?? "").trim();
        const existing = item.publicNote || item.notes || "";
        const updatedPublic = submittedPublic
          ? (existing ? `${existing}\n---\n${ctx.user.name ?? "Gestor"}: ${submittedPublic}` : `${ctx.user.name ?? "Gestor"}: ${submittedPublic}`)
          : existing;
        updateValues.notes = updatedPublic || null;
        updateValues.publicNote = updatedPublic || null;
        if (input.privateNote !== undefined) updateValues.privateNote = input.privateNote.trim() || null;
      }
      await db.update(onCall).set(updateValues).where(scope ? and(eq(onCall.id, input.id), scope) : eq(onCall.id, input.id));
      return { success: true };
    }),
    requestSwap: protectedProcedure.input(z.object({
      onCallId: z.number(),
      mode: z.enum(["cancel", "swap"]).default("swap"),
      reason: z.string().min(2),
      targetDate: z.string().optional(),
      swapWithTechnicianId: z.number().optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, onCall.managerId, onCall.technicianId);
      const item = (await db.select().from(onCall).where(scope ? and(eq(onCall.id, input.onCallId), scope) : eq(onCall.id, input.onCallId)).limit(1))[0];
      if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Escala de sobreaviso não encontrada." });
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode solicitar alteração desta escala." });

      let targetDate: Date | null = null;
      let swapWithTechnicianId: number | null = null;
      if (input.mode === "swap") {
        if (!input.targetDate || !input.swapWithTechnicianId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione a data e o técnico para inverter o sobreaviso." });
        }
        if (input.swapWithTechnicianId === ctx.user.id || input.swapWithTechnicianId === item.technicianId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Escolha outro técnico para realizar a inversão." });
        }
        targetDate = parseDateOnlyUtcNoon(input.targetDate);
        if (!targetDate) throw new TRPCError({ code: "BAD_REQUEST", message: "Informe uma data válida para a inversão." });
        await ensureTeamTechnician(db, ctx.user, input.swapWithTechnicianId);
        swapWithTechnicianId = input.swapWithTechnicianId;
      }

      await db.insert(requests).values({
        managerId: managerTenantId(ctx.user),
        type: "oncall",
        itemType: "oncall",
        itemId: input.onCallId,
        technicianId: ctx.user.id,
        reason: input.reason,
        targetDate,
        swapWithTechnicianId,
      });
      const label = input.mode === "cancel" ? "cancelamento" : "inversão";
      return { success: true, mode: input.mode };
    }),
    updateSwapRequest: protectedProcedure.input(z.object({
      requestId: z.number().int().positive(),
      mode: z.enum(["cancel", "swap"]),
      reason: z.string().trim().min(2),
      targetDate: z.string().optional(),
      swapWithTechnicianId: z.number().int().positive().optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };

      const requestScope = resourceScope(ctx.user, requests.managerId, requests.technicianId);
      const request = (await db.select().from(requests).where(requestScope ? and(eq(requests.id, input.requestId), requestScope) : eq(requests.id, input.requestId)).limit(1))[0];
      if (!request || request.type !== "oncall") {
        throw new TRPCError({ code: "NOT_FOUND", message: "Solicitação de sobreaviso não encontrada." });
      }
      if (ctx.user.role !== "admin" && request.technicianId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode editar esta solicitação." });
      }
      if (request.status !== "pending") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Somente solicitações pendentes podem ser editadas." });
      }

      const sourceSchedule = request.itemId
        ? (await db.select().from(onCall).where(requestScope ? and(eq(onCall.id, request.itemId), resourceScope(ctx.user, onCall.managerId)) : eq(onCall.id, request.itemId)).limit(1))[0]
        : undefined;
      if (!sourceSchedule) {
        throw new TRPCError({ code: "NOT_FOUND", message: "A escala vinculada a esta solicitação não foi encontrada." });
      }
      if (ctx.user.role !== "admin" && sourceSchedule.technicianId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode editar uma solicitação de outra escala." });
      }

      let targetDate: Date | null = null;
      let swapWithTechnicianId: number | null = null;
      if (input.mode === "swap") {
        if (!input.targetDate || !input.swapWithTechnicianId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione a data e o técnico para inverter o sobreaviso." });
        }
        if (input.swapWithTechnicianId === request.technicianId || input.swapWithTechnicianId === sourceSchedule.technicianId) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Escolha outro técnico para realizar a inversão." });
        }
        targetDate = parseDateOnlyUtcNoon(input.targetDate);
        if (!targetDate) {
          throw new TRPCError({ code: "BAD_REQUEST", message: "Informe uma data válida para a inversão." });
        }
        await ensureTeamTechnician(db, ctx.user, input.swapWithTechnicianId);
        swapWithTechnicianId = input.swapWithTechnicianId;
      }

      await db.update(requests).set({
        reason: input.reason.trim(),
        targetDate,
        swapWithTechnicianId,
        updatedAt: new Date(),
      }).where(requestScope ? and(eq(requests.id, input.requestId), requestScope) : eq(requests.id, input.requestId));

      return { success: true, mode: input.mode };
    }),
    swapRequests: protectedProcedure.input(z.object({
      managerId: z.number().int().positive().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      const targetManagerId = (isPrimaryManager(ctx.user) && input?.managerId) ? input.managerId : undefined;
      const scope = targetManagerId ? eq(requests.managerId, targetManagerId) : resourceScope(ctx.user, requests.managerId, requests.technicianId);
      const typeFilter = eq(requests.type, "oncall");
      return db.select().from(requests).where(scope ? and(typeFilter, scope) : typeFilter).orderBy(desc(requests.createdAt));
    }),
    cancelRequest: protectedProcedure.input(z.object({
      requestId: z.number().int().positive(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const requestScope = resourceScope(ctx.user, requests.managerId, requests.technicianId);
      const request = (await db.select().from(requests).where(requestScope ? and(eq(requests.id, input.requestId), requestScope) : eq(requests.id, input.requestId)).limit(1))[0];
      if (!request || request.type !== "oncall") {
        throw new TRPCError({ code: "NOT_FOUND", message: "Solicitação não encontrada." });
      }
      if (ctx.user.role !== "admin" && request.technicianId !== ctx.user.id) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Você não tem permissão para cancelar esta solicitação." });
      }
      if (request.status !== "pending") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Apenas solicitações pendentes podem ser canceladas." });
      }
      await db.update(requests).set({ status: "rejected", responseNote: "Cancelada pelo solicitante.", updatedAt: new Date() }).where(requestScope ? and(eq(requests.id, input.requestId), requestScope) : eq(requests.id, input.requestId));
      return { success: true };
    }),
  }),

  epis: router({
    list: protectedProcedure.input(z.object({
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(20),
      search: z.string().optional(),
      searchId: z.string().optional(),
      managerId: z.number().int().positive().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { items: [], total: 0, page: 1, pageSize: 20, hasNextPage: false };
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 20;
      const offset = (page - 1) * pageSize;

      const conditions: any[] = [];
      const targetManagerId = (isPrimaryManager(ctx.user) && input?.managerId) ? input.managerId : undefined;
      const scope = targetManagerId ? eq(epis.managerId, targetManagerId) : resourceScope(ctx.user, epis.managerId, epis.technicianId);
      if (scope) conditions.push(scope);
      const displayScope = targetManagerId ? eq(epis.managerId, targetManagerId) : eq(epis.managerId, managerTenantId(ctx.user));
      const displayIdMap = await createDisplayIdMap(db, epis, displayScope);
      const partialSearch = buildPartialSearchCondition(input?.search, [epis.name, epis.caNumber]);
      if (partialSearch) conditions.push(partialSearch);
      if (input?.searchId && input.searchId.trim() !== "") {
        const databaseId = findDatabaseIdByDisplayId(displayIdMap, input.searchId);
        conditions.push(databaseId === null ? sql`1 = 0` : eq(epis.id, databaseId));
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const countRes = whereClause
        ? await db.select({ count: sql<number>`count(*)` }).from(epis).where(whereClause)
        : await db.select({ count: sql<number>`count(*)` }).from(epis);
      const total = Number(countRes[0]?.count || 0);

      const baseQuery = db.select().from(epis);
      const itemsRaw = whereClause
        ? await baseQuery.where(whereClause).orderBy(desc(epis.createdAt)).limit(pageSize).offset(offset)
        : await baseQuery.orderBy(desc(epis.createdAt)).limit(pageSize).offset(offset);

      const epiIds = itemsRaw.map(r => r.id);
      const lastTechMapEpi = new Map<number, { id: number; name: string }>();
      if (epiIds.length > 0) {
        const logsEpi = await db.select({
          itemId: itemLogs.itemId,
          techId: itemLogs.technicianId,
          techName: users.name,
        })
        .from(itemLogs)
        .leftJoin(users, eq(itemLogs.technicianId, users.id))
        .where(and(eq(itemLogs.itemType, "epi"), inArray(itemLogs.itemId, epiIds)))
        .orderBy(desc(itemLogs.createdAt));

        for (const l of logsEpi) {
          if (l.itemId && l.techId && l.techName && !lastTechMapEpi.has(l.itemId)) {
            lastTechMapEpi.set(l.itemId, { id: l.techId, name: l.techName });
          }
        }
      }

      const requestEvidenceMapEpi = new Map<number, RequestEvidence[]>();
      if (epiIds.length > 0) {
        const requestRows = await db.select({
          id: requests.id,
          itemId: requests.itemId,
          status: requests.status,
          resolutionDestination: requests.resolutionDestination,
          reason: requests.reason,
          responseNote: requests.responseNote,
          createdAt: requests.createdAt,
          technicianName: users.name,
        })
          .from(requests)
          .leftJoin(users, eq(requests.technicianId, users.id))
          .where(and(
            eq(requests.managerId, targetManagerId ?? managerTenantId(ctx.user)),
            eq(requests.itemType, "epi"),
            inArray(requests.itemId, epiIds),
          ))
          .orderBy(desc(requests.createdAt));

        for (const request of requestRows) {
          if (!request.itemId) continue;
          const evidence = extractRequestEvidence(request.reason);
          const list = requestEvidenceMapEpi.get(request.itemId) ?? [];
          list.push({
            id: request.id,
            status: request.status,
            resolutionDestination: request.resolutionDestination,
            description: evidence.description,
            photos: evidence.photos,
            responseNote: request.responseNote,
            createdAt: request.createdAt,
            technicianName: request.technicianName,
          });
          requestEvidenceMapEpi.set(request.itemId, list);
        }
      }

      const items = itemsRaw.map(r => {
        const stockState = r.technicianId && r.technicianId > 0 ? "Em uso" : (r.status === "Manutenção" || r.status === "Descarte" ? r.status : "Disponível");
        const candidates = requestEvidenceMapEpi.get(r.id) ?? [];
        const destination = stockState === "Manutenção" ? "manutencao" : stockState === "Descarte" ? "descarte" : null;
        const stockRequest = candidates.find(request => request.status === "approved" && request.resolutionDestination === destination) ?? candidates[0] ?? null;
        return {
          ...r,
          displayId: displayIdMap.get(r.id) ?? null,
          privateNote: ctx.user.role === "admin" ? (r.privateNote ?? null) : null,
          lastTechnicianName: lastTechMapEpi.get(r.id)?.name || null,
          lastTechnicianId: lastTechMapEpi.get(r.id)?.id || null,
          stockRequest,
        };
      });

      return {
        items,
        total,
        page,
        pageSize,
        hasNextPage: offset + items.length < total,
      };
    }),
    create: adminProcedure.input(z.object({
      technicianId: z.number().optional(),
      name: z.string().min(2),
      caNumber: z.string().optional(),
      status: z.string().optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const techId = input.technicianId && input.technicianId > 0 ? input.technicianId : 0;
      await ensureTeamTechnician(db, ctx.user, techId);
      const defaultStatus = techId > 0 ? (input.status ?? "Em uso") : "Disponível";
      const res = await db.insert(epis).values({
        managerId: managerTenantId(ctx.user),
        technicianId: techId,
        name: input.name,
        caNumber: input.caNumber || null,
        status: defaultStatus,
        note: input.publicNote?.trim() || null,
        publicNote: input.publicNote?.trim() || null,
        privateNote: input.privateNote?.trim() || null,
      });
      const newId = Number(res[0].insertId);
      if (techId > 0) {
        await db.insert(itemLogs).values({
          managerId: managerTenantId(ctx.user),
          itemType: "epi",
          itemId: newId,
          technicianId: techId,
          action: "Atribuído",
        });
      } else {
        await db.insert(itemLogs).values({
          managerId: managerTenantId(ctx.user),
          itemType: "epi",
          itemId: newId,
          technicianId: null,
          action: "Cadastrado no estoque",
        });
      }
      return { success: true };
    }),
    update: protectedProcedure.input(z.object({
      id: z.number(),
      name: z.string().min(2).optional(),
      caNumber: z.string().optional(),
      technicianId: z.number().optional(),
      note: z.string().optional(),
      status: z.string().optional(),
      publicNote: z.string().max(5000).optional(),
      privateNote: z.string().max(5000).optional(),
      technicianNote: z.string().max(5000).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, epis.managerId, epis.technicianId);
      const item = (await db.select().from(epis).where(scope ? and(eq(epis.id, input.id), scope) : eq(epis.id, input.id)).limit(1))[0];
      if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado nesta equipe." });
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão." });
      const { id, technicianId, publicNote, privateNote, technicianNote, ...data } = input;
      await ensureTeamTechnician(db, ctx.user, technicianId ?? 0);
      if (ctx.user.role !== "admin" && (publicNote !== undefined || privateNote !== undefined)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Somente o gestor pode alterar observações do gestor." });
      }
      if (technicianId && isUnavailableStockState(item.status)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Itens em manutenção ou descarte precisam voltar para Disponível antes de serem vinculados." });
      }
      if (technicianId !== undefined && technicianId !== item.technicianId) {
        const action = technicianId ? "Atribuído" : "Retirado";
        await db.insert(itemLogs).values({
          managerId: managerTenantId(ctx.user),
          itemType: "epi",
          itemId: id,
          technicianId: technicianId || null,
          action,
        });
      }
      const updateData: Record<string, unknown> = { ...data };
      if (publicNote !== undefined) {
        updateData.publicNote = publicNote.trim() || null;
        updateData.note = publicNote.trim() || null;
      }
      if (privateNote !== undefined) updateData.privateNote = privateNote.trim() || null;
      if (technicianNote !== undefined) {
        if (ctx.user.role === "admin") {
          throw new TRPCError({ code: "FORBIDDEN", message: "A observação do técnico deve ser registrada pelo técnico responsável." });
        }
        updateData.technicianNote = technicianNote.trim() || null;
      }
      if (technicianId !== undefined) {
        updateData.technicianId = technicianId;
        if (technicianId > 0) updateData.status = "Em uso";
        else if (!isUnavailableStockState(input.status ?? item.status)) updateData.status = "Disponível";
      }
      await db.update(epis).set(updateData).where(scope ? and(eq(epis.id, id), scope) : eq(epis.id, id));
      return { success: true };
    }),
    setStockState: adminProcedure.input(z.object({
      id: z.number(),
      state: z.enum(STOCK_STATES),
      note: z.string().max(500).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, epis.managerId);
      const current = (await db.select().from(epis).where(scope ? and(eq(epis.id, input.id), scope) : eq(epis.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado." });
      const note = input.note?.trim();
      const transitionNote = `Estado alterado para ${input.state}${note ? `: ${note}` : ""}`;
      const updatedNote = current.publicNote ? `${current.publicNote}\n---\n${transitionNote}` : (current.note ? `${current.note}\n---\n${transitionNote}` : transitionNote);
      await db.update(epis).set({ technicianId: 0, status: input.state, note: updatedNote, publicNote: updatedNote }).where(scope ? and(eq(epis.id, input.id), scope) : eq(epis.id, input.id));
      await db.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "epi", itemId: input.id, technicianId: null, action: transitionNote, note: note ?? null });
      return { success: true };
    }),
    returnToTechnician: adminProcedure.input(z.object({
      id: z.number(),
      technicianId: z.number().int().positive(),
      note: z.string().max(500).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await ensureTeamTechnician(db, ctx.user, input.technicianId);
      const scope = resourceScope(ctx.user, epis.managerId);
      const current = (await db.select().from(epis).where(scope ? and(eq(epis.id, input.id), scope) : eq(epis.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado." });
      const technician = (await db.select({ id: users.id, role: users.role, active: users.active }).from(users).where(eq(users.id, input.technicianId)).limit(1))[0];
      if (!technician || !isTechnicianRole(technician.role) || technician.active === false) throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione um profissional operacional ativo válido." });
      const note = input.note?.trim();
      const transitionNote = `Retornado ao técnico #${input.technicianId}${note ? `: ${note}` : ""}`;
      const updatedNote = current.publicNote ? `${current.publicNote}\n---\n${transitionNote}` : (current.note ? `${current.note}\n---\n${transitionNote}` : transitionNote);
      await db.update(epis).set({ technicianId: input.technicianId, status: "Em uso", note: updatedNote, publicNote: updatedNote }).where(scope ? and(eq(epis.id, input.id), scope) : eq(epis.id, input.id));
      await db.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "epi", itemId: input.id, technicianId: input.technicianId, action: "Retornado ao técnico", note: note ?? null });
      return { success: true };
    }),
    delete: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, epis.managerId);
      await db.delete(epis).where(scope ? and(eq(epis.id, input.id), scope) : eq(epis.id, input.id));
      return { success: true };
    }),
    requestSwap: protectedProcedure.input(z.object({
      epiId: z.number(),
      reason: z.string().min(2),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scope = resourceScope(ctx.user, epis.managerId, epis.technicianId);
      const item = (await db.select().from(epis).where(scope ? and(eq(epis.id, input.epiId), scope) : eq(epis.id, input.epiId)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      await db.insert(requests).values({
        managerId: managerTenantId(ctx.user),
        type: "epi",
        technicianId: ctx.user.id,
        reason: input.reason,
        itemType: "epi",
        itemId: input.epiId,
      });
      await db.update(epis).set({ status: "Troca solicitada" }).where(scope ? and(eq(epis.id, input.epiId), scope) : eq(epis.id, input.epiId));
      return { success: true };
    }),
  }),

  requests: router({
    list: protectedProcedure.input(z.object({
      search: z.string().optional(),
      status: z.string().optional(),
      type: z.string().optional(),
      startDate: z.string().optional(),
      endDate: z.string().optional(),
      technicianId: z.number().optional(),
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(20),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { items: [], total: 0, page: 1, pageSize: 20, hasNextPage: false };

      
      const conditions: any[] = [];
      const requestScope = resourceScope(ctx.user, requests.managerId, requests.technicianId);
      if (requestScope) {
        conditions.push(requestScope);
      }
      if (input?.technicianId) {
        conditions.push(eq(requests.technicianId, input.technicianId));
      }

      if (input?.status && input.status !== "all") {
        conditions.push(eq(requests.status, input.status as any));
      }

      if (input?.type && input.type !== "all") {
        conditions.push(eq(requests.type, input.type as any));
      }

      if (input?.search && input.search.trim() !== "") {
        const queryTerm = `%${input.search.trim()}%`;
        conditions.push(or(
          like(requests.reason, queryTerm),
          like(requests.responseNote, queryTerm),
          like(users.name, queryTerm),
          like(users.email, queryTerm),
          like(epis.name, queryTerm),
          like(tools.name, queryTerm),
          like(vehicles.model, queryTerm),
          like(vehicles.plate, queryTerm)
        ));
      }

      if (input?.startDate) {
        const start = new Date(input.startDate);
        if (!isNaN(start.getTime())) {
          conditions.push(gte(requests.createdAt, start));
        }
      }

      if (input?.endDate) {
        const end = new Date(input.endDate);
        if (!isNaN(end.getTime())) {
          end.setHours(23, 59, 59, 999);
          conditions.push(lte(requests.createdAt, end));
        }
      }

      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 20;
      const offset = (page - 1) * pageSize;

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

      const countQuery = db.select({ count: sql<number>`count(*)` }).from(requests).leftJoin(users, eq(requests.technicianId, users.id));
      const countRes = whereClause ? await countQuery.where(whereClause) : await countQuery;
      const total = Number(countRes[0]?.count || 0);

      const baseQuery = db.select({
        id: requests.id,
        type: requests.type,
        technicianId: requests.technicianId,
        status: requests.status,
        reason: requests.reason,
        targetDate: requests.targetDate,
        swapWithTechnicianId: requests.swapWithTechnicianId,
        maintenanceId: requests.maintenanceId,
        itemType: requests.itemType,
        itemId: requests.itemId,
        resolutionDestination: requests.resolutionDestination,
        responseNote: requests.responseNote,
        createdAt: requests.createdAt,
        reviewedAt: requests.reviewedAt,
        resolvedAt: requests.resolvedAt,
        returnedAt: requests.returnedAt,
        updatedAt: requests.updatedAt,
        technicianName: users.name,
        technicianEmail: users.email,
        epiName: epis.name,
        toolName: tools.name,
        vehicleModel: vehicles.model,
        vehiclePlate: vehicles.plate,
        maintLocation: maintenances.location,
      }).from(requests)
        .leftJoin(users, eq(requests.technicianId, users.id))
        .leftJoin(epis, and(eq(requests.itemType, "epi"), eq(requests.itemId, epis.id)))
        .leftJoin(tools, and(eq(requests.itemType, "tool"), eq(requests.itemId, tools.id)))
        .leftJoin(vehicles, and(eq(requests.itemType, "vehicle"), eq(requests.itemId, vehicles.id)))
        .leftJoin(maintenances, eq(requests.maintenanceId, maintenances.id));

      const items = whereClause
        ? await baseQuery.where(whereClause).orderBy(desc(requests.createdAt)).limit(pageSize).offset(offset)
        : await baseQuery.orderBy(desc(requests.createdAt)).limit(pageSize).offset(offset);

      // Calcular contadores por status considerando os mesmos filtros (exceto status)
      const baseConditionsNoStatus: any[] = [];
      if (requestScope) {
        baseConditionsNoStatus.push(requestScope);
      }
      if (input?.technicianId) {
        baseConditionsNoStatus.push(eq(requests.technicianId, input.technicianId));
      }
      if (input?.type && input.type !== "all") {
        baseConditionsNoStatus.push(eq(requests.type, input.type as any));
      }
      if (input?.search && input.search.trim() !== "") {
        const queryTerm = `%${input.search.trim()}%`;
        baseConditionsNoStatus.push(or(
          like(requests.reason, queryTerm),
          like(requests.responseNote, queryTerm),
          like(users.name, queryTerm),
          like(users.email, queryTerm),
          like(epis.name, queryTerm),
          like(tools.name, queryTerm),
          like(vehicles.model, queryTerm),
          like(vehicles.plate, queryTerm)
        ));
      }
      if (input?.startDate) {
        const start = new Date(input.startDate);
        if (!isNaN(start.getTime())) baseConditionsNoStatus.push(gte(requests.createdAt, start));
      }
      if (input?.endDate) {
        const end = new Date(input.endDate);
        if (!isNaN(end.getTime())) {
          end.setHours(23, 59, 59, 999);
          baseConditionsNoStatus.push(lte(requests.createdAt, end));
        }
      }

      const countByStatus = async (statusVal: string) => {
        const cList = [...baseConditionsNoStatus, eq(requests.status, statusVal as any)];
        const wc = and(...cList);
        const res = await db.select({ count: sql<number>`count(*)` }).from(requests).where(wc);
        return Number(res[0]?.count || 0);
      };

      const [pendingCount, reviewCount, completedCount] = await Promise.all([
        countByStatus("pending"),
        countByStatus("review"),
        countByStatus("approved"),
      ]);
      const itemsWithPhotoUrls = await Promise.all(items.map((item) => attachRequestPhotoUrls(item)));

      return {
        items: itemsWithPhotoUrls,
        total,
        page,
        pageSize,
        hasNextPage: offset + items.length < total,
        pendingCount,
        reviewCount,
        completedCount,
      };
    }),
    create: protectedProcedure.input(z.object({
      type: z.enum(["oncall", "epi", "tool", "maintenance"]),
      reason: z.string().min(2),
      targetDate: z.date().optional(),
      swapWithTechnicianId: z.number().optional(),
      itemType: z.string().optional(),
      itemId: z.number().optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      if (input.itemId && input.itemType === "tool") {
        const scope = resourceScope(ctx.user, tools.managerId, tools.technicianId);
        const item = await db.select({ id: tools.id }).from(tools).where(scope ? and(eq(tools.id, input.itemId), scope) : eq(tools.id, input.itemId)).limit(1);
        if (!item[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não pertence à sua equipe." });
      }
      if (input.itemId && input.itemType === "epi") {
        const scope = resourceScope(ctx.user, epis.managerId, epis.technicianId);
        const item = await db.select({ id: epis.id }).from(epis).where(scope ? and(eq(epis.id, input.itemId), scope) : eq(epis.id, input.itemId)).limit(1);
        if (!item[0]) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não pertence à sua equipe." });
      }
      if (input.itemId && input.itemType === "oncall") {
        const scope = resourceScope(ctx.user, onCall.managerId, onCall.technicianId);
        const item = await db.select({ id: onCall.id }).from(onCall).where(scope ? and(eq(onCall.id, input.itemId), scope) : eq(onCall.id, input.itemId)).limit(1);
        if (!item[0]) throw new TRPCError({ code: "NOT_FOUND", message: "Escala não pertence à sua equipe." });
      }
      await db.insert(requests).values({ ...input, managerId: managerTenantId(ctx.user), technicianId: ctx.user.id });
      return { success: true };
    }),
    update: protectedProcedure.input(z.object({
      id: z.number().int().positive(),
      reason: z.string().trim().min(2).max(10000),
      photoUrls: z.array(z.string().trim().min(1).max(2000)).max(10).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco de dados indisponível." });

      const requestScope = resourceScope(ctx.user, requests.managerId, requests.technicianId);
      const request = (await db.select().from(requests).where(
        requestScope ? and(eq(requests.id, input.id), requestScope) : eq(requests.id, input.id),
      ).limit(1))[0];
      if (!request) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Solicitação não encontrada." });
      }
      if (ctx.user.role !== "admin" && (!isTechnicianRole(ctx.user.role) || request.technicianId !== ctx.user.id)) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode editar esta solicitação." });
      }
      if (request.status !== "pending") {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Somente solicitações pendentes podem ser editadas." });
      }

      const settings = (await db.select({ maxPhotosPerRequest: appSettings.maxPhotosPerRequest })
        .from(appSettings)
        .where(eq(appSettings.managerId, managerTenantId(ctx.user)))
        .limit(1))[0];
      const maxPhotos = settings?.maxPhotosPerRequest ?? 3;
      const existingEvidence = extractRequestEvidence(request.reason);
      const requestedPhotos = input.photoUrls ?? existingEvidence.photos;
      const normalizedPhotos = requestedPhotos.map(resolveRequestPhotoUrl).filter(Boolean);

      if (requestedPhotos.length !== normalizedPhotos.length) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Uma ou mais fotos anexadas são inválidas." });
      }
      if (normalizedPhotos.length > maxPhotos) {
        throw new TRPCError({ code: "BAD_REQUEST", message: `O limite máximo configurado é de ${maxPhotos} fotos por solicitação.` });
      }

      const requestItemType = request.itemType ?? request.type;
      if (request.itemId && (requestItemType === "epi" || requestItemType === "tool") && normalizedPhotos.length === 0) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Inclua pelo menos uma foto do item para salvar a solicitação." });
      }

      const nextReason = `${input.reason.trim()}${normalizedPhotos.map(photo => ` [Foto: ${photo}]`).join("")}`;
      await db.update(requests).set({ reason: nextReason, updatedAt: new Date() }).where(
        requestScope ? and(eq(requests.id, input.id), requestScope) : eq(requests.id, input.id),
      );
      return { success: true as const, photoCount: normalizedPhotos.length };
    }),
    updateStatus: adminProcedure.input(z.object({
      id: z.number(),
      status: z.enum(["approved", "rejected", "review"]),
      resolutionDestination: z.enum(["descarte", "manutencao"]).optional(),
      responseNote: z.string().optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const requestScope = resourceScope(ctx.user, requests.managerId);
      const existing = (await db.select().from(requests).where(requestScope ? and(eq(requests.id, input.id), requestScope) : eq(requests.id, input.id)).limit(1))[0];
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Solicitação não encontrada." });

      const isOnCallRequest = existing.type === "oncall";
      if (isOnCallRequest && (input.status === "review" || input.resolutionDestination)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Trocas de sobreaviso aceitam apenas aprovação ou recusa." });
      }

      const scheduleScope = resourceScope(ctx.user, onCall.managerId);
      let onCallPlan:
        | { mode: "cancel"; sourceSchedule: typeof onCall.$inferSelect }
        | { mode: "swap"; targetDay: Date; targetTechnicianId: number; sourceSchedule: typeof onCall.$inferSelect; targetSchedule: typeof onCall.$inferSelect }
        | null = null;

      if (isOnCallRequest && input.status === "approved") {
        const sourceSchedule = (await db.select().from(onCall)
          .where(scheduleScope ? and(existing.itemId ? eq(onCall.id, existing.itemId) : eq(onCall.technicianId, existing.technicianId), scheduleScope) : (existing.itemId ? eq(onCall.id, existing.itemId) : eq(onCall.technicianId, existing.technicianId)))
          .limit(1))[0];
        if (!sourceSchedule) throw new TRPCError({ code: "NOT_FOUND", message: "Escala de origem não encontrada para esta solicitação." });

        const isCancellation = !existing.targetDate && !existing.swapWithTechnicianId;
        if (isCancellation) {
          onCallPlan = { mode: "cancel", sourceSchedule };
        } else {
          const targetDay = existing.targetDate ? new Date(existing.targetDate) : null;
          if (!targetDay || Number.isNaN(targetDay.getTime()) || !existing.swapWithTechnicianId) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "A inversão não possui data ou técnico de destino válidos." });
          }
          if (existing.swapWithTechnicianId === existing.technicianId) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "O técnico de destino precisa ser diferente do solicitante." });
          }

          const targetDayStart = startOfUtcDay(targetDay);
          const targetDayEnd = new Date(targetDayStart);
          targetDayEnd.setUTCDate(targetDayEnd.getUTCDate() + 1);
          const targetSchedules = await db.select().from(onCall).where(scheduleScope ? and(gte(onCall.day, targetDayStart), lt(onCall.day, targetDayEnd), scheduleScope) : and(gte(onCall.day, targetDayStart), lt(onCall.day, targetDayEnd)));
          const conflictingSchedules = targetSchedules.filter((schedule) => schedule.id !== sourceSchedule.id);
          if (conflictingSchedules.length > 1) {
            throw new TRPCError({ code: "CONFLICT", message: `A data ${formatUtcDate(targetDay)} já possui dois técnicos escalados. Escolha outra data para a inversão.` });
          }
          const targetSchedule = conflictingSchedules.find((schedule) => schedule.technicianId === existing.swapWithTechnicianId);
          if (!targetSchedule) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "O técnico selecionado não possui escala na data indicada para inverter." });
          }

          const allSchedules = await db.select({ id: onCall.id, technicianId: onCall.technicianId, day: onCall.day }).from(onCall).where(scheduleScope);
          const targetTechnicianConflict = findConsecutiveScheduleConflict(allSchedules, existing.swapWithTechnicianId, sourceSchedule.day, [sourceSchedule.id, targetSchedule.id]);
          const sourceTechnicianConflict = findConsecutiveScheduleConflict(allSchedules, sourceSchedule.technicianId, targetDay, [sourceSchedule.id, targetSchedule.id]);
          if (targetTechnicianConflict || sourceTechnicianConflict) {
            throw new TRPCError({ code: "CONFLICT", message: "A inversão criaria dias consecutivos de sobreaviso para um dos técnicos. Escolha outra data." });
          }

          onCallPlan = { mode: "swap", targetDay, targetTechnicianId: existing.swapWithTechnicianId, sourceSchedule, targetSchedule };
        }
      }

      const now = new Date();
      const updatePayload: any = {
        status: input.status,
        resolutionDestination: input.resolutionDestination || null,
        responseNote: input.responseNote,
      };
      if (input.status === "review") {
        updatePayload.reviewedAt = now;
      } else if (input.status === "approved" || input.status === "rejected") {
        updatePayload.resolvedAt = now;
      }
      await db.update(requests).set(updatePayload).where(requestScope ? and(eq(requests.id, input.id), requestScope) : eq(requests.id, input.id));

      if (existing.type === "maintenance" && existing.maintenanceId) {
        const maintenanceStatus = input.status === "approved" ? "scheduled" : input.status;
        await db.update(maintenances).set({ status: maintenanceStatus }).where(and(eq(maintenances.id, existing.maintenanceId), eq(maintenances.managerId, existing.managerId ?? managerTenantId(ctx.user))));
      }

      if (onCallPlan?.mode === "cancel") {
        await db.delete(onCall).where(scheduleScope ? and(eq(onCall.id, onCallPlan.sourceSchedule.id), scheduleScope) : eq(onCall.id, onCallPlan.sourceSchedule.id));
      } else if (onCallPlan?.mode === "swap") {
        const { targetDay, targetTechnicianId, sourceSchedule, targetSchedule } = onCallPlan;
        const approvalNote = `Inversão de sobreaviso aprovada na solicitação #${existing.id} para ${formatUtcDate(targetDay)}`;
        const appendNote = (current: string | null | undefined) => current ? `${current}\n---\n${approvalNote}` : approvalNote;
        const sourcePublicNote = appendNote(sourceSchedule.publicNote || sourceSchedule.notes);
        const targetPublicNote = appendNote(targetSchedule.publicNote || targetSchedule.notes);
        await db.update(onCall).set({ technicianId: targetTechnicianId, notes: sourcePublicNote, publicNote: sourcePublicNote }).where(scheduleScope ? and(eq(onCall.id, sourceSchedule.id), scheduleScope) : eq(onCall.id, sourceSchedule.id));
        await db.update(onCall).set({ technicianId: existing.technicianId, notes: targetPublicNote, publicNote: targetPublicNote }).where(scheduleScope ? and(eq(onCall.id, targetSchedule.id), scheduleScope) : eq(onCall.id, targetSchedule.id));
      }

      if (input.status === "approved" && input.resolutionDestination) {
        const destLabel: StockState = input.resolutionDestination === "descarte" ? "Descarte" : "Manutenção";
        let targetItemId = existing.itemId;
        let targetItemType = existing.itemType ?? (existing.type === "epi" || existing.type === "tool" ? existing.type : null);

        if (!targetItemId && existing.technicianId && targetItemType === "tool") {
          const foundTool = (await db.select({ id: tools.id }).from(tools).where(eq(tools.technicianId, existing.technicianId)).limit(1))[0];
          if (foundTool) targetItemId = foundTool.id;
        }
        if (!targetItemId && existing.technicianId && targetItemType === "epi") {
          const foundEpi = (await db.select({ id: epis.id }).from(epis).where(eq(epis.technicianId, existing.technicianId)).limit(1))[0];
          if (foundEpi) targetItemId = foundEpi.id;
        }

        const noteToAdd = `Solicitação #${input.id} aprovada: item movido para ${destLabel} em ${new Date().toLocaleDateString("pt-BR")}`;
        if (targetItemId && targetItemType === "tool") {
          const itemScope = resourceScope(ctx.user, tools.managerId);
          const item = (await db.select({ publicNote: tools.publicNote }).from(tools).where(itemScope ? and(eq(tools.id, targetItemId), itemScope) : eq(tools.id, targetItemId)).limit(1))[0];
          const updatedNote = item?.publicNote ? `${item.publicNote}\n---\n${input.responseNote || noteToAdd}` : (input.responseNote || noteToAdd);
          await db.update(tools).set({ technicianId: 0, condition: destLabel, publicNote: updatedNote }).where(itemScope ? and(eq(tools.id, targetItemId), itemScope) : eq(tools.id, targetItemId));
          await db.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "tool", itemId: targetItemId, technicianId: null, action: `Aprovado e movido para ${destLabel}`, note: input.responseNote || null });
        } else if (targetItemId && targetItemType === "epi") {
          const itemScope = resourceScope(ctx.user, epis.managerId);
          const item = (await db.select({ publicNote: epis.publicNote, note: epis.note }).from(epis).where(itemScope ? and(eq(epis.id, targetItemId), itemScope) : eq(epis.id, targetItemId)).limit(1))[0];
          const updatedNote = item?.publicNote ? `${item.publicNote}\n---\n${input.responseNote || noteToAdd}` : (item?.note ? `${item.note}\n---\n${input.responseNote || noteToAdd}` : (input.responseNote || noteToAdd));
          await db.update(epis).set({ technicianId: 0, status: destLabel, note: updatedNote, publicNote: updatedNote }).where(itemScope ? and(eq(epis.id, targetItemId), itemScope) : eq(epis.id, targetItemId));
          await db.insert(itemLogs).values({ managerId: managerTenantId(ctx.user), itemType: "epi", itemId: targetItemId, technicianId: null, action: `Aprovado e movido para ${destLabel}`, note: input.responseNote || null });
        }
      }

      const statusLabel = input.status === "approved" ? `aprovada (${input.resolutionDestination || 'geral'})` : input.status === "rejected" ? "recusada" : "colocada em análise";
      return { success: true };
    }),
  }),

  photos: router({
    upload: protectedProcedure.input(z.object({
      entityType: z.enum(["vehicle", "maintenance", "epi", "tool"]),
      entityId: z.number().int().positive(),
      fileName: z.string().trim().min(1).max(180).refine(name => !name.includes("/") && !name.includes("\\"), "Nome de arquivo inválido."),
      mimeType: z.string().regex(/^image\//, "Apenas imagens são aceitas."),
      base64: z.string().min(32).max(12_000_000),
      caption: z.string().max(255).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco de dados indisponível." });

      if (input.entityType === "vehicle") {
        const vehicle = (await db.select({ managerId: vehicles.managerId, technicianId: vehicles.technicianId }).from(vehicles).where(eq(vehicles.id, input.entityId)).limit(1))[0];
        if (!vehicle) throw new TRPCError({ code: "NOT_FOUND", message: "Veículo não encontrado." });
        if (!isPrimaryManager(ctx.user) && vehicle.managerId !== managerTenantId(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Este veículo pertence a outra equipe." });
        if (ctx.user.role !== "admin" && vehicle.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode anexar fotos neste veículo." });
      } else if (input.entityType === "maintenance") {
        const maintenance = (await db.select({ managerId: maintenances.managerId, technicianId: maintenances.technicianId }).from(maintenances).where(eq(maintenances.id, input.entityId)).limit(1))[0];
        if (!maintenance) throw new TRPCError({ code: "NOT_FOUND", message: "Manutenção não encontrada." });
        if (!isPrimaryManager(ctx.user) && maintenance.managerId !== managerTenantId(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Esta manutenção pertence a outra equipe." });
        if (ctx.user.role !== "admin" && maintenance.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode anexar fotos nesta manutenção." });
      } else if (input.entityType === "tool") {
        const tool = (await db.select({ managerId: tools.managerId, technicianId: tools.technicianId }).from(tools).where(eq(tools.id, input.entityId)).limit(1))[0];
        if (!tool) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não encontrada." });
        if (!isPrimaryManager(ctx.user) && tool.managerId !== managerTenantId(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Esta ferramenta pertence a outra equipe." });
        if (ctx.user.role !== "admin" && tool.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode anexar fotos nesta ferramenta." });
      } else {
        const epi = (await db.select({ managerId: epis.managerId, technicianId: epis.technicianId }).from(epis).where(eq(epis.id, input.entityId)).limit(1))[0];
        if (!epi) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado." });
        if (!isPrimaryManager(ctx.user) && epi.managerId !== managerTenantId(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Este EPI pertence a outra equipe." });
        if (ctx.user.role !== "admin" && epi.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode anexar fotos neste EPI." });
      }

      const buffer = Buffer.from(input.base64, "base64");
      const storageMimeType = input.mimeType.trim().toLowerCase() === "image/jpg" ? "image/jpeg" : input.mimeType.trim().toLowerCase();
      const result = await storagePut(`${ctx.user.id}/${input.entityType}/${Date.now()}-${input.fileName}`, buffer, storageMimeType);
      await db.insert(photos).values({ managerId: managerTenantId(ctx.user), entityType: input.entityType, entityId: input.entityId, url: result.url, fileKey: result.key, caption: input.caption || null });
      return { success: true, url: result.url };
    }),
    updateCaption: protectedProcedure.input(z.object({
      id: z.number().int().positive(),
      caption: z.string().max(255),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco de dados indisponível." });
      const photo = (await db.select().from(photos).where(eq(photos.id, input.id)).limit(1))[0];
      if (!photo) throw new TRPCError({ code: "NOT_FOUND", message: "Foto não encontrada." });
      if (!isPrimaryManager(ctx.user) && photo.managerId !== managerTenantId(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Esta foto pertence a outra equipe." });
      if (ctx.user.role !== "admin") {
        if (photo.entityType === "vehicle") {
          const v = (await db.select({ technicianId: vehicles.technicianId }).from(vehicles).where(eq(vehicles.id, photo.entityId)).limit(1))[0];
          if (!v || v.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        } else if (photo.entityType === "maintenance") {
          const m = (await db.select({ technicianId: maintenances.technicianId }).from(maintenances).where(eq(maintenances.id, photo.entityId)).limit(1))[0];
          if (!m || m.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        } else {
          const e = (await db.select({ technicianId: epis.technicianId }).from(epis).where(eq(epis.id, photo.entityId)).limit(1))[0];
          if (!e || e.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        }
      }
      await db.update(photos).set({ caption: input.caption }).where(eq(photos.id, input.id));
      return { success: true };
    }),
    list: protectedProcedure.input(z.object({ entityType: z.enum(["vehicle", "maintenance", "epi", "tool"]), entityId: z.number().int().positive() })).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      if (input.entityType === "vehicle") {
        const vehicle = (await db.select({ technicianId: vehicles.technicianId }).from(vehicles).where(eq(vehicles.id, input.entityId)).limit(1))[0];
        if (!vehicle || (ctx.user.role !== "admin" && vehicle.technicianId !== ctx.user.id)) return [];
      } else if (input.entityType === "maintenance") {
        const maintenance = (await db.select({ technicianId: maintenances.technicianId }).from(maintenances).where(eq(maintenances.id, input.entityId)).limit(1))[0];
        if (!maintenance || (ctx.user.role !== "admin" && maintenance.technicianId !== ctx.user.id)) return [];
      } else if (input.entityType === "tool") {
        const tool = (await db.select({ technicianId: tools.technicianId }).from(tools).where(eq(tools.id, input.entityId)).limit(1))[0];
        if (!tool || (ctx.user.role !== "admin" && tool.technicianId !== ctx.user.id)) return [];
      } else {
        const epi = (await db.select({ technicianId: epis.technicianId }).from(epis).where(eq(epis.id, input.entityId)).limit(1))[0];
        if (!epi || (ctx.user.role !== "admin" && epi.technicianId !== ctx.user.id)) return [];
      }
      const photoScope = managerScope(ctx.user, photos.managerId);
      const entityFilter = and(eq(photos.entityType, input.entityType), eq(photos.entityId, input.entityId));
      const list = await db.select().from(photos).where(photoScope ? and(entityFilter, photoScope) : entityFilter).orderBy(desc(photos.createdAt));
      return list.map(p => ({
        ...p,
        url: p.fileKey ? `/manus-storage/${p.fileKey}` : (p.url || ""),
      }));
    }),
    delete: protectedProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco de dados indisponível." });
      const photo = (await db.select().from(photos).where(eq(photos.id, input.id)).limit(1))[0];
      if (!photo) throw new TRPCError({ code: "NOT_FOUND", message: "Foto não encontrada." });
      if (!isPrimaryManager(ctx.user) && photo.managerId !== managerTenantId(ctx.user)) throw new TRPCError({ code: "FORBIDDEN", message: "Esta foto pertence a outra equipe." });
      if (ctx.user.role !== "admin") {
        if (photo.entityType === "vehicle") {
          const v = (await db.select({ technicianId: vehicles.technicianId }).from(vehicles).where(eq(vehicles.id, photo.entityId)).limit(1))[0];
          if (!v || v.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        } else if (photo.entityType === "maintenance") {
          const m = (await db.select({ technicianId: maintenances.technicianId }).from(maintenances).where(eq(maintenances.id, photo.entityId)).limit(1))[0];
          if (!m || m.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        } else {
          const e = (await db.select({ technicianId: epis.technicianId }).from(epis).where(eq(epis.id, photo.entityId)).limit(1))[0];
          if (!e || e.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN" });
        }
      }
      await db.delete(photos).where(eq(photos.id, input.id));
      return { success: true };
    }),
  }),
});
export type AppRouter = typeof appRouter;
