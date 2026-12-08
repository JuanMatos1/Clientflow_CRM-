// Operator-only bootstrap; no public HTTP entry exports this operation.
import { prisma } from "../../db/src/index";
import { randomToken, tokenHash } from "./password";
import { isLocalTestAccount, LOCAL_TEST_ACCOUNTS, LOCAL_WEBSITE_TEST_ACCOUNTS } from "./test-accounts";

export async function bootstrapMainDeveloper(rawEmail: string, rawName: string) {
  const email = rawEmail.trim().toLowerCase();
  const name = rawName.trim();
  const shared = [...Object.values(LOCAL_TEST_ACCOUNTS), ...LOCAL_WEBSITE_TEST_ACCOUNTS];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 100 || shared.some(account => account.email === email)) {
    throw new Error("Use a private email and a name of 1–100 characters.");
  }
  const token = randomToken();
  return prisma.$transaction(async tx => {
    const main = await tx.user.findFirst({ where: { isMainDeveloper: true } });
    if (main) {
      if (main.email !== email) throw new Error("A different main developer already exists.");
      if (main.mustChangePassword) {
        const changed = await tx.user.updateMany({ where: { id: main.id, mustChangePassword: true, setupTokenHash: main.setupTokenHash },
          data: { setupTokenHash: tokenHash(token), temporaryExpiresAt: new Date(Date.now() + 86400_000) } });
        if (!changed.count) throw new Error("Account activation changed; retry without replacing its password.");
        await tx.session.deleteMany({ where: { userId: main.id } });
        await tx.developerAccountEvent.create({ data: { actorId: main.id, targetId: main.id, action: "SETUP_REGENERATED" } });
        return { userId: main.id, setupPath: `/setup-password#token=${token}`, alreadyMain: true };
      }
      return { userId: main.id, setupPath: null, alreadyMain: true };
    }
    const existing = await tx.user.findFirst({ where: { OR: [{ email: { equals: email, mode: "insensitive" } }, { username: { equals: email, mode: "insensitive" } }] } });
    if (existing && (!existing.isDeveloper || isLocalTestAccount(existing.id))) throw new Error("Existing nondeveloper or shared accounts cannot be claimed.");
    if (!existing && await tx.employee.findFirst({ where: { email: { equals: email, mode: "insensitive" } } })) throw new Error("An existing employee uses this identity.");
    const user = existing
      ? await tx.user.update({ where: { id: existing.id }, data: { isMainDeveloper: true } })
      : await tx.user.create({ data: { email, name, isDeveloper: true, isMainDeveloper: true, mustChangePassword: true,
          setupTokenHash: tokenHash(token), temporaryExpiresAt: new Date(Date.now() + 86400_000) } });
    await tx.session.deleteMany({ where: { userId: user.id } });
    const grants = await tx.business.findMany({ where: { developerAccess: { some: {} } }, select: { id: true } });
    await tx.developerBusinessAccess.createMany({ data: grants.map(b => ({ businessId: b.id, developerId: user.id })), skipDuplicates: true });
    await tx.developerAccountEvent.create({ data: { actorId: user.id, targetId: user.id, action: "MAIN_BOOTSTRAP" } });
    return { userId: user.id, setupPath: existing ? null : `/setup-password#token=${token}`, alreadyMain: false };
  }, { timeout: 30_000 });
}
