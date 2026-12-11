/*
 * Code guide: packages/domain/src/local-test-accounts.ts
 * Local login fixture setup, called only for the documented development test emails. Upserts fixed identities
 * and a template-branded business without resetting custom details/passwords. It does not reconstruct every restored
 * sample website.
 */
/*
 * Import connection: @project/db -> packages/db/src/index.ts.
 * prisma: Shared database client from packages/db; queries reach PostgreSQL or the configured embedded test
 * database. Defined in packages/db/src/client.ts.
 */
import { prisma, type Prisma } from "@project/db";
/*
 * Import connection: @project/auth/password -> packages/auth/src/password.ts.
 * hashPassword: Creates a random salt and derives a scrypt key. Returns a stored hash format, never the
 * plaintext password.
 */
import { hashPassword } from "@project/auth/password";
import { demoAccountsEnabled } from "../../auth/src/demo-policy";
/*
 * Import connection: @project/auth/test-accounts -> packages/auth/src/test-accounts.ts.
 * LOCAL_TEST_ACCOUNTS: Fixed development-only developer/teammate/owner identifiers and display information.
 * LOCAL_TEST_PASSWORD: Intentionally public synthetic password for the local test identities; not a
 * production credential.
 */
import { LOCAL_TEST_ACCOUNTS, LOCAL_WEBSITE_TEST_ACCOUNTS, LOCAL_TEST_PASSWORD } from "@project/auth/test-accounts";
import { WEBSITE_TEMPLATE_KEYS, WEBSITE_TEMPLATES } from "./website-templates";
import { createPendingDemoSubscription, simulateSubscription } from "./demo-subscriptions";

// This fixed fixture is never an arbitrary account registration endpoint.
/*
 * Development-only, idempotent creation of fixed developer/owner fixtures and a template-branded business. Existing
 * passwords and existing business details are not reset.
 */
export async function ensureLocalTestAccounts(email: string) {
  if (!demoAccountsEnabled()) return;
  const websiteAccount = LOCAL_WEBSITE_TEST_ACCOUNTS.find(account => account.email === email);
  if (websiteAccount) {
    await ensureLocalTestAccounts(LOCAL_TEST_ACCOUNTS.developer.email);
    await ensureWebsiteTestAccount(websiteAccount);
    return;
  }
  if (!demoAccountsEnabled() || !Object.values(LOCAL_TEST_ACCOUNTS).some(account => account.email === email)) return;
  const passwordHash = await hashPassword(LOCAL_TEST_PASSWORD);
  let activateSubscription = false;
  await prisma.$transaction(async tx => {
    for (const [role, account] of Object.entries(LOCAL_TEST_ACCOUNTS)) {
      await tx.user.upsert({ where: { id: account.id }, update: {}, create: {
        ...account, passwordHash, isDeveloper: role !== "owner",
      } });
    }
    const owner = LOCAL_TEST_ACCOUNTS.owner;
    const template = WEBSITE_TEMPLATE_KEYS[Math.floor(Math.random() * WEBSITE_TEMPLATE_KEYS.length)];
    const business = await tx.business.upsert({ where: { id: "local-test-business" }, update: {}, create: {
      id: "local-test-business", name: WEBSITE_TEMPLATES[template].name, description: WEBSITE_TEMPLATES[template].description, websiteTemplate: template,
      business_type: "OTHER", email: "hello@sample-business.test", phone_number: "2125550142",
      employees: { create: { user_id: owner.id, first_name: "Test", last_name: "Owner", email: owner.email,
        phone_number: "2125550142", role: "OWNER", hire_date: new Date() } },
    } });
    if (business.websiteTemplate === null) {
      await tx.business.update({
        where: { id: business.id },
        data: { websiteTemplate: template },
      });
    }
    if (/^sample business$/i.test(business.name.trim())) {
      await tx.business.update({ where: { id: business.id }, data: { name: WEBSITE_TEMPLATES[business.websiteTemplate ?? template].name } });
    }
    const [locationCount, serviceCount, businessHoursCount, staffCount] = await Promise.all([
      tx.location.count({ where: { business_id: business.id } }),
      tx.service.count({ where: { business_id: business.id } }),
      tx.businessHoursInterval.count({ where: { businessId: business.id } }),
      tx.bookingStaff.count({ where: { businessId: business.id } }),
    ]);
    if (locationCount === 0 && serviceCount === 0 && businessHoursCount === 0 && staffCount === 0) {
      await tx.location.create({
        data: {
          business_id: business.id,
          name: "Sample location",
          address: "100 Example Street",
        },
      });
      await tx.service.create({
        data: {
          business_id: business.id,
          name: "Sample appointment",
          category: "General",
          description: "A sample service for testing online bookings.",
          duration_minutes: 30,
          base_price: 0,
          is_Active: true,
        },
      });
      const weekdays = [1, 2, 3, 4, 5];
      await tx.businessHoursInterval.createMany({
        data: weekdays.map(dayOfWeek => ({
          businessId: business.id,
          dayOfWeek,
          startTime: "09:00",
          endTime: "17:00",
        })),
      });
      const staff = await tx.bookingStaff.create({
        data: { businessId: business.id, name: "Sample team member" },
      });
      await tx.bookingStaffHours.createMany({
        data: weekdays.map(dayOfWeek => ({
          bookingStaffId: staff.id,
          dayOfWeek,
          startTime: "09:00",
          endTime: "17:00",
        })),
      });
    }
    const developers = await tx.user.findMany({ where: { isDeveloper: true }, select: { id: true } });
    await tx.developerBusinessAccess.createMany({ data: developers.map(developer => ({ developerId: developer.id, businessId: business.id })), skipDuplicates: true });
    const businesses = await tx.business.findMany({ where: { developerAccess: { some: {} } }, select: { id: true } });
    for (const developer of [LOCAL_TEST_ACCOUNTS.developer, LOCAL_TEST_ACCOUNTS.teammate]) {
      await tx.developerBusinessAccess.createMany({ data: businesses.map(item => ({ developerId: developer.id, businessId: item.id })), skipDuplicates: true });
    }
    await tx.$queryRaw`SELECT "id" FROM "Business" WHERE "id" = ${business.id} FOR UPDATE`;
    if (!await tx.demoSubscription.findUnique({ where: { businessId: business.id } })) {
      await createPendingDemoSubscription(tx, business.id, LOCAL_TEST_ACCOUNTS.developer.id, "CRM");
      activateSubscription = true;
    }
  });
  if (activateSubscription) await simulateSubscription(LOCAL_TEST_ACCOUNTS.developer.id, {
    businessId: "local-test-business", scenario: "PAY_SUCCESS", plan: "CRM", expectedVersion: 0,
  });
  if (email === LOCAL_TEST_ACCOUNTS.developer.email || email === LOCAL_TEST_ACCOUNTS.teammate.email) {
    for (const account of LOCAL_WEBSITE_TEST_ACCOUNTS.filter(item => item.template === "SALON" || item.template === "BARBERSHOP")) {
      await ensureWebsiteTestAccount(account);
    }
  }
}

