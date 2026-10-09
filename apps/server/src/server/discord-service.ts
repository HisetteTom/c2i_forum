import { env } from "@c2i_forum/env/server";

export interface DiscordPostNotification {
  type: "ticket";
  title: string;
  authorName: string;
  categoryName?: string;
  body: string;
  ticketId: string;
}

export interface DiscordCommentNotification {
  type: "comment";
  ticketTitle: string;
  authorName: string;
  body: string;
  ticketId: string;
}

export type DiscordNotification = DiscordPostNotification | DiscordCommentNotification;

function sanitizeExcerpt(text: string, maxLength = 250): string {
  const cleaned = text
    .replace(/!\[[^\]]*\](?:\([^)]*\)|\[[^\]]*\])/gi, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/```[\s\S]*?```/g, "")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s{0,3}(?:#{1,6}|[-*+] |\d+\. )/gm, "")
    .replace(/[>*_~]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (cleaned.length <= maxLength) return cleaned;
  return `${cleaned.slice(0, maxLength)}...`;
}

// Catppuccin Macchiato colors: Peach (#f5a97f -> 0xf5a97f) & Blue (#8aadf4 -> 0x8aadf4)
const COLOR_PEACH = 0xf5a97f;
const COLOR_BLUE = 0x8aadf4;

/**
 * Dispatches an embed message to the Discord webhook asynchronously without throwing errors.
 */
export async function sendDiscordWebhook(notification: DiscordNotification): Promise<void> {
  const webhookUrl = env.DISCORD_WEBHOOK_URL;
  if (!webhookUrl) return;

  const excerpt = sanitizeExcerpt(notification.body);

  const embed =
    notification.type === "ticket"
      ? {
          title: `📌 Nouveau Post : ${notification.title}`,
          color: COLOR_PEACH,
          fields: [
            { name: "Auteur", value: notification.authorName || "Anonyme", inline: true },
            ...(notification.categoryName
              ? [{ name: "Catégorie", value: notification.categoryName, inline: true }]
              : []),
            { name: "Aperçu", value: excerpt || "*(Pas de texte)*", inline: false },
          ],
          timestamp: new Date().toISOString(),
        }
      : {
          title: `💬 Nouvelle Réponse sur : ${notification.ticketTitle}`,
          color: COLOR_BLUE,
          fields: [
            { name: "Auteur", value: notification.authorName || "Anonyme", inline: true },
            { name: "Aperçu", value: excerpt || "*(Pas de texte)*", inline: false },
          ],
          timestamp: new Date().toISOString(),
        };

  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        embeds: [embed],
        allowed_mentions: { parse: [] }, // Prevents any @everyone, @here, or role/user pings
      }),
    });

    if (!res.ok) {
      console.error(`[discord-webhook] Failed to send notification: HTTP ${res.status}`);
    }
  } catch (error) {
    console.error("[discord-webhook] Request failed:", error);
  }
}
