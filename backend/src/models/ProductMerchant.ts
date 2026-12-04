import { DataTypes, Model, Optional } from "sequelize";
import sequelize from "../db";
import Merchant from "./Merchant";

interface ProductMerchantAttributes {
  id: number;
  productId: number;
  merchantId: number;
  region: string | null;
  currency: string | null;
  website: string;
  price: number | null;
  stock: boolean;
  shipping?: string;
  lastUpdated: Date;
}

interface ProductMerchantCreationAttributes
  extends Optional<ProductMerchantAttributes, "id" | "lastUpdated" | "region" | "currency"> {}
class ProductMerchant
  extends Model<ProductMerchantCreationAttributes>
  implements ProductMerchantAttributes
{
  declare id: number;
  declare productId: number;
  declare merchantId: number;
  declare region: string | null;
  declare currency: string | null;
  declare website: string;
  declare price: number | null;
  declare stock: boolean;
  declare shipping?: string;
  declare lastUpdated: Date;
  declare merchant?: Merchant;
}

ProductMerchant.init(
  {
    id: {
      type: DataTypes.INTEGER,
      autoIncrement: true,
      primaryKey: true,
    },
    productId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    merchantId: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    region: { type: DataTypes.STRING(2), allowNull: true },
    currency: { type: DataTypes.STRING(3), allowNull: true },
    website: { type: DataTypes.STRING, allowNull: false },
    price: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    stock: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
    },
    shipping: {
      type: DataTypes.STRING,
    },
    lastUpdated: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    sequelize,
    tableName: "product_merchants",
    timestamps: true,
    updatedAt: "lastUpdated",
  }
);

export default ProductMerchant;
