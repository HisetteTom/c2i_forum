import type React from "react";
import { useI18n } from "@/lib/i18n";
import { HudBackButton } from "@/shared/components/hud/hud-back-button";

function LegalSectionCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="p-4 border border-border/70 bg-card/40 dark:bg-black/20 rounded flex flex-col gap-3 relative font-mono">
      <div className="absolute -top-px -left-px w-2.5 h-2.5 border-t border-l border-primary pointer-events-none z-10" />
      <div className="absolute -top-px -right-px w-2.5 h-2.5 border-t border-r border-primary pointer-events-none z-10" />
      <div className="absolute -bottom-px -left-px w-2.5 h-2.5 border-b border-l border-primary pointer-events-none z-10" />
      <div className="absolute -bottom-px -right-px w-2.5 h-2.5 border-b border-r border-primary pointer-events-none z-10" />
      {children}
    </div>
  );
}

function PublisherAndHostSection({ isFr }: { isFr: boolean }) {
  return (
    <LegalSectionCard>
      <h2 className="text-sm font-bold text-primary flex items-center gap-2">
        <span>{isFr ? "Mentions Légales & Hébergement" : "Legal Notice & Hosting"}</span>
      </h2>
      <div className="text-xs text-foreground space-y-2">
        <p>
          {isFr
            ? "Informations légales relatives à l'éditeur et à l'hébergement de la plateforme C2I Support Forum :"
            : "Legal disclosures concerning the publisher and hosting of the C2I Support Forum platform:"}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3 pt-3 border-t border-border/40 font-mono text-[11px]">
          <div>
            <span className="text-muted-foreground">{isFr ? "Éditeur : " : "Publisher: "}</span>
            <span className="font-semibold text-foreground">
              Équipe C2I (Club Informatique ISEN)
            </span>
          </div>
          <div>
            <span className="text-muted-foreground">{isFr ? "Localisation : " : "Office: "}</span>
            <span className="font-semibold text-foreground">Salle A817 (Bâtiment IC2) - JUNIA</span>
          </div>
          <div>
            <span className="text-muted-foreground">
              {isFr ? "Contact support : " : "Support contact: "}
            </span>
            <span className="font-semibold text-primary">Instagram @c2i.junia / Salle A817</span>
          </div>
          <div>
            <span className="text-muted-foreground">{isFr ? "Hébergeur : " : "Hosting: "}</span>
            <span className="font-semibold text-foreground">Contabo</span>
          </div>
          <div className="sm:col-span-2">
            <span className="text-muted-foreground">
              {isFr ? "Infrastructure : " : "Infrastructure: "}
            </span>
            <span className="font-semibold text-primary">
              {isFr ? "Hébergement complet en Europe." : "Full hosting in Europe."}
            </span>
          </div>
        </div>
      </div>
    </LegalSectionCard>
  );
}

function CollectedDataSection({ isFr }: { isFr: boolean }) {
  return (
    <LegalSectionCard>
      <h2 className="text-sm font-bold text-primary">
        <span>{isFr ? "Données collectées & base légale" : "Collected Data & Legal Basis"}</span>
      </h2>
      <p className="text-xs text-foreground">
        {isFr
          ? "Dans le cadre strict du fonctionnement du forum d'assistance, les informations suivantes sont traitées (Art. 6 § 1 f du RGPD - Intérêt légitime) :"
          : "Strictly to operate the technical support forum, the following data is processed (Art. 6 § 1(f) GDPR - Legitimate Interest):"}
      </p>
      <ul className="list-disc list-inside space-y-1.5 text-xs text-foreground/90 pl-1">
        <li>
          <strong className="text-foreground">
            {isFr ? "Données d'identité : " : "Identity data: "}
          </strong>
          {isFr
            ? "Adresse e-mail JUNIA (@junia.com) et nom d'utilisateur public."
            : "JUNIA email address (@junia.com) and public username."}
        </li>
        <li>
          <strong className="text-foreground">
            {isFr ? "Données de contenu : " : "Content data: "}
          </strong>
          {isFr
            ? "Tickets de support, commentaires, fichiers et captures d'écran joints."
            : "Support tickets, discussion comments, attached files and diagnostic screenshots."}
        </li>
        <li>
          <strong className="text-foreground">
            {isFr ? "Données techniques de sécurité : " : "Technical security logs: "}
          </strong>
          {isFr
            ? "Journaux d'accès serveur, adresse IP anonymisée, horodatages des requêtes."
            : "Server access logs, anonymized IP addresses, request timestamps."}
        </li>
      </ul>
    </LegalSectionCard>
  );
}

