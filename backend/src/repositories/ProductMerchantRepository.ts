import { DEFAULT_REGION, currencyForRegion, type Region } from "../lib/region";
import { Op } from "sequelize";
import ProductMerchantModel from "../models/ProductMerchant";
import MerchantModel from "../models/Merchant";
import {
  CreateProductMerchantInput,
  ProductMerchant,
  ProductMerchantWithDetails,
  UpdateProductMerchantInput,
} from "../types/merchant";
import { withFencedImportWrite } from "./ImportJobRepository";

export class ProductMerchantRepository {
  async findByProductIdAndRegion(productId: number, region: Region): Promise<ProductMerchantWithDetails[]> {
    const rows = await ProductMerchantModel.findAll({
      where: { productId, region, currency: currencyForRegion(region) },
      include: [{ model: MerchantModel, as: "merchant", attributes: ["id", "name", "logo"] }],
    });
    return rows.map((pm: any) => this.mapToProductMerchantWithDetailsType(pm));
  }

  // GET all merchant rows for many products (single query).
  async findByProductIds(
    productIds: number[],
    region: Region = DEFAULT_REGION,
  ): Promise<ProductMerchantWithDetails[]> {
    if (!productIds.length) {
      return [];
    }
    const productMerchants = await ProductMerchantModel.findAll({
      where: { productId: { [Op.in]: productIds }, region, currency: currencyForRegion(region) },
      include: [
        {
          model: MerchantModel,
          as: "merchant",
          attributes: ["id", "name", "logo"],
        },
      ],
    });
    return productMerchants.map((pm: any) =>
      this.mapToProductMerchantWithDetailsType(pm),
    );
  }

  async findById(id: number): Promise<ProductMerchant | null> {
    const productMerchant = await ProductMerchantModel.findByPk(id);
    return productMerchant
      ? this.mapToProductMerchantType(productMerchant)
      : null;
  }

  async upsertImportedOffer(data: {
    productId: number;
    merchantId: number;
    region: string;
    currency: string;
    website: string;
    price: number | null;
    stock?: boolean;
    preserveExistingPrice?: boolean;
  }): Promise<boolean> {
    try { return await withFencedImportWrite(async (transaction) => {
    const matches = await ProductMerchantModel.findAll({
      where: { productId: data.productId, merchantId: data.merchantId, region: data.region, currency: data.currency },
      transaction,
    });
    if (matches.length > 1) throw new Error("REGIONAL_OFFER_CONFLICT: multiple offers exist for this product, merchant, and region.");
    const [offer, created] = matches.length === 1
      ? [matches[0], false] as const
      : await ProductMerchantModel.findOrCreate({
      where: { productId: data.productId, merchantId: data.merchantId, region: data.region, currency: data.currency },
      defaults: {
        productId: data.productId,
        merchantId: data.merchantId,
        region: data.region,
        currency: data.currency,
        website: data.website,
        price: data.price,
        stock: data.stock ?? (data.price !== null),
        shipping: "",
        lastUpdated: new Date(),
      },
      transaction,
    });
    if (!created) {
      await offer.update({
        website: data.website,
        ...(data.preserveExistingPrice ? {} : { price: data.price }),
        ...(data.stock === undefined ? {} : { stock: data.stock }),
        lastUpdated: new Date(),
      }, { transaction });
    }
    return created;
    });
    } catch (error: any) {
      if (error?.name === "SequelizeUniqueConstraintError") {
        throw new Error("REGIONAL_OFFER_CONFLICT: a regional offer was added concurrently; review the product, merchant, and region pair.");
      }
      throw error;
    }
  }

  async refreshImportedPrice(data: {
    productId: number;
    merchantId: number;
    region: string;
    currency: string;
    price: number | null;
    stock: boolean;
  }): Promise<boolean> {
    return withFencedImportWrite(async (transaction) => {
    const matches = await ProductMerchantModel.findAll({
      where: { productId: data.productId, merchantId: data.merchantId, region: data.region, currency: data.currency },
      transaction,
    });
    if (matches.length > 1) throw new Error("REGIONAL_OFFER_CONFLICT: multiple offers exist for this product, merchant, and region.");
    const offer = matches[0];
    if (!offer) return false;
    await offer.update({
      price: data.price,
      stock: data.stock,
      lastUpdated: new Date(),
    }, { transaction });
    return true;
    });
  }

