import { memo } from "react";
import { cn } from "@c2i_forum/ui/lib/utils";
import {
  HudArchives,
  HudFolders,
  HudShieldWarning,
  HudUsersGroup,
} from "@/shared/components/hud/hud-icons";
import type { ForumCategory } from "@/features/dashboard/api";
import { useI18n } from "@/lib/i18n";
import { logTelemetry } from "@/lib/telemetry";

interface MobileNavDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeNav: string;
  setActiveNav: (nav: string) => void;
  activeCategory: string | null;
  setActiveCategory: (cat: string | null) => void;
  categories: ForumCategory[];
  isStaff?: boolean;
  isAdmin?: boolean;
}

export const MobileNavDrawer = memo(function MobileNavDrawer({
  isOpen,
  onClose,
  activeNav,
  setActiveNav,
  activeCategory,
  setActiveCategory,
  categories,
  isStaff = false,
  isAdmin = false,
}: MobileNavDrawerProps) {
  const { t } = useI18n();

  if (!isOpen) return null;

  const adminItems = [
    ...(isStaff
      ? [{ id: "categories", label: t("nav.categories"), code: "05", icon: HudFolders }]
      : []),
    ...(isAdmin
      ? [
          { id: "moderation", label: t("nav.moderation"), code: "06", icon: HudShieldWarning },
          {
            id: "user-management",
            label: t("nav.userManagement"),
            code: "07",
            icon: HudUsersGroup,
          },
        ]
      : []),
  ];

  return (
    <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end select-none font-mono">
      {/* Semi-transparent backdrop overlay with smooth fade-in */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close menu"
        className="fixed inset-0 bg-black/75 backdrop-blur-sm transition-opacity animate-in fade-in duration-300 cursor-pointer"
      />

      {/* Micro-animated Bottom Menu Panel (Square HUD Blueprint Style) */}
      <div className="relative z-10 bg-card/95 border-t border-border backdrop-blur-xl max-h-[75vh] overflow-y-auto p-4 space-y-5 shadow-2xl animate-in slide-in-from-bottom duration-300 cubic-bezier(0.16,1,0.3,1)">
        {/* Header Bar */}
        <div className="flex items-center justify-between border-b border-border/60 pb-3">
          <span className="text-xs font-bold text-primary tracking-wide flex items-center gap-2">
            <span className="inline-block size-2 rounded-full bg-primary animate-pulse" />
            CONTROL_PANEL
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] px-3 text-[11px] font-bold text-primary border border-primary/50 hover:bg-primary/10 rounded-none active:scale-95 transition-all duration-150 cursor-pointer"
          >
            ✕ CLOSE
          </button>
        </div>

        {/* 1. Category Selector */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between px-1">
            <span className="text-[10px] font-bold text-primary tracking-wider">
              {t("nav.categories")}
            </span>
            {activeCategory && (
              <button
                type="button"
                onClick={() => {
                  logTelemetry("FILTER: RESET_CATEGORY");
                  setActiveCategory(null);
                }}
                className="text-[9px] text-primary hover:underline"
              >
                {t("nav.reset")}
              </button>
            )}
          </div>
          <div className="relative flex items-center bg-black/30 border border-border/70 rounded-none px-3 py-2">
            <HudFolders className="size-4 text-primary shrink-0 mr-2" />
            <select
              aria-label="Category filter"
              value={activeCategory ?? ""}
              onChange={(e) => {
                const val = e.target.value;
                logTelemetry(`FILTER: CAT [${val ? val.toUpperCase() : "ALL"}]`);
                setActiveCategory(val || null);
                onClose();
              }}
              className="w-full bg-transparent border-none outline-none text-xs text-foreground font-mono"
            >
              <option value="" className="bg-card text-foreground">
                [ALL CATEGORIES] ({categories.length})
              </option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug} className="bg-card text-foreground">
                  {cat.name} {!cat.isActive ? `(${t("common.archived")})` : ""}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 2. Admin & Moderation Section */}
        {adminItems.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-border/40">
            <span className="text-[10px] font-bold text-primary tracking-wider px-1">
              {t("nav.adminModeration")}
            </span>
            <div className="grid grid-cols-1 gap-1.5">
              {adminItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeNav === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => {
                      logTelemetry(`NAV: [${item.id.toUpperCase()}]`);
                      setActiveNav(item.id);
                      onClose();
                    }}
                    className={cn(
                      "w-full flex items-center justify-between min-h-[44px] px-3 py-2 text-xs border rounded-none transition-colors text-left font-semibold",
                      isActive
                        ? "bg-primary/20 border-primary text-primary shadow-[0_0_8px_rgba(245,169,127,0.15)]"
                        : "border-border/40 bg-black/20 text-muted-foreground hover:text-foreground hover:border-border",
                    )}
                  >
                    <div className="flex items-center gap-2.5">
                      <Icon className="size-4 text-primary" />
                      <span>{item.label}</span>
                    </div>
                    <span className="text-[10px] text-primary/70">[{item.code}]</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. System Links (Archives, About Us, Legal Notice) */}
        <div className="space-y-2 pt-2 border-t border-border/40">
          <span className="text-[10px] font-bold text-muted-foreground/80 tracking-wider px-1">
            INFORMATION
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              onClick={() => {
                setActiveNav("archives");
                onClose();
              }}
              className={cn(
                "flex items-center justify-center min-h-[40px] px-2 py-1.5 text-[10px] border rounded-none text-center transition-colors font-bold",
                activeNav === "archives"
                  ? "bg-primary/20 border-primary text-primary"
                  : "border-border/40 bg-black/20 text-muted-foreground hover:text-foreground",
              )}
            >
              <div className="flex items-center gap-1.5 truncate">
                <HudArchives className="size-3 shrink-0" />
                <span className="truncate">{t("nav.archives")}</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav("about-us");
                onClose();
              }}
              className={cn(
                "flex items-center justify-center min-h-[40px] px-2 py-1.5 text-[10px] border rounded-none text-center transition-colors font-bold",
                activeNav === "about-us"
                  ? "bg-primary/20 border-primary text-primary"
                  : "border-border/40 bg-black/20 text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="truncate">{t("nav.aboutUs")}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveNav("legal-notice");
                onClose();
              }}
              className={cn(
                "flex items-center justify-center min-h-[40px] px-2 py-1.5 text-[10px] border rounded-none text-center transition-colors font-bold",
                activeNav === "legal-notice"
                  ? "bg-primary/20 border-primary text-primary"
                  : "border-border/40 bg-black/20 text-muted-foreground hover:text-foreground",
              )}
            >
              <span className="truncate">{t("nav.legalNotice")}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
});
