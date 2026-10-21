import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";

import { LoginSkeleton } from "@/features/auth/auth-skeleton";
import SignInForm from "@/features/auth/sign-in-form";
import Loader from "@/shared/components/hud/loader";

const loadSignUpForm = () => import("@/features/auth/sign-up-form");
const SignUpForm = lazy(loadSignUpForm);

export const Route = createFileRoute("/login")({
  pendingComponent: LoginSkeleton,
  pendingMs: 150,
  head: () => ({
    meta: [
      {
        title: "Connexion — C2I Support Forum - Support Informatique JUNIA",
      },
      {
        name: "description",
        content:
          "Connectez-vous au forum d'assistance technique C2I avec votre compte étudiant JUNIA ou ISEN.",
      },
    ],
    links: [
      {
        rel: "canonical",
        href: "https://forum.c2i.club/login",
      },
    ],
  }),
  component: RouteComponent,
});

function RouteComponent() {
  const [showSignIn, setShowSignIn] = useState(true);

  return showSignIn ? (
    <SignInForm
      onPreloadSignUp={async () => {
        await loadSignUpForm();
      }}
      onSwitchToSignUp={() => setShowSignIn(false)}
    />
  ) : (
    <Suspense fallback={<Loader />}>
      <SignUpForm onSwitchToSignIn={() => setShowSignIn(true)} />
    </Suspense>
  );
}
