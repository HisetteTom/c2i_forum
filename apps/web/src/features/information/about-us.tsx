import { useI18n } from "@/lib/i18n";
import { HudTerminal, HudMessage, HudUser } from "@/shared/components/hud/hud-icons";
import { HudBackButton } from "@/shared/components/hud/hud-back-button";

export function AboutUs({ onBack }: { onBack: () => void }) {
  const { language } = useI18n();
  const isFr = language === "fr";

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-card/5 font-mono">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/10 p-2.5 sm:p-4 shrink-0">
        <div className="truncate text-left">
          <div className="text-xs font-bold text-foreground truncate">
            {isFr ? "// A_PROPOS_DE_NOUS" : "// ABOUT_US"}
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground truncate">
            {isFr
              ? "Présentation du service C2I & Informations de contact"
              : "C2I Support Forum Overview & Contact Information"}
          </div>
        </div>
        <HudBackButton onClick={onBack} />
      </div>

      {/* Main Content (Centered Middle of Screen) */}
      <div className="flex-1 flex flex-col items-center justify-center p-4 sm:p-8 text-center">
        <div className="w-full max-w-3xl space-y-6 my-auto">
          {/* Intro */}
          <div className="p-6 border border-border/70 bg-black/20 rounded flex flex-col gap-3 relative text-center">
            <div className="absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-primary pointer-events-none z-10" />
            <div className="absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-primary pointer-events-none z-10" />
            <div className="absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-primary pointer-events-none z-10" />
            <div className="absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-primary pointer-events-none z-10" />
            <h2 className="text-sm font-bold text-primary flex items-center justify-center gap-2">
              <HudTerminal className="size-4" />
              <span>{isFr ? "Plateforme C2I Support Forum" : "C2I Support Forum Platform"}</span>
            </h2>
            <p className="text-xs leading-relaxed text-foreground font-sans max-w-2xl mx-auto">
              {isFr
                ? "Bienvenue sur la plateforme de support informatique C2I de JUNIA. Notre équipe d'étudiants et de techniciens est dédiée à vous accompagner dans la résolution de vos problèmes réseau, matériels, logiciels et d'accès aux services informatiques du campus."
                : "Welcome to the JUNIA C2I IT Support Platform. Our team of students and technicians is dedicated to assisting you with networking, hardware, software, and campus digital account access issues."}
            </p>
          </div>

          {/* Contact Info Cards Grid */}
          <div className="space-y-4">
            <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider text-center">
              {isFr ? "// NOUS_CONTACTER_&_RETROUVER" : "// CONTACT_&_LOCATION"}
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {/* Discord */}
              <div className="p-4 border border-border/60 bg-black/30 rounded space-y-2.5 flex flex-col items-center text-center transition-[border-color,box-shadow] hover:border-primary/40">
                <div className="flex items-center justify-center gap-2 text-primary font-bold text-xs">
                  <HudMessage className="size-4" />
                  <span>DISCORD</span>
                </div>
                <p className="text-xs text-foreground font-sans">
                  {isFr ? "Rejoignez notre serveur communautaire :" : "Join our community server:"}
                </p>
                <a
                  href="https://discord.gg/YaXYUHtxH4"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-xs font-bold text-primary hover:underline"
                >
                  discord.gg/YaXYUHtxH4
                </a>
              </div>

              {/* Instagram */}
              <div className="p-4 border border-border/60 bg-black/30 rounded space-y-2.5 flex flex-col items-center text-center transition-[border-color,box-shadow] hover:border-primary/40">
                <div className="flex items-center justify-center gap-2 text-primary font-bold text-xs">
                  <HudUser className="size-4" />
                  <span>INSTAGRAM</span>
                </div>
                <p className="text-xs text-foreground font-sans">
                  {isFr
                    ? "Suivez nos actualités & annonces :"
                    : "Follow our updates & announcements:"}
                </p>
                <a
                  href="https://instagram.com/c2i.junia"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-xs font-bold text-primary hover:underline"
                >
                  @c2i.junia
                </a>
              </div>

              {/* Salle Physique */}
              <div className="p-4 border border-border/60 bg-black/30 rounded space-y-2.5 flex flex-col items-center text-center transition-[border-color,box-shadow] hover:border-primary/40">
                <div className="flex items-center justify-center gap-2 text-primary font-bold text-xs">
                  <HudTerminal className="size-4" />
                  <span>{isFr ? "PERMANENCE PHYSIQUE" : "PHYSICAL LOCATION"}</span>
                </div>
                <p className="text-xs text-foreground font-sans">
                  {isFr ? "Venez nous rencontrer sur le campus :" : "Visit our office on campus:"}
                </p>
                <div className="text-xs font-bold text-foreground">
                  {isFr ? "Salle A817 à IC2" : "Room A817 at IC2"}
                </div>
                <div className="text-[10px] text-muted-foreground">
                  Bâtiment IC2 // Campus JUNIA
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
