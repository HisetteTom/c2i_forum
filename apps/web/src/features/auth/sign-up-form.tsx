import { useState } from "react";
import { Button } from "@c2i_forum/ui/components/button";
import { Input } from "@c2i_forum/ui/components/input";
import { Label } from "@c2i_forum/ui/components/label";
import { useForm } from "@tanstack/react-form";
import { Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import z from "zod";
import { isJuniaEmail } from "@c2i_forum/auth/policy";

import { authClient, clearSessionQuery } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";
import Loader from "@/shared/components/hud/loader";
import { C2ILogo } from "@/shared/components/layout/c2i-logo";
import { AuthGrantedPanel, AuthHudPanel, AuthHudShell, useAuthHandoff } from "./auth-hud";

export default function SignUpForm({ onSwitchToSignIn }: { onSwitchToSignIn: () => void }) {
  const navigate = useNavigate({
    from: "/",
  });
  const { isPending } = authClient.useSession();
  const { t } = useI18n();
  const [signingUp, setSigningUp] = useState(false);
  const [registeredName, setRegisteredName] = useState("");
  const { stage, isExiting, complete } = useAuthHandoff();

  const form = useForm({
    defaultValues: {
      email: "",
      password: "",
      name: "",
    },
    onSubmit: async ({ value }) => {
      setSigningUp(true);

      try {
        await authClient.signUp.email(
          {
            email: value.email,
            password: value.password,
            name: value.name,
          },
          {
            onSuccess: () => {
              clearSessionQuery();
              setRegisteredName(value.name);
              complete(() => {
                navigate({ to: "/dashboard" });
                toast.success(t("auth.signUpGranted"));
              });
            },
            onError: () => {
              setSigningUp(false);
              toast.error(t("auth.registrationDenied"));
            },
          },
        );
      } catch {
        setSigningUp(false);
      }
    },
    validators: {
      onSubmit: z.object({
        name: z.string().min(2, t("validation.name")),
        email: z.email(t("validation.invalidEmail")).refine(isJuniaEmail, {
          message: t("validation.juniaDomain"),
        }),
        password: z.string().min(8, t("validation.password")),
      }),
    },
  });

  if (isPending) {
    return <Loader />;
  }

  const grantedLines = [
    {
      id: "identity-registered",
      text: t("auth.identityRegistered", { identity: registeredName || "USER" }),
      className: "text-[#a6da95]",
    },
    {
      id: "security-clearance",
      text: t("auth.securityClearance", { level: 0, role: "STUDENT" }),
      className: "text-[#8bd5ca]",
    },
    {
      id: "registration-committed",
      text: t("auth.registrationCommitted"),
      className: "text-[#b7bdf8]",
    },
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
              {t("auth.signupTitle")}
            </h1>
            <span className="text-[9px] text-muted-foreground/60 block mt-1">
              {t("auth.signupSubtitle")}
            </span>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              e.stopPropagation();
              form.handleSubmit();
            }}
            className="space-y-4"
          >
            <div>
              <form.Field name="name">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label
                      htmlFor={field.name}
                      className="text-[10px] text-primary/80 font-bold block"
                    >
                      {t("auth.username")}
                    </Label>
                    <div className="relative flex items-center bg-black/40 border border-border rounded px-3 py-2 focus-within:border-primary/50 transition-[border-color]">
                      <span className="text-primary mr-1.5 text-xs font-bold">&gt;</span>
                      <Input
                        id={field.name}
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder={t("auth.namePlaceholder")}
                        className="w-full bg-transparent border-none outline-none font-sans text-base sm:text-xs text-foreground placeholder:text-muted-foreground/25"
                      />
                    </div>
                    {field.state.meta.errors.map((error) => (
                      <p key={error?.message} className="text-[#ed8796] text-[10px] font-sans mt-1">
                        {error?.message}
                      </p>
                    ))}
                  </div>
                )}
              </form.Field>
            </div>

            <div>
              <form.Field name="email">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label
                      htmlFor={field.name}
                      className="text-[10px] text-primary/80 font-bold block"
                    >
                      {t("auth.identityEmail")}
                    </Label>
                    <div className="relative flex items-center bg-black/40 border border-border rounded px-3 py-2 focus-within:border-primary/50 transition-[border-color]">
                      <span className="text-primary mr-1.5 text-xs font-bold">&gt;</span>
                      <Input
                        id={field.name}
                        name={field.name}
                        type="email"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder={t("auth.emailPlaceholder")}
                        className="w-full bg-transparent border-none outline-none font-sans text-base sm:text-xs text-foreground placeholder:text-muted-foreground/25"
                      />
                    </div>
                    {field.state.meta.errors.map((error) => (
                      <p key={error?.message} className="text-[#ed8796] text-[10px] font-sans mt-1">
                        {error?.message}
                      </p>
                    ))}
                  </div>
                )}
              </form.Field>
            </div>

            <div>
              <form.Field name="password">
                {(field) => (
                  <div className="space-y-1.5">
                    <Label
                      htmlFor={field.name}
                      className="text-[10px] text-primary/80 font-bold block"
                    >
                      {t("auth.accessKey")}
                    </Label>
                    <div className="relative flex items-center bg-black/40 border border-border rounded px-3 py-2 focus-within:border-primary/50 transition-[border-color]">
                      <span className="text-primary mr-1.5 text-xs font-bold">&gt;</span>
                      <Input
                        id={field.name}
                        name={field.name}
                        type="password"
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.value)}
                        placeholder="••••••••••••••"
                        className="w-full bg-transparent border-none outline-none font-sans text-base sm:text-xs text-foreground placeholder:text-muted-foreground/25"
                      />
                    </div>
                    {field.state.meta.errors.map((error) => (
                      <p key={error?.message} className="text-[#ed8796] text-[10px] font-sans mt-1">
                        {error?.message}
                      </p>
                    ))}
                  </div>
                )}
              </form.Field>
            </div>

            <form.Subscribe
              selector={(state) => ({
                canSubmit: state.canSubmit,
                isSubmitting: state.isSubmitting,
              })}
            >
              {({ canSubmit, isSubmitting }) => (
                <Button
                  type="submit"
                  className="w-full font-bold py-2.5 bg-primary text-primary-foreground hover:bg-primary/85 active:scale-[0.96] transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-50 text-xs border border-transparent shadow-[0_0_8px_rgba(245,169,127,0.12)] mt-2"
                  disabled={!canSubmit || isSubmitting || signingUp}
                >
                  {isSubmitting || signingUp ? (
                    <span className="flex items-center gap-1.5">
                      <span className="animate-pulse">{t("auth.registeringObject")}</span>
                    </span>
                  ) : (
                    <span>{t("auth.createTunnel")}</span>
                  )}
                </Button>
              )}
            </form.Subscribe>
          </form>

          <div className="mt-6 pt-4 border-t border-border/40 text-center flex flex-col items-center gap-2">
            <div className="flex flex-col items-center gap-1">
              <span className="text-[10px] text-muted-foreground/60">
                {t("auth.returningOperator")}
              </span>
              <button
                type="button"
                onClick={onSwitchToSignIn}
                className="text-[11px] text-primary hover:underline cursor-pointer active:scale-95 transition-transform duration-100 font-bold"
              >
                {t("auth.authorizeExisting")}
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
