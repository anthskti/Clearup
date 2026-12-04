import { Product } from "./product";
export interface Merchant {
  id: number;
  name: string;
  logo: string;
}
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

export type ProductMerchantWithDetails = ProductMerchant & {
  merchant?: Pick<Merchant, "id" | "name" | "logo">;
};

export interface ProductWithMerchants extends Product {
  products?: ProductMerchantWithDetails[];
}
