import { BUILDER_DRAFT_KEYS } from "@/lib/copyRoutineToBuilder";
import { captureAnalytics } from "@/lib/analytics";
import type { Region } from "@/lib/region";
import { useRegion } from "@/components/RegionProvider";
import { useState, useEffect, useCallback, useSyncExternalStore, useRef } from "react";
import { Product, ProductCategory, type CatalogError } from "@/types/product";
import { pickLowestPriceOffer } from "@/lib/products";
import { useBuilderDraftPersistence } from "@/hooks/useBuilderDraftPersistence";
import {
  getCachedCatalogMerchantOffers,
  getCatalogMerchantOffersByProductIds,
} from "@/lib/catalogMerchantOffers";
import {
  expandStoredRoutine,
  normalizeStoredSlots,
  slimRoutineForStorage,
} from "@/lib/slimBuilderRoutineStorage";
import type { BuilderItemId, BuilderProduct, CustomBuilderProduct } from "@/types/builder";

const emptySubscribe = () => () => {};

export interface RoutineSlot {
  id: ProductCategory;
  label: string;
  products: BuilderProduct[];
}

const CORE_ROUTINE_SLOTS: RoutineSlot[] = [
  { id: "cleanser", label: "Cleanser", products: [] },
  { id: "toner", label: "Toner", products: [] },
  { id: "essence", label: "Essence", products: [] },
  { id: "serum", label: "Serum", products: [] },
  { id: "eyecare", label: "Eye Care", products: [] },
  { id: "moisturizer", label: "Moisturizer", products: [] },
  { id: "sunscreen", label: "Sunscreen", products: [] },
];

const OTHER_SLOT: RoutineSlot = {
  id: "other",
  label: "Other",
  products: [],
};

const STORAGE_KEY = BUILDER_DRAFT_KEYS.routine;

function createEmptyRoutine(): RoutineSlot[] {
  return CORE_ROUTINE_SLOTS.map((slot) => ({ ...slot, products: [] }));
}

function ensureSlotExists(
  slots: RoutineSlot[],
  category: ProductCategory,
): RoutineSlot[] {
  if (slots.some((slot) => slot.id === category)) return slots;
  if (category === "other") {
    return [...slots, { ...OTHER_SLOT, products: [] }];
  }
  return slots;
}

function dropEmptyOtherSlot(slots: RoutineSlot[]): RoutineSlot[] {
  return slots.filter(
    (slot) => slot.id !== "other" || slot.products.length > 0,
  );
}

function mergeStoredRoutine(stored: RoutineSlot[]): RoutineSlot[] {
  const byId = new Map(stored.map((slot) => [slot.id, slot]));
  const merged: RoutineSlot[] = CORE_ROUTINE_SLOTS.map((slot) => ({
    ...slot,
    products: dedupeProductsById(byId.get(slot.id)?.products ?? []),
  }));
  const otherStored = byId.get("other");
  if (otherStored?.products.length) {
    merged.push({
      ...OTHER_SLOT,
      products: dedupeProductsById(otherStored.products),
    });
  }
  return merged;
}

// Deduplicate products by ID for hydration
function dedupeProductsById<T extends { id: number | string }>(products: T[]): T[] {
  const seen = new Set<string>();
  return products.filter((p) => {
    if (seen.has(String(p.id))) return false;
    seen.add(String(p.id));
    return true;
  });
}

function readStoredRoutine(): RoutineSlot[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return createEmptyRoutine();
    const parsed = JSON.parse(saved);
    const normalized = expandStoredRoutine(normalizeStoredSlots(parsed));
    return mergeStoredRoutine(normalized);
  } catch (e) {
    console.error("Failed to parse saved routine", e);
    return createEmptyRoutine();
  }
}

function serializeRoutine(routine: RoutineSlot[]) {
  return routine.some((slot) => slot.products.length > 0)
    ? JSON.stringify(slimRoutineForStorage(routine))
    : null;
}

