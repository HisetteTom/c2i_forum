import { Link } from "@tanstack/react-router";

import { useI18n } from "@/lib/i18n";
import { C2ILogo } from "./c2i-logo";
import { ModeToggle } from "./mode-toggle";

export default function PublicHeader() {
  const { language, t, toggleLanguage } = useI18n();

  return (
    <div className="border-b border-border bg-card/45 backdrop-blur-md">
      <div className="flex flex-row items-center justify-between px-2.5 py-1.5 sm:px-6 sm:py-3">
        <Link to="/" className="transition-transform active:scale-[0.96]">
          <C2ILogo />
        </Link>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggleLanguage}
            aria-label={t("common.switchLanguage")}
            title={t("common.switchLanguage")}
            className="min-h-10 min-w-10 border border-border/60 px-2 font-mono text-[10px] font-bold text-muted-foreground transition-[border-color,color,transform] hover:border-primary/50 hover:text-primary active:scale-[0.96]"
          >
            {language === "en" ? "FR" : "EN"}
          </button>
          <ModeToggle />
        </div>
      </div>
    </div>
  );
}
