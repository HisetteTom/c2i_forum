import { useEffect, useState } from "react";
import { env } from "@c2i_forum/env/web";

export type ManagedUser = {
  id: string;
  name: string;
  email: string;
  role: "STUDENT" | "TECHNICIAN" | "ADMIN";
  createdAt: string;
  updatedAt: string;
};

type AdminCopy = {
  title: string;
  subtitle: string;
  back: string;
  role: string;
  created: string;
  loading: string;
  empty: string;
  roles: Record<ManagedUser["role"], string>;
  errors: Record<string, string>;
  fallbackError: string;
};

const copy: Record<"en" | "fr", AdminCopy> = {
  en: {
    title: "// ADMIN_USER_DIRECTORY",
    subtitle: "Role changes apply on the next authorization check.",
    back: "[BACK_TO_TICKETS]",
    role: "[ROLE]",
    created: "CREATED",
    loading: "// LOADING_USER_DIRECTORY",
    empty: "// NO_USERS_FOUND",
    roles: { STUDENT: "STUDENT", TECHNICIAN: "TECHNICIAN", ADMIN: "ADMIN" },
    errors: {
      USER_MANAGEMENT_UNAVAILABLE: "The user directory is unavailable.",
      ROLE_UPDATE_FAILED: "The role change could not be saved.",
      FINAL_ADMIN_PROTECTED: "The final Admin cannot be demoted.",
      ROLE_UNCHANGED: "That User already has this role.",
    },
    fallbackError: "The role change could not be saved.",
  },
  fr: {
    title: "// ANNUAIRE_ADMINISTRATEUR",
    subtitle: "Les changements de rôle s'appliquent à la prochaine autorisation.",
    back: "[RETOUR_AUX_TICKETS]",
    role: "[RÔLE]",
    created: "CRÉÉ",
    loading: "// CHARGEMENT_DE_L_ANNUAIRE",
    empty: "// AUCUN_UTILISATEUR",
    roles: { STUDENT: "ÉTUDIANT", TECHNICIAN: "TECHNICIEN", ADMIN: "ADMIN" },
    errors: {
      USER_MANAGEMENT_UNAVAILABLE: "L'annuaire des utilisateurs est indisponible.",
      ROLE_UPDATE_FAILED: "Le changement de rôle n'a pas pu être enregistré.",
      FINAL_ADMIN_PROTECTED: "Le dernier Admin ne peut pas être rétrogradé.",
      ROLE_UNCHANGED: "Cet utilisateur possède déjà ce rôle.",
    },
    fallbackError: "Le changement de rôle n'a pas pu être enregistré.",
  },
};

function getAdminCopy() {
  const language = typeof navigator === "undefined" ? "en" : navigator.language.toLowerCase();
  return language.startsWith("fr") ? copy.fr : copy.en;
}

function formatUserDate(value: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

export function AdminUserManagement({ onBack }: { onBack: () => void }) {
  const messages = getAdminCopy();
  const roles = Object.keys(messages.roles) as ManagedUser["role"][];
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetch(new URL("/api/admin/users", env.VITE_SERVER_URL), {
      credentials: "include",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("USER_MANAGEMENT_UNAVAILABLE");
        return (await response.json()) as { users: ManagedUser[] };
      })
      .then((body) => setUsers(body.users))
      .catch((requestError: unknown) => {
        if (requestError instanceof DOMException && requestError.name === "AbortError") return;
        setError(messages.errors.USER_MANAGEMENT_UNAVAILABLE);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [messages]);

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
      setError(messages.errors[code] ?? messages.fallbackError);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="flex h-full flex-col bg-card/5 font-mono">
      <div className="flex items-center justify-between border-b border-border bg-card/10 p-4">
        <div>
          <div className="text-xs font-bold text-foreground">{messages.title}</div>
          <div className="mt-1 text-[10px] text-muted-foreground">{messages.subtitle}</div>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="min-h-10 border border-border/60 px-3 py-2 text-[10px] text-muted-foreground transition-[border-color,color,transform] hover:border-primary/50 hover:text-primary active:scale-[0.96]"
        >
          {messages.back}
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {error && (
          <div className="border border-destructive/40 bg-destructive/10 p-3 text-[10px] text-destructive">
            // {error}
          </div>
        )}
        {isLoading ? (
          <div className="border border-dashed border-border/40 p-8 text-center text-xs font-bold text-muted-foreground">
            {messages.loading}
          </div>
        ) : users.length === 0 ? (
          <div className="border border-dashed border-border/40 p-8 text-center text-xs text-muted-foreground">
            {messages.empty}
          </div>
        ) : (
          users.map((user) => (
            <div
              key={user.id}
              className="grid gap-3 border border-border/60 bg-black/15 p-3 transition-[border-color,box-shadow] hover:border-primary/40 hover:shadow-[0_0_8px_rgba(245,169,127,0.08)] sm:grid-cols-[1fr_auto] sm:items-center"
            >
              <div className="min-w-0">
                <div className="truncate text-xs font-bold text-foreground">{user.name}</div>
                <div className="truncate text-[10px] text-muted-foreground">{user.email}</div>
                <div className="mt-1 text-[9px] text-muted-foreground/60">
                  {messages.created}: {formatUserDate(user.createdAt)}
                </div>
              </div>
              <label className="flex min-h-10 items-center gap-2 text-[9px] text-muted-foreground">
                <span>{messages.role}</span>
                <select
                  aria-label={`${messages.role} ${user.email}`}
                  value={user.role}
                  disabled={updatingId === user.id}
                  onChange={(event) =>
                    void updateRole(user.id, event.target.value as ManagedUser["role"])
                  }
                  className="min-h-10 border border-border/60 bg-black/40 px-2 text-[10px] text-foreground outline-none transition-[border-color,box-shadow] focus:border-primary/60 focus:shadow-[0_0_6px_rgba(245,169,127,0.12)] disabled:cursor-wait disabled:opacity-60"
                >
                  {roles.map((role) => (
                    <option key={role} value={role}>
                      {messages.roles[role]}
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
