import { createLazyFileRoute } from "@tanstack/react-router";
import { lazy, Suspense, useState } from "react";

import { LoginSkeleton } from "@/features/auth/auth-skeleton";
import SignInForm from "@/features/auth/sign-in-form";

const loadSignUpForm = () => import("@/features/auth/sign-up-form");
const SignUpForm = lazy(loadSignUpForm);

export const Route = createLazyFileRoute("/login")({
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
    <Suspense fallback={<LoginSkeleton variant="sign-up" />}>
      <SignUpForm onSwitchToSignIn={() => setShowSignIn(true)} />
    </Suspense>
  );
}