async function ensureDemoAppointments(tx: Prisma.TransactionClient, businessId: string, template: string) {
  if (!demoAccountsEnabled() || !["SALON", "BARBERSHOP"].includes(template) || businessId !== `local-website-example-${template.toLowerCase()}`) return;
  const owner = LOCAL_WEBSITE_TEST_ACCOUNTS.find(item => item.template === template)!;
  const business = await tx.business.findFirst({ where: { id: businessId, websiteTemplate: owner.template,
    employees: { some: { user_id: owner.id, role: "OWNER", is_active: true } } }, select: { id: true } });
  if (!business) return;
  const counts = await Promise.all([tx.location.count({ where: { business_id: businessId } }),
    tx.service.count({ where: { business_id: businessId } }), tx.businessHoursInterval.count({ where: { businessId } }),
    tx.bookingStaff.count({ where: { businessId } })]);
  if (counts.some(Boolean)) return;
  await tx.location.create({ data: { business_id: businessId, name: "Demo studio", address: "100 Fictional Street" } });
  await tx.service.create({ data: { business_id: businessId, name: "Demo haircut", description: "Fictional demo appointment", category: "Hair", duration_minutes: 30, base_price: 0, is_Active: true } });
  const staff = await tx.bookingStaff.create({ data: { businessId, name: template === "SALON" ? "Demo stylist" : "Demo barber" } });
  const days = [1, 2, 3, 4, 5];
  await tx.businessHoursInterval.createMany({ data: days.map(dayOfWeek => ({ businessId, dayOfWeek, startTime: "09:00", endTime: "17:00" })) });
  await tx.bookingStaffHours.createMany({ data: days.map(dayOfWeek => ({ bookingStaffId: staff.id, dayOfWeek, startTime: "09:00", endTime: "17:00" })) });
}

