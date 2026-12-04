import type { MigrationFn } from "umzug";

type Ctx = { sequelize: any; queryInterface: any };

export const up: MigrationFn<Ctx> = async ({ context }) => {
  const { queryInterface } = context;
  const indexes = await queryInterface.showIndex("product_merchants");
  const constraints = await queryInterface.showConstraint("product_merchants");
  for (const index of indexes) {
    const fields = (index.fields ?? []).map((field: any) => field.attribute ?? field.name).sort();
    if (!index.unique || fields.length !== 2 || fields[0] !== "merchantId" || fields[1] !== "productId") continue;
    const constraint = constraints.find((entry: any) => entry.constraintType === "UNIQUE" && entry.constraintName === index.name);
    if (constraint) await queryInterface.removeConstraint("product_merchants", constraint.constraintName);
    else await queryInterface.removeIndex("product_merchants", index.name);
  }
};

export const down: MigrationFn<Ctx> = async ({ context }) => {
  const { queryInterface, sequelize } = context;
  const [rows] = await sequelize.query(
    'SELECT COUNT(*)::int AS count FROM (SELECT "productId", "merchantId" FROM product_merchants GROUP BY 1,2 HAVING COUNT(*) > 1) duplicates',
  );
  if (Number(rows[0]?.count ?? 0) > 0) {
    throw new Error("Cannot restore product/merchant uniqueness while regional or historical offer pairs have multiple rows.");
  }
  const indexes = await queryInterface.showIndex("product_merchants");
  if (!indexes.some((index: any) => index.unique && (index.fields ?? []).map((field: any) => field.attribute ?? field.name).sort().join(",") === "merchantId,productId")) {
    await queryInterface.addIndex("product_merchants", ["productId", "merchantId"], { unique: true, name: "product_merchants_productId_merchantId_unique" });
  }
};
