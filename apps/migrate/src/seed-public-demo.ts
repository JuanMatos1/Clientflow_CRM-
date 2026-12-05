import { prisma } from "@project/db";

const DEMO_BUSINESS_ID = "clientflow-public-demo";
const demoBusiness = {
  name: "Northside Studio",
  description: "An independent business focused on thoughtful work, personal service, and making your next idea happen.",
  business_type: "OTHER",
  websiteTemplate: "CONTACT",
  email: "hello@northside.example",
  phone_number: "2125550145",
  publicAddress: "By appointment",
  openingHours: "Monday–Friday · 9am–5pm",
} as const;

async function main() {
  await prisma.business.upsert({
    where: { id: DEMO_BUSINESS_ID },
    update: demoBusiness,
    create: {
      id: DEMO_BUSINESS_ID,
      ...demoBusiness,
    },
  });
  console.log(`seeded fictional public demo site: ${DEMO_BUSINESS_ID}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
