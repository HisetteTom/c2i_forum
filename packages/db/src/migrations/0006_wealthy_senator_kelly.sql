WITH ranked_solutions AS (
  SELECT
    id,
    row_number() OVER (
      PARTITION BY ticket_id
      ORDER BY updated_at DESC, created_at DESC, id DESC
    ) AS solution_rank
  FROM "comment"
  WHERE is_solution = true
)
UPDATE "comment"
SET is_solution = false, updated_at = now()
WHERE id IN (
  SELECT id
  FROM ranked_solutions
  WHERE solution_rank > 1
);
--> statement-breakpoint
CREATE UNIQUE INDEX "comment_one_solution_per_ticket_idx" ON "comment" USING btree ("ticket_id") WHERE is_solution = true;