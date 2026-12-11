import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../db";
import type { Region } from "../lib/region";
import type { ProductCategory } from "../config/productCategories";

export type CatalogSubmissionStatus = "pending" | "exported" | "dismissed";

interface CatalogSubmissionAttributes {
  id: number;
  sourceRoutineProductId: number | null;
  brand: string;
  name: string;
  category: ProductCategory;
  url: string | null;
  region: Region | null;
  status: CatalogSubmissionStatus;
  createdAt: Date;
  updatedAt: Date;
}

type CatalogSubmissionCreationAttributes = Optional<
  CatalogSubmissionAttributes,
  | "id"
  | "sourceRoutineProductId"
  | "url"
  | "region"
  | "status"
  | "createdAt"
  | "updatedAt"
>;

class CatalogSubmission extends Model<
  CatalogSubmissionAttributes,
  CatalogSubmissionCreationAttributes
> implements CatalogSubmissionAttributes {
  declare id: number;
  declare sourceRoutineProductId: number | null;
  declare brand: string;
  declare name: string;
  declare category: ProductCategory;
  declare url: string | null;
  declare region: Region | null;
  declare status: CatalogSubmissionStatus;
  declare createdAt: Date;
  declare updatedAt: Date;
}

CatalogSubmission.init(
  {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    sourceRoutineProductId: { type: DataTypes.INTEGER, allowNull: true },
    brand: { type: DataTypes.STRING, allowNull: false },
    name: { type: DataTypes.STRING, allowNull: false },
    category: { type: DataTypes.STRING, allowNull: false },
    url: { type: DataTypes.TEXT, allowNull: true },
    region: { type: DataTypes.STRING(2), allowNull: true },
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
    indexes: [{ unique: true, fields: ["sourceRoutineProductId"], name: "catalog_submissions_source_routine_product_unique" }],
  },
);

export default CatalogSubmission;
