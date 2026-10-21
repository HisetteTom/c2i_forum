import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AboutUs } from "@/features/information/about-us";
import { authClient } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      {
        title: "À propos — C2I Support Forum - Support Informatique JUNIA",
      },
      {
        name: "description",
        content:
          "Découvrez le C2I (Club Informatique de l'ISEN Junia), la permanence en salle A817 à Lille, et les services d'entraide informatique.",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://forum.c2i.club/about",
      },
    ],
  }),
  component: AboutRoute,
});

function AboutRoute() {
  const navigate = useNavigate();
  const session = authClient.useSession();
  const isLoggedIn = !!session.data?.user;
  const { t } = useI18n();

  const handleBack = () => {
    if (window.history.length > 1) {
      window.history.back();
    } else {
      navigate({ to: isLoggedIn ? "/dashboard" : "/login" });
    }
  };

  return (
    <div className="h-full w-full bg-background text-foreground flex flex-col min-h-0">
      <AboutUs onBack={handleBack} backLabel={isLoggedIn ? undefined : t("common.backToHome")} />
    </div>
  );
}
