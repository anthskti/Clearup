// Routine DTO for application communication

import { Product, ProductCategory, SkinType } from "./product";
import type { Currency } from "../lib/region";

// Public author summary for routine cards and guide headers (from `User` join). 
export interface RoutineAuthor {
  id: string;
  name: string;
  email: string;
}

export interface Routine {
  id: number;
  name: string;
  description?: string;
  userId: string;
  // Routine-level audience tags (subset of product SkinType enum).
  skinTypeTags: SkinType[];
  // Present when the API loads the owning user (list/detail with join). 
  author?: RoutineAuthor;
}

/** One junction row per product in a routine. */
export interface RoutineProduct {
  id: number;
  routineId: number;
  productId: number | null;
  customBrand: string | null;
  customName: string | null;
  customPrice: number | null;
  customCurrency: Currency | null;
  category: ProductCategory;
  amNote: string | null;
  pmNote: string | null;
  amStepOrder: number | null;
  pmStepOrder: number | null;
}

export type CreateRoutineProductInput = Omit<RoutineProduct, "id">;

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

export type AddRoutineProductInput = RoutineProductSourceInput & {
  category: ProductCategory;
  amNote?: string | null;
  pmNote?: string | null;
  amStepOrder?: number | null;
  pmStepOrder?: number | null;
};

export type UpsertRoutineProductItem = AddRoutineProductInput;

export type CreateRoutineWithProductsInput = {
  name: string;
  description?: string;
  userId: string;
  skinTypeTags?: unknown;
  items: unknown;
};

export type UpdateRoutineProductInput = Partial<
  Pick<RoutineProduct, "amNote" | "pmNote" | "amStepOrder" | "pmStepOrder">
>;

export type RoutineProductWithDetails = RoutineProduct & {
  product?: Pick<
    Product,
    "id" | "name" | "brand" | "category" | "imageUrls"
  >;
};

export interface RoutineWithProducts extends Routine {
  products?: RoutineProductWithDetails[];
}

// Public guides listing (registered authors only, server-filtered). 
export type GuideRoutineView = {
  routineId: number;
  name: string;
  description?: string;
  userId: string;
  author?: RoutineAuthor;
  skinTypeTags: SkinType[];
  previewImageUrls: string[];
  /** Sum of available selected-region offer prices; may be partial. */
  estimatedTotalPrice: number;
  pricedProducts: number;
  missingPriceCount: number;
};

export type GuideRoutinePage = {
  routines: GuideRoutineView[];
  total: number;
};
