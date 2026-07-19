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
import Loader from "./loader";
import { C2ILogo } from "./header";
import { HudShieldCheck, HudUser, HudKey } from "./hud-icons";

export default function SignUpForm({ onSwitchToSignIn }: { onSwitchToSignIn: () => void }) {
  const navigate = useNavigate({
    from: "/",
  });
  const { isPending } = authClient.useSession();
  const [fakeConsoleLog, setFakeConsoleLog] = useState<string[]>([]);
  const [signingUp, setSigningUp] = useState(false);

  const form = useForm({
    defaultValues: {
      email: "",
      password: "",
      name: "",
    },
    onSubmit: async ({ value }) => {
      setSigningUp(true);
      setFakeConsoleLog([
        "CONNECTING TO AUTH_DAEMON...",
        "VERIFYING REGISTRATION DOMAIN POLICY...",
        "GENERATING UNIQUE USER KEY PAIR...",
        "WRITING OBJECT META TO DATABASE..."
      ]);

      setTimeout(async () => {
        try {
          await authClient.signUp.email(
            {
              email: value.email,
              password: value.password,
              name: value.name,
            },
            {
              onSuccess: () => {
                navigate({
                  to: "/dashboard",
                });
                toast.success("User Node Successfully Authenticated");
              },
              onError: (error) => {
                setSigningUp(false);
                setFakeConsoleLog(prev => [...prev, `[ERR] ${error.error.message || "Registration Denied"}`]);
                toast.error(error.error.message || error.error.statusText);
              },
            },
          );
        } catch (err) {
          setSigningUp(false);
        }
      }, 1200);
    },
    validators: {
      onSubmit: z.object({
        name: z.string().min(2, "Name must be at least 2 characters"),
        email: z.string().email("Invalid identity address").refine(isJuniaEmail, {
          message: "Authorization restricted to @*junia.com domains",
        }),
        password: z.string().min(8, "Access key must contain >= 8 symbols"),
      }),
    },
  });

  if (isPending) {
    return <Loader />;
  }

  return (
    <div className="mx-auto w-full mt-12 max-w-md p-6 font-mono relative">
      {/* Blueprint Grid Overlay background */}
      <div className="absolute inset-0 pointer-events-none opacity-[0.03] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:16px_16px]" />

      <div className="border border-border p-6 rounded bg-card/30 relative overflow-hidden">
        {/* HUD Crosshairs */}
        <div className="absolute top-0 left-0 w-2.5 h-2.5 border-t border-l border-primary/60" />
        <div className="absolute top-0 right-0 w-2.5 h-2.5 border-t border-r border-primary/60" />
        <div className="absolute bottom-0 left-0 w-2.5 h-2.5 border-b border-l border-primary/60" />
        <div className="absolute bottom-0 right-0 w-2.5 h-2.5 border-b border-r border-primary/60" />

        {/* C2I Logo */}
        <div className="flex justify-center mb-6">
          <C2ILogo />
        </div>

        <div className="mb-6 text-center">
          <h1 className="text-xs font-bold tracking-widest text-primary">// REGISTRATION: INITIALIZE_NEW_NODE</h1>
          <span className="text-[9px] text-muted-foreground/60 block mt-1">ENROLLING USER OBJECT // ENFORCING JUNIA.COM DOMAIN</span>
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
                  <Label htmlFor={field.name} className="text-[10px] text-primary/80 font-bold block">
                    [01] ENTER_USERNAME
                  </Label>
                  <div className="relative flex items-center bg-black/40 border border-border rounded px-3 py-2 focus-within:border-primary/50 transition-[border-color]">
                    <span className="text-primary mr-1.5 text-xs font-bold">&gt;</span>
                    <Input
                      id={field.name}
                      name={field.name}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                      placeholder="Jean Dupont"
                      className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/25"
                    />
                  </div>
                  {field.state.meta.errors.map((error) => (
                    <p key={error?.message} className="text-[#ed8796] text-[10px] font-mono mt-1">
                      [ERR] {error?.message}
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
                  <Label htmlFor={field.name} className="text-[10px] text-primary/80 font-bold block">
                    [02] ENTER_IDENTITY_EMAIL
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
                      placeholder="username@student.junia.com"
                      className="w-full bg-transparent border-none outline-none font-mono text-xs text-foreground placeholder:text-muted-foreground/25"
                    />
                  </div>
                  {field.state.meta.errors.map((error) => (
                    <p key={error?.message} className="text-[#ed8796] text-[10px] font-mono mt-1">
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
                  <Label htmlFor={field.name} className="text-[10px] text-primary/80 font-bold block">
                    [03] ENTER_ACCESS_KEY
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
                    <p key={error?.message} className="text-[#ed8796] text-[10px] font-mono mt-1">
                      [ERR] {error?.message}
                    </p>
                  ))}
                </div>
              )}
            </form.Field>
          </div>

          {/* Secure tunnel progress console log */}
          {fakeConsoleLog.length > 0 && (
            <div className="p-2.5 rounded bg-black/40 border border-border/30 font-mono text-[9px] text-muted-foreground leading-normal space-y-1 mt-2">
              {fakeConsoleLog.map((log, idx) => (
                <div key={idx}>
                  <span className="text-primary font-bold mr-1">&gt;</span>
                  {log}
                </div>
              ))}
            </div>
          )}

          <form.Subscribe
            selector={(state) => ({ canSubmit: state.canSubmit, isSubmitting: state.isSubmitting })}
          >
            {({ canSubmit, isSubmitting }) => (
              <Button
                type="submit"
                className="w-full font-bold py-2.5 bg-primary text-primary-foreground hover:bg-primary/85 active:scale-[0.96] transition-[background-color,transform] duration-150 cursor-pointer disabled:opacity-50 text-xs border border-transparent shadow-[0_0_8px_rgba(245,169,127,0.12)] mt-2"
                disabled={!canSubmit || isSubmitting || signingUp}
              >
                {isSubmitting || signingUp ? (
                  <span className="flex items-center gap-1.5">
                    <span className="animate-pulse">REGISTERING_OBJECT_DAEMON...</span>
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <HudShieldCheck className="size-3.5" />
                    <span>CREATE_SECURE_TUNNEL</span>
                  </span>
                )}
              </Button>
            )}
          </form.Subscribe>
        </form>

        <div className="mt-6 pt-4 border-t border-border/40 text-center flex flex-col items-center gap-1">
          <span className="text-[10px] text-muted-foreground/60">// RETURNING OPERATOR?</span>
          <button
            onClick={onSwitchToSignIn}
            className="text-[11px] text-primary hover:underline cursor-pointer active:scale-95 transition-transform duration-100 font-bold"
          >
            [AUTHORIZE_EXISTING_NODE_TUNNEL]
          </button>
        </div>
      </div>
    </div>
  );
}
