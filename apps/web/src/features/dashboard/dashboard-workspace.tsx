import Sidebar from "@/shared/components/layout/sidebar";
import CategoryManagement from "@/features/admin/category-management";
import { AdminUserManagement } from "@/features/admin/admin-user-management";
import { ModerationQueue } from "@/features/admin/moderation-queue";
import { AboutUs } from "@/features/information/about-us";
import { LegalNotice } from "@/features/information/legal-notice";
import { NewTicketForm } from "./new-ticket-form";
import { TicketFeed } from "./ticket-feed";
import { TicketDetail } from "./ticket-detail";
import { useTicketWorkspace } from "./use-ticket-workspace";
import { ticketDraftStorageKey } from "@/features/dashboard/api";
import { useRouteContext } from "@tanstack/react-router";

export function DashboardWorkspace() {
  const context = useRouteContext({ strict: false }) as {
    session?: { data?: { user?: { id?: string; role?: string } } };
  };
  const session = context?.session;
  const sessionUser = session?.data?.user;
  const sessionRole = sessionUser?.role;
  const isStaff = sessionRole === "ADMIN" || sessionRole === "TECHNICIAN";
  const workspace = useTicketWorkspace({ sessionRole });
  const navigation = workspace.navigation;
  return (
    <div className="grid grid-cols-[260px_1fr] h-full overflow-hidden bg-background relative text-foreground font-mono">
      <div className="absolute inset-0 pointer-events-none opacity-[0.15] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:24px_24px]" />
      <Sidebar
        activeNav={navigation.activeNav}
        setActiveNav={navigation.onNavChange}
        activeCategory={navigation.activeCategory}
        setActiveCategory={navigation.onCategoryChange}
        categories={navigation.activeCategories}
        isStaff={isStaff}
        isAdmin={sessionRole === "ADMIN"}
      />
      <div className="flex flex-col h-full overflow-hidden relative z-10">
        {navigation.activeNav === "user-management" && sessionRole === "ADMIN" ? (
          <AdminUserManagement onBack={navigation.goToAllTickets} />
        ) : navigation.activeNav === "categories" && isStaff ? (
          <CategoryManagement onBack={navigation.goToAllTickets} />
        ) : navigation.activeNav === "moderation" && sessionRole === "ADMIN" ? (
          <ModerationQueue onBack={navigation.goToAllTickets} />
        ) : navigation.activeNav === "about-us" ? (
          <AboutUs onBack={navigation.goToAllTickets} />
        ) : navigation.activeNav === "legal-notice" ? (
          <LegalNotice onBack={navigation.goToAllTickets} />
        ) : navigation.activeNav === "new-ticket" ? (
          <NewTicketForm
            categories={navigation.activeCategories}
            draftStorageKey={ticketDraftStorageKey(sessionUser?.id ?? "anonymous")}
            onCancel={navigation.goToAllTickets}
            onCreated={workspace.navigation.openCreatedTicket}
          />
        ) : workspace.feed.selectedTicketId ? (
          <TicketDetail {...workspace.detail} onBack={navigation.clearSelection} />
        ) : (
          <TicketFeed {...workspace.feed} />
        )}
      </div>
    </div>
  );
}