  // POST new merchant on product list
  async create(
    productMerchantData: CreateProductMerchantInput,
  ): Promise<ProductMerchant> {
    try {
      const productMerchant = await ProductMerchantModel.create(
        productMerchantData
      );
      return this.mapToProductMerchantType(productMerchant);
    } catch (error: any) {
      if (error.name === "SequelizeUniqueConstraintError") {
        throw new Error("This regional offer already exists for this product.");
      }
      throw error;
    }
  }

  // PUT update a product-merchant info (ex. price, stock)
  async update(
    id: number,
    updates: UpdateProductMerchantInput,
  ): Promise<ProductMerchant | null> {
    const existing = await ProductMerchantModel.findByPk(id);
    if (!existing) return null;
    if (amazonWebsiteRegionMismatch(updates.website ?? existing.website, updates.region)) {
      throw new Error("AMAZON_REGION_MISMATCH: Amazon website domain does not match offer region.");
    }
    if (existing.region !== updates.region || existing.currency !== updates.currency) {
      if (existing.region !== null || existing.currency !== null) {
        throw new Error("Changing an offer's region is not supported; create a separate regional offer instead.");
      }
    }
    try {
    const [rows, [updatedProductMerchant]] = await ProductMerchantModel.update(
      updates,
      {
        where: {
          id,
          productId: existing.productId,
          merchantId: existing.merchantId,
          region: existing.region,
          currency: existing.currency,
        },
        returning: true,
      }
    );
    return rows > 0
      ? this.mapToProductMerchantType(updatedProductMerchant)
      : null;
    } catch (error: any) {
      if (error?.name === "SequelizeUniqueConstraintError") {
        throw new Error("REGIONAL_OFFER_CONFLICT: an offer already exists for this product, merchant, and region.");
      }
      throw error;
    }
  }

  // DELETE a Products Merchant
  async delete(id: number): Promise<boolean> {
    const deleted = await ProductMerchantModel.destroy({ where: { id } });
    return deleted > 0;
  }

  private mapToProductMerchantType(dbProductMerchant: any): ProductMerchant {
    return {
      id: dbProductMerchant.id,
      productId: dbProductMerchant.productId,
      merchantId: dbProductMerchant.merchantId,
      region: dbProductMerchant.region ?? null,
      currency: dbProductMerchant.currency ?? null,
      website: dbProductMerchant.website,
      price: dbProductMerchant.price,
      stock: dbProductMerchant.stock,
      shipping: dbProductMerchant.shipping,
      lastUpdated: dbProductMerchant.lastUpdated,
    };
  }

  private mapToProductMerchantWithDetailsType(dbProductMerchant: any): ProductMerchantWithDetails {
    return {
      id: dbProductMerchant.id,
      productId: dbProductMerchant.productId,
      merchantId: dbProductMerchant.merchantId,
      region: dbProductMerchant.region ?? null,
      currency: dbProductMerchant.currency ?? null,
      website: dbProductMerchant.website,
      price: dbProductMerchant.price,
      stock: dbProductMerchant.stock,
      shipping: dbProductMerchant.shipping,
      lastUpdated: dbProductMerchant.lastUpdated,
      merchant: dbProductMerchant.merchant
        ? {
            id: dbProductMerchant.merchant.id,
            name: dbProductMerchant.merchant.name,
            logo: dbProductMerchant.merchant.logo,
          }
        : undefined,
    };
  }
}

function amazonWebsiteRegionMismatch(website: string, region: string | null | undefined): boolean {
  try {
    const hostname = new URL(website).hostname.toLowerCase();
    if (hostname === "amazon.ca" || hostname.endsWith(".amazon.ca")) return region !== "CA";
    if (hostname === "amazon.com" || hostname.endsWith(".amazon.com")) return region !== "US";
  } catch {
    return false;
  }
  return false;
}
