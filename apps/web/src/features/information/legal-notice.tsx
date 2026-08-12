import { useI18n } from "@/lib/i18n";
import { HudBackButton } from "@/shared/components/hud/hud-back-button";

export function LegalNotice({ onBack }: { onBack: () => void }) {
  const { language } = useI18n();
  const isFr = language === "fr";

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-card/5 font-mono">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/10 p-2.5 sm:p-4 sticky top-0 backdrop-blur-md z-10 w-full">
        <div className="truncate">
          <div className="text-xs font-bold text-foreground truncate flex items-center gap-2">
            <span>
              {isFr ? "POLITIQUE_DE_CONFIDENTIALITE_&_GDPR" : "PRIVACY_POLICY_&_GDPR_NOTICE"}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground truncate">
            {isFr
              ? "Traitements des données personnelles, cookies et exercice des droits RGPD"
              : "Personal data processing, cookies matrix, and GDPR data subject rights"}
          </div>
        </div>
        <HudBackButton onClick={onBack} />
      </div>

      {/* Main Content */}
      <div className="p-4 sm:p-6 space-y-6 max-w-4xl mx-auto w-full font-sans text-xs text-foreground leading-relaxed">
        {/* 01: Data Controller */}
        <div className="p-4 border border-border/70 bg-card/40 dark:bg-black/20 rounded flex flex-col gap-3 relative font-mono">
          <div className="absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-primary pointer-events-none z-10" />
          <div className="absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-primary pointer-events-none z-10" />
          <h2 className="text-sm font-bold text-primary flex items-center gap-2">
            <span>{isFr ? "01_RESPONSABLE_DE_TRAITEMENT" : "01_DATA_CONTROLLER_IDENTITY"}</span>
          </h2>
          <div className="text-xs font-sans text-foreground space-y-2">
            <p>
              {isFr
                ? "Le responsable du traitement des données est l'équipe C2I."
                : "The data controller responsible for processing is the C2I team."}
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 pt-3 border-t border-border/40 font-mono text-[11px]">
              <div>
                <span className="text-muted-foreground">{isFr ? "Entité : " : "Entity: "}</span>
                <span className="font-semibold text-foreground">Équipe C2I</span>
              </div>
              <div>
                <span className="text-muted-foreground">
                  {isFr ? "Localisation : " : "Location: "}
                </span>
                <span className="font-semibold text-foreground">Salle A817 (Bâtiment IC2)</span>
              </div>
              <div>
                <span className="text-muted-foreground">
                  {isFr ? "Contact support : " : "Support contact: "}
                </span>
                <span className="font-semibold text-primary">Instagram @c2i.junia</span>
              </div>
              <div>
                <span className="text-muted-foreground">{isFr ? "Cadre : " : "Framework: "}</span>
                <span className="font-semibold text-foreground">UE RGPD 2016/679</span>
              </div>
            </div>
          </div>
        </div>

        {/* 02: Collected Data & Legal Basis */}
        <div className="p-4 border border-border/70 bg-card/40 dark:bg-black/20 rounded flex flex-col gap-3 relative font-mono">
          <div className="absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-primary pointer-events-none z-10" />
          <div className="absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-primary pointer-events-none z-10" />
          <h2 className="text-sm font-bold text-primary">
            <span>
              {isFr ? "02_DONNEES_COLLECTEES_&_BASE_LEGALE" : "02_COLLECTED_DATA_&_LEGAL_BASIS"}
            </span>
          </h2>
          <p className="text-xs font-sans text-foreground">
            {isFr
              ? "Dans le cadre du fonctionnement du forum, les données suivantes sont collectées pour assurer la gestion de vos demandes (Art. 6 § 1 f du RGPD) :"
              : "To run the forum, the following data is collected to manage your requests (Art. 6 § 1(f) GDPR):"}
          </p>
          <ul className="list-disc list-inside space-y-1.5 font-sans text-xs text-foreground/90 pl-1">
            <li>
              <strong className="text-foreground">
                {isFr ? "Données d'identité : " : "Identity data: "}
              </strong>
              {isFr
                ? "Adresse e-mail JUNIA (@junia.com), nom d'utilisateur public."
                : "JUNIA email address (@junia.com), public username."}
            </li>
            <li>
              <strong className="text-foreground">
                {isFr ? "Données de contenu : " : "Content data: "}
              </strong>
              {isFr
                ? "Tickets d'assistance, commentaires, pièces jointes et catégories d'incidents."
                : "Support tickets, discussion comments, attached diagnostic files, incident tags."}
            </li>
            <li>
              <strong className="text-foreground">
                {isFr ? "Données techniques : " : "Technical logs: "}
              </strong>
              {isFr
                ? "Journaux d'accès serveur, adresse IP anonymisée, dates et heures des actions."
                : "Server access logs, anonymized IP addresses, action dates and timestamps."}
            </li>
          </ul>
        </div>

        {/* 03: Cookies & Local Storage Matrix */}
        <div className="p-4 border border-border/70 bg-card/40 dark:bg-black/20 rounded flex flex-col gap-3 relative font-mono">
          <div className="absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-primary pointer-events-none z-10" />
          <div className="absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-primary pointer-events-none z-10" />
          <h2 className="text-sm font-bold text-primary">
            <span>
              {isFr
                ? "03_MATRICE_DES_COOKIES_&_STOCKAGE_LOCAL"
                : "03_COOKIES_&_LOCAL_STORAGE_MATRIX"}
            </span>
          </h2>
          <p className="text-xs font-sans text-foreground">
            {isFr
              ? "Conformément aux directives de la CNIL et à la directive ePrivacy, ce site utilise exclusivement des traceurs et clés de stockage local strictement nécessaires au fonctionnement du service. Aucun cookie tiers à visée publicitaire ou de profilage n'est utilisé."
              : "In compliance with CNIL guidelines and the ePrivacy Directive, this platform uses strictly necessary cookies and browser local storage keys essential for operating the service. No third-party advertising or profiling cookies are used."}
          </p>

          <div className="overflow-x-auto pt-2">
            <table className="w-full text-[11px] border-collapse font-mono">
              <thead>
                <tr className="border-b border-border/80 text-left text-muted-foreground bg-card/60">
                  <th className="py-2 px-2 font-bold">{isFr ? "Clé / Cookie" : "Key / Cookie"}</th>
                  <th className="py-2 px-2 font-bold">{isFr ? "Type" : "Type"}</th>
                  <th className="py-2 px-2 font-bold">{isFr ? "Finalité" : "Purpose"}</th>
                  <th className="py-2 px-2 font-bold">{isFr ? "Durée" : "Duration"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/30">
                <tr>
                  <td className="py-2 px-2 text-primary font-bold">i18n-lang</td>
                  <td className="py-2 px-2">LocalStorage</td>
                  <td className="py-2 px-2">
                    {isFr
                      ? "Mémorisation de la langue (FR/EN)"
                      : "Persist interface language preference"}
                  </td>
                  <td className="py-2 px-2">{isFr ? "Permanente" : "Persistent"}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2 text-primary font-bold">c2i_session</td>
                  <td className="py-2 px-2">Cookie HTTP (Strict)</td>
                  <td className="py-2 px-2">
                    {isFr
                      ? "Authentification sécurisée de la session"
                      : "Secure session authentication"}
                  </td>
                  <td className="py-2 px-2">{isFr ? "Session / 24h" : "Session / 24h"}</td>
                </tr>
                <tr>
                  <td className="py-2 px-2 text-primary font-bold">theme_mode</td>
                  <td className="py-2 px-2">LocalStorage</td>
                  <td className="py-2 px-2">
                    {isFr ? "Préférence de thème d'affichage HUD" : "HUD visual theme preference"}
                  </td>
                  <td className="py-2 px-2">{isFr ? "Permanente" : "Persistent"}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* 04: Infrastructure Processors */}
        <div className="p-4 border border-border/70 bg-card/40 dark:bg-black/20 rounded flex flex-col gap-3 relative font-mono">
          <div className="absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-primary pointer-events-none z-10" />
          <div className="absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-primary pointer-events-none z-10" />
          <h2 className="text-sm font-bold text-primary">
            <span>
              {isFr ? "04_SOUS_TRAITANTS_&_INFRASTRUCTURE" : "04_SUB_PROCESSORS_&_INFRASTRUCTURE"}
            </span>
          </h2>
          <p className="text-xs font-sans text-foreground">
            {isFr
              ? "Vos données sont hébergées en Union Européenne via les services suivants :"
              : "Your data is hosted in the European Union using the following services:"}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 font-mono text-[11px]">
            <div className="p-2.5 border border-border/50 bg-card/30 rounded">
              <div className="font-bold text-foreground">
                {isFr ? "Hébergement & Backend" : "Hosting & Backend"}
              </div>
              <div className="text-muted-foreground mt-0.5">
                JUNIA Private Cloud / EU Datacenter
              </div>
              <div className="text-primary text-[10px] mt-1">Conforme RGPD Art. 28</div>
            </div>
            <div className="p-2.5 border border-border/50 bg-card/30 rounded">
              <div className="font-bold text-foreground">
                {isFr ? "Base de données" : "Database Engine"}
              </div>
              <div className="text-muted-foreground mt-0.5">
                PostgreSQL Cluster (Encrypted at Rest)
              </div>
              <div className="text-primary text-[10px] mt-1">Serveurs ISO 27001</div>
            </div>
          </div>
        </div>

        {/* 05: Data Retention */}
        <div className="p-4 border border-border/70 bg-card/40 dark:bg-black/20 rounded flex flex-col gap-3 relative font-mono">
          <div className="absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-primary pointer-events-none z-10" />
          <div className="absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-primary pointer-events-none z-10" />
          <h2 className="text-sm font-bold text-primary">
            <span>
              {isFr ? "05_DUREE_DE_CONSERVATION_DES_DONNEES" : "05_DATA_RETENTION_TIMELINE"}
            </span>
          </h2>
          <ul className="list-disc list-inside space-y-1.5 font-sans text-xs text-foreground/90 pl-1">
            <li>
              <strong className="text-foreground">
                {isFr ? "Comptes utilisateurs : " : "User accounts: "}
              </strong>
              {isFr
                ? "Conservés tant que votre compte JUNIA est actif, puis supprimés sous 90 jours."
                : "Retained while your JUNIA account is active, then deleted within 90 days."}
            </li>
            <li>
              <strong className="text-foreground">
                {isFr ? "Tickets de support : " : "Support tickets: "}
              </strong>
              {isFr
                ? "Archivés 24 mois après résolution pour le suivi des tickets, puis anonymisés."
                : "Archived for 24 months after resolution, then anonymized."}
            </li>
            <li>
              <strong className="text-foreground">
                {isFr ? "Logs de sécurité : " : "Security logs: "}
              </strong>
              {isFr
                ? "Purgés automatiquement tous les 30 jours."
                : "Automatically purged every 30 days."}
            </li>
          </ul>
        </div>

        {/* 06: Data Subject Rights & CNIL Complaint */}
        <div className="p-4 border border-border/70 bg-card/40 dark:bg-black/20 rounded flex flex-col gap-3 relative font-mono">
          <div className="absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-primary pointer-events-none z-10" />
          <div className="absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-primary pointer-events-none z-10" />
          <div className="absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-primary pointer-events-none z-10" />
          <h2 className="text-sm font-bold text-primary">
            <span>
              {isFr
                ? "06_EXERCICE_DES_DROITS_RGPD_&_RECLAMATION_CNIL"
                : "06_GDPR_RIGHTS_&_CNIL_COMPLAINT_PATH"}
            </span>
          </h2>
          <p className="text-xs font-sans text-foreground">
            {isFr
              ? "Conformément aux articles 15 à 21 du RGPD, vous disposez des droits suivants concernant vos données personnelles :"
              : "In accordance with Articles 15 through 21 of the GDPR, you hold the following rights regarding your personal data:"}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[10px] py-1">
            <div className="p-2 border border-border/40 bg-card/20 rounded">
              <span className="text-primary font-bold">Art. 15</span> -{" "}
              {isFr ? "Droit d'accès" : "Right of Access"}
            </div>
            <div className="p-2 border border-border/40 bg-card/20 rounded">
              <span className="text-primary font-bold">Art. 16</span> -{" "}
              {isFr ? "Rectification" : "Rectification"}
            </div>
            <div className="p-2 border border-border/40 bg-card/20 rounded">
              <span className="text-primary font-bold">Art. 17</span> -{" "}
              {isFr ? "Effacement" : "Erasure / Right to be forgotten"}
            </div>
            <div className="p-2 border border-border/40 bg-card/20 rounded">
              <span className="text-primary font-bold">Art. 18</span> -{" "}
              {isFr ? "Limitation" : "Restriction"}
            </div>
            <div className="p-2 border border-border/40 bg-card/20 rounded">
              <span className="text-primary font-bold">Art. 20</span> -{" "}
              {isFr ? "Portabilité" : "Portability"}
            </div>
            <div className="p-2 border border-border/40 bg-card/20 rounded">
              <span className="text-primary font-bold">Art. 21</span> -{" "}
              {isFr ? "Opposition" : "Objection"}
            </div>
          </div>

          <div className="text-xs font-sans text-foreground pt-2 space-y-2 border-t border-border/40">
            <p>
              {isFr
                ? "Pour exercer vos droits ou pour toute question concernant le traitement de vos données, vous pouvez vous adresser à l'équipe C2I sur Instagram (@c2i.junia) ou directement en salle A817."
                : "To exercise your rights or for any questions regarding data processing, contact the C2I team on Instagram (@c2i.junia) or in person at Room A817."}
            </p>
            <p className="text-[11px] text-muted-foreground font-mono">
              {isFr
                ? "Si vous estimez, après nous avoir contactés, que vos droits RGPD ne sont pas respectés, vous pouvez adresser une réclamation auprès de la CNIL (Commission Nationale de l'Informatique et des Libertés - cnil.fr)."
                : "If you believe, after contacting us, that your GDPR rights are not respected, you may submit a complaint to CNIL (French Data Protection Authority - cnil.fr)."}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
