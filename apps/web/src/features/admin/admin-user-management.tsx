import { useEffect, useState } from "react";
import { env } from "@c2i_forum/env/web";
import { HudSearch } from "@/shared/components/hud/hud-icons";
import { HudBackButton } from "@/shared/components/hud/hud-back-button";
import { useI18n } from "@/lib/i18n";
import { useTelemetry } from "@/lib/telemetry";
import { cn } from "@c2i_forum/ui/lib/utils";

export type ManagedUser = {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "TECHNICIAN" | "ADMIN";
  createdAt: string;
  updatedAt: string;
};

const dateFormatterFr = new Intl.DateTimeFormat("fr-FR", {
  dateStyle: "short",
  timeStyle: "short",
});
const dateFormatterEn = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "short",
  timeStyle: "short",
});

function formatUserDate(value: string, language: "en" | "fr") {
  return (language === "fr" ? dateFormatterFr : dateFormatterEn).format(new Date(value));
}

const ROLES: ManagedUser["role"][] = ["STUDENT", "TECHNICIAN", "ADMIN"];

export function AdminUserManagement({ onBack }: { onBack: () => void }) {
  const { language, t } = useI18n();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadUsers() {
      try {
        const response = await fetch(new URL("/api/admin/users", env.VITE_SERVER_URL), {
          credentials: "include",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("USER_MANAGEMENT_UNAVAILABLE");
        const body = (await response.json()) as { users: ManagedUser[] };
        if (active) setUsers(body.users);
      } catch (requestError: unknown) {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        if (active) setError("USER_MANAGEMENT_UNAVAILABLE");
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadUsers();
    return () => {
      active = false;
      controller.abort();
    };
  }, [t]);

  const updateRole = async (userId: string, role: ManagedUser["role"]) => {
    setUpdatingId(userId);
    setError(null);
    try {
      const response = await fetch(
        new URL(`/api/admin/users/${userId}/role`, env.VITE_SERVER_URL),
        {
          method: "PATCH",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ role }),
        },
      );
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { code?: string };
        } | null;
        throw new Error(body?.error?.code ?? "ROLE_UPDATE_FAILED");
      }
      const body = (await response.json()) as { user: ManagedUser };
      setUsers((current) => current.map((user) => (user.id === userId ? body.user : user)));
    } catch (requestError) {
      const code = requestError instanceof Error ? requestError.message : "ROLE_UPDATE_FAILED";
      setError(code);
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredUsers = users.filter((user) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    return (
      user.name.toLowerCase().includes(q) ||
      user.email.toLowerCase().includes(q) ||
      user.role.toLowerCase().includes(q) ||
      t(`role.${user.role}`).toLowerCase().includes(q)
    );
  });

  const telemetry = useTelemetry();

  return (
    <div className="flex h-full flex-col bg-card/5 font-sans">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/10 p-2.5 sm:p-4">
        <div className="truncate">
          <div className="text-sm font-semibold text-foreground truncate">{t("admin.title")}</div>
          <div className="mt-0.5 text-xs text-muted-foreground truncate">{t("admin.subtitle")}</div>
        </div>
        <HudBackButton onClick={onBack} />
      </div>

      <div className="flex-1 space-y-3.5 overflow-y-auto p-4">
        {/* System Diagnostics Tray for Admin */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-md border border-border/60 bg-card/40">
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "size-2 rounded-full",
                telemetry.isOnline ? "bg-[#a6da95]" : "bg-destructive animate-pulse",
              )}
            />
            <div>
              <div className="text-[11px] text-muted-foreground">HTTP Gateway</div>
              <div className="text-xs font-semibold text-foreground">
                {telemetry.isOnline ? "Operational" : "Offline"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "size-2 rounded-full",
                telemetry.dbConnected ? "bg-[#a6da95]" : "bg-destructive",
              )}
            />
            <div>
              <div className="text-[11px] text-muted-foreground">PostgreSQL Database</div>
              <div className="text-xs font-semibold text-foreground">
                {telemetry.dbConnected ? "Connected" : "Disconnected"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2.5 font-mono">
            <div>
              <div className="text-[11px] text-muted-foreground font-sans">RTT Latency</div>
              <div className="text-xs font-semibold text-[#7dc4e4] tabular-nums">
                {telemetry.latencyMs !== null ? `${telemetry.latencyMs}ms` : "---"}
              </div>
            </div>
          </div>
        </div>

        {/* Search Console */}
        <div className="relative flex items-center rounded-md border border-border/70 bg-black/30 px-3 py-2 transition-[border-color,box-shadow] focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)]">
          <span className="mr-2 text-xs font-medium text-primary shrink-0 whitespace-nowrap">
            Search
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("admin.searchPlaceholder")}
            className="w-full border-none bg-transparent font-sans text-sm sm:text-xs text-foreground outline-none placeholder:text-muted-foreground/70"
          />
          <HudSearch className="size-3.5 text-muted-foreground/80" />
        </div>

        {error && (
          <div className="border border-destructive/40 bg-destructive/10 p-3 text-xs text-destructive rounded-md">
            {error === "USER_MANAGEMENT_UNAVAILABLE"
              ? t("admin.userManagementError")
              : error === "FINAL_ADMIN_PROTECTED"
                ? t("admin.finalAdmin")
                : error === "ROLE_UNCHANGED"
                  ? t("admin.roleUnchanged")
                  : t("admin.roleUpdateError")}
          </div>
        )}
        {isLoading ? (
          <div className="border border-dashed border-border/40 p-8 text-center text-xs font-bold text-muted-foreground rounded-md">
            {t("admin.loading")}
          </div>
        ) : users.length === 0 ? (
          <div className="border border-dashed border-border/40 p-8 text-center text-xs text-muted-foreground rounded-md">
            {t("admin.empty")}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="border border-dashed border-border/40 p-8 text-center text-xs text-muted-foreground rounded-md">
            {t("admin.noSearchResults")}
          </div>
        ) : (
          filteredUsers.map((user) => (
            <div
              key={user.id}
              className="grid gap-3 border border-border/60 bg-black/15 p-3.5 rounded-md transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_0_8px_rgba(245,169,127,0.08)] sm:grid-cols-[1fr_auto] sm:items-center"
            >
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-foreground">{user.name}</div>
                <div className="truncate text-xs text-muted-foreground">{user.email}</div>
                <div className="mt-1 text-[11px] text-muted-foreground/60 font-mono tabular-nums">
                  {t("common.created")}: {formatUserDate(user.createdAt, language)}
                </div>
              </div>
              <label className="flex min-h-10 items-center gap-2 text-xs text-muted-foreground">
                <span>{t("common.role")}</span>
                <select
                  aria-label={`${t("common.role")} ${user.email}`}
                  value={user.role}
                  disabled={updatingId === user.id}
                  onChange={(event) => {
                    const nextRole = event.target.value as ManagedUser["role"];
                    void updateRole(user.id, nextRole);
                  }}
                  className="min-h-9 rounded border border-border/60 bg-black/40 px-2.5 text-xs text-foreground outline-none transition-[border-color,box-shadow] focus:border-primary/60 focus:shadow-[0_0_6px_rgba(245,169,127,0.12)] disabled:cursor-wait disabled:opacity-60 cursor-pointer font-sans"
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {t(`role.${role}`)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
