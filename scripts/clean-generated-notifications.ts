// Local, explicit cleanup of browser-verification and simulated billing alerts.
// Archives selected alerts before deletion; never removes source conversations or accounts.
import { writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prisma, LOCAL_DEV_URL, type Prisma } from "../packages/db/src/index";
import { LOCAL_TEST_ACCOUNTS } from "../packages/auth/src/test-accounts";
import { WEBSITE_TEMPLATES } from "../packages/domain/src/website-templates";

const billingTypes = ["PAYMENT_SUCCEEDED", "PAYMENT_FAILED", "PLAN_CHANGED", "CANCELLATION_SCHEDULED", "SUBSCRIPTION_CANCELED", "RENEWAL_RESUMED"];
const developerId = LOCAL_TEST_ACCOUNTS.developer.id;
const granted = { developerAccess: { some: { developerId, developer: { isDeveloper: true, mustChangePassword: false } } } };
try {
  const url = new URL(process.env.DATABASE_URL ?? LOCAL_DEV_URL);
  if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(url.hostname) || url.port !== "15432")
    throw new Error("Cleanup requires the local development database on port 15432.");
  const result = await prisma.$transaction(async tx => {
    const businesses = await tx.business.findMany({ where: granted, select: { id: true, name: true, websiteTemplate: true,
      employees: { where: { role: "OWNER" }, select: { user: { select: { email: true } } } } } });
    const fixtures = businesses.filter(business => /^Browser Inquiry Studio \d+$/.test(business.name)
      && business.employees.some(employee => /^browser-inquiry-\d+@example\.test$/.test(employee.user.email ?? ""))).map(business => business.id);
    const where: Prisma.WorkspaceNotificationWhereInput = { business: granted,
      OR: [{ businessId: { in: fixtures } }, { type: { in: billingTypes } }] };
    const workspace = await tx.workspaceNotification.findMany({ where });
    const legacy = await tx.developerNotification.findMany({ where: { business: granted, businessId: { in: fixtures } } });
    const renames = businesses.filter(business => /^sample business$/i.test(business.name.trim())).map(business => ({
      id: business.id, before: business.name, after: WEBSITE_TEMPLATES[business.websiteTemplate ?? "CONTACT"].name,
    }));
    const summary = { generatedBusinesses: fixtures.length, workspaceAlerts: workspace.length, developerAlerts: legacy.length, renames };
    if (!process.argv.includes("--apply")) return { ...summary, applied: false };
    const renamedAlerts = await tx.workspaceNotification.findMany({ where: { businessId: { in: renames.map(item => item.id) }, business: granted } });
    const backup = join(tmpdir(), `clientflow-notifications-${Date.now()}.json`);
    await writeFile(backup, JSON.stringify({ workspace, legacy, renames, renamedAlerts }, null, 2), { flag: "wx" });
    await tx.workspaceNotification.deleteMany({ where: { AND: [where, { id: { in: workspace.map(item => item.id) } }] } });
    await tx.developerNotification.deleteMany({ where: { business: granted, id: { in: legacy.map(item => item.id) } } });
    for (const rename of renames) {
      await tx.business.updateMany({ where: { id: rename.id, name: rename.before, ...granted }, data: { name: rename.after } });
      for (const alert of renamedAlerts.filter(item => item.businessId === rename.id && item.message.startsWith(`${rename.before}:`))) {
        await tx.workspaceNotification.updateMany({ where: { id: alert.id, business: granted }, data: { message: rename.after + alert.message.slice(rename.before.length) } });
      }
    }
    return { ...summary, applied: true, backup };
  });
  console.log(JSON.stringify(result, null, 2));
} finally { await prisma.$disconnect(); }
