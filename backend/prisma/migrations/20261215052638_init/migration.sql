-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MALE', 'FEMALE');

-- CreateEnum
CREATE TYPE "UnionStatus" AS ENUM ('MARRIED', 'DIVORCED', 'WIDOWED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ChildRelationType" AS ENUM ('BIOLOGICAL', 'ADOPTED', 'STEP');

-- CreateEnum
CREATE TYPE "TreePrivacy" AS ENUM ('PRIVATE', 'LINK_ONLY');

-- CreateTable
CREATE TABLE "trees" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(150) NOT NULL,
    "description" TEXT,
    "owner_id" UUID NOT NULL,
    "privacy" "TreePrivacy" NOT NULL DEFAULT 'PRIVATE',
    "is_discoverable" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trees_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "persons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tree_id" UUID NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "nickname" VARCHAR(100),
    "gender" "Gender" NOT NULL,
    "birth_date" DATE,
    "death_date" DATE,
    "is_alive" BOOLEAN NOT NULL DEFAULT true,
    "photo_url" TEXT,
    "nik_hash" VARCHAR(64),
    "nik_last4" VARCHAR(4),
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "persons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "unions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tree_id" UUID NOT NULL,
    "partner1_id" UUID,
    "partner2_id" UUID,
    "status" "UnionStatus" NOT NULL DEFAULT 'MARRIED',
    "marriage_date" DATE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "unions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "union_children" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "union_id" UUID NOT NULL,
    "child_id" UUID NOT NULL,
    "relation_type" "ChildRelationType" NOT NULL DEFAULT 'BIOLOGICAL',
    "birth_order" INTEGER,

    CONSTRAINT "union_children_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_persons_tree_id" ON "persons"("tree_id");

-- CreateIndex
CREATE INDEX "idx_persons_nik_hash" ON "persons"("nik_hash");

-- CreateIndex
CREATE INDEX "idx_unions_tree_id" ON "unions"("tree_id");

-- CreateIndex
CREATE UNIQUE INDEX "union_children_union_id_child_id_key" ON "union_children"("union_id", "child_id");

-- AddForeignKey
ALTER TABLE "persons" ADD CONSTRAINT "persons_tree_id_fkey" FOREIGN KEY ("tree_id") REFERENCES "trees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unions" ADD CONSTRAINT "unions_tree_id_fkey" FOREIGN KEY ("tree_id") REFERENCES "trees"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unions" ADD CONSTRAINT "unions_partner1_id_fkey" FOREIGN KEY ("partner1_id") REFERENCES "persons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "unions" ADD CONSTRAINT "unions_partner2_id_fkey" FOREIGN KEY ("partner2_id") REFERENCES "persons"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "union_children" ADD CONSTRAINT "union_children_union_id_fkey" FOREIGN KEY ("union_id") REFERENCES "unions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "union_children" ADD CONSTRAINT "union_children_child_id_fkey" FOREIGN KEY ("child_id") REFERENCES "persons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
