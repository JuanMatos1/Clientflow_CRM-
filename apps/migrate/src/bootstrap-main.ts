// Run in a private interactive terminal; setup fragments must never enter CI logs.
import { createInterface } from "node:readline/promises";
import { bootstrapMainDeveloper } from "../../../packages/auth/src/developer-bootstrap";
import { prisma } from "../../../packages/db/src/index";

async function main() {
  if (!process.stdin.isTTY) throw new Error("Use a private interactive terminal, never public CI logs.");
  const prompt = createInterface({ input: process.stdin, output: process.stdout });
  const email = await prompt.question("Private main-developer email: ");
  const name = await prompt.question("Display name: ");
  prompt.close();
  const result = await bootstrapMainDeveloper(email, name);
  console.log(result.setupPath ? `Open this private setup path once: ${result.setupPath}` : "Main developer exists. Sign in with its existing password; active passwords are unchanged.");
}
main().catch(() => { console.error("Main developer was not created. Check identity conflicts and existing main ownership; no existing password was replaced."); process.exitCode = 1; })
  .finally(() => prisma.$disconnect());