export const useBuilderRoutine = () => {
  const region = useRegion();
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [routine, setRoutine] = useState<RoutineSlot[]>(createEmptyRoutine);
  const [isLoaded, setIsLoaded] = useState(false);
  const [offerFailures, setOfferFailures] = useState<Record<number, CatalogError>>({});
  const [isRetryingOffers, setIsRetryingOffers] = useState(false);
  const [offerRequestIds, setOfferRequestIds] = useState<number[]>([]);
  const [pricesRegion, setPricesRegion] = useState<Region | null>(null);
  const pricesRegionRef = useRef<Region | null>(null);
  const previousProductIds = useRef<Set<BuilderItemId> | null>(null);

  if (isClient && !isLoaded) {
    const restored = readStoredRoutine();
    setRoutine(restored);
    setOfferRequestIds([...new Set(restored.flatMap((slot) => slot.products.flatMap((product) => product.kind === "custom" ? [] : [product.id])))]);
    setIsLoaded(true);
  }

  const persistence = useBuilderDraftPersistence(STORAGE_KEY, routine, isLoaded, serializeRoutine);

  useEffect(() => {
    if (!isLoaded) return;
    const products = routine.flatMap((slot) => slot.products);
    const currentIds = new Set(products.map((product) => product.id));
    if (previousProductIds.current) {
      for (const product of products) {
        if (!previousProductIds.current.has(product.id)) {
          captureAnalytics("product_added", {
            surface: "builder", item_kind: product.kind === "custom" ? "custom" : "catalog",
            product_count: products.length,
          });
        }
      }
    }
    // The first committed draft is hydration, not a series of product additions.
    previousProductIds.current = currentIds;
  }, [isLoaded, routine]);

  useEffect(() => {
    if (!offerRequestIds.length) return;
    const controller = new AbortController();

    void getCatalogMerchantOffersByProductIds(offerRequestIds, { signal: controller.signal }, region).then(({ offers, failedIds, error }) => {
      if (controller.signal.aborted) return;
      const previousPriceRegion = pricesRegionRef.current;
      pricesRegionRef.current = region;
      setPricesRegion(region);
      setRoutine((previous) => previous.map((slot) => ({
        ...slot,
        products: slot.products.map((product) => {
          if (product.kind === "custom") return product;
          // A failed response never replaces a previously loaded price.
          if (offers[product.id] === undefined) return previousPriceRegion === region
            ? product
            : { ...product, price: null, merchant: "-", merchantLogo: "-", merchantLink: undefined };
          const bestOffer = pickLowestPriceOffer(offers[product.id]);
          return {
            ...product,
            price: bestOffer?.price ?? null,
            merchant: bestOffer?.merchant?.name || "-",
            merchantLogo: bestOffer?.merchant?.logo || "-",
            merchantLink: bestOffer?.website,
          };
        }),
      })));
      setOfferFailures((previous) => {
        const next = { ...previous };
        for (const id of offerRequestIds) delete next[id];
        if (error) for (const id of failedIds) next[id] = error;
        return next;
      });
    }).catch((error: unknown) => {
      if (controller.signal.aborted) return;
      console.error("Builder merchant offers failed", error);
      setOfferFailures((previous) => ({
        ...previous,
        ...Object.fromEntries(offerRequestIds.map((id) => [id, { status: null, requestId: null, retryAt: null }])),
      }));
    }).finally(() => {
      if (controller.signal.aborted) return;
      setIsRetryingOffers(false);
    });

    return () => controller.abort();
  }, [offerRequestIds, region]);

  const addProductToSlot = useCallback(
    async (category: ProductCategory, product: Product) => {
      const cachedOffers = getCachedCatalogMerchantOffers(product.id, region);
      const bestOffer = cachedOffers ? pickLowestPriceOffer(cachedOffers) : null;
      // Add product to the array for the slot if not already present
      setRoutine((prev) => {
        const slots = ensureSlotExists(prev, category);
        return slots.map((slot) =>
          slot.id === category
            ? {
                ...slot,
                products: slot.products.some((p) => p.id === product.id)
                  ? slot.products
                  : [
                      ...slot.products,
                      {
                        ...product,
                        price: bestOffer?.price ?? null,
                        merchant: bestOffer?.merchant?.name || "-",
                        merchantLogo: bestOffer?.merchant?.logo || "-",
                        merchantLink: bestOffer?.website,
                      },
                    ],
              }
            : slot,
        );
      });

      // The effect batches additions and restarts cancelled work in Strict Mode.
      setOfferRequestIds((previous) => [...new Set([...previous, product.id])]);
    },
    [region],
  );

  const addCustomProduct = useCallback((
    category: ProductCategory,
    details: Pick<CustomBuilderProduct, "brand" | "name" | "price" | "currency">,
  ) => {
    const product: CustomBuilderProduct = {
      ...details, id: `custom:${crypto.randomUUID()}`, kind: "custom", category,
      imageUrls: ["/assets/clearupbottle.webp"],
    };
    setRoutine((prev) => ensureSlotExists(prev, category).map((slot) =>
      slot.id === category ? { ...slot, products: [...slot.products, product] } : slot,
    ));
    return product;
  }, []);

  const updateCustomProduct = useCallback((
    id: CustomBuilderProduct["id"],
    category: ProductCategory,
    details: Pick<CustomBuilderProduct, "brand" | "name" | "price" | "currency">,
  ) => {
    setRoutine((prev) => {
      const existing = prev.flatMap((slot) => slot.products).find((p) => p.id === id);
      if (!existing || existing.kind !== "custom") return prev;
      const product: CustomBuilderProduct = { ...existing, ...details, category };
      return dropEmptyOtherSlot(ensureSlotExists(prev, category).map((slot) => ({
        ...slot,
        products: slot.id === category && slot.products.some((p) => p.id === id)
          ? slot.products.map((p) => p.id === id ? product : p)
          : [...slot.products.filter((p) => p.id !== id), ...(slot.id === category ? [product] : [])],
      })));
    });
  }, []);

  // If productId is provided, remove that single product from the slot;
  // otherwise clear all products from the slot.
  const removeProductFromSlot = useCallback(
    (category: ProductCategory, productId?: BuilderItemId) => {
      setRoutine((prev) =>
        dropEmptyOtherSlot(
          prev.map((slot) => {
            if (slot.id !== category) return slot;
            if (productId === undefined) return { ...slot, products: [] };
            return {
              ...slot,
              products: slot.products.filter(
                (p) => p.id !== productId,
              ),
            };
          }),
        ),
      );
    },
    [],
  );

  const clearRoutine = useCallback(() => {
    setOfferRequestIds([]);
    setOfferFailures({});
    setRoutine(createEmptyRoutine());
  }, []);

  const failedProductIds = [...new Set(routine.flatMap((slot) => slot.products.flatMap((product) => product.kind === "custom" ? [] : [product.id])))]
    .filter((id) => offerFailures[id]);
  const merchantOfferError = failedProductIds.reduce<CatalogError | null>((latest, id) => {
    const error = offerFailures[id];
    return !latest || (error.retryAt ?? 0) > (latest.retryAt ?? 0) ? error : latest;
  }, null);

  const retryMerchantOffers = () => {
    if (isRetryingOffers || !failedProductIds.length) return;
    setIsRetryingOffers(true);
    setOfferRequestIds((previous) => [...new Set([...previous, ...failedProductIds])]);
  };

  // Listen for products added from other pages
  useEffect(() => {
    if (!isLoaded || typeof window === "undefined") return;

    const handleAddToRoutine = (event: CustomEvent) => {
      const { product, category } = event.detail;
      addProductToSlot(category, product);
      try {
        localStorage.removeItem(BUILDER_DRAFT_KEYS.pendingAdd);
      } catch {
        // Draft persistence reports storage failures without breaking the add.
      }
    };

    window.addEventListener(
      "addToRoutine",
      handleAddToRoutine as EventListener,
    );

    // Check for pending add in localStorage (from page navigation)
    const checkPendingAdd = () => {
      try {
        const pendingAdd = localStorage.getItem(BUILDER_DRAFT_KEYS.pendingAdd);
        if (pendingAdd) {
          const data = JSON.parse(pendingAdd);
          // Only process if it's recent (within last 30 seconds)
          if (Date.now() - data.timestamp < 30000) {
            addProductToSlot(data.category, data.product);
          }
          localStorage.removeItem(BUILDER_DRAFT_KEYS.pendingAdd);
        }
      } catch (e) {
        console.error("Failed to read pending routine add", e);
      }
    };

    // Check immediately and also set up delays for navigation timing
    checkPendingAdd();
    const timeoutId1 = setTimeout(checkPendingAdd, 100);
    const timeoutId2 = setTimeout(checkPendingAdd, 500);
    const timeoutId3 = setTimeout(checkPendingAdd, 1000);

    return () => {
      window.removeEventListener(
        "addToRoutine",
        handleAddToRoutine as EventListener,
      );
      clearTimeout(timeoutId1);
      clearTimeout(timeoutId2);
      clearTimeout(timeoutId3);
    };
  }, [isLoaded, addProductToSlot]);

  const visibleRoutine = pricesRegion === region ? routine : routine.map((slot) => ({
    ...slot,
    // Custom prices are user input, independent of merchant loading and region.
    products: slot.products.map((product) => product.kind === "custom" ? product :
      { ...product, price: null, merchant: "-", merchantLogo: "-", merchantLink: undefined }),
  }));

  return {
    routine: visibleRoutine,
    isLoaded,
    persistence,
    addProductToSlot,
    addCustomProduct,
    updateCustomProduct,
    removeProductFromSlot,
    clearRoutine,
    merchantOfferError,
    isRetryingOffers,
    retryMerchantOffers,
  };
};
