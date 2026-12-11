import type { MigrationFn } from "umzug";
import { DataTypes } from "sequelize";
import { PRODUCT_CATEGORY_VALUES } from "../config/productCategories";

type Ctx = { sequelize: any; queryInterface: any };

const routineColumns = {
  customBrand: DataTypes.STRING,
  customName: DataTypes.STRING,
  customUrl: DataTypes.TEXT,
  customRegion: DataTypes.STRING(2),
};

export const up: MigrationFn<Ctx> = async ({ context }) => {
  const { sequelize, queryInterface } = context;
  const transaction = await sequelize.transaction();
  try {
    const existingColumns = await queryInterface.describeTable("routine_products", { transaction });
    if (existingColumns.productId?.allowNull === false) {
      await queryInterface.changeColumn("routine_products", "productId", {
        type: DataTypes.INTEGER,
        allowNull: true,
      }, { transaction });
    }
    for (const [name, type] of Object.entries(routineColumns)) {
      if (existingColumns[name]) continue;
      await queryInterface.addColumn("routine_products", name, {
        type,
        allowNull: true,
      }, { transaction });
    }

    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS "catalog_submissions" (
          "id" SERIAL PRIMARY KEY,
          "sourceRoutineProductId" INTEGER NULL,
          "brand" VARCHAR(255) NOT NULL,
          "name" VARCHAR(255) NOT NULL,
          "category" VARCHAR(255) NOT NULL,
          "url" TEXT NULL,
          "region" VARCHAR(2) NULL,
          "status" VARCHAR(16) NOT NULL DEFAULT 'pending',
          "createdAt" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `, { transaction });
    await sequelize.query(`CREATE UNIQUE INDEX IF NOT EXISTS "catalog_submissions_source_routine_product_unique" ON "catalog_submissions" ("sourceRoutineProductId")`, { transaction });
    await sequelize.query(`
      DO $$ BEGIN
        -- sync() may have created this FK under Sequelize's default name already.
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = 'catalog_submissions'::regclass
            AND confrelid = 'routine_products'::regclass
            AND contype = 'f'
            AND conkey = ARRAY[(SELECT attnum FROM pg_attribute
              WHERE attrelid = 'catalog_submissions'::regclass AND attname = 'sourceRoutineProductId')]
        ) THEN
          ALTER TABLE "catalog_submissions" ADD CONSTRAINT "catalog_submissions_source_routine_product_fk"
            FOREIGN KEY ("sourceRoutineProductId") REFERENCES "routine_products" ("id") ON UPDATE CASCADE ON DELETE SET NULL;
        END IF;
      END $$
    `, { transaction });
    await sequelize.query(`
      ALTER TABLE "catalog_submissions"
        DROP CONSTRAINT IF EXISTS "catalog_submissions_region_check",
        DROP CONSTRAINT IF EXISTS "catalog_submissions_status_check",
        DROP CONSTRAINT IF EXISTS "catalog_submissions_brand_nonblank_check",
        DROP CONSTRAINT IF EXISTS "catalog_submissions_name_nonblank_check",
        DROP CONSTRAINT IF EXISTS "catalog_submissions_url_pair_check",
        DROP CONSTRAINT IF EXISTS "catalog_submissions_category_check",
        ADD CONSTRAINT "catalog_submissions_region_check" CHECK ("region" IS NULL OR "region" IN ('CA', 'US')),
        ADD CONSTRAINT "catalog_submissions_status_check" CHECK ("status" IN ('pending', 'exported', 'dismissed')),
        ADD CONSTRAINT "catalog_submissions_brand_nonblank_check" CHECK (length(btrim("brand")) > 0),
        ADD CONSTRAINT "catalog_submissions_name_nonblank_check" CHECK (length(btrim("name")) > 0),
        ADD CONSTRAINT "catalog_submissions_category_check" CHECK ("category" IN (${PRODUCT_CATEGORY_VALUES.map((value) => `'${value.replace(/'/g, "''")}'`).join(", ")})),
        ADD CONSTRAINT "catalog_submissions_url_pair_check" CHECK (
          ("url" IS NULL AND "region" IS NULL)
          OR ("url" IS NOT NULL AND "url" ~* '^https?://[^[:space:]]+$' AND "region" IS NOT NULL)
        )
    `, { transaction });

    await sequelize.query(`
      ALTER TABLE "routine_products"
        DROP CONSTRAINT IF EXISTS "routine_products_custom_fields_check",
        DROP CONSTRAINT IF EXISTS "routine_products_custom_region_check",
        DROP CONSTRAINT IF EXISTS "routine_products_custom_url_pair_check",
        ADD CONSTRAINT "routine_products_custom_fields_check" CHECK (
          ("productId" IS NOT NULL AND "customBrand" IS NULL AND "customName" IS NULL AND "customUrl" IS NULL AND "customRegion" IS NULL)
          OR
          ("productId" IS NULL AND "customBrand" IS NOT NULL AND "customName" IS NOT NULL AND length(btrim("customBrand")) > 0 AND length(btrim("customName")) > 0)
        ),
        ADD CONSTRAINT "routine_products_custom_region_check" CHECK ("customRegion" IS NULL OR "customRegion" IN ('CA', 'US')),
        ADD CONSTRAINT "routine_products_custom_url_pair_check" CHECK (
          ("customUrl" IS NULL AND "customRegion" IS NULL)
          OR ("customUrl" IS NOT NULL AND "customUrl" ~* '^https?://[^[:space:]]+$' AND "customRegion" IS NOT NULL)
        )
    `, { transaction });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};

export const down: MigrationFn<Ctx> = async ({ context }) => {
  const { sequelize } = context;
  const transaction = await sequelize.transaction();
  try {
    // Keep the retention check and schema rollback atomic with concurrent writes.
    await sequelize.query('LOCK TABLE "routine_products", "catalog_submissions" IN ACCESS EXCLUSIVE MODE', { transaction });
    const [rows] = await sequelize.query(`
      SELECT
        (SELECT COUNT(*) FROM "routine_products" WHERE "productId" IS NULL)::int AS custom_count,
        (SELECT COUNT(*) FROM "catalog_submissions")::int AS submission_count
    `, { transaction });
    if (Number(rows[0]?.custom_count ?? 0) > 0 || Number(rows[0]?.submission_count ?? 0) > 0) {
      throw new Error("Cannot roll back custom routine product schema while custom routine products or catalog submissions exist.");
    }
    await sequelize.query(`
      ALTER TABLE "routine_products"
        DROP CONSTRAINT IF EXISTS "routine_products_custom_fields_check",
        DROP CONSTRAINT IF EXISTS "routine_products_custom_region_check",
        DROP CONSTRAINT IF EXISTS "routine_products_custom_url_pair_check",
        ALTER COLUMN "productId" SET NOT NULL,
        DROP COLUMN IF EXISTS "customBrand",
        DROP COLUMN IF EXISTS "customName",
        DROP COLUMN IF EXISTS "customUrl",
        DROP COLUMN IF EXISTS "customRegion"
    `, { transaction });
    await sequelize.query('DROP TABLE IF EXISTS "catalog_submissions"', { transaction });
    await transaction.commit();
  } catch (error) {
    await transaction.rollback();
    throw error;
  }
};
