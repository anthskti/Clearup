import { DataTypes, Model, Optional } from "sequelize";
import Product from "./Product";
import sequelize from "../db";
import { PRODUCT_CATEGORY_VALUES } from "../config/productCategories";
import type { Region } from "../lib/region";

interface RoutineProductAttributes {
  id: number;
  routineId: number;
  productId: number | null;
  customBrand: string | null;
  customName: string | null;
  customUrl: string | null;
  customRegion: Region | null;
  category: string;
  amNote: string | null;
  pmNote: string | null;
  amStepOrder: number | null;
  pmStepOrder: number | null;
}

interface RoutineProductCreationAttributes
  extends Optional<
    RoutineProductAttributes,
    | "id"
    | "productId"
    | "customBrand"
    | "customName"
    | "customUrl"
    | "customRegion"
    | "amNote"
    | "pmNote"
    | "amStepOrder"
    | "pmStepOrder"
  > {}

class RoutineProduct
  extends Model<RoutineProductAttributes, RoutineProductCreationAttributes>
  implements RoutineProductAttributes
{
  declare id: number;
  declare routineId: number;
  declare productId: number | null;
  declare customBrand: string | null;
  declare customName: string | null;
  declare customUrl: string | null;
  declare customRegion: Region | null;
  declare category: string;
  declare amNote: string | null;
  declare pmNote: string | null;
  declare amStepOrder: number | null;
  declare pmStepOrder: number | null;
  declare product?: Product;
}

RoutineProduct.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    routineId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    productId: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    customBrand: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    customName: {
      type: DataTypes.STRING,
      allowNull: true,
    },
    customUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    customRegion: {
      type: DataTypes.STRING(2),
      allowNull: true,
    },
    category: {
      type: DataTypes.ENUM(...PRODUCT_CATEGORY_VALUES),
      allowNull: false,
    },
    amNote: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    pmNote: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    amStepOrder: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    pmStepOrder: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
  },
  {
    sequelize,
    tableName: "routine_products",
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ["routineId", "productId"],
        name: "routine_products_routine_id_product_id_unique",
      },
    ],
  },
);

export default RoutineProduct;
