/** Compatibility schemas for retired self-registration; creation fails closed. */
import { z } from "zod";

import { demoAccountsEnabled, isHostedClassroomConfigured } from "../../auth/src/demo-policy";
import { DomainError } from "./errors";
import { CreateBusiness } from "./schemas/business";
import { WEBSITE_TEMPLATE_KEYS } from "./website-templates";
import { WebsitePlanSchema } from "./website-plans";

const email = z.string().trim().toLowerCase().email().max(254).refine(
  value => !isHostedClassroomConfigured() || value.endsWith(".test"),
  "Use fictional email addresses ending in .test for the classroom demo.",
);

const SignupDetails = CreateBusiness.extend({
  email,
  owner_email: email,
  password: z.string().min(15, "Use at least 15 characters.").max(128),
  password_confirmation: z.string(),
  description: z.string().trim().min(1, "Describe the business.").max(1000),
  website_template: z.enum(WEBSITE_TEMPLATE_KEYS).default("CONTACT"),
  website_plan: WebsitePlanSchema,
  public_address: z.string().trim().max(300).optional(),
  opening_hours: z.string().trim().max(500).optional(),
  billing_street: z.string().trim().min(1, "Street is required.").max(200),
  billing_apt_suite: z.string().trim().max(100).optional(),
  billing_city: z.string().trim().min(1, "City is required.").max(100),
  billing_state: z.string().trim().min(1, "State is required.").max(100),
  billing_zip: z.string().trim().min(1, "ZIP code is required.").max(20),
}).strict();
export const OwnerSignup = SignupDetails.refine(value => value.password === value.password_confirmation, {
  message: "Passwords must match.",
  path: ["password_confirmation"],
});
export const OwnerWebsite = SignupDetails.omit({ owner_email: true, password: true, password_confirmation: true });

export type OwnerSignupInput = z.input<typeof OwnerSignup>;
export type ParsedOwnerSignup = z.output<typeof OwnerSignup>;

export function isLocalOwnerSignupEnabled() {
  return demoAccountsEnabled();
}

// Retained compatibility exports fail closed even when called directly.
export async function createLocalOwnerSignup(_input: OwnerSignupInput): Promise<never> {
  throw new DomainError("NOT_FOUND", "Resource not found");
}
export async function createLocalOwnerWebsite(_userId: string, _input: z.input<typeof OwnerWebsite>): Promise<never> {
  throw new DomainError("NOT_FOUND", "Resource not found");
}
