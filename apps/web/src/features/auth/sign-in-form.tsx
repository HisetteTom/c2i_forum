import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { isJuniaEmail } from "@c2i_forum/auth/policy";

import { authClient, clearSessionQuery } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";
import { C2ILogo } from "@/shared/components/layout/c2i-logo";
import { AuthGrantedPanel, AuthHudPanel, AuthHudShell, useAuthHandoff } from "./auth-hud";

type SignInErrors = {
  email?: string;
  password?: string;
};

async function showToast(kind: "success" | "error", message: string) {
  const { toast } = await import("sonner");
  toast[kind](message);
}

export default function SignInForm({
  onPreloadSignUp,
  onSwitchToSignUp,
}: {
  onPreloadSignUp: () => Promise<void>;
  onSwitchToSignUp: () => void;
}) {
  const navigate = useNavigate({
    from: "/",
  });
  const { t } = useI18n();
  const [loggingIn, setLoggingIn] = useState(false);
  const [userEmail, setUserEmail] = useState("");
  const [errors, setErrors] = useState<SignInErrors>({});
  const { stage, isExiting, complete } = useAuthHandoff();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    const form = event.currentTarget;
    const formData = new FormData(form);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");
    const emailInput = form.elements.namedItem("email");
    const nextErrors: SignInErrors = {};

    if (!(emailInput instanceof HTMLInputElement) || !emailInput.validity.valid) {
      nextErrors.email = t("validation.invalidEmail");
    } else if (!isJuniaEmail(email)) {
      nextErrors.email = t("validation.juniaDomain");
    }
    if (password.length < 8) {
      nextErrors.password = t("validation.password");
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setLoggingIn(true);
    setUserEmail(email);

    try {
      await authClient.signIn.email(
        { email, password },
        {
          onSuccess: () => {
            try {
              sessionStorage.setItem("c2i_just_logged_in", "true");
            } catch {}
            clearSessionQuery();
            complete(() => {
              navigate({ to: "/dashboard" });
              void showToast("success", t("auth.signInGranted"));
            });
          },
          onError: () => {
            setLoggingIn(false);
            void showToast("error", t("auth.accessDenied"));
          },
        },
      );
    } catch {
      setLoggingIn(false);
      void showToast("error", t("auth.accessDenied"));
    }
  };

  const grantedLines = [
    {
      id: "identity-verified",
      text: t("auth.identityVerified", { identity: userEmail || "OPERATOR" }),
      className: "text-[#a6da95]",
    },
    {
      id: "security-clearance",
      text: t("auth.securityClearance", { level: 0, role: "ADMIN" }),
      className: "text-[#8bd5ca]",
    },
    { id: "session-exchanged", text: t("auth.sessionExchanged"), className: "text-[#b7bdf8]" },
    {
      id: "launch-console",
      text: t("auth.launchConsole"),
      className: "text-[#f5a97f] font-bold",
      pulse: true,
    },
  ];

  return (
    <AuthHudShell isExiting={isExiting}>
      {stage === "granted" ? (
        <AuthGrantedPanel lines={grantedLines} subtitle={t("auth.grantedSubtitle")} />
      ) : (
        <AuthHudPanel>
          {/* C2I Logo */}
          <div className="flex justify-center mb-6">
            <C2ILogo />
          </div>

          <div className="mb-6 text-center">
            <h1 className="text-xs font-bold tracking-widest text-primary">
              {t("auth.loginTitle")}
            </h1>
            <span className="text-[9px] text-muted-foreground/60 block mt-1">
              {t("auth.loginSubtitle")}
            </span>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <div className="space-y-1.5">
                <label htmlFor="email" className="block text-[10px] font-bold text-primary/80">
                  {t("auth.identityEmail")}
                </label>
                <div className="relative flex items-center rounded border border-border bg-black/40 px-3 py-2 transition-[border-color] focus-within:border-primary/50">
                  <span className="mr-1.5 text-xs font-bold text-primary">&gt;</span>
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    aria-invalid={errors.email ? true : undefined}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    placeholder={t("auth.emailPlaceholder")}
                    className="h-9 w-full border-none bg-transparent font-sans text-base sm:text-xs text-foreground outline-none placeholder:text-muted-foreground/25"
                  />
                </div>
                {errors.email && (
                  <p id="email-error" className="mt-1 font-sans text-[10px] text-[#ed8796]">
                    {errors.email}
                  </p>
                )}
              </div>
            </div>

            <div>
              <div className="space-y-1.5">
                <label htmlFor="password" className="block text-[10px] font-bold text-primary/80">
                  {t("auth.accessKey")}
                </label>
                <div className="relative flex items-center rounded border border-border bg-black/40 px-3 py-2 transition-[border-color] focus-within:border-primary/50">
                  <span className="mr-1.5 text-xs font-bold text-primary">&gt;</span>
                  <input
                    id="password"
                    name="password"
                    type="password"
                    required
                    minLength={8}
                    autoComplete="current-password"
                    aria-invalid={errors.password ? true : undefined}
                    aria-describedby={errors.password ? "password-error" : undefined}
                    placeholder="••••••••••••••"
                    className="h-9 w-full border-none bg-transparent font-sans text-base sm:text-xs text-foreground outline-none placeholder:text-muted-foreground/25"
                  />
                </div>
                {errors.password && (
                  <p id="password-error" className="mt-1 font-sans text-[10px] text-[#ed8796]">
                    {errors.password}
                  </p>
                )}
              </div>
            </div>

            <button
              type="submit"
              className="mt-2 inline-flex min-h-10 w-full cursor-pointer items-center justify-center rounded-md border border-transparent bg-primary py-2.5 text-xs font-bold text-primary-foreground shadow-[0_0_8px_rgba(245,169,127,0.12)] transition-[background-color,transform] duration-150 hover:bg-primary/85 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-50"
              disabled={loggingIn}
            >
              {loggingIn ? (
                <span className="flex items-center gap-1.5">
                  <span className="animate-pulse">{t("auth.initializingTunnel")}</span>
                </span>
              ) : (
                <span>{t("auth.establishConnection")}</span>
              )}
            </button>
          </form>

          <div className="mt-6 pt-4 border-t border-border/40 text-center flex flex-col items-center gap-2">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-muted-foreground/60">
                {t("auth.unsubmittedCredentials")}
              </span>
              <button
                type="button"
                onMouseEnter={() => void onPreloadSignUp()}
                onFocus={() => void onPreloadSignUp()}
                onClick={onSwitchToSignUp}
                className="text-[11px] text-primary hover:underline cursor-pointer active:scale-95 transition-transform duration-100 font-bold"
              >
                {t("auth.initializeRegistration")}
              </button>
            </div>

            <nav
              aria-label="Liens publics"
              className="pt-2 flex items-center justify-center gap-3 text-[10px] text-muted-foreground/70 font-mono"
            >
              <Link
                to="/about"
                className="hover:text-primary transition-colors underline-offset-4 hover:underline"
              >
                {t("nav.aboutUs")}
              </Link>
              <span>•</span>
              <Link
                to="/legal"
                className="hover:text-primary transition-colors underline-offset-4 hover:underline"
              >
                {t("nav.legalNotice")}
              </Link>
            </nav>
          </div>
        </AuthHudPanel>
      )}
    </AuthHudShell>
  );
}
