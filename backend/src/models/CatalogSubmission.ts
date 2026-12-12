import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../db";
import { createSubmissionTrackingId } from "../lib/submissionTrackingId";
import type { ProductCategory } from "../config/productCategories";

import type { CatalogSubmissionStatus } from "../lib/catalogSubmissions";

interface CatalogSubmissionAttributes {
  id: number;
  trackingId: string;
  sourceRoutineProductId: number | null;
  brand: string;
  name: string;
  category: ProductCategory;
  status: CatalogSubmissionStatus;
  createdAt: Date;
  updatedAt: Date;
}

type CatalogSubmissionCreationAttributes = Optional<
  CatalogSubmissionAttributes,
  | "id"
  | "trackingId"
  | "sourceRoutineProductId"
  | "status"
  | "createdAt"
  | "updatedAt"
>;

class CatalogSubmission extends Model<
  CatalogSubmissionAttributes,
  CatalogSubmissionCreationAttributes
> implements CatalogSubmissionAttributes {
  declare id: number;
  declare trackingId: string;
  declare sourceRoutineProductId: number | null;
  declare brand: string;
  declare name: string;
  declare category: ProductCategory;
  declare status: CatalogSubmissionStatus;
  declare createdAt: Date;
  declare updatedAt: Date;
}

CatalogSubmission.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    trackingId: { type: DataTypes.UUID, allowNull: false, defaultValue: createSubmissionTrackingId },
    sourceRoutineProductId: { type: DataTypes.INTEGER, allowNull: true },
    brand: { type: DataTypes.STRING, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    category: { type: DataTypes.STRING, allowNull: false },
    status: {
      type: DataTypes.STRING(16),
      allowNull: false,
      defaultValue: "pending",
    },
    createdAt: { type: DataTypes.DATE, allowNull: false },
    updatedAt: { type: DataTypes.DATE, allowNull: false },
  },
  {
    sequelize,
    tableName: "catalog_submissions",
    timestamps: true,
    indexes: [{ unique: true, fields: ["trackingId"], name: "catalog_submissions_tracking_id_unique" }, { unique: true, fields: ["sourceRoutineProductId"], name: "catalog_submissions_source_routine_product_unique" }],
  },
);

export default CatalogSubmission;
