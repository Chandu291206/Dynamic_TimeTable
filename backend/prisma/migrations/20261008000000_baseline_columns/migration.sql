-- Columns that were added to existing databases by hand and never recorded in a
-- migration. Later migrations depend on them, so an empty database failed to
-- migrate. Does nothing where ClassRoom.academicYear already exists.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = current_schema() AND table_name = 'ClassRoom' AND column_name = 'academicYear'
  ) THEN
    ALTER TABLE "ClassRoom"
      ADD COLUMN "academicYear" TEXT NOT NULL DEFAULT '2026-27',
      ADD COLUMN "semester" TEXT,
      ADD COLUMN "effectiveFrom" TEXT,
      ADD COLUMN "metadata" JSONB;
    ALTER TABLE "Subject"
      ADD COLUMN IF NOT EXISTS "code" TEXT,
      ADD COLUMN IF NOT EXISTS "shortform" TEXT;
  END IF;
END $$;
