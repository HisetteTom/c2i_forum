import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LegalNotice } from "@/features/information/legal-notice";

export const Route = createFileRoute("/legal")({
  head: () => ({
    meta: [
      {
        title: "Legal Notice & Privacy Policy — C2I Support Forum",
      },
      {
        name: "description",
        content:
          "Legal disclosures, publisher information, and GDPR privacy policy for C2I Support Forum.",
      },
    ],
  }),
  component: LegalRoute,
});

function LegalRoute() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <LegalNotice onBack={() => navigate({ to: "/login" })} />
    </div>
  );
}
