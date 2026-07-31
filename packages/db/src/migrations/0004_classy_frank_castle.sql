ALTER TABLE "category" ADD COLUMN "icon" text DEFAULT 'folders' NOT NULL;
UPDATE "category"
SET "icon" = CASE "slug"
  WHEN 'wifi' THEN 'wifi-high'
  WHEN 'software' THEN 'cpu'
  WHEN 'hardware' THEN 'desktop'
  WHEN 'accounts' THEN 'key'
  ELSE "icon"
END;