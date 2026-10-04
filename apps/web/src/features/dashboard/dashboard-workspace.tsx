import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import Sidebar from "@/shared/components/layout/sidebar";
import { MobileBottomNav } from "@/shared/components/layout/mobile-bottom-nav";
import { MobileNavDrawer } from "@/shared/components/layout/mobile-nav-drawer";
import { TicketFeed } from "./ticket-feed";
import { DashboardSkeleton } from "./dashboard-skeleton";
import { useTicketWorkspace } from "./use-ticket-workspace";
import { useNotificationStream } from "./use-notification-stream";
import { ticketDraftStorageKey } from "@/features/dashboard/api";
import { useRouteContext } from "@tanstack/react-router";
import { BackgroundSpotlight } from "@/shared/components/hud/background-spotlight";
import { useTelemetry } from "@/lib/telemetry";
import { FooterDiagnosticsTray } from "@/shared/components/layout/footer-diagnostics-tray";

const NewTicketForm = lazy(() =>
  import("./new-ticket-form").then((module) => ({ default: module.NewTicketForm })),
);
const TicketDetail = lazy(() =>
  import("./ticket-detail").then((module) => ({ default: module.TicketDetail })),
);
const NotificationInbox = lazy(() =>
  import("./notification-inbox").then((module) => ({ default: module.NotificationInbox })),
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
  const telemetry = useTelemetry();
  const workspace = useTicketWorkspace({ sessionRole, sessionUserId: sessionUser?.id });
  const navigation = workspace.navigation;
  const { isStaff, isAdmin } = workspace.detail.viewer;

  useNotificationStream({
    enabled: Boolean(sessionUser?.id),
    onSelectTicket: workspace.navigation.openNotificationTicket,
  });

  const [isMobileDrawerOpen, setIsMobileDrawerOpen] = useState(false);
  const [isFirstLoginSettling, setIsFirstLoginSettling] = useState(() => {
    try {
      return sessionStorage.getItem("c2i_just_logged_in") === "true";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (isFirstLoginSettling) {
      try {
        sessionStorage.removeItem("c2i_just_logged_in");
      } catch {}
      if (!workspace.feed.isLoading) {
        setIsFirstLoginSettling(false);
      }
    }
  }, [isFirstLoginSettling, workspace.feed.isLoading]);

  useEffect(() => {
    if (workspace.detail.selectedTicket) {
      const { status, title } = workspace.detail.selectedTicket;
      document.title = `[${status}] ${title} — C2I Forum`;
      return;
    }

    switch (navigation.activeNav) {
      case "new-ticket":
        document.title = "New Ticket — C2I Forum";
        break;
      case "user-management":
        document.title = "User Management — C2I Forum";
        break;
      case "categories":
        document.title = "Categories — C2I Forum";
        break;
      case "moderation":
        document.title = "Moderation Queue — C2I Forum";
        break;
      case "notifications":
        document.title = "Notifications — C2I Forum";
        break;
      case "about-us":
        document.title = "About Us — C2I Forum";
        break;
      case "legal-notice":
        document.title = "Legal Notice — C2I Forum";
        break;
      case "my-tickets":
        document.title = "My Tickets — C2I Forum";
        break;
      default:
        document.title = "Tickets Dashboard — C2I Forum";
        break;
    }
  }, [workspace.detail.selectedTicket, navigation.activeNav]);

  const toggleMobileDrawer = useCallback(() => {
    setIsMobileDrawerOpen((prev) => !prev);
  }, []);

  const closeMobileDrawer = useCallback(() => {
    setIsMobileDrawerOpen(false);
  }, []);

  return (
    <div className="flex flex-col md:flex md:flex-row h-full overflow-hidden bg-background relative text-foreground font-sans">
      <BackgroundSpotlight />

      {/* Desktop Sidebar */}
      <div className="hidden md:block h-full relative z-10 shrink-0">
        <Sidebar
          activeNav={navigation.activeNav}
          setActiveNav={navigation.onNavChange}
          isStaff={isStaff}
          isAdmin={isAdmin}
        />
      </div>

      {/* Main Workspace Content */}
      <div className="flex-1 flex flex-col h-full overflow-hidden relative z-10 pb-[calc(3.5rem+env(safe-area-inset-bottom,0px))] md:pb-0 min-w-0">
        {(!telemetry.isOnline || !telemetry.dbConnected) && (
          <div className="px-3 py-1.5 bg-destructive/15 border-b border-destructive/40 text-destructive text-xs font-sans flex items-center justify-between gap-2 shrink-0 animate-in fade-in transition-opacity duration-200">
            <div className="flex items-center gap-2">
              <span className="font-bold">System Alert</span>
              <span>
                {!telemetry.isOnline
                  ? "System: Offline — Server unreachable"
                  : "Database: Disconnected — Writes paused"}
              </span>
            </div>
            <span className="text-[10px] opacity-80 tracking-wide font-mono">Reconnecting...</span>
          </div>
        )}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <Suspense fallback={<DashboardSkeleton />}>
            {isFirstLoginSettling && workspace.feed.isLoading ? (
              <DashboardSkeleton />
            ) : navigation.activeNav === "user-management" && isAdmin ? (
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
            ) : navigation.activeNav === "notifications" && !workspace.feed.selectedTicketId ? (
              <NotificationInbox
                onBack={navigation.goToAllTickets}
                onSelectTicket={workspace.navigation.openNotificationTicket}
              />
            ) : workspace.feed.selectedTicketId ? (
              <TicketDetail {...workspace.detail} onBack={navigation.clearSelection} />
            ) : (
              <TicketFeed {...workspace.feed} />
            )}
          </Suspense>
        </div>
        <FooterDiagnosticsTray />
      </div>

      {/* Mobile Drawer & Sticky Bottom Nav */}
      <MobileNavDrawer
        isOpen={isMobileDrawerOpen}
        onClose={closeMobileDrawer}
        activeNav={navigation.activeNav}
        setActiveNav={navigation.onNavChange}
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
