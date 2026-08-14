import { z } from "zod";
import { and, desc, eq, or, like, gte, lte, lt, sql } from "drizzle-orm";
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
import { adminCredentials, tools, vehicles, maintenances, requests, epis, photos, users, itemLogs } from "../drizzle/schema";
import { onCall } from "../drizzle/schema";
import { storagePut, storageGetSignedUrl } from "./storage";
import { findConsecutiveScheduleConflict, normalizeScheduleDay, startOfUtcDay } from "./oncallRules";

const STOCK_STATES = ["Disponível", "Manutenção", "Descarte"] as const;
type StockState = (typeof STOCK_STATES)[number];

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

      const account = await db.select({ id: users.id, openId: users.openId, name: users.name, email: users.email, role: users.role })
        .from(users)
        .where(eq(users.id, credential.userId))
        .limit(1);
      const user = account[0];
      if (!user || user.role !== "admin") {
        return { success: false as const, message: "A conta não possui perfil de gestor." };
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

      const account = await db.select({ id: users.id, openId: users.openId, name: users.name, email: users.email, role: users.role, active: users.active })
        .from(users)
        .where(eq(users.id, credential.userId))
        .limit(1);
      const user = account[0];
      if (!user || user.active === false) {
        return { success: false as const, message: "Esta conta está desativada ou não foi encontrada." };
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
    overview: protectedProcedure.query(({ ctx }) => getOverview(ctx.user)),
  }),

  users: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return [];
      if (ctx.user.role === "admin") {
        const list = await db.select({
          id: users.id,
          name: users.name,
          email: users.email,
          phone: users.phone,
          role: users.role,
          active: users.active,
          createdAt: users.createdAt,
          lastSignedIn: users.lastSignedIn,
        }).from(users).orderBy(users.name);
        // Load credentials info
        const creds = await db.select({ userId: adminCredentials.userId, login: adminCredentials.login, email: adminCredentials.email }).from(adminCredentials);
        const credMap = new Map(creds.map(c => [c.userId, c.login || c.email]));
        return list.map(u => ({ ...u, hasCredential: credMap.has(u.id), credentialLogin: credMap.get(u.id) || u.email || "—" }));
      }
      // Technicians can see basic info of other technicians (for swap selection)
      return db.select({ id: users.id, name: users.name, role: users.role }).from(users).where(eq(users.active, true)).orderBy(users.name);
    }),
    create: adminProcedure.input(z.object({
      name: z.string().trim().min(2, "Informe o nome completo."),
      login: z.string().trim().min(2, "Informe o login de acesso."),
      password: z.string().trim().min(4, "A senha deve ter pelo menos 4 caracteres."),
      email: z.string().trim().email("Informe um email válido.").optional().or(z.literal("")),
      phone: z.string().trim().max(40).optional(),
      role: z.enum(["user", "admin"]).default("user"),
    })).mutation(async ({ input }) => {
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
        active: true,
        loginMethod: "gestor",
        lastSignedIn: new Date(),
      });
      const newUserId = Number(result[0].insertId);
      const { hash } = await import("bcrypt");
      const passwordHash = await hash(input.password, 10);
      await db.insert(adminCredentials).values({
        userId: newUserId,
        login: loginClean,
        email: input.email ? input.email.toLowerCase() : null,
        passwordHash,
        plainPassword: input.password,
      });
      return { success: true as const, id: newUserId };
    }),
    update: adminProcedure.input(z.object({
      id: z.number().int().positive(),
      name: z.string().trim().min(2, "Informe o nome completo.").optional(),
      login: z.string().trim().min(2, "Informe o login.").optional(),
      password: z.string().trim().min(4, "A senha deve ter pelo menos 4 caracteres.").optional().or(z.literal("")),
      email: z.string().trim().email("Informe um email válido.").optional().or(z.literal("")),
      phone: z.string().trim().max(40).optional(),
      role: z.enum(["user", "admin"]).optional(),
      active: z.boolean().optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false as const, message: "Banco de dados indisponível." };
      const current = (await db.select().from(users).where(eq(users.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
      if (input.id === ctx.user.id && input.active === false) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "O gestor atual não pode desativar a própria conta." });
      }
      const email = input.email ? input.email.toLowerCase() : undefined;
      const loginClean = input.login ? input.login.toLowerCase().trim() : undefined;

      if (loginClean) {
        const dupLogin = await db.select({ id: adminCredentials.id, userId: adminCredentials.userId }).from(adminCredentials).where(or(eq(adminCredentials.login, loginClean), eq(adminCredentials.email, loginClean))).limit(1);
        if (dupLogin[0] && dupLogin[0].userId !== input.id) {
          throw new TRPCError({ code: "CONFLICT", message: "Já existe uma credencial com este login." });
        }
      }

      const { id, password, login: _login, ...patch } = input;
      const updateValues: any = { ...patch };
      if (email !== undefined) updateValues.email = email || null;
      await db.update(users).set(updateValues).where(eq(users.id, id));

      if (loginClean || (password && password.length >= 4)) {
        const existingCred = (await db.select().from(adminCredentials).where(eq(adminCredentials.userId, id)).limit(1))[0];
        const newLogin = loginClean || existingCred?.login || current.email || `user${id}`;
        if (password && password.length >= 4) {
          const { hash } = await import("bcrypt");
          const passwordHash = await hash(password, 10);
          if (existingCred) {
            await db.update(adminCredentials).set({ login: newLogin, passwordHash, plainPassword: password }).where(eq(adminCredentials.userId, id));
          } else {
            await db.insert(adminCredentials).values({ userId: id, login: newLogin, passwordHash, plainPassword: password });
          }
        } else if (loginClean && existingCred) {
          await db.update(adminCredentials).set({ login: newLogin }).where(eq(adminCredentials.userId, id));
        }
      }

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
      const result = await db.update(users).set({ active: input.active }).where(eq(users.id, input.id));
      if (!result[0].affectedRows) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
      return { success: true as const };
    }),
    delete: adminProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false as const, message: "Banco de dados indisponível." };
      if (input.id === ctx.user.id) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "O gestor atual não pode remover a própria conta." });
      }
      const result = await db.update(users).set({ active: false }).where(eq(users.id, input.id));
      if (!result[0].affectedRows) throw new TRPCError({ code: "NOT_FOUND", message: "Usuário não encontrado." });
      return { success: true as const };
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

      // Buscar credencial do usuário alvo
      const targetCred = (await db.select().from(adminCredentials).where(eq(adminCredentials.userId, input.userId)).limit(1))[0];
      if (!targetCred) throw new TRPCError({ code: "NOT_FOUND", message: "Credencial do usuário não encontrada." });

      return { success: true as const, password: targetCred.plainPassword || "Senha não disponível (foi definida em versão anterior)" };
    }),
  }),

  logs: router({
    list: protectedProcedure.input(z.object({ itemType: z.string(), itemId: z.number() })).query(async ({ input }) => {
      const db = await getDb();
      if (!db) return [];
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
        .where(and(eq(itemLogs.itemType, input.itemType), eq(itemLogs.itemId, input.itemId)))
        .orderBy(desc(itemLogs.createdAt));
    }),
  }),

  tools: router({
    list: protectedProcedure.input(z.object({
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(20),
      search: z.string().optional(),
      searchId: z.string().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { items: [], total: 0, page: 1, pageSize: 20, hasNextPage: false };
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 20;
      const offset = (page - 1) * pageSize;
      
      const conditions: any[] = [];
      if (ctx.user.role !== "admin") {
        conditions.push(eq(tools.technicianId, ctx.user.id));
      }
      if (input?.search && input.search.trim() !== "") {
        const term = `%${input.search.trim()}%`;
        conditions.push(or(like(tools.name, term), like(tools.serialNumber, term)));
      }
      if (input?.searchId && input.searchId.trim() !== "") {
        const idNum = parseInt(input.searchId.trim());
        if (!isNaN(idNum)) {
          conditions.push(eq(tools.id, idNum));
        }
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

      const items = rows.map(r => ({ ...r, privateNote: ctx.user.role === "admin" ? (r.privateNote ?? "Nota") : null }));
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
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const technicianId = input.technicianId > 0 ? input.technicianId : 0;
      const initialCondition = technicianId > 0 ? "Em uso" : (input.condition === "Manutenção" || input.condition === "Descarte" ? input.condition : "Disponível");
      const res = await db.insert(tools).values({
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
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const { id, technicianId, ...data } = input;
      const current = (await db.select().from(tools).where(eq(tools.id, id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não encontrada." });
      if (technicianId && isUnavailableStockState(current.condition)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Itens em manutenção ou descarte precisam voltar para Disponível antes de serem vinculados." });
      }
      if (current && technicianId !== undefined && technicianId !== current.technicianId) {
        const action = technicianId ? "Atribuído" : "Retirado";
        await db.insert(itemLogs).values({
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
      await db.update(tools).set(updateData).where(eq(tools.id, id));
      return { success: true };
    }),
    setStockState: adminProcedure.input(z.object({
      id: z.number(),
      state: z.enum(STOCK_STATES),
      note: z.string().max(500).optional(),
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const current = (await db.select().from(tools).where(eq(tools.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não encontrada." });
      const note = input.note?.trim();
      const transitionNote = `Estado alterado para ${input.state}${note ? `: ${note}` : ""}`;
      const publicNote = current.publicNote ? `${current.publicNote}\n---\n${transitionNote}` : transitionNote;
      await db.update(tools).set({ technicianId: 0, condition: input.state, publicNote }).where(eq(tools.id, input.id));
      await db.insert(itemLogs).values({ itemType: "tool", itemId: input.id, technicianId: null, action: transitionNote, note: note ?? null });
      return { success: true };
    }),
    returnToTechnician: adminProcedure.input(z.object({
      id: z.number(),
      technicianId: z.number().int().positive(),
      note: z.string().max(500).optional(),
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const current = (await db.select().from(tools).where(eq(tools.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não encontrada." });
      const technician = (await db.select({ id: users.id, role: users.role, active: users.active }).from(users).where(eq(users.id, input.technicianId)).limit(1))[0];
      if (!technician || technician.role !== "user" || technician.active === false) throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione um técnico ativo válido." });
      const note = input.note?.trim();
      const transitionNote = `Retornado ao técnico #${input.technicianId}${note ? `: ${note}` : ""}`;
      const publicNote = current.publicNote ? `${current.publicNote}\n---\n${transitionNote}` : transitionNote;
      await db.update(tools).set({ technicianId: input.technicianId, condition: "Em uso", publicNote }).where(eq(tools.id, input.id));
      await db.insert(itemLogs).values({ itemType: "tool", itemId: input.id, technicianId: input.technicianId, action: "Retornado ao técnico", note: note ?? null });
      return { success: true };
    }),
    requestSwap: protectedProcedure.input(z.object({
      toolId: z.number(),
      reason: z.string().min(2),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const item = (await db.select().from(tools).where(eq(tools.id, input.toolId)).limit(1))[0];
      if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "Ferramenta não encontrada." });
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode solicitar troca desta ferramenta." });
      await db.insert(requests).values({ type: "tool", itemType: "tool", itemId: input.toolId, technicianId: ctx.user.id, reason: input.reason });
      return { success: true };
    }),
    addObservation: protectedProcedure.input(z.object({
      id: z.number(),
      note: z.string().min(1),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const item = (await db.select().from(tools).where(eq(tools.id, input.id)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      const existing = item.publicNote ?? "";
      const updated = existing ? `${existing}\n---\n${ctx.user.name ?? "Técnico"}: ${input.note}` : `${ctx.user.name ?? "Técnico"}: ${input.note}`;
      await db.update(tools).set({ publicNote: updated }).where(eq(tools.id, input.id));
      return { success: true };
    }),
    delete: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await db.delete(tools).where(eq(tools.id, input.id));
      return { success: true };
    }),
  }),

  vehicles: router({
    list: protectedProcedure.input(z.object({
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(20),
      search: z.string().optional(),
      searchId: z.string().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { items: [], total: 0, page: 1, pageSize: 20, hasNextPage: false };
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 20;
      const offset = (page - 1) * pageSize;

      const conditions: any[] = [];
      if (ctx.user && ctx.user.role !== "admin") {
        conditions.push(eq(vehicles.technicianId, ctx.user.id));
      }
      if (input?.search && input.search.trim() !== "") {
        const term = `%${input.search.trim()}%`;
        conditions.push(or(like(vehicles.model, term), like(vehicles.plate, term)));
      }
      if (input?.searchId && input.searchId.trim() !== "") {
        const idNum = parseInt(input.searchId.trim());
        if (!isNaN(idNum)) {
          conditions.push(eq(vehicles.id, idNum));
        }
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

      return {
        items,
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
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const accessToken = nanoid(24);
      const res = await db.insert(vehicles).values({ ...input, accessToken });
      const newId = Number(res[0].insertId);
      if (input.technicianId) {
        await db.insert(itemLogs).values({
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
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const { id, technicianId, ...data } = input;
      const current = (await db.select().from(vehicles).where(eq(vehicles.id, id)).limit(1))[0];
      if (current && technicianId !== undefined && technicianId !== current.technicianId) {
        const action = technicianId ? "Atribuído" : "Retirado";
        await db.insert(itemLogs).values({
          itemType: "vehicle",
          itemId: id,
          technicianId: technicianId || null,
          action,
        });
      }
      const updateData: any = { ...data };
      if (technicianId !== undefined) updateData.technicianId = technicianId;
      await db.update(vehicles).set(updateData).where(eq(vehicles.id, id));
      return { success: true };
    }),
    addNote: protectedProcedure.input(z.object({ id: z.number(), note: z.string().min(1) })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const item = (await db.select().from(vehicles).where(eq(vehicles.id, input.id)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      const existing = item.notes ?? "";
      const updated = existing ? `${existing}\n---\n${ctx.user.name ?? "Usuário"}: ${input.note}` : `${ctx.user.name ?? "Usuário"}: ${input.note}`;
      await db.update(vehicles).set({ notes: updated }).where(eq(vehicles.id, input.id));
      return { success: true };
    }),
    delete: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await db.delete(vehicles).where(eq(vehicles.id, input.id));
      return { success: true };
    }),
    getPhotos: protectedProcedure.input(z.object({ vehicleId: z.number() })).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      // Validate ownership for technicians
      if (ctx.user.role !== "admin") {
        const v = (await db.select().from(vehicles).where(eq(vehicles.id, input.vehicleId)).limit(1))[0];
        if (!v || v.technicianId !== ctx.user.id) return [];
      }
      const { and: andOp } = await import("drizzle-orm");
      const list = await db.select().from(photos).where(andOp(eq(photos.entityType, "vehicle"), eq(photos.entityId, input.vehicleId))).orderBy(desc(photos.createdAt));
      return list.map(p => ({
        ...p,
        url: p.fileKey ? `/manus-storage/${p.fileKey}` : (p.url || ""),
      }));
    }),
    clearNotes: protectedProcedure.input(z.object({ id: z.number() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const item = (await db.select().from(vehicles).where(eq(vehicles.id, input.id)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      await db.update(vehicles).set({ notes: null }).where(eq(vehicles.id, input.id));
      return { success: true };
    }),
    maintenances: protectedProcedure.input(z.object({ vehicleId: z.number() })).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      if (ctx.user.role !== "admin") {
        const v = (await db.select().from(vehicles).where(eq(vehicles.id, input.vehicleId)).limit(1))[0];
        if (!v || v.technicianId !== ctx.user.id) return [];
      }
      return db.select().from(maintenances).where(eq(maintenances.vehicleId, input.vehicleId)).orderBy(desc(maintenances.createdAt));
    }),
    createMaintenance: protectedProcedure.input(z.object({
      vehicleId: z.number(),
      requestNote: z.string().min(2),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      // Validate ownership
      if (ctx.user.role !== "admin") {
        const v = (await db.select().from(vehicles).where(eq(vehicles.id, input.vehicleId)).limit(1))[0];
        if (!v || v.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      }
      const maintenanceResult = await db.insert(maintenances).values({ vehicleId: input.vehicleId, technicianId: ctx.user.id, requestNote: input.requestNote });
      const maintenanceId = Number(maintenanceResult[0].insertId);
      await db.insert(requests).values({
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
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await db.update(maintenances).set({ status: "scheduled", scheduledAt: new Date(input.scheduledAt), location: input.location, serviceDescription: input.serviceDescription }).where(eq(maintenances.id, input.id));
      await db.update(requests).set({ status: "approved" }).where(eq(requests.maintenanceId, input.id));
      return { success: true };
    }),
    completeMaintenance: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await db.update(maintenances).set({ status: "completed" }).where(eq(maintenances.id, input.id));
      await db.update(requests).set({ status: "approved" }).where(eq(requests.maintenanceId, input.id));
      return { success: true };
    }),
    rejectMaintenance: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await db.update(maintenances).set({ status: "rejected" }).where(eq(maintenances.id, input.id));
      await db.update(requests).set({ status: "rejected" }).where(eq(requests.maintenanceId, input.id));
      return { success: true };
    }),
    reviewMaintenance: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await db.update(maintenances).set({ status: "review" }).where(eq(maintenances.id, input.id));
      await db.update(requests).set({ status: "review" }).where(eq(requests.maintenanceId, input.id));
      return { success: true };
    }),
  }),

  onCall: router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return [];
      if (ctx.user.role === "admin") {
        return db.select().from(onCall).orderBy(desc(onCall.day));
      }
      return db.select().from(onCall).where(eq(onCall.technicianId, ctx.user.id)).orderBy(desc(onCall.day));
    }),
    create: adminProcedure.input(z.object({
      technicianId: z.number(),
      day: z.string(),
      shift: z.string().optional(),
      notes: z.string().optional(),
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const scheduleDay = normalizeScheduleDay(input.day);
      if (!scheduleDay) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Informe uma data válida para o sobreaviso." });
      }
      const nearbySchedules = await db.select({ id: onCall.id, technicianId: onCall.technicianId, day: onCall.day }).from(onCall);
      const conflict = findConsecutiveScheduleConflict(nearbySchedules, input.technicianId, scheduleDay);
      if (conflict) {
        throw new TRPCError({ code: "CONFLICT", message: "Este técnico não pode ficar em dias consecutivos de sobreaviso. Escolha outro dia ou outro técnico." });
      }
      await db.insert(onCall).values({ technicianId: input.technicianId, day: scheduleDay, shift: input.shift ?? "Sobreaviso", notes: input.notes ?? null });
      return { success: true };
    }),
    update: adminProcedure.input(z.object({
      id: z.number(),
      technicianId: z.number().optional(),
      day: z.string().optional(),
      shift: z.string().optional(),
      notes: z.string().optional(),
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const current = (await db.select().from(onCall).where(eq(onCall.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "Escala de sobreaviso não encontrada." });

      const nextTechnicianId = input.technicianId ?? current.technicianId;
      const nextDay = input.day ? normalizeScheduleDay(input.day) : new Date(current.day);
      if (!nextDay) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Informe uma data válida para o sobreaviso." });
      }
      const nearbySchedules = await db.select({ id: onCall.id, technicianId: onCall.technicianId, day: onCall.day }).from(onCall);
      const conflict = findConsecutiveScheduleConflict(nearbySchedules, nextTechnicianId, nextDay, [input.id]);
      if (conflict) {
        throw new TRPCError({ code: "CONFLICT", message: "Este técnico não pode ficar em dias consecutivos de sobreaviso. Escolha outro dia ou outro técnico." });
      }

      const { id, day, ...rest } = input;
      const updateData: Record<string, unknown> = { ...rest };
      if (day) updateData.day = nextDay;
      await db.update(onCall).set(updateData).where(eq(onCall.id, id));
      return { success: true };
    }),
    delete: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await db.delete(onCall).where(eq(onCall.id, input.id));
      return { success: true };
    }),
    addNote: protectedProcedure.input(z.object({ id: z.number(), note: z.string().min(1) })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const item = (await db.select().from(onCall).where(eq(onCall.id, input.id)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      const existing = item.notes ?? "";
      const updated = existing ? `${existing}\n---\n${ctx.user.name ?? "Técnico"}: ${input.note}` : `${ctx.user.name ?? "Técnico"}: ${input.note}`;
      await db.update(onCall).set({ notes: updated }).where(eq(onCall.id, input.id));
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
      const item = (await db.select().from(onCall).where(eq(onCall.id, input.onCallId)).limit(1))[0];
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
        swapWithTechnicianId = input.swapWithTechnicianId;
      }

      await db.insert(requests).values({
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

      const request = (await db.select().from(requests).where(eq(requests.id, input.requestId)).limit(1))[0];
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
        ? (await db.select().from(onCall).where(eq(onCall.id, request.itemId)).limit(1))[0]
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
        swapWithTechnicianId = input.swapWithTechnicianId;
      }

      await db.update(requests).set({
        reason: input.reason.trim(),
        targetDate,
        swapWithTechnicianId,
        updatedAt: new Date(),
      }).where(eq(requests.id, input.requestId));

      return { success: true, mode: input.mode };
    }),
    swapRequests: protectedProcedure.query(async ({ ctx }) => {
      const db = await getDb();
      if (!db) return [];
      if (ctx.user.role === "admin") {
        return db.select().from(requests).where(eq(requests.type, "oncall")).orderBy(desc(requests.createdAt));
      }
      return db.select().from(requests).where(and(eq(requests.type, "oncall"), eq(requests.technicianId, ctx.user.id))).orderBy(desc(requests.createdAt));
    }),
  }),

  epis: router({
    list: protectedProcedure.input(z.object({
      page: z.number().int().min(1).default(1),
      pageSize: z.number().int().min(1).max(100).default(20),
      search: z.string().optional(),
      searchId: z.string().optional(),
    }).optional()).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { items: [], total: 0, page: 1, pageSize: 20, hasNextPage: false };
      const page = input?.page ?? 1;
      const pageSize = input?.pageSize ?? 20;
      const offset = (page - 1) * pageSize;

      const conditions: any[] = [];
      if (ctx.user.role !== "admin") {
        conditions.push(eq(epis.technicianId, ctx.user.id));
      }
      if (input?.search && input.search.trim() !== "") {
        const term = `%${input.search.trim()}%`;
        conditions.push(like(epis.name, term));
      }
      if (input?.searchId && input.searchId.trim() !== "") {
        const idNum = parseInt(input.searchId.trim());
        if (!isNaN(idNum)) {
          conditions.push(eq(epis.id, idNum));
        }
      }

      const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
      const countRes = whereClause
        ? await db.select({ count: sql<number>`count(*)` }).from(epis).where(whereClause)
        : await db.select({ count: sql<number>`count(*)` }).from(epis);
      const total = Number(countRes[0]?.count || 0);

      const baseQuery = db.select().from(epis);
      const items = whereClause
        ? await baseQuery.where(whereClause).orderBy(desc(epis.createdAt)).limit(pageSize).offset(offset)
        : await baseQuery.orderBy(desc(epis.createdAt)).limit(pageSize).offset(offset);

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
      status: z.string().optional(),
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const techId = input.technicianId && input.technicianId > 0 ? input.technicianId : 0;
      const defaultStatus = techId > 0 ? (input.status ?? "Em uso") : "Disponível";
      const res = await db.insert(epis).values({
        technicianId: techId,
        name: input.name,
        status: defaultStatus,
        note: null,
      });
      const newId = Number(res[0].insertId);
      if (techId > 0) {
        await db.insert(itemLogs).values({
          itemType: "epi",
          itemId: newId,
          technicianId: techId,
          action: "Atribuído",
        });
      } else {
        await db.insert(itemLogs).values({
          itemType: "epi",
          itemId: newId,
          technicianId: null,
          action: "Cadastrado no estoque",
        });
      }
      return { success: true };
    }),
    update: protectedProcedure.input(z.object({ id: z.number(), name: z.string().min(2).optional(), technicianId: z.number().optional(), note: z.string().optional(), status: z.string().optional() })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const item = (await db.select().from(epis).where(eq(epis.id, input.id)).limit(1))[0];
      if (!item) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado." });
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Sem permissão." });
      const { id, technicianId, ...data } = input;
      if (technicianId && isUnavailableStockState(item.status)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Itens em manutenção ou descarte precisam voltar para Disponível antes de serem vinculados." });
      }
      if (technicianId !== undefined && technicianId !== item.technicianId) {
        const action = technicianId ? "Atribuído" : "Retirado";
        await db.insert(itemLogs).values({
          itemType: "epi",
          itemId: id,
          technicianId: technicianId || null,
          action,
        });
      }
      const updateData: Record<string, unknown> = { ...data };
      if (technicianId !== undefined) {
        updateData.technicianId = technicianId;
        if (technicianId > 0) updateData.status = "Em uso";
        else if (!isUnavailableStockState(input.status ?? item.status)) updateData.status = "Disponível";
      }
      await db.update(epis).set(updateData).where(eq(epis.id, id));
      return { success: true };
    }),
    setStockState: adminProcedure.input(z.object({
      id: z.number(),
      state: z.enum(STOCK_STATES),
      note: z.string().max(500).optional(),
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const current = (await db.select().from(epis).where(eq(epis.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado." });
      const note = input.note?.trim();
      const transitionNote = `Estado alterado para ${input.state}${note ? `: ${note}` : ""}`;
      const updatedNote = current.note ? `${current.note}\n---\n${transitionNote}` : transitionNote;
      await db.update(epis).set({ technicianId: 0, status: input.state, note: updatedNote }).where(eq(epis.id, input.id));
      await db.insert(itemLogs).values({ itemType: "epi", itemId: input.id, technicianId: null, action: transitionNote, note: note ?? null });
      return { success: true };
    }),
    returnToTechnician: adminProcedure.input(z.object({
      id: z.number(),
      technicianId: z.number().int().positive(),
      note: z.string().max(500).optional(),
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const current = (await db.select().from(epis).where(eq(epis.id, input.id)).limit(1))[0];
      if (!current) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado." });
      const technician = (await db.select({ id: users.id, role: users.role, active: users.active }).from(users).where(eq(users.id, input.technicianId)).limit(1))[0];
      if (!technician || technician.role !== "user" || technician.active === false) throw new TRPCError({ code: "BAD_REQUEST", message: "Selecione um técnico ativo válido." });
      const note = input.note?.trim();
      const transitionNote = `Retornado ao técnico #${input.technicianId}${note ? `: ${note}` : ""}`;
      const updatedNote = current.note ? `${current.note}\n---\n${transitionNote}` : transitionNote;
      await db.update(epis).set({ technicianId: input.technicianId, status: "Em uso", note: updatedNote }).where(eq(epis.id, input.id));
      await db.insert(itemLogs).values({ itemType: "epi", itemId: input.id, technicianId: input.technicianId, action: "Retornado ao técnico", note: note ?? null });
      return { success: true };
    }),
    delete: adminProcedure.input(z.object({ id: z.number() })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      await db.delete(epis).where(eq(epis.id, input.id));
      return { success: true };
    }),
    requestSwap: protectedProcedure.input(z.object({
      epiId: z.number(),
      reason: z.string().min(2),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const item = (await db.select().from(epis).where(eq(epis.id, input.epiId)).limit(1))[0];
      if (!item) throw new Error("NOT_FOUND");
      if (ctx.user.role !== "admin" && item.technicianId !== ctx.user.id) throw new Error("FORBIDDEN");
      await db.insert(requests).values({
        type: "epi",
        technicianId: ctx.user.id,
        reason: input.reason,
        itemType: "epi",
        itemId: input.epiId,
      });
      await db.update(epis).set({ status: "Troca solicitada" }).where(eq(epis.id, input.epiId));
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
      if (ctx.user.role !== "admin") {
        conditions.push(eq(requests.technicianId, ctx.user.id));
      } else if (input?.technicianId) {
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
        conditions.push(or(like(requests.reason, queryTerm), like(requests.responseNote, queryTerm)));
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
      if (ctx.user.role !== "admin") {
        baseConditionsNoStatus.push(eq(requests.technicianId, ctx.user.id));
      } else if (input?.technicianId) {
        baseConditionsNoStatus.push(eq(requests.technicianId, input.technicianId));
      }
      if (input?.type && input.type !== "all") {
        baseConditionsNoStatus.push(eq(requests.type, input.type as any));
      }
      if (input?.search && input.search.trim() !== "") {
        const queryTerm = `%${input.search.trim()}%`;
        baseConditionsNoStatus.push(or(like(requests.reason, queryTerm), like(requests.responseNote, queryTerm)));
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

      return {
        items,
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
      await db.insert(requests).values({ ...input, technicianId: ctx.user.id });
      return { success: true };
    }),
    updateStatus: adminProcedure.input(z.object({
      id: z.number(),
      status: z.enum(["approved", "rejected", "review"]),
      resolutionDestination: z.enum(["descarte", "manutencao"]).optional(),
      responseNote: z.string().optional(),
    })).mutation(async ({ input }) => {
      const db = await getDb();
      if (!db) return { success: false };
      const existing = (await db.select().from(requests).where(eq(requests.id, input.id)).limit(1))[0];
      if (!existing) throw new TRPCError({ code: "NOT_FOUND", message: "Solicitação não encontrada." });

      const isOnCallRequest = existing.type === "oncall";
      if (isOnCallRequest && (input.status === "review" || input.resolutionDestination)) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Trocas de sobreaviso aceitam apenas aprovação ou recusa." });
      }

      let onCallPlan:
        | { mode: "cancel"; sourceSchedule: typeof onCall.$inferSelect }
        | { mode: "swap"; targetDay: Date; targetTechnicianId: number; sourceSchedule: typeof onCall.$inferSelect; targetSchedule: typeof onCall.$inferSelect }
        | null = null;

      if (isOnCallRequest && input.status === "approved") {
        const sourceSchedule = (await db.select().from(onCall)
          .where(existing.itemId ? eq(onCall.id, existing.itemId) : eq(onCall.technicianId, existing.technicianId))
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
          const targetSchedules = await db.select().from(onCall).where(and(gte(onCall.day, targetDayStart), lt(onCall.day, targetDayEnd)));
          const conflictingSchedules = targetSchedules.filter((schedule) => schedule.id !== sourceSchedule.id);
          if (conflictingSchedules.length > 1) {
            throw new TRPCError({ code: "CONFLICT", message: `A data ${formatUtcDate(targetDay)} já possui dois técnicos escalados. Escolha outra data para a inversão.` });
          }
          const targetSchedule = conflictingSchedules.find((schedule) => schedule.technicianId === existing.swapWithTechnicianId);
          if (!targetSchedule) {
            throw new TRPCError({ code: "BAD_REQUEST", message: "O técnico selecionado não possui escala na data indicada para inverter." });
          }

          const allSchedules = await db.select({ id: onCall.id, technicianId: onCall.technicianId, day: onCall.day }).from(onCall);
          const targetTechnicianConflict = findConsecutiveScheduleConflict(allSchedules, existing.swapWithTechnicianId, sourceSchedule.day, [sourceSchedule.id, targetSchedule.id]);
          const sourceTechnicianConflict = findConsecutiveScheduleConflict(allSchedules, sourceSchedule.technicianId, targetDay, [sourceSchedule.id, targetSchedule.id]);
          if (targetTechnicianConflict || sourceTechnicianConflict) {
            throw new TRPCError({ code: "CONFLICT", message: "A inversão criaria dias consecutivos de sobreaviso para um dos técnicos. Escolha outra data." });
          }

          onCallPlan = { mode: "swap", targetDay, targetTechnicianId: existing.swapWithTechnicianId, sourceSchedule, targetSchedule };
        }
      }

      await db.update(requests).set({
        status: input.status,
        resolutionDestination: input.resolutionDestination || null,
        responseNote: input.responseNote,
      }).where(eq(requests.id, input.id));

      if (existing.type === "maintenance" && existing.maintenanceId) {
        const maintenanceStatus = input.status === "approved" ? "scheduled" : input.status;
        await db.update(maintenances).set({ status: maintenanceStatus }).where(eq(maintenances.id, existing.maintenanceId));
      }

      if (onCallPlan?.mode === "cancel") {
        await db.delete(onCall).where(eq(onCall.id, onCallPlan.sourceSchedule.id));
      } else if (onCallPlan?.mode === "swap") {
        const { targetDay, targetTechnicianId, sourceSchedule, targetSchedule } = onCallPlan;
        const approvalNote = `Inversão de sobreaviso aprovada na solicitação #${existing.id} para ${formatUtcDate(targetDay)}`;
        const appendNote = (current: string | null | undefined) => current ? `${current}\n---\n${approvalNote}` : approvalNote;
        await db.update(onCall).set({ technicianId: targetTechnicianId, notes: appendNote(sourceSchedule.notes) }).where(eq(onCall.id, sourceSchedule.id));
        await db.update(onCall).set({ technicianId: existing.technicianId, notes: appendNote(targetSchedule.notes) }).where(eq(onCall.id, targetSchedule.id));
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
          const item = (await db.select({ publicNote: tools.publicNote }).from(tools).where(eq(tools.id, targetItemId)).limit(1))[0];
          const updatedNote = item?.publicNote ? `${item.publicNote}\n---\n${input.responseNote || noteToAdd}` : (input.responseNote || noteToAdd);
          await db.update(tools).set({ technicianId: 0, condition: destLabel, publicNote: updatedNote }).where(eq(tools.id, targetItemId));
          await db.insert(itemLogs).values({ itemType: "tool", itemId: targetItemId, technicianId: null, action: `Aprovado e movido para ${destLabel}`, note: input.responseNote || null });
        } else if (targetItemId && targetItemType === "epi") {
          const item = (await db.select({ note: epis.note }).from(epis).where(eq(epis.id, targetItemId)).limit(1))[0];
          const updatedNote = item?.note ? `${item.note}\n---\n${input.responseNote || noteToAdd}` : (input.responseNote || noteToAdd);
          await db.update(epis).set({ technicianId: 0, status: destLabel, note: updatedNote }).where(eq(epis.id, targetItemId));
          await db.insert(itemLogs).values({ itemType: "epi", itemId: targetItemId, technicianId: null, action: `Aprovado e movido para ${destLabel}`, note: input.responseNote || null });
        }
      }

      const statusLabel = input.status === "approved" ? `aprovada (${input.resolutionDestination || 'geral'})` : input.status === "rejected" ? "recusada" : "colocada em análise";
      return { success: true };
    }),
  }),

  photos: router({
    upload: protectedProcedure.input(z.object({
      entityType: z.enum(["vehicle", "maintenance", "epi"]),
      entityId: z.number().int().positive(),
      fileName: z.string().trim().min(1).max(180).refine(name => !name.includes("/") && !name.includes("\\"), "Nome de arquivo inválido."),
      mimeType: z.string().regex(/^image\//, "Apenas imagens são aceitas."),
      base64: z.string().min(32).max(12_000_000),
      caption: z.string().max(255).optional(),
    })).mutation(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Banco de dados indisponível." });

      if (input.entityType === "vehicle") {
        const vehicle = (await db.select({ technicianId: vehicles.technicianId }).from(vehicles).where(eq(vehicles.id, input.entityId)).limit(1))[0];
        if (!vehicle) throw new TRPCError({ code: "NOT_FOUND", message: "Veículo não encontrado." });
        if (ctx.user.role !== "admin" && vehicle.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode anexar fotos neste veículo." });
      } else if (input.entityType === "maintenance") {
        const maintenance = (await db.select({ technicianId: maintenances.technicianId }).from(maintenances).where(eq(maintenances.id, input.entityId)).limit(1))[0];
        if (!maintenance) throw new TRPCError({ code: "NOT_FOUND", message: "Manutenção não encontrada." });
        if (ctx.user.role !== "admin" && maintenance.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode anexar fotos nesta manutenção." });
      } else {
        const epi = (await db.select({ technicianId: epis.technicianId }).from(epis).where(eq(epis.id, input.entityId)).limit(1))[0];
        if (!epi) throw new TRPCError({ code: "NOT_FOUND", message: "EPI não encontrado." });
        if (ctx.user.role !== "admin" && epi.technicianId !== ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "Você não pode anexar fotos neste EPI." });
      }

      const buffer = Buffer.from(input.base64, "base64");
      const storageMimeType = input.mimeType.trim().toLowerCase() === "image/jpg" ? "image/jpeg" : input.mimeType.trim().toLowerCase();
      const result = await storagePut(`${ctx.user.id}/${input.entityType}/${Date.now()}-${input.fileName}`, buffer, storageMimeType);
      await db.insert(photos).values({ entityType: input.entityType, entityId: input.entityId, url: result.url, fileKey: result.key, caption: input.caption || null });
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
    list: protectedProcedure.input(z.object({ entityType: z.enum(["vehicle", "maintenance", "epi"]), entityId: z.number().int().positive() })).query(async ({ input, ctx }) => {
      const db = await getDb();
      if (!db) return [];
      if (input.entityType === "vehicle") {
        const vehicle = (await db.select({ technicianId: vehicles.technicianId }).from(vehicles).where(eq(vehicles.id, input.entityId)).limit(1))[0];
        if (!vehicle || (ctx.user.role !== "admin" && vehicle.technicianId !== ctx.user.id)) return [];
      } else if (input.entityType === "maintenance") {
        const maintenance = (await db.select({ technicianId: maintenances.technicianId }).from(maintenances).where(eq(maintenances.id, input.entityId)).limit(1))[0];
        if (!maintenance || (ctx.user.role !== "admin" && maintenance.technicianId !== ctx.user.id)) return [];
      } else {
        const epi = (await db.select({ technicianId: epis.technicianId }).from(epis).where(eq(epis.id, input.entityId)).limit(1))[0];
        if (!epi || (ctx.user.role !== "admin" && epi.technicianId !== ctx.user.id)) return [];
      }
      const list = await db.select().from(photos).where(and(eq(photos.entityType, input.entityType), eq(photos.entityId, input.entityId))).orderBy(desc(photos.createdAt));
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
