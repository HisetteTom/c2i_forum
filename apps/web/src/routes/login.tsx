import { createFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";

import SignInForm from "@/features/auth/sign-in-form";
import Loader from "@/shared/components/hud/loader";

const loadSignUpForm = () => import("@/features/auth/sign-up-form");
const SignUpForm = lazy(loadSignUpForm);

export const Route = createFileRoute("/login")({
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
