// Private main-developer directory and transactional account invitations.
import { z } from "zod";
import { prisma, type Prisma } from "../../db/src/index";
import { randomToken, tokenHash } from "../../auth/src/password";
import { isLocalTestAccount, LOCAL_TEST_ACCOUNTS, LOCAL_WEBSITE_TEST_ACCOUNTS } from "../../auth/src/test-accounts";
import { DomainError } from "./errors";

export const CreateDeveloperAccount = z.object({ name: z.string().trim().min(1).max(100), email: z.string().trim().toLowerCase().email().max(254) }).strict();
const sharedAccounts = [...Object.values(LOCAL_TEST_ACCOUNTS), ...LOCAL_WEBSITE_TEST_ACCOUNTS];
const sharedIds = sharedAccounts.map(account => account.id);
const missing = () => new DomainError("NOT_FOUND", "Resource not found");

export async function requireMainDeveloper(actorId: string, tx: Prisma.TransactionClient = prisma) {
  if (isLocalTestAccount(actorId)) throw missing();
  const actor = await tx.user.findFirst({ where: { id: actorId, isDeveloper: true, isMainDeveloper: true, mustChangePassword: false } });
  if (!actor) throw missing();
  return actor;
}

export async function canManageDevelopers(actorId: string) {
  if (isLocalTestAccount(actorId)) return false;
  return Boolean(await prisma.user.findFirst({ where: { id: actorId, isDeveloper: true, isMainDeveloper: true, mustChangePassword: false }, select: { id: true } }));
}

export async function listDeveloperAccounts(actorId: string) {
  await requireMainDeveloper(actorId);
  const users = await prisma.user.findMany({ where: { isDeveloper: true, id: { notIn: sharedIds } },
    select: { id: true, name: true, email: true, isMainDeveloper: true, mustChangePassword: true, temporaryExpiresAt: true }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
  return users.map(({ mustChangePassword, temporaryExpiresAt, ...user }) => ({ ...user,
    state: !mustChangePassword ? "ACTIVE" : temporaryExpiresAt && temporaryExpiresAt > new Date() ? "PENDING" : "EXPIRED" }));
}

export async function createDeveloperAccount(actorId: string, input: z.input<typeof CreateDeveloperAccount>) {
  await requireMainDeveloper(actorId);
  const value = CreateDeveloperAccount.parse(input);
  if (sharedAccounts.some(account => account.email === value.email)) throw new DomainError("CONFLICT", "Shared test identities cannot be private developer accounts.");
  const token = randomToken();
  const expiresAt = new Date(Date.now() + 86400_000);
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${actorId} FOR UPDATE`;
    await requireMainDeveloper(actorId, tx);
    const existing = await tx.user.findFirst({ where: { OR: [{ email: { equals: value.email, mode: "insensitive" } }, { username: { equals: value.email, mode: "insensitive" } }, { employees: { some: { email: { equals: value.email, mode: "insensitive" } } } }] } });
    if (existing || await tx.employee.findFirst({ where: { email: { equals: value.email, mode: "insensitive" } } })) throw new DomainError("CONFLICT", "An existing identity uses this email. No account was changed.");
    const target = await tx.user.create({ data: { ...value, isDeveloper: true, mustChangePassword: true, setupTokenHash: tokenHash(token), temporaryExpiresAt: expiresAt } });
    const grants = await tx.developerBusinessAccess.findMany({ where: { developerId: actorId }, select: { businessId: true } });
    await tx.developerBusinessAccess.createMany({ data: grants.map(grant => ({ ...grant, developerId: target.id })), skipDuplicates: true });
    await tx.developerAccountEvent.create({ data: { actorId, targetId: target.id, action: "CREATED" } });
    return { id: target.id, email: target.email, setupPath: `/setup-password#token=${token}`, expiresAt };
  }, { timeout: 30_000 });
}

export async function regenerateDeveloperSetup(actorId: string, targetId: string) {
  await requireMainDeveloper(actorId);
  if (isLocalTestAccount(targetId)) throw missing();
  const token = randomToken();
  const expiresAt = new Date(Date.now() + 86400_000);
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${actorId} FOR UPDATE`;
    await requireMainDeveloper(actorId, tx);
    const target = await tx.user.findFirst({ where: { id: targetId, isDeveloper: true, mustChangePassword: true } });
    if (!target) throw missing();
    const claimed = await tx.user.updateMany({ where: { id: target.id, mustChangePassword: true, setupTokenHash: target.setupTokenHash }, data: { passwordHash: null, setupTokenHash: tokenHash(token), temporaryExpiresAt: expiresAt, temporaryConsumedAt: null } });
    if (!claimed.count) throw missing();
    await tx.session.deleteMany({ where: { userId: target.id } });
    await tx.developerAccountEvent.create({ data: { actorId, targetId, action: "SETUP_REGENERATED" } });
    return { id: target.id, email: target.email, setupPath: `/setup-password#token=${token}`, expiresAt };
  }, { timeout: 30_000 });
}
