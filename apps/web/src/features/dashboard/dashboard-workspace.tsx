import { lazy, Suspense, useCallback, useState } from "react";
import Sidebar from "@/shared/components/layout/sidebar";
import { MobileBottomNav } from "@/shared/components/layout/mobile-bottom-nav";
import { MobileNavDrawer } from "@/shared/components/layout/mobile-nav-drawer";
import { TicketFeed } from "./ticket-feed";
import { useTicketWorkspace } from "./use-ticket-workspace";
import { ticketDraftStorageKey } from "@/features/dashboard/api";
import { useRouteContext } from "@tanstack/react-router";

const NewTicketForm = lazy(() =>
  import("./new-ticket-form").then((module) => ({ default: module.NewTicketForm })),
);
const TicketDetail = lazy(() =>
  import("./ticket-detail").then((module) => ({ default: module.TicketDetail })),
);
const CategoryManagement = lazy(() => import("@/features/admin/category-management"));
const AdminUserManagement = lazy(() =>
  import("@/features/admin/admin-user-management").then((m) => ({
    default: m.AdminUserManagement,
  })),
);
const ModerationQueue = lazy(() =>
  import("@/features/admin/moderation-queue").then((m) => ({
    default: m.ModerationQueue,
  })),
);
const AboutUs = lazy(() =>
  import("@/features/information/about-us").then((m) => ({
    default: m.AboutUs,
  })),
);
const LegalNotice = lazy(() =>
  import("@/features/information/legal-notice").then((m) => ({
    default: m.LegalNotice,
  })),
);

export function DashboardWorkspace() {
  const context = useRouteContext({ strict: false }) as {
    session?: { data?: { user?: { id?: string; role?: string } } };
  };
  const session = context?.session;
  const sessionUser = session?.data?.user;
  const sessionRole = sessionUser?.role;
  const workspace = useTicketWorkspace({ sessionRole });
  const navigation = workspace.navigation;
  const { isStaff, isAdmin } = workspace.detail;

  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);

  const toggleMobileDrawer = useCallback(() => {
    setIsMobileDrawerOpen((prev) => !prev);
  }, []);

  const closeMobileDrawer = useCallback(() => {
    setIsMobileDrawerOpen(false);
  }, []);

  return (
    <div className="flex flex-col md:flex md:flex-row h-full overflow-hidden bg-background relative text-foreground font-mono">
      <div className="absolute inset-0 pointer-events-none opacity-[0.15] bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-[size:24px_24px]" />

      {/* Desktop Sidebar */}
      <div className="hidden md:block h-full relative z-10 shrink-0">
        <Sidebar
          activeNav={navigation.activeNav}
          setActiveNav={navigation.onNavChange}
          activeCategory={navigation.activeCategory}
          setActiveCategory={navigation.onCategoryChange}
          categories={navigation.activeCategories}
          isStaff={isStaff}
          isAdmin={isAdmin}
        />
      </div>

      {/* Main Workspace Content */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative z-10 pb-14 md:pb-0 min-w-0">
        <Suspense fallback={null}>
          {navigation.activeNav === "user-management" && isAdmin ? (
            <AdminUserManagement onBack={navigation.goToAllTickets} />
          ) : navigation.activeNav === "categories" && isStaff ? (
            <CategoryManagement onBack={navigation.goToAllTickets} />
          ) : navigation.activeNav === "moderation" && isAdmin ? (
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
        </Suspense>
      </div>

      {/* Mobile Drawer & Sticky Bottom Nav */}
      <MobileNavDrawer
        isOpen={isMobileDrawerOpen}
        onClose={closeMobileDrawer}
        activeNav={navigation.activeNav}
        setActiveNav={navigation.onNavChange}
        activeCategory={navigation.activeCategory}
        setActiveCategory={navigation.onCategoryChange}
        categories={navigation.activeCategories}
        isStaff={isStaff}
        isAdmin={isAdmin}
      />
      <MobileBottomNav
        activeNav={navigation.activeNav}
        onNavChange={navigation.onNavChange}
        onToggleDrawer={toggleMobileDrawer}
        isDrawerOpen={isMobileDrawerOpen}
      />
    </div>
  );
}
