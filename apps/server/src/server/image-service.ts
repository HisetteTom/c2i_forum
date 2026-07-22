import { db } from "@c2i_forum/db";
import { image } from "@c2i_forum/db/schema/image";
import { and, eq, gt, inArray, isNull, lt } from "drizzle-orm";
import { getImageStorage } from "../images";

export async function getOwnedImageReferences(ids: string[], uploaderId: string) {
  if (ids.length === 0) return { rows: [], error: null as string | null };
  const rows = await db
    .select()
    .from(image)
    .where(
      and(
        inArray(image.id, ids),
        eq(image.uploaderId, uploaderId),
        eq(image.status, "QUARANTINED"),
        eq(image.isVisible, true),
        gt(image.expiresAt, new Date()),
        isNull(image.ticketId),
        isNull(image.commentId),
      ),
    );
  if (rows.length !== ids.length)
    return { rows: [], error: "Images are missing, expired, or owned by another user" };
  if (rows.some((row) => row.width === null || row.height === null))
    return { rows: [], error: "Images must finish processing before attachment" };
  return { rows, error: null as string | null };
}

export async function cleanupQuarantinedImages(now = new Date()) {
  const rows = await db
    .select({ id: image.id, objectKey: image.objectKey })
    .from(image)
    .where(and(eq(image.status, "QUARANTINED"), lt(image.expiresAt, now)));
  if (rows.length === 0) return 0;
  const storage = getImageStorage();
  await Promise.all(rows.map((row) => storage.delete(row.objectKey)));
  await db.delete(image).where(
    inArray(
      image.id,
      rows.map((row) => row.id),
    ),
  );
  return rows.length;
}
