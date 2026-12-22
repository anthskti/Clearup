import type { MigrationFn } from "umzug";

type Ctx = { sequelize: any; queryInterface: any };

export const up: MigrationFn<Ctx> = async ({ context: { sequelize } }) => {
  await sequelize.transaction(async (transaction: unknown) => {
    await sequelize.query('LOCK TABLE "catalog_submissions" IN ACCESS EXCLUSIVE MODE', { transaction });
    await sequelize.query('ALTER TABLE "catalog_submissions" DROP CONSTRAINT IF EXISTS "catalog_submissions_status_check"', { transaction });
    await sequelize.query("UPDATE \"catalog_submissions\" SET status = 'researching' WHERE status = 'exported'", { transaction });
    await sequelize.query(`ALTER TABLE "catalog_submissions" ADD CONSTRAINT "catalog_submissions_status_check"
      CHECK (status IN ('pending', 'researching', 'needs_research', 'completed', 'dismissed'))`, { transaction });
  });
};

export const down: MigrationFn<Ctx> = async ({ context: { sequelize } }) => {
  await sequelize.transaction(async (transaction: unknown) => {
    await sequelize.query('LOCK TABLE "catalog_submissions" IN ACCESS EXCLUSIVE MODE', { transaction });
    const [rows] = await sequelize.query("SELECT COUNT(*)::int AS count FROM \"catalog_submissions\" WHERE status IN ('needs_research', 'completed')", { transaction });
    // Refuse rollback rather than discard review decisions the old schema cannot express.
    if (Number(rows[0]?.count ?? 0) > 0) {
      throw new Error("Cannot roll back while completed or needs-research catalog submissions exist.");
    }
    await sequelize.query('ALTER TABLE "catalog_submissions" DROP CONSTRAINT IF EXISTS "catalog_submissions_status_check"', { transaction });
    await sequelize.query("UPDATE \"catalog_submissions\" SET status = 'exported' WHERE status = 'researching'", { transaction });
    await sequelize.query(`ALTER TABLE "catalog_submissions" ADD CONSTRAINT "catalog_submissions_status_check"
      CHECK (status IN ('pending', 'exported', 'dismissed'))`, { transaction });
  });
};
