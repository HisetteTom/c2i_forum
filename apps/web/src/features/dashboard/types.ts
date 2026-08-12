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
  images?: ImageAsset[];
}
export interface ImageAsset {
  id: string;
  url: string;
  mimeType: string;
  width: number;
  height: number;
  originalName: string;
  expiresIn: number;
}
export interface StatusHistoryEntry {
  id: string;
  fromStatus: Ticket["status"] | null;
  toStatus: Ticket["status"];
  createdAt: string;
  changedBy: { id: string; name: string; role: string };
}

interface TicketBase {
  id: string;
  title: string;
  category: {
    id: string;
    name: string;
    slug: string;
    description: string | null;
    icon: string;
  };
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  assigneeId: string | null;
  author: { name: string; role: string };
  isAuthor?: boolean;
  repliesCount: number;
  moderationStatus?: string;
  moderationMessage?: string | null;
  createdAt: string;
  updatedAt: string;
  comments: Comment[];
  images: ImageAsset[];
  contentReferences: string[];
  commentsNextCursor: string | null;
}

export interface TicketSummary extends TicketBase {
  bodyExcerpt: string;
}

export interface Ticket extends TicketBase {
  body: string;
  bodyExcerpt: string;
}

export type TicketListResponse = {
  tickets: TicketSummary[];
  totalCount?: number;
  totalPages?: number;
  page?: number;
  nextCursor: string | null;
};
