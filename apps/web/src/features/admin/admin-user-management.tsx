import { useEffect, useState } from "react";
import { env } from "@c2i_forum/env/web";
import { HudSearch } from "@/shared/components/hud/hud-icons";
import { HudBackButton } from "@/shared/components/hud/hud-back-button";
import { useI18n } from "@/lib/i18n";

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
        // SAFETY: Server users endpoint returns JSON payload with ManagedUser array.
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
        // SAFETY: Server error responses return standard { error?: { code?: string } } structure.
        const body = (await response.json().catch(() => null)) as {
          error?: { code?: string };
        } | null;
        throw new Error(body?.error?.code ?? "ROLE_UPDATE_FAILED");
      }
      // SAFETY: Server role update endpoint returns JSON payload with updated ManagedUser.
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

  return (
    <div className="flex h-full flex-col bg-card/5 font-mono">
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/10 p-2.5 sm:p-4">
        <div className="truncate">
          <div className="text-xs font-bold text-foreground truncate">{t("admin.title")}</div>
          <div className="mt-0.5 text-[10px] text-muted-foreground truncate">
            {t("admin.subtitle")}
          </div>
        </div>
        <HudBackButton onClick={onBack} />
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {/* Search Console */}
        <div className="relative flex items-center rounded border border-border/70 bg-black/30 px-3 py-2 transition-[border-color,box-shadow] focus-within:border-primary/50 focus-within:shadow-[0_0_8px_rgba(245,169,127,0.15)]">
          <span className="mr-2 text-xs font-bold text-primary shrink-0 whitespace-nowrap">
            // SEARCH
          </span>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("admin.searchPlaceholder")}
            className="w-full border-none bg-transparent font-mono text-base sm:text-xs text-foreground outline-none placeholder:text-muted-foreground/70"
          />
          <HudSearch className="size-3.5 text-muted-foreground/80" />
        </div>

        {error && (
          <div className="border border-destructive/40 bg-destructive/10 p-3 text-[10px] text-destructive">
            //{" "}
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
          <div className="border border-dashed border-border/40 p-8 text-center text-xs font-bold text-muted-foreground">
            {t("admin.loading")}
          </div>
        ) : users.length === 0 ? (
          <div className="border border-dashed border-border/40 p-8 text-center text-xs text-muted-foreground">
            {t("admin.empty")}
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="border border-dashed border-border/40 p-8 text-center text-xs text-muted-foreground">
            {t("admin.noSearchResults")}
          </div>
        ) : (
          filteredUsers.map((user) => (
            <div
              key={user.id}
              className="grid gap-3 border border-border/60 bg-black/15 p-3 transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_0_8px_rgba(245,169,127,0.08)] sm:grid-cols-[1fr_auto] sm:items-center"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-foreground">{user.name}</div>
                <div className="truncate text-[10px] text-muted-foreground">{user.email}</div>
                <div className="mt-1 text-[9px] text-muted-foreground/60">
                  {t("common.created")}: {formatUserDate(user.createdAt, language)}
                </div>
              </div>
              <label className="flex min-h-10 items-center gap-2 text-[9px] text-muted-foreground">
                <span>{t("common.role")}</span>
                <select
                  aria-label={`${t("common.role")} ${user.email}`}
                  value={user.role}
                  disabled={updatingId === user.id}
                  onChange={(event) => {
                    // SAFETY: Select element options are strictly populated from ROLES array.
                    const nextRole = event.target.value as ManagedUser["role"];
                    void updateRole(user.id, nextRole);
                  }}
                  className="min-h-10 border border-border/60 bg-black/40 px-2 text-[10px] text-foreground outline-none transition-[border-color,box-shadow] focus:border-primary/60 focus:shadow-[0_0_6px_rgba(245,169,127,0.12)] disabled:cursor-wait disabled:opacity-60"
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
