import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { LegalNotice } from "@/features/information/legal-notice";

export const Route = createFileRoute("/legal")({
  head: () => ({
    meta: [
      {
        title: "Mentions Légales & RGPD — C2I Support Forum - Support Informatique JUNIA",
      },
      {
        name: "description",
        content:
          "Mentions légales, hébergement en Union Européenne, et politique de confidentialité RGPD de la plateforme C2I Support Forum.",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://forum.c2i.club/legal",
      },
    ],
  }),
  component: LegalRoute,
});

function LegalRoute() {
  const navigate = useNavigate();
  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate({ to: "/login" });
    }
  };

  return (
    <div className="h-full w-full bg-background text-foreground flex flex-col min-h-0">
      <LegalNotice onBack={handleBack} />
    </div>
  );
}
