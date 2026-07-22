export interface Comment {
  id: string;
  author: { name: string; role: string };
  body: string;
  createdAt: string;
  moderationStatus?: string;
  moderationMessage?: string | null;
  updatedAt: string;
  isSolution: boolean;
  isRedacted: boolean;
  isAuthor: boolean;
  images?: Array<{ id: string; url: string }>;
}
export interface StatusHistoryEntry {
  id: string;
  fromStatus: Ticket["status"] | null;
  toStatus: Ticket["status"];
  createdAt: string;
  changedBy: { id: string; name: string; role: string };
}

export interface Ticket {
  id: string;
  title: string;
  body: string;
  category: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
  };
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  author: { name: string; role: string };
  isAuthor?: boolean;
  repliesCount: number;
  moderationStatus?: string;
  moderationMessage?: string | null;
  createdAt: string;
  updatedAt: string;
  comments: Comment[];
  images: Array<{ id: string; url: string; mimeType: string; width: number; height: number }>;
  contentReferences: string[];
}

export type TicketListResponse = {
  tickets: Ticket[];
  nextCursor: string | null;
};
