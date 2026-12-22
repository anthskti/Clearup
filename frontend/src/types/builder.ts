import type { Product, ProductCategory } from "./product";
import type { TimeOfDay } from "./routine";
import type { Currency } from "@/lib/region";

export type BuilderItemId = number | `custom:${string}`;
export type CustomBuilderProduct = {
  id: `custom:${string}`;
  kind: "custom";
  name: string;
  brand: string;
  category: ProductCategory;
  price: number | null;
  currency: Currency | null;
  imageUrls: string[];
};

export type CatalogBuilderProduct = Omit<Product, "price"> & {
  kind?: "catalog";
  price: number | null;
  merchant?: string;
  merchantLogo?: string;
  merchantLink?: string;
};

export type BuilderProduct = CatalogBuilderProduct | CustomBuilderProduct;
export const MAX_BUILDER_PRODUCTS = 20;

// Builder draft: one entry per product, flat AM/PM fields (matches API).
export type BuilderProductNoteEntry = {
  productId: BuilderItemId;
  productName: string;
  productBrand: string;
  category: ProductCategory;
  amNote: string;
  pmNote: string;
  amStepOrder: number | null;
  pmStepOrder: number | null;
};

// UI list item for one AM or PM column (derived from BuilderProductNoteEntry). 
export type RoutineNoteDisplay = {
  productId: BuilderItemId;
  timeOfDay: TimeOfDay;
  stepOrder: number;
  userNote: string;
  productName: string;
  productBrand: string;
  category: ProductCategory;
};

export type BuilderNoteRow = Omit<RoutineNoteDisplay, "stepOrder"> & { stepOrder: number | null };

// API payload for one product in a routine (bulk save / upsert). 
export type RoutineProductSourceInput =
  | {
      productId: number;
      customBrand?: never;
      customName?: never;
      customPrice?: never;
      customCurrency?: never;
    }
  | {
      productId?: null;
      customBrand: string;
      customName: string;
      customPrice?: number | null;
      customCurrency?: Currency | null;
    };

export type RoutineProductInput = RoutineProductSourceInput & {
  category: ProductCategory;
  amNote?: string | null;
  pmNote?: string | null;
  amStepOrder?: number | null;
  pmStepOrder?: number | null;
};
