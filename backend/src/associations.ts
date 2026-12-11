import sequelize from "./db";
import Routine from "./models/Routine";
import Product from "./models/Product";
import RoutineProduct from "./models/RoutineProduct";
import CatalogSubmission from "./models/CatalogSubmission";
import Merchant from "./models/Merchant";
import ProductMerchant from "./models/ProductMerchant";

// BetterAuth
import User from "./models/User";
import Session from "./models/Session";
import Account from "./models/Account";
import Verification from "./models/Verification";
import logger from "./lib/logger";

const defineAssociations = () => {
  User.hasMany(Session, {
    foreignKey: "userId",
    onDelete: "CASCADE",
    as: "sessions",
  });
  Session.belongsTo(User, { foreignKey: "userId" });

  User.hasMany(Account, {
    foreignKey: "userId",
    onDelete: "CASCADE",
    as: "accounts",
  });
  Account.belongsTo(User, { foreignKey: "userId" });

  // If a user delete their account, all their routines will be deleted along with it
  User.hasMany(Routine, {
    foreignKey: "userId",
    onDelete: "CASCADE",
    as: "routines",
  });

  Routine.belongsTo(User, {
    foreignKey: "userId",
    as: "user",
  });

  Routine.belongsToMany(Product, {
    through: RoutineProduct,
    foreignKey: "routineId",
    otherKey: "productId",
    as: "products",
  });

  Product.belongsToMany(Routine, {
    through: RoutineProduct,
    foreignKey: "productId",
    otherKey: "routineId",
    as: "routines",
  });

  Routine.hasMany(RoutineProduct, {
    foreignKey: "routineId",
    as: "routineProducts",
    onDelete: "CASCADE",
  });

  RoutineProduct.belongsTo(Routine, { foreignKey: "routineId" });
  RoutineProduct.belongsTo(Product, { foreignKey: "productId", as: "product" });
  RoutineProduct.hasOne(CatalogSubmission, {
    foreignKey: { name: "sourceRoutineProductId", allowNull: true },
    as: "catalogSubmission",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  });
  CatalogSubmission.belongsTo(RoutineProduct, {
    foreignKey: { name: "sourceRoutineProductId", allowNull: true },
    as: "sourceRoutineProduct",
    onDelete: "SET NULL",
    onUpdate: "CASCADE",
  });

  Merchant.belongsToMany(Product, {
    through: { model: ProductMerchant, unique: false },
    foreignKey: "merchantId",
    otherKey: "productId",
    as: "products",
  });

  Product.belongsToMany(Merchant, {
    through: { model: ProductMerchant, unique: false },
    foreignKey: "productId",
    otherKey: "merchantId",
    as: "merchants",
  });

  Product.hasMany(ProductMerchant, {
    foreignKey: "productId",
    as: "productMerchants",
  });
  ProductMerchant.belongsTo(Product, { foreignKey: "productId" });
  ProductMerchant.belongsTo(Merchant, {
    foreignKey: "merchantId",
    as: "merchant",
  });

  Verification.name;

  // For testing
  logger.info({ event: "database.associations.defined" }, "Database associations defined");
};

export default defineAssociations;
