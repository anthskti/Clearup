import type { Region } from "../lib/region";
import { Product } from "./product";
export interface Merchant {
  id: number;
  name: string;
  logo: string;
}

export type CreateMerchantInput = Pick<Merchant, "name" | "logo">;
export type UpdateMerchantInput = Partial<CreateMerchantInput>;

export interface ProductMerchant {
  id: number;
  productId: number;
  merchantId: number;
  region: string | null;
  website: string;
  price: number | null;
  stock: boolean;
  shipping: string;
  lastUpdated: Date;
}

// Offers are identified by market; currency is derived from the region.
export type ProductMerchantWriteFields = Pick<
  ProductMerchant,
  "productId" | "merchantId" | "website" | "price" | "stock" | "shipping"
> & { region: Region };
export type CreateProductMerchantInput = ProductMerchantWriteFields;
export type UpdateProductMerchantInput = Partial<
  Pick<ProductMerchant, "website" | "price" | "stock" | "shipping">
> & { region: Region };

export type ProductMerchantWithDetails = ProductMerchant & {
  merchant?: Pick<Merchant, "id" | "name" | "logo">;
};

export interface ProductWithMerchants extends Product {
  products?: ProductMerchantWithDetails[];
}
