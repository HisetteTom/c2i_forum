import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { AboutUs } from "@/features/information/about-us";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      {
        title: "About Us — C2I Support Forum",
      },
      {
        name: "description",
        content:
          "Discover C2I (Club Informatique de l'ISEN Junia) and the official student IT support platform.",
      },
    ],
  }),
  component: AboutRoute,
});

function AboutRoute() {
  const navigate = useNavigate();
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <AboutUs onBack={() => navigate({ to: "/login" })} />
    </div>
  );
}
