-- AlterEnum
ALTER TYPE "TreePrivacy" ADD VALUE IF NOT EXISTS 'LINK_EDIT';

-- AlterTable
ALTER TABLE "trees"
ADD COLUMN "share_token" VARCHAR(64) NOT NULL DEFAULT replace(gen_random_uuid()::text, '-', '');

-- CreateIndex
CREATE UNIQUE INDEX "trees_share_token_key" ON "trees"("share_token");
