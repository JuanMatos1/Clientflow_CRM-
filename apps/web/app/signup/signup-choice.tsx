import { CustomCrmRequestForm } from "../request-custom-crm/request-form";
export function SignupChoice(_props: { initialChoice?: "standard" | "tailored" | null }) {
  return <section aria-label="Website consultation" className="space-y-4">
    <h2 className="text-xl font-semibold">Request a website</h2>
    <p className="text-sm leading-6 text-slate-600">Tell our developers what you need. They create your website and send your owner account a private password-setup link.</p>
    <CustomCrmRequestForm />
  </section>;
}