function CookiesMatrixSection({ isFr }: { isFr: boolean }) {
  return (
    <LegalSectionCard>
      <h2 className="text-sm font-bold text-primary">
        <span>
          {isFr ? "Matrice des cookies & stockage local" : "Cookies & Local Storage Matrix"}
        </span>
      </h2>
      <p className="text-xs text-foreground">
        {isFr
          ? "Conformément aux directives de la CNIL et à la directive ePrivacy, ce site utilise exclusivement des traceurs strictement nécessaires au fonctionnement du service. Ils sont exemptés de recueil préalable de consentement. Aucun cookie publicitaire, marketing ou de profilage tiers n'est déposé."
          : "Under CNIL guidelines and the ePrivacy Directive, this site strictly uses technical cookies necessary for operation. They are exempt from prior consent banners. No advertising, tracking, or third-party profiling cookies are used."}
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
              <td className="py-2 px-2 text-primary font-bold">c2i_session</td>
              <td className="py-2 px-2">Cookie HTTP (Strict)</td>
              <td className="py-2 px-2">
                {isFr
                  ? "Authentification sécurisée de la session utilisateur"
                  : "Secure session authentication"}
              </td>
              <td className="py-2 px-2">{isFr ? "Session / 24h" : "Session / 24h"}</td>
            </tr>
            <tr>
              <td className="py-2 px-2 text-primary font-bold">i18n-lang</td>
              <td className="py-2 px-2">LocalStorage</td>
              <td className="py-2 px-2">
                {isFr
                  ? "Mémorisation de la langue d'affichage (FR/EN)"
                  : "Interface language preference persistence"}
              </td>
              <td className="py-2 px-2">{isFr ? "Permanente" : "Persistent"}</td>
            </tr>
            <tr>
              <td className="py-2 px-2 text-primary font-bold">theme_mode</td>
              <td className="py-2 px-2">LocalStorage</td>
              <td className="py-2 px-2">
                {isFr ? "Préférence du thème visuel HUD" : "HUD visual theme preference"}
              </td>
              <td className="py-2 px-2">{isFr ? "Permanente" : "Persistent"}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </LegalSectionCard>
  );
}

function DataRetentionSection({ isFr }: { isFr: boolean }) {
  return (
    <LegalSectionCard>
      <h2 className="text-sm font-bold text-primary">
        <span>{isFr ? "Durée de conservation des données" : "Data Retention Timeline"}</span>
      </h2>
      <ul className="list-disc list-inside space-y-1.5 text-xs text-foreground/90 pl-1">
        <li>
          <strong className="text-foreground">
            {isFr ? "Comptes utilisateurs : " : "User accounts: "}
          </strong>
          {isFr
            ? "Conservés tant que votre compte étudiant est actif, puis supprimés après départ du cursus."
            : "Retained while student account is active, deleted after departure from campus."}
        </li>
        <li>
          <strong className="text-foreground">
            {isFr ? "Tickets de support : " : "Support tickets: "}
          </strong>
          {isFr
            ? "Archivés pour la base de connaissances commune, puis anonymisés sur simple demande."
            : "Archived for collective technical knowledge base, anonymized upon request."}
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
    </LegalSectionCard>
  );
}

function RightsSection({ isFr }: { isFr: boolean }) {
  return (
    <LegalSectionCard>
      <h2 className="text-sm font-bold text-primary">
        <span>
          {isFr
            ? "Exercice des droits RGPD & réclamation CNIL"
            : "GDPR Rights & CNIL Complaint Path"}
        </span>
      </h2>
      <p className="text-xs text-foreground">
        {isFr
          ? "Conformément aux articles 15 à 21 du RGPD, vous disposez des droits d'accès, de rectification, d'effacement, de limitation, de portabilité et d'opposition sur vos données personnelles."
          : "Under Articles 15 through 21 of the GDPR, you have the right to access, rectify, erase, restrict, port, and object to processing of your personal data."}
      </p>

      <div className="text-xs text-foreground pt-2 space-y-2 border-t border-border/40">
        <p>
          {isFr
            ? "Pour toute question ou demande de suppression de données, contactez l'équipe C2I sur Instagram (@c2i.junia) ou directement lors des permanences en salle A817 (IC2)."
            : "For questions or data deletion requests, contact the C2I team on Instagram (@c2i.junia) or in person at Room A817 (IC2)."}
        </p>
        <p className="text-[11px] text-muted-foreground font-mono">
          {isFr
            ? "En cas de difficulté non résolue, vous pouvez adresser une réclamation auprès de la CNIL (Commission Nationale de l'Informatique et des Libertés - cnil.fr)."
            : "If an issue remains unresolved, you may lodge a complaint with the French Data Protection Authority (CNIL - cnil.fr)."}
        </p>
      </div>
    </LegalSectionCard>
  );
}

export function LegalNotice({ onBack, backLabel }: { onBack: () => void; backLabel?: string }) {
  const { language } = useI18n();
  const isFr = language === "fr";

  return (
    <div className="flex flex-col h-full bg-card/5 font-mono overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-border bg-card/10 p-2.5 sm:p-4 shrink-0">
        <div className="truncate">
          <div className="text-xs font-bold text-foreground truncate flex items-center gap-2">
            <span>
              {isFr ? "Mentions Légales & Confidentialité" : "Legal Notice & Privacy Policy"}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground truncate">
            {isFr
              ? "Éditeur C2I, hébergeur Contabo, hébergement complet en Europe et RGPD"
              : "C2I Publisher, Contabo host, full hosting in Europe, and GDPR"}
          </div>
        </div>
        <HudBackButton onClick={onBack} label={backLabel} />
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
        <div className="space-y-6 max-w-4xl mx-auto w-full text-xs text-foreground leading-relaxed pb-8">
          <PublisherAndHostSection isFr={isFr} />
          <CollectedDataSection isFr={isFr} />
          <CookiesMatrixSection isFr={isFr} />
          <DataRetentionSection isFr={isFr} />
          <RightsSection isFr={isFr} />
        </div>
      </div>
    </div>
  );
}
