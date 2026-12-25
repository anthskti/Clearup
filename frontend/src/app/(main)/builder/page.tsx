"use client";

import Link from "next/link";
import { useCallback, useMemo, useRef, useState, useTransition } from "react";
import { captureAnalytics } from "@/lib/analytics";
import { Plus, ExternalLink, Pencil, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import ProceduralWave from "@/components/themes/ProceduralWave";
import ProductImage from "@/components/ui/ProductImage";
import { authClient } from "@/lib/auth-client";
import { getSessionRetryAt, isTemporaryAuthError } from "@/lib/auth-retry";
import { AuthSessionUnavailable } from "@/components/AuthSessionUnavailable";
import { useBuilderRoutine } from "@/hooks/useBuilderRoutine";
import { useBuilderProductNotes } from "@/hooks/useBuilderProductNotes";
import { useBuilderSkinTypeTags } from "@/hooks/useBuilderSkinTypeTags";
import {
  assertRoutineSaveItemsValid,
  buildRoutineSaveItems,
} from "@/lib/buildRoutineSaveItems";
import type { SkinType } from "@/types/product";
import RoutineSkinTypeTagPicker from "@/components/routine/RoutineSkinTypeTagPicker";
import BuilderSkeleton from "@/components/routine/BuilderSkeleton";
import MerchantOffersNotice from "@/components/products/MerchantOffersNotice";
import BuilderProductNotesSection from "@/components/routine/BuilderProductNotesSection";
import SaveRoutineModal from "@/components/routine/SaveRoutineModal";
import { createRoutine } from "@/lib/routines";
import type { ProductCategory } from "@/types/product";
import { REGION_CONFIG } from "@/lib/region";
import { useRegion } from "@/components/RegionProvider";
import { MAX_BUILDER_PRODUCTS, type BuilderItemId, type CustomBuilderProduct } from "@/types/builder";
import CustomProductModal, { type CustomProductDetails } from "@/components/routine/CustomProductModal";
import { BUILDER_DRAFT_KEYS } from "@/lib/copyRoutineToBuilder";
import { builderPriceInCurrency, summarizeBuilderProducts } from "@/lib/builderPricing";

function AddCategoryProductLink({
  categoryId,
  label,
  className = "",
}: {
  categoryId: ProductCategory;
  label: string;
  className?: string;
}) {
  return (
    <Link
      href={`/products/category/${categoryId}`}
      className={`inline-flex min-h-11 items-center gap-1.5 pl-16 md:pl-20 text-sm text-zinc-600 hover:text-zinc-800 transition-colors ${className}`}
    >
      <Plus size={14} strokeWidth={2.5} aria-hidden />
      <span className="font-medium">Select {label.toLowerCase()}</span>
    </Link>
  );
}

export default function Builder() {
  const region = useRegion();
  const {
    routine,
    isLoaded: routineLoaded,
    persistence: routinePersistence,
    removeProductFromSlot,
    addCustomProduct,
    updateCustomProduct,
    clearRoutine,
    merchantOfferError,
    isRetryingOffers,
    retryMerchantOffers,
  } = useBuilderRoutine();
  const {
    entries: noteEntries,
    isLoaded: notesLoaded,
    persistence: notesPersistence,
    morningNotes,
    eveningNotes,
    addProductNote,
    updateProductNote,
    removeProductNote,
    removeNotesForProduct,
    updateProductDetails,
    clearProductNotes,
  } = useBuilderProductNotes();

  const routineProductOptions = useMemo(
    () =>
      routine.flatMap((slot) =>
        slot.products.map((product) => ({
          product,
          category: slot.id,
        })),
      ),
    [routine],
  );

  const modalProducts = useMemo(() => {
    const seen = new Set<BuilderItemId>();
    return routineProductOptions
      .filter(({ product }) => {
        if (seen.has(product.id)) return false;
        seen.add(product.id);
        return true;
      })
      .map(({ product, category }) => ({
        productId: product.id,
        name: product.name,
        brand: product.brand,
        category,
      }));
  }, [routineProductOptions]);

  const saveItems = useMemo(
    () => buildRoutineSaveItems(routine, noteEntries),
    [routine, noteEntries],
  );

  const handleAddProductNote = useCallback(
    (
      productId: BuilderItemId,
      category: (typeof routineProductOptions)[0]["category"],
      timeOfDay: "AM" | "PM",
      userNote: string,
    ) => {
      const match = routineProductOptions.find(
        (o) => o.product.id === productId,
      );
      if (!match) return;
      addProductNote(match.product, category, timeOfDay, userNote);
    },
    [routineProductOptions, addProductNote],
  );

  const handleRemoveProduct = useCallback(
    (category: (typeof routine)[0]["id"], productId: BuilderItemId) => {
      removeProductFromSlot(category, productId);
      removeNotesForProduct(productId);
    },
    [removeProductFromSlot, removeNotesForProduct],
  );

  const { tags: skinTypeTags, setTags: setSkinTypeTags, isLoaded: tagsLoaded, persistence: tagsPersistence } = useBuilderSkinTypeTags();
  const { data: session, isPending: sessionPending, error: sessionError, refetch: refetchSession } = authClient.useSession();
  const sessionUnavailable = Boolean(sessionError && isTemporaryAuthError(sessionError));
  const [saveFeedback, setSaveFeedback] = useState<{ message: string; needsLogin?: boolean } | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [customModal, setCustomModal] = useState<{ product?: CustomBuilderProduct } | null>(null);
  const [, startSaveTransition] = useTransition(); // lowers priority update so UI is responsive (laggy since so much is being pushed.)

  const handleCloseSaveModal = useCallback(() => setIsModalOpen(false), []);
  const trackedRoutineIds = useRef(new Set<number>());

  const handleSaveRoutine = useCallback(
    async ({
      name,
      description,
      skinTypeTags: tags,
    }: {
      name: string;
      description: string;
      skinTypeTags: SkinType[];
    }) => {
      const items = buildRoutineSaveItems(routine, noteEntries);
      assertRoutineSaveItemsValid(items);
      const response = await createRoutine({
        name,
        description,
        skinTypeTags: tags,
        items,
      });
      if (!trackedRoutineIds.current.has(response.id)) {
        trackedRoutineIds.current.add(response.id);
        captureAnalytics("routine_created", { surface: "builder", product_count: items.length });
      }
      clearRoutine();
      clearProductNotes();
      setSkinTypeTags([]);
      try {
        localStorage.removeItem(BUILDER_DRAFT_KEYS.details);
      } catch {
        // The new routine has already been saved.
      }
      return response.id;
    },
    [routine, noteEntries, clearRoutine, clearProductNotes, setSkinTypeTags],
  );

  const toggleSkinTypeTag = (tag: SkinType) => {
    setSkinTypeTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag],
    );
  };

  const handleInitialSave = () => {
    setSaveFeedback(null);
    if (sessionUnavailable) return;
    try {
      assertRoutineSaveItemsValid(saveItems);
    } catch (e) {
      setSaveFeedback({ message: e instanceof Error ? e.message : "Add a product before saving your routine." });
      return;
    }
    if (!session) {
      setSaveFeedback({ message: "Log in to save your routine to your profile.", needsLogin: true });
      return;
    }
    startSaveTransition(() => setIsModalOpen(true));
  };

  const currency = REGION_CONFIG[region].currency;
  const allProducts = routine.flatMap((slot) => slot.products);
  const totalItems = allProducts.length;
  const pricing = summarizeBuilderProducts(allProducts, currency);
  const canManageCustom = Boolean(session && !sessionPending && !sessionUnavailable);

  const handleSaveCustomProduct = (details: CustomProductDetails) => {
    if (!canManageCustom) return;
    if (customModal?.product) {
      const product = customModal.product;
      updateCustomProduct(product.id, details.category, details);
      updateProductDetails({ ...product, ...details }, details.category);
    } else if (totalItems < MAX_BUILDER_PRODUCTS) {
      addCustomProduct(details.category, details);
    } else {
      setSaveFeedback({ message: `A routine can contain up to ${MAX_BUILDER_PRODUCTS} products.` });
    }
  };

  // Don't render until hooks are loaded
  if (!routineLoaded || !notesLoaded || !tagsLoaded) {
    return <BuilderSkeleton />;
  }

  return (
    <div className="relative mt-18 min-h-screen w-full bg-[#F8F8F8]">
      <ProceduralWave 
        seed={3}
        height={190} 
        gradientFrom="#e9f6ff" 
        gradientTo="#f0f8fc" 
        flip={true} 
      />
      <div className="relative z-1 max-w-6xl mx-auto px-4 sm:px-6 pt-8 pb-20">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-8 gap-4">
          <div>
            <h1 tabIndex={-1} className="text-2xl md:text-4xl font-extrabold text-[#2E2E2E]">
              Build your routine
            </h1>
            <p className="mt-2 text-sm text-zinc-600">Choose the products you use. You can skip categories.</p>
          </div>
          <p role="status" className="text-sm text-zinc-600">
            {[routinePersistence, notesPersistence, tagsPersistence].includes("error")
              ? "Draft couldn't be saved on this device. Keep this page open."
              : [routinePersistence, notesPersistence, tagsPersistence].includes("pending")
                ? "Saving draft…"
                : "Draft saved on this device"}
          </p>

          {/* External Link; removed */}
          {/* <div className="flex items-center bg-white border border-zinc-200 rounded-md overflow-hidden shadow-sm max-w-lg w-full md:w-auto">
            <div className="bg-zinc-50 px-3 py-2 border-r border-zinc-200 text-zinc-400">
              <ExternalLink size={16} />
            </div>
            <input
              readOnly
              value={typeof window !== "undefined" ? window.location.href : ""}
              className="px-3 py-2 text-sm text-zinc-600 outline-none w-full md:w-64 bg-transparent"
            />
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined") {
                  navigator.clipboard.writeText(window.location.href);
                }
              }}
              className="px-4 py-2 hover:bg-zinc-50 border-l border-zinc-200 transition-colors"
            >
              <Copy size={16} className="text-zinc-500 hover:text-black" />
            </button>
          </div> */}
        </div>

        {sessionError && isTemporaryAuthError(sessionError) && (
          <AuthSessionUnavailable
            retryAt={getSessionRetryAt()}
            onRetry={refetchSession}
          />
        )}

        {merchantOfferError && (
          <MerchantOffersNotice
            error={merchantOfferError}
            isRetrying={isRetryingOffers}
            onRetry={retryMerchantOffers}
          />
        )}

        {customModal && canManageCustom && (
          <CustomProductModal
            isOpen
            initialProduct={customModal.product}
            defaultCurrency={currency}
            onSave={handleSaveCustomProduct}
            onClose={() => setCustomModal(null)}
          />
        )}

        {/* Table header */}
        <div className="hidden md:grid grid-cols-12 gap-4 text-zinc-600 font-semibold text-sm border-b border-zinc-200 px-2 pb-2 mb-2">
          <div className="col-span-2">Category</div>
          <div className="col-span-7">Product selection</div>
          <div className="col-span-1 text-center">Seller</div>
          <div className="col-span-2 text-right">Price</div>
        </div>

        {/* Builder */}
        <div>
          {routine.map((step) => (
            <div
              key={step.id}
              className={`
              group grid grid-cols-1 gap-4 border-b border-zinc-200 p-4 transition-all hover:bg-zinc-50/50
              md:px-2 md:py-5 md:grid-cols-12 md:gap-y-4 md:items-center
              `}
            >
              {/* Category Label */}
              <div
                className="col-span-1 md:col-span-2 flex justify-between md:block md:self-start"
                style={
                  step.products.length > 0
                    ? { gridRow: `span ${step.products.length}` }
                    : undefined
                }
              >
                <Link href={`/products/category/${step.id}`}>
                  <span className="font-semibold text-zinc-900 text-sm hover:text-zinc-600 transition-colors">
                    {step.label === "Eye Care" ? "Eye care" : step.label}
                  </span>
                </Link>
                {/* Mobile Price Display */}
                {step.products.length > 0 && (
                  <span className="md:hidden font-bold text-zinc-900">
                    {step.products.some((product) => builderPriceInCurrency(product, currency) !== null)
                      ? `$${step.products
                          .reduce((sum, product) => sum + (builderPriceInCurrency(product, currency) ?? 0), 0)
                          .toFixed(2)}${step.products.some((product) => builderPriceInCurrency(product, currency) === null) ? " partial" : ""}`
                      : "-"}
                  </span>
                )}
              </div>

              {step.products.length > 0 ? (
                <>
                  {step.products.map((prod) => (
                    <div
                      key={prod.id}
                      className="col-span-1 md:contents"
                    >
                      <div className="flex items-center gap-4 md:col-span-7 md:col-start-3">
                        <div className={`w-12 h-12 md:w-16 md:h-16 ${prod.kind === "custom" ? "bg-white" : "bg-zinc-100"} rounded-md border border-zinc-200 shrink-0 overflow-hidden`}>
                          {prod.imageUrls && prod.imageUrls[0] ? (
                            <ProductImage
                              src={prod.imageUrls[0]}
                              alt={prod.name}
                              width={64}
                              height={64}
                              className={prod.kind === "custom" ? "w-full h-full object-contain p-2 md:p-2.5" : "w-full h-full object-cover"}
                              sizes="(min-width: 768px) 64px, 48px"
                            />
                          ) : (
                            <div className="w-full h-full bg-zinc-200" />
                          )}
                        </div>

                        <div className="grow min-w-0">
                          {prod.kind === "custom" ? (
                            <div className="text-sm leading-5">
                              <span className="font-medium text-zinc-600">{prod.brand}</span>
                              <span aria-hidden="true" className="mx-1 mb-[0.12em] inline-block size-0.5 shrink-0 rounded-full bg-zinc-500 align-middle" />
                              <span className="font-semibold text-zinc-900">{prod.name}</span>
                              <p className="mt-1 text-xs text-zinc-600">Custom product</p>
                              <p className="mt-1 text-xs text-zinc-600 md:hidden">
                                {prod.price === null ? "-" : `${prod.currency} $${prod.price.toFixed(2)} · User-entered price`}
                              </p>
                            </div>
                          ) : (
                            <>
                              <Link
                                href={`/product/id/${prod.id}`}
                                aria-label={`${prod.brand} ${prod.name}`}
                                className="block text-sm leading-5 hover:underline hover:text-blue-800 transition-colors"
                              >
                                <span className="font-medium text-zinc-600">{prod.brand}</span>
                                <span aria-hidden="true" className="mx-1 mb-[0.12em] inline-block size-0.5 shrink-0 rounded-full bg-zinc-500 align-middle" />
                                <span className="font-semibold text-zinc-900">{prod.name}</span>
                              </Link>
                              <div className="mt-1 flex items-center gap-1 text-xs text-zinc-500 md:hidden">
                                via {prod.merchant || "Unknown"} <ExternalLink size={10} />
                              </div>
                            </>
                          )}
                        </div>

                        <div className="flex shrink-0">
                          {prod.kind === "custom" && (
                            <button
                              type="button"
                              aria-label={`Edit ${prod.brand} ${prod.name}`}
                              disabled={!canManageCustom}
                              onClick={() => setCustomModal({ product: prod })}
                              className="flex size-11 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:opacity-50"
                            >
                              <Pencil size={16} aria-hidden="true" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove ${prod.brand} ${prod.name}`}
                            onClick={() =>
                              handleRemoveProduct(step.id, prod.id)
                            }
                            className="flex size-11 items-center justify-center rounded-md text-zinc-600 hover:bg-red-50 hover:text-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e4a84] transition-colors"
                          >
                            <X size={16} />
                          </button>
                        </div>
                      </div>

                      <div className="hidden md:flex md:col-span-1 items-center justify-center">
                        {prod.kind === "custom" ? (
                          <span className="text-xs text-zinc-500">—</span>
                        ) : <div className="flex items-center gap-2 p-3 bg-white border border-zinc-200 rounded text-xs font-bold text-zinc-700 shadow-sm">
                          {prod.merchantLogo &&
                          prod.merchantLogo.startsWith("http") ? (
                            <ProductImage
                              src={prod.merchantLogo}
                              alt={prod.merchant || "Merchant"}
                              width={20}
                              height={20}
                              className="object-cover rounded-sm"
                              sizes="20px"
                            />
                          ) : (
                            <div className="w-5 h-5 bg-blue-100 rounded-full flex items-center justify-center text-[10px] text-blue-700">
                              ?
                            </div>
                          )}
                        </div>}
                      </div>

                      <div className="hidden text-right text-lg font-bold text-zinc-900 md:col-span-2 md:block">
                        {prod.price === null ? "-" : `${prod.kind === "custom" ? prod.currency : currency} $${prod.price.toFixed(2)}`}
                        {prod.kind === "custom" && prod.price !== null && (
                          <p className="mt-1 text-xs font-normal text-zinc-600">User-entered price</p>
                        )}
                      </div>
                    </div>
                  ))}

                  <div className="col-span-1 md:col-span-7 md:col-start-3">
                    <AddCategoryProductLink
                      categoryId={step.id}
                      label={step.label}
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="col-span-1 md:col-span-7">
                    <Link href={`/products/category/${step.id}`}>
                      <div className="w-full h-14 md:h-16 border-2 border-dashed border-zinc-300 rounded-lg flex items-center justify-center gap-2 text-zinc-600 hover:border-zinc-400 hover:text-zinc-800 hover:bg-zinc-50 transition-all cursor-pointer">
                        <Plus size={18} />
                        <span className="font-medium text-sm">
                          Select {step.label.toLowerCase()}
                        </span>
                      </div>
                    </Link>
                  </div>
                  <div className="hidden md:block md:col-span-1" />
                  <div className="hidden md:block md:col-span-2 text-right" />
                </>
              )}
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-col items-start">
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-zinc-600">Don’t see your product?</p>
            <Button
              type="button"
              aria-label="Add a custom product"
              variant="outline"
              className="min-h-11 border-zinc-300 bg-white text-[#0e4a84] hover:border-[#0e4a84] hover:bg-blue-50"
              disabled={sessionPending || sessionUnavailable || totalItems >= MAX_BUILDER_PRODUCTS}
              onClick={() => {
                setSaveFeedback(null);
                if (!session) {
                  setSaveFeedback({ message: "Log in to add a custom product.", needsLogin: true });
                  return;
                }
                setCustomModal({});
              }}
            >
              <Plus size={16} aria-hidden="true" />
              Add it
            </Button>
          </div>
          {totalItems >= MAX_BUILDER_PRODUCTS && (
            <p className="mt-2 text-sm text-zinc-600">A routine can contain up to {MAX_BUILDER_PRODUCTS} products.</p>
          )}
          {!sessionPending && !sessionUnavailable && !session && (
            <p className="mt-2 text-sm text-zinc-600">
              <Link href="/login" className="font-medium text-[#0e4a84] underline">Log in</Link> to add a custom product.
            </p>
          )}
        </div>
        <BuilderProductNotesSection
          modalProducts={modalProducts}
          morningNotes={morningNotes}
          eveningNotes={eveningNotes}
          onAddNote={handleAddProductNote}
          onUpdateNote={updateProductNote}
          onRemoveNote={removeProductNote}
        />
        <div
          className={`
          w-full bg-white border border-zinc-200 shadow-md rounded-lg mt-8 px-4 sm:px-6 py-4
          lg:shadow-sm
          `}
        >
          <div className="mb-4">
            <div className="mb-2 text-sm font-semibold text-zinc-600">
              Skin types
            </div>
            <RoutineSkinTypeTagPicker
              value={skinTypeTags}
              onToggle={toggleSkinTypeTag}
            />
          </div>
          {!sessionPending && !sessionUnavailable && !session && (
            <p id="builder-save-auth" className="mb-4 text-sm text-zinc-600">
              Log in or create an account to save your routine to your profile.
            </p>
          )}
          <div className="max-w-6xl mx-auto flex flex-wrap gap-4 justify-between items-center">
            <div>
              <div className="text-sm font-semibold text-zinc-600">
                Estimated total
              </div>
              <div className="text-2xl font-extrabold text-black">
                {pricing.priced > 0 ? `${currency} $${pricing.total.toFixed(2)}` : "-"}
              </div>
              {pricing.missing > 0 && (
                <p className="mt-1 text-xs text-zinc-500">Partial total · {pricing.missing} price{pricing.missing === 1 ? "" : "s"} unavailable in {currency}</p>
              )}
              {pricing.userPriced > 0 && <p className="mt-1 text-xs text-zinc-500">Includes user-entered prices</p>}
              {pricing.otherCurrency > 0 && <p className="mt-1 text-xs text-zinc-500">Prices in another currency are excluded.</p>}
            </div>
            <div className="flex gap-3">
              <span className="hidden sm:flex items-center text-sm font-medium text-zinc-500 mr-2">
                {totalItems} items selected
              </span>
              {!sessionPending && !sessionUnavailable && !session ? (
                <Button asChild variant="secondary" className="min-h-11">
                  <Link href="/login?next=builder" aria-describedby="builder-save-auth">Log in to save</Link>
                </Button>
              ) : (
              <Button
                variant="secondary"
                onClick={handleInitialSave}
                disabled={totalItems === 0 || sessionPending || sessionUnavailable}
                className="min-h-11"
              >
                {sessionPending ? "Checking account…" : "Save routine"}
              </Button>
              )}
              {isModalOpen && (
                <SaveRoutineModal
                  isOpen
                  onClose={handleCloseSaveModal}
                  skinTypeTags={skinTypeTags}
                  onSave={handleSaveRoutine}
                />
              )}
            </div>
          </div>
          {totalItems === 0 && <p className="mt-3 text-sm text-zinc-600">Add a product to your routine before saving.</p>}
          {saveFeedback && (
            <div role="alert" className="mt-3 text-sm text-zinc-700">
              <p>{saveFeedback.message}</p>
              {saveFeedback.needsLogin && <Link href="/login?next=builder" className="mt-1 inline-flex min-h-11 items-center font-semibold text-[#0e4a84] underline">Log in</Link>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