async function seedBakeryExamples(tx: Prisma.TransactionClient, businessId: string) {
  const products = [
    { id: "local-bakery-croissant", name: "Butter Croissant", description: "Flaky layers with a golden, buttery finish.", priceCents: 450, stock: 18, sectionName: "Breakfast", displayOrder: 10, photoRef: "sample-images/bakery/croissant.svg" },
    { id: "local-bakery-avocado-toast", name: "Garden Avocado Toast", description: "Sourdough toast, ripe avocado, herbs, and citrus.", priceCents: 950, stock: 12, sectionName: "Breakfast", displayOrder: 20, photoRef: "sample-images/bakery/avocado-toast.svg" },
    { id: "local-bakery-cinnamon-roll", name: "Cinnamon Roll", description: "Soft spiral pastry with vanilla glaze.", priceCents: 625, stock: 16, sectionName: "Pastries", displayOrder: 30, photoRef: "sample-images/bakery/cinnamon-roll.svg" },
    { id: "local-bakery-cookies", name: "Chocolate Chip Cookies", description: "Fresh-baked cookies with chocolate chunks.", priceCents: 525, stock: 24, sectionName: "Pastries", displayOrder: 40, photoRef: "sample-images/bakery/cookies.svg" },
    { id: "local-bakery-birthday-cake", name: "Celebration Cake", description: "Vanilla sponge, berries, and whipped frosting.", priceCents: 3600, stock: 6, sectionName: "Cakes", displayOrder: 50, photoRef: "sample-images/bakery/cake.svg" },
    { id: "local-bakery-cupcakes", name: "Vanilla Cupcakes", description: "Six soft cupcakes finished with pastel frosting.", priceCents: 1800, stock: 10, sectionName: "Cakes", displayOrder: 60, photoRef: "sample-images/bakery/cupcakes.svg" },
  ];
  for (const product of products) {
    const { id, ...data } = product;
    await tx.bakeryProduct.upsert({
      where: { id },
      update: { businessId, ...data, active: true },
      create: { id, businessId, ...data, active: true },
    });
  }
  await tx.bakeryDelivery.upsert({
    where: { businessId },
    update: {},
    create: {
      businessId,
      preparationMinutes: 20,
      speedMph: 20,
      zones: [{ label: "Local delivery", zipCodes: ["10001", "10002", "10003"], miles: 4, feeCents: 300, active: true }],
    },
  });
}

async function ensureWebsiteTestAccount(account: typeof LOCAL_WEBSITE_TEST_ACCOUNTS[number]) {
  const passwordHash = await hashPassword(LOCAL_TEST_PASSWORD);
  const { template, ...identity } = account;
  const sample = WEBSITE_TEMPLATES[template];
  const businessId = await prisma.$transaction(async tx => {
    await tx.user.upsert({ where: { id: account.id }, update: {}, create: { ...identity, passwordHash, isDeveloper: false } });
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${account.id} FOR UPDATE`;
    // Preserve the chosen example and every owner-created website on subsequent logins.
    const existing = await tx.business.findFirst({ where: { websiteTemplate: template, employees: { some: { user_id: account.id, role: "OWNER", is_active: true } } }, orderBy: { created_at: "asc" } });
    if (existing) {
      if (template === "BAKERY") await seedBakeryExamples(tx, existing.id);
      await ensureDemoAppointments(tx, existing.id, template);
      return null;
    }
    // Reuse only branded synthetic examples already granted to the local developer.
    const candidates = await tx.business.findMany({ where: { name: sample.name, websiteTemplate: template,
      developerAccess: { some: { developerId: LOCAL_TEST_ACCOUNTS.developer.id } },
    }, include: { employees: { where: { role: "OWNER", is_active: true }, select: { email: true } } }, orderBy: { created_at: "asc" } });
    const syntheticEmail = new RegExp(`^${template.toLowerCase()}-demo-[a-z0-9]+@example\\.test$`);
    const restored = candidates.find(item => item.employees.length > 0 && item.employees.every(employee => syntheticEmail.test(employee.email)));
    const business = restored ?? await tx.business.create({ data: {
      id: `local-website-example-${template.toLowerCase()}`, name: sample.name, description: sample.description,
      websiteTemplate: template, business_type: sample.businessType, email: sample.email, phone_number: sample.phone,
      publicAddress: sample.address, openingHours: sample.hours,
    } });
    await tx.employee.upsert({ where: { business_id_user_id: { business_id: business.id, user_id: account.id } }, update: {}, create: {
      business_id: business.id, user_id: account.id, first_name: sample.label, last_name: "Owner", email: account.email,
      phone_number: sample.phone, role: "OWNER", hire_date: new Date(),
    } });
    await tx.developerBusinessAccess.createMany({ data: [LOCAL_TEST_ACCOUNTS.developer, LOCAL_TEST_ACCOUNTS.teammate].map(developer => ({ developerId: developer.id, businessId: business.id })), skipDuplicates: true });
    if (template === "BAKERY") await seedBakeryExamples(tx, business.id);
    await ensureDemoAppointments(tx, business.id, template);
    if (restored) return null;
    await createPendingDemoSubscription(tx, business.id, LOCAL_TEST_ACCOUNTS.developer.id, "CRM");
    return business.id;
  });
  if (businessId) await simulateSubscription(LOCAL_TEST_ACCOUNTS.developer.id, { businessId, scenario: "PAY_SUCCESS", plan: "CRM", expectedVersion: 0 });
}
