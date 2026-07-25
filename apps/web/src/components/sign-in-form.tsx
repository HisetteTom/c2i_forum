import { useState } from "react";
import { Button } from "@c2i_forum/ui/components/button";
import { Input } from "@c2i_forum/ui/components/input";
import { Label } from "@c2i_forum/ui/components/label";
import { useForm } from "@tanstack/react-form";
import { useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import z from "zod";
import { isJuniaEmail } from "@c2i_forum/auth/policy";

import { authClient } from "@/lib/auth-client";
import { useI18n } from "@/lib/i18n";
import Loader from "./loader";
import { C2ILogo } from "./header";
import BorderGlow from "./BorderGlow";

import DecryptedText from "./decrypted-text";

export default function SignInForm({ onSwitchToSignUp }: { onSwitchToSignUp: () => void }) {
  const navigate = useNavigate({
    from: "/",
  });
  const { isPending } = authClient.useSession();
  const { t } = useI18n();
  const [loggingIn, setLoggingIn] = useState(false);
  const [stage, setStage] = useState<"form" | "granted">("form");
  const [isExiting, setIsExiting] = useState(false);
  const [userEmail, setUserEmail] = useState("");

  const form = useForm({
    defaultValues: {
      email: "",
      password: "",
    },
    onSubmit: async ({ value }) => {
      setLoggingIn(true);
      setUserEmail(value.email);

      try {
        await authClient.signIn.email(
          {
            email: value.email,
            password: value.password,
          },
          {
            onSuccess: () => {
              setStage("granted");
              // 1. Trigger laser scan sweep and blur exit animation at 1400ms
              setTimeout(() => {
                setIsExiting(true);
              }, 1350);

              // 2. Perform smooth route navigation at 1850ms with View Transitions
              setTimeout(() => {
                if (typeof document !== "undefined" && "startViewTransition" in document) {
                  (
                    document as unknown as { startViewTransition: (cb: () => void) => void }
                  ).startViewTransition(() => {
                    navigate({ to: "/dashboard" });
                  });
                } else {
                  navigate({ to: "/dashboard" });
                }
                toast.success(t("auth.signInGranted"));
              }, 1850);
            },
            onError: () => {
              setLoggingIn(false);
              toast.error(t("auth.accessDenied"));
            },
          },
        );
      } catch {
        setLoggingIn(false);
      }
    },
    validators: {
      onSubmit: z.object({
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

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center p-6 font-mono overflow-hidden">
      {/* Blueprint Grid Overlay background */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.15] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:16px_16px]" />

      {/* Laser Scan Sweep beam on handoff */}
      {isExiting && (
        <div className="fixed inset-x-0 h-1 bg-[#f5a97f] shadow-[0_0_25px_#f5a97f,0_0_50px_#f5a97f] pointer-events-none animate-hud-scan-sweep z-50" />
      )}

      <BorderGlow
        className={`relative z-10 w-full max-w-md transition-all ${isExiting ? "animate-hud-zoom-blur" : ""}`}
        edgeSensitivity={25}
        glowColor="21 86 73"
        backgroundColor="#1e2030"
        borderRadius={8}
        glowRadius={35}
        glowIntensity={1.2}
        coneSpread={28}
        animated={true}
        colors={["#f5a97f", "#c6a0f6", "#7dc4e4"]}
      >
        {stage === "granted" ? (
          <div className="relative p-6 rounded bg-card/60 backdrop-blur-md overflow-hidden text-center">
            {/* HUD Crosshairs */}
            <div className="absolute top-0 left-0 w-2.5 h-2.5 border-t border-l border-primary/80 pointer-events-none z-20" />
            <div className="absolute top-0 right-0 w-2.5 h-2.5 border-t border-r border-primary/80 pointer-events-none z-20" />
            <div className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b border-l border-primary/80 pointer-events-none z-20" />
            <div className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b border-r border-primary/80 pointer-events-none z-20" />

            <div className="flex justify-center mb-5 animate-hud-line">
              <C2ILogo />
            </div>

            {/* React Bits Decrypted Main Title */}
            <div className="mb-5">
              <h2 className="text-sm font-bold tracking-widest text-primary">
                <DecryptedText text="[ ACCESS GRANTED ]" speed={30} maxIterations={12} />
              </h2>
              <span className="text-[9px] text-muted-foreground/70 block mt-1 opacity-0 animate-hud-line delay-hud-1">
                AUTHENTICATED OPERATOR SESSION
              </span>
            </div>

            {/* Staggered CSS Lines */}
            <div className="space-y-2 text-left text-[10px] bg-black/50 p-3.5 rounded border border-border/40 font-mono">
              <p className="opacity-0 animate-hud-line delay-hud-1 text-[#a6da95] flex items-center gap-1.5">
                <span className="text-primary font-bold">&gt;</span>
                <span>IDENTITY VERIFIED: {userEmail || "OPERATOR"}</span>
              </p>
              <p className="opacity-0 animate-hud-line delay-hud-2 text-[#8bd5ca] flex items-center gap-1.5">
                <span className="text-primary font-bold">&gt;</span>
                <span>SECURITY CLEARANCE: LEVEL 0 (ADMIN)</span>
              </p>
              <p className="opacity-0 animate-hud-line delay-hud-3 text-[#b7bdf8] flex items-center gap-1.5">
                <span className="text-primary font-bold">&gt;</span>
                <span>ENCRYPTION KEYS &amp; SESSION EXCHANGED</span>
              </p>
              <p className="opacity-0 animate-hud-line delay-hud-4 text-[#f5a97f] font-bold flex items-center gap-1.5">
                <span className="text-primary font-bold">&gt;</span>
                <span className="animate-pulse">LAUNCHING COMMAND CONSOLE...</span>
              </p>
            </div>
          </div>
        ) : (
          <div className="relative p-6 rounded bg-card/40 backdrop-blur-sm overflow-hidden">
            {/* HUD Crosshairs */}
            <div className="absolute top-0 left-0 w-2.5 h-2.5 border-t border-l border-primary/60 pointer-events-none z-20" />
            <div className="absolute top-0 right-0 w-2.5 h-2.5 border-t border-r border-primary/60 pointer-events-none z-20" />
            <div className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b border-l border-primary/60 pointer-events-none z-20" />
            <div className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b border-r border-primary/60 pointer-events-none z-20" />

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

            <form
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                form.handleSubmit();
              }}
              className="space-y-4"
            >
              <div>
                <form.Field name="email">
                  {(field) => (
                    <div className="space-y-1.5">
                      <Label
                        htmlFor={field.name}
                        className="text-[10px] text-primary/80 font-bold block"
                      >
                        [01] {t("auth.identityEmail")}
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
                          className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/25"
                        />
                      </div>
                      {field.state.meta.errors.map((error) => (
                        <p
                          key={error?.message}
                          className="text-[#ed8796] text-[10px] font-mono mt-1"
                        >
                          [ERR] {error?.message}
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
                        [02] {t("auth.accessKey")}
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
                          className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/25"
                        />
                      </div>
                      {field.state.meta.errors.map((error) => (
                        <p
                          key={error?.message}
                          className="text-[#ed8796] text-[10px] font-mono mt-1"
                        >
                          [ERR] {error?.message}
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
                    disabled={!canSubmit || isSubmitting || loggingIn}
                  >
                    {isSubmitting || loggingIn ? (
                      <span className="flex items-center gap-1.5">
                        <span className="animate-pulse">{t("auth.initializingTunnel")}</span>
                      </span>
                    ) : (
                      <span>{t("auth.establishConnection")}</span>
                    )}
                  </Button>
                )}
              </form.Subscribe>
            </form>

            <div className="mt-6 pt-4 border-t border-border/40 text-center flex flex-col items-center gap-1">
              <span className="text-[10px] text-muted-foreground/60">
                {t("auth.unsubmittedCredentials")}
              </span>
              <button
                type="button"
                onClick={onSwitchToSignUp}
                className="text-[11px] text-primary hover:underline cursor-pointer active:scale-95 transition-transform duration-100 font-bold"
              >
                {t("auth.initializeRegistration")}
              </button>
            </div>
          </div>
        )}
      </BorderGlow>
    </div>
  );
}
