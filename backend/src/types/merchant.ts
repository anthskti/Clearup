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
  currency: string | null;
  website: string;
  price: number | null;
  stock: boolean;
  shipping: string;
  lastUpdated: Date;
}

export type ProductMerchantWriteFields = Pick<
  ProductMerchant,
  "productId" | "merchantId" | "region" | "currency" | "website" | "price" | "stock" | "shipping"
>;
export type CreateProductMerchantInput = ProductMerchantWriteFields;
export type UpdateProductMerchantInput = Partial<
  Pick<ProductMerchant, "website" | "price" | "stock" | "shipping" | "region" | "currency">
>;

export type ProductMerchantWithDetails = ProductMerchant & {
  merchant?: Pick<Merchant, "id" | "name" | "logo">;
};

export interface ProductWithMerchants extends Product {
  products?: ProductMerchantWithDetails[];
}
