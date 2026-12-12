import { PRODUCT_CATEGORY_VALUES } from "../config/productCategories";
import type { ProductCategory } from "../types/product";
import type { CreateRoutineProductInput } from "../types/routine";
import {
  parseOptionalPositiveInt,
  parsePositiveInt,
  parseUserNote,
  RoutineProductValidationError,
} from "./routineProductParse";

export const MAX_ROUTINE_PRODUCTS = 20;
const MAX_CUSTOM_PRODUCT_TEXT_LENGTH = 255;
const MAX_CUSTOM_PRODUCT_PRICE = 99_999_999.99;

export { RoutineProductValidationError };

export function parseProductCategory(
  value: unknown,
  label = "category",
): ProductCategory {
  if (typeof value !== "string") {
    throw new RoutineProductValidationError(`${label} must be a string`);
  }
  if (!PRODUCT_CATEGORY_VALUES.includes(value as ProductCategory)) {
    throw new RoutineProductValidationError(`${label} is invalid`);
  }
  return value as ProductCategory;
}

function parseCategory(value: unknown, index: number): ProductCategory {
  return parseProductCategory(value, `items[${index}].category`);
}

function parseCustomText(value: unknown, label: string): string {
  if (typeof value !== "string" || !value.trim()) {
    throw new RoutineProductValidationError(`${label} is required`);
  }
  const trimmed = value.trim();
  if (trimmed.length > MAX_CUSTOM_PRODUCT_TEXT_LENGTH) {
    throw new RoutineProductValidationError(`${label} must be at most ${MAX_CUSTOM_PRODUCT_TEXT_LENGTH} characters`);
  }
  return trimmed;
}

function parseProductSource(
  o: Record<string, unknown>,
  index: number,
): Pick<CreateRoutineProductInput, "productId" | "customBrand" | "customName" | "customPrice" | "customCurrency"> {
  const label = `items[${index}]`;
  if (o.customUrl != null || o.customRegion != null) {
    throw new RoutineProductValidationError(`${label}: custom product links are no longer supported`);
  }
  if (o.productId !== undefined && o.productId !== null) {
    if ([o.customBrand, o.customName, o.customPrice, o.customCurrency].some((value) => value != null)) {
      throw new RoutineProductValidationError(`${label} must contain either a catalog product or custom details`);
    }
    return {
      productId: parsePositiveInt(o.productId, `${label}.productId`),
      customBrand: null,
      customName: null,
      customPrice: null,
      customCurrency: null,
    };
  }

  const customBrand = parseCustomText(o.customBrand, `${label}.customBrand`);
  const customName = parseCustomText(o.customName, `${label}.customName`);
  if (o.customPrice == null) {
    if (o.customCurrency != null) {
      throw new RoutineProductValidationError(`${label}.customCurrency requires a price`);
    }
    return { productId: null, customBrand, customName, customPrice: null, customCurrency: null };
  }
  const customPrice = o.customPrice;
  if (typeof customPrice !== "number" || !Number.isFinite(customPrice) ||
      customPrice < 0 || customPrice > MAX_CUSTOM_PRODUCT_PRICE ||
      !/^\d+(\.\d{1,2})?$/.test(String(customPrice))) {
    throw new RoutineProductValidationError(`${label}.customPrice must be a number from 0 to ${MAX_CUSTOM_PRODUCT_PRICE} with at most two decimal places`);
  }
  if (o.customCurrency !== "CAD" && o.customCurrency !== "USD") {
    throw new RoutineProductValidationError(`${label}.customCurrency must be CAD or USD when a price is provided`);
  }
  return { productId: null, customBrand, customName, customPrice, customCurrency: o.customCurrency };
}

function parseItem(
  entry: unknown,
  index: number,
  amStepCounter: { value: number },
  pmStepCounter: { value: number },
): Omit<CreateRoutineProductInput, "routineId"> {
  if (!entry || typeof entry !== "object") {
    throw new RoutineProductValidationError(`items[${index}] must be an object`);
  }
  const o = entry as Record<string, unknown>;
  const source = parseProductSource(o, index);
  const category = parseCategory(o.category, index);

  let amNote = parseUserNote(o.amNote, `items[${index}].amNote`);
  let pmNote = parseUserNote(o.pmNote, `items[${index}].pmNote`);
  const legacyNote = parseUserNote(o.userNote, `items[${index}].userNote`);
  if (legacyNote) {
    if (o.timeOfDay === "PM") pmNote = legacyNote;
    else amNote = legacyNote;
  }

  let amStepOrder = parseOptionalPositiveInt(
    o.amStepOrder,
    `items[${index}].amStepOrder`,
  );
  let pmStepOrder = parseOptionalPositiveInt(
    o.pmStepOrder,
    `items[${index}].pmStepOrder`,
  );

  if (amNote && amStepOrder === null) {
    amStepOrder = ++amStepCounter.value;
  }
  if (pmNote && pmStepOrder === null) {
    pmStepOrder = ++pmStepCounter.value;
  }

  return {
    ...source,
    category,
    amNote,
    pmNote,
    amStepOrder,
    pmStepOrder,
  };
}

// Catalog IDs are deduplicated; custom items remain separate even with identical names.
export function parseRoutineProductItems(
  raw: unknown,
  options: { fieldName?: "products" | "items" } = {},
): Omit<CreateRoutineProductInput, "routineId">[] {
  const fieldName = options.fieldName ?? "products";
  if (!Array.isArray(raw)) {
    throw new RoutineProductValidationError(`${fieldName} must be an array`);
  }
  if (raw.length > MAX_ROUTINE_PRODUCTS) {
    throw new RoutineProductValidationError(
      `max ${MAX_ROUTINE_PRODUCTS} products per routine`,
    );
  }

  const amStepCounter = { value: 0 };
  const pmStepCounter = { value: 0 };
  const parsed = raw.map((entry, index) =>
    parseItem(entry, index, amStepCounter, pmStepCounter),
  );

  const result: Omit<CreateRoutineProductInput, "routineId">[] = [];
  const indexByProduct = new Map<number, number>();
  for (const item of parsed) {
    const existingIndex = item.productId === null ? undefined : indexByProduct.get(item.productId);
    if (existingIndex === undefined) {
      if (item.productId !== null) indexByProduct.set(item.productId, result.length);
      result.push(item);
      continue;
    }
    const prev = result[existingIndex]!;
    result[existingIndex] = {
      ...item,
      amNote: item.amNote ?? prev.amNote,
      pmNote: item.pmNote ?? prev.pmNote,
      amStepOrder: item.amStepOrder ?? prev.amStepOrder,
      pmStepOrder: item.pmStepOrder ?? prev.pmStepOrder,
    };
  }
  return result;
}
