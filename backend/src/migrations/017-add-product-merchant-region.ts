import { DataTypes } from "sequelize";
import type { MigrationFn } from "umzug";

type Ctx = { queryInterface: any };

export const up: MigrationFn<Ctx> = async ({ context }) => {
  const { queryInterface } = context;
  const columns = await queryInterface.describeTable("product_merchants");
  if (!columns.region) {
    await queryInterface.addColumn("product_merchants", "region", {
      type: DataTypes.STRING(2), allowNull: true,
    });
  }
  if (!columns.currency) {
    await queryInterface.addColumn("product_merchants", "currency", {
      type: DataTypes.STRING(3), allowNull: true,
    });
  }
  await context.queryInterface.sequelize.query(`
    DO $$ BEGIN
      ALTER TABLE product_merchants ADD CONSTRAINT product_merchants_region_currency_check
      CHECK ((region IS NULL AND currency IS NULL) OR (region IS NOT NULL AND currency IS NOT NULL AND ((region = 'CA' AND currency = 'CAD') OR (region = 'US' AND currency = 'USD'))));
    EXCEPTION WHEN duplicate_object THEN NULL; END $$;
  `);
  await context.queryInterface.sequelize.query(`CREATE UNIQUE INDEX IF NOT EXISTS product_merchants_regional_offer_unique
    ON product_merchants ("productId", "merchantId", region) WHERE region IS NOT NULL`);
};

export const down: MigrationFn<Ctx> = async ({ context }) => {
  const { queryInterface } = context;
  const [rows] = await queryInterface.sequelize.query(
    "SELECT COUNT(*)::int AS count FROM product_merchants WHERE region IS NOT NULL OR currency IS NOT NULL",
  );
  if (Number(rows[0]?.count ?? 0) > 0) {
    throw new Error("Cannot remove regional offer columns while classified offer rows exist.");
  }
  await queryInterface.sequelize.query("DROP INDEX IF EXISTS product_merchants_regional_offer_unique");
  await queryInterface.sequelize.query("ALTER TABLE product_merchants DROP CONSTRAINT IF EXISTS product_merchants_region_currency_check");
  const columns = await queryInterface.describeTable("product_merchants");
  if (columns.currency) await queryInterface.removeColumn("product_merchants", "currency");
  if (columns.region) await queryInterface.removeColumn("product_merchants", "region");
};
