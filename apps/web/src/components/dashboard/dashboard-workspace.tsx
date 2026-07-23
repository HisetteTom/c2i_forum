import Sidebar from "@/components/sidebar";
import CategoryManagement from "@/components/category-management";
import { AdminUserManagement } from "@/components/admin-user-management";
import { ModerationQueue } from "@/components/moderation-queue";
import { AboutUs } from "@/components/about-us";
import { LegalNotice } from "@/components/legal-notice";
import { NewTicketForm } from "./new-ticket-form";
import { TicketFeed } from "./ticket-feed";
import { TicketDetail } from "./ticket-detail";
import { useDashboardState } from "./use-dashboard-state";
import { ticketDraftStorageKey } from "./api";
import { useRouteContext } from "@tanstack/react-router";

export function DashboardWorkspace() {
  const context = useRouteContext({ strict: false }) as {
    session?: { data?: { user?: { id?: string; role?: string } } };
  };
  const session = context?.session;
  const sessionUser = session?.data?.user;
  const sessionRole = sessionUser?.role;
  const isStaff = sessionRole === "ADMIN" || sessionRole === "TECHNICIAN";
  const state = useDashboardState({ sessionRole });
  return (
    <div className="grid grid-cols-[260px_1fr] h-full overflow-hidden bg-background relative text-foreground font-mono">
      <div className="absolute inset-0 pointer-events-none opacity-[0.15] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:24px_24px]" />
      <Sidebar
        activeNav={state.activeNav}
        setActiveNav={(nav) => {
          state.setActiveNav(nav);
          state.setSelectedTicketId(null);
        }}
        activeCategory={state.activeCategory}
        setActiveCategory={(cat) => {
          state.setActiveCategory(cat);
          state.setSelectedTicketId(null);
        }}
        categories={state.activeCategories}
        isStaff={isStaff}
        isAdmin={sessionRole === "ADMIN"}
      />
      <div className="flex flex-col h-full overflow-hidden relative z-10">
        {state.activeNav === "user-management" && sessionRole === "ADMIN" ? (
          <AdminUserManagement onBack={() => state.setActiveNav("all-tickets")} />
        ) : state.activeNav === "categories" && isStaff ? (
          <CategoryManagement
            onBack={() => state.setActiveNav("all-tickets")}
            onCategoriesChange={state.setCategories}
          />
        ) : state.activeNav === "moderation" && sessionRole === "ADMIN" ? (
          <ModerationQueue onBack={() => state.setActiveNav("all-tickets")} />
        ) : state.activeNav === "about-us" ? (
          <AboutUs onBack={() => state.setActiveNav("all-tickets")} />
        ) : state.activeNav === "legal-notice" ? (
          <LegalNotice onBack={() => state.setActiveNav("all-tickets")} />
        ) : state.activeNav === "new-ticket" ? (
          <NewTicketForm
            categories={state.activeCategories}
            draftStorageKey={ticketDraftStorageKey(sessionUser?.id ?? "anonymous")}
            onCancel={() => state.setActiveNav("all-tickets")}
            onCreated={(ticketId) => {
              state.setActiveNav("all-tickets");
              state.setActiveCategory(null);
              state.setSearchQuery("");
              state.setStatusFilter("ALL");
              state.setSelectedTicketId(ticketId);
            }}
          />
        ) : state.selectedTicketId ? (
          <TicketDetail
            {...state}
            isStaff={isStaff}
            onBack={() => state.setSelectedTicketId(null)}
          />
        ) : (
          <TicketFeed
            tickets={state.tickets}
            selectedTicketId={state.selectedTicketId}
            onSelect={state.setSelectedTicketId}
            searchQuery={state.searchQuery}
            onSearchChange={state.setSearchQuery}
            statusFilter={state.statusFilter}
            onStatusFilterChange={state.setStatusFilter}
            isLoading={state.isLoading}
            error={state.error}
            paginationError={state.paginationError}
            nextCursor={state.nextCursor}
            isLoadingMore={state.isLoadingMore}
            onLoadMore={() => void state.loadMoreTickets()}
          />
        )}
      </div>
    </div>
  );
}
