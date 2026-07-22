import { useI18n } from "@/lib/i18n";
import { HudShieldCheck } from "./hud-icons";

export function LegalNotice({ onBack }: { onBack: () => void }) {
  const { language } = useI18n();
  const isFr = language === "fr";

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-card/5 font-mono">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-border bg-card/10 p-4">
        <div>
          <div className="text-xs font-bold text-foreground">
            {isFr ? "// MENTIONS LÉGALES & COOKIES" : "// LEGAL NOTICE & PRIVACY"}
          </div>
          <div className="mt-1 text-[10px] text-muted-foreground">
            {isFr
              ? "Politique de confidentialité, cookies et traitement des données"
              : "Privacy policy, cookies disclosure, and data handling"}
          </div>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="px-3 py-1.5 border border-primary/50 bg-primary/10 hover:bg-primary/20 text-primary font-mono text-xs font-bold rounded-xs transition-[background-color,transform] active:scale-95 cursor-pointer"
        >
          {isFr ? "← RETOUR AUX TICKETS" : "← BACK TO TICKETS"}
        </button>
      </div>

      {/* Main Content */}
      <div className="p-6 space-y-6 max-w-4xl font-sans text-xs text-foreground leading-relaxed">
        {/* RGPD & Data Policy */}
        <div className="p-4 border border-border/70 bg-black/20 rounded space-y-3 relative font-mono">
          <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-primary" />
          <h2 className="text-sm font-bold text-primary flex items-center gap-2">
            <HudShieldCheck className="size-4" />
            <span>
              {isFr
                ? "1. Protection des Données Personnelles (RGPD)"
                : "1. Personal Data Protection (GDPR)"}
            </span>
          </h2>
          <p className="text-xs font-sans text-foreground">
            {isFr
              ? "Conformément au Règlement Général sur la Protection des Données (RGPD), les informations collectées lors de la création de votre compte (adresse e-mail institutionnelle @junia.com, nom d'utilisateur) et la création de vos tickets de support sont strictement réservées à la gestion des requêtes informatiques par l'équipe C2I."
              : "In accordance with the General Data Protection Regulation (GDPR), information collected during account creation (institutional @junia.com email address, username) and support ticket creation is strictly restricted to managing IT requests by the C2I team."}
          </p>
        </div>

        {/* Cookies & Local Storage */}
        <div className="p-4 border border-border/70 bg-black/20 rounded space-y-3 relative font-mono">
          <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-primary" />
          <h2 className="text-sm font-bold text-primary flex items-center gap-2">
            <HudShieldCheck className="size-4" />
            <span>
              {isFr
                ? "2. Utilisation des Cookies & Stockage Local"
                : "2. Cookies & Local Storage Usage"}
            </span>
          </h2>
          <p className="text-xs font-sans text-foreground">
            {isFr
              ? "Ce site utilise uniquement des cookies de session strictement nécessaires et le stockage local de votre navigateur pour maintenir votre authentification sécurisée et mémoriser la langue d'interface sélectionnée. Aucun cookie tiers à des fins publicitaires ou de traçage n'est déposé."
              : "This site uses strictly necessary session cookies and browser local storage solely to maintain secure user authentication and persist selected interface language preferences. No third-party advertising or tracking cookies are stored."}
          </p>
        </div>

        {/* Droits d'accès */}
        <div className="p-4 border border-border/70 bg-black/20 rounded space-y-3 relative font-mono">
          <div className="absolute top-0 right-0 w-2 h-2 border-t border-r border-primary" />
          <h2 className="text-sm font-bold text-primary flex items-center gap-2">
            <HudShieldCheck className="size-4" />
            <span>{isFr ? "3. Vos Droits & Rectification" : "3. Your Rights & Access"}</span>
          </h2>
          <p className="text-xs font-sans text-foreground">
            {isFr
              ? "Vous disposez d'un droit d'accès, de rectification et de suppression des données vous concernant. Pour toute demande, vous pouvez contacter l'équipe C2I directement via le forum ou en présentiel en salle A817 (Bâtiment IC2)."
              : "You have the right to access, rectify, or request deletion of your personal data. For any inquiries, please reach out to the C2I team via the forum or in person at Room A817 (IC2 Building)."}
          </p>
        </div>
      </div>
    </div>
  );
}
