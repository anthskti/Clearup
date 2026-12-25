import { savedRoutineItemDetails } from "@/lib/savedRoutineItem";
import { summarizeRoutinePrices } from "@/lib/routinePricing";
import { buildRoutineCardData } from "@/lib/routineCardData";
import { currencyForRegion } from "@/lib/region";
import { getRequestRegion } from "@/lib/region.server";
import { analyticsEnabled } from "@/lib/analytics-config";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import ProductImage from "@/components/ui/ProductImage";
import { Button } from "@/components/ui/button";
import ProceduralWave from "@/components/themes/ProceduralWave";
import { getPublicFeaturedRoutines, getRoutineById, getRoutineWithProducts } from "@/lib/routines";
import {
  getMerchantOffersByProductIds,
  pickLowestPriceOffer,
} from "@/lib/products";
import { effectiveRoutineProductCategory } from "@/lib/routineProductCategory";

import RoutineActions from "@/components/routine/RoutineActions";
import MerchantLink from "@/components/MerchantLink";
import RoutineDetailsEditor from "@/components/routine/RoutineDetailsEditor";
import RoutineUsageSection from "@/components/routine/RoutineUsageSection";
import { skinTypeLabel } from "@/lib/routineSkinTypeTags";
import RoutineSharePanel from "@/components/routine/RoutineSharePanel";
import { getEffectiveUser } from "@/lib/auth";
import { headers } from "next/headers";
import { Metadata } from "next";

interface RoutineProps {
  params: Promise<{ id: string }>;
}

const ROUTINE_SLOTS = [
  { id: "cleanser", label: "Cleanser" },
  { id: "toner", label: "Toner" },
  { id: "essence", label: "Essence" },
  { id: "serum", label: "Serum" },
  { id: "eyecare", label: "Eye Care" },
  { id: "moisturizer", label: "Moisturizer" },
  { id: "sunscreen", label: "Sunscreen" },
  { id: "other", label: "Other" },
];

export async function generateMetadata({
  params,
}: RoutineProps): Promise<Metadata> {
  const { id } = await params;

  if (!id?.trim()) {
    return { title: "Routine Not Found | Clearup" };
  }

  try {
    const routine = await getRoutineById(id);

    if (routine?.name) {
      return {
        title: `${routine.name} | Clearup`,
        description: `View ${routine.name} and explore this skincare routine on Clearup.`,
      };
    }
  } catch {
    return { title: "Routine | Clearup" };
  }
  return { title: "Routine | Clearup" };
}

export default async function ViewRoutine({ params }: RoutineProps) {
  const { id } = await params;
  const routineData = await getRoutineWithProducts(id);
  const routineProducts = routineData?.products ?? [];

  const headersList = await headers();
  const cookieString = headersList.get("cookie") || "";
  let effectiveUser = null;

  try {
    effectiveUser = await getEffectiveUser(cookieString);
  } catch (error) {
    console.error("User fetch failed:", error);
  }

  if (!routineData) {
    return <div>Routine not found</div>;
  }

  const productIds =
    routineProducts
      ?.map((rp) => rp.product?.id)
      .filter((id): id is number => typeof id === "number" && id > 0) ?? [];
  const region = await getRequestRegion();
  const [featuredRoutines, offersByProductId] = await Promise.all([
    analyticsEnabled ? getPublicFeaturedRoutines(region).catch(() => []) : Promise.resolve([]),
    getMerchantOffersByProductIds(productIds, region),
  ]);
  const featuredRoutine = featuredRoutines.find((featured) => featured.routineId === routineData.id);

  const canEditRoutine =
    effectiveUser?.id === routineData.userId || effectiveUser?.role === "admin";

  const finalRoutine = ROUTINE_SLOTS.map((slot) => {
    const products =
      routineProducts
        ?.filter(
          (p) => effectiveRoutineProductCategory(p) === slot.id,
        )
        .map((item) => ({ ...item, ...savedRoutineItemDetails(item) })) ?? [];
    return {
      ...slot,
      products,
    };
  }).filter((step) => step.products.length > 0);

  const currency = currencyForRegion(region);
  const getDisplayPrice = (rowId: number): number | null => {
    const item = routineProducts.find((row) => row.id === rowId);
    if (!item) return null;
    if (item.productId === null) return item.customCurrency === currency ? item.customPrice : null;
    const best = pickLowestPriceOffer(offersByProductId[item.productId] ?? []);
    return best?.price ?? null;
  };

  const sumDisplayPrices = (products: { id: number }[]): number | null => {
    const prices = products
      .map((product) => getDisplayPrice(product.id))
      .filter((price): price is number => price !== null);
    return prices.length ? prices.reduce((sum, price) => sum + price, 0) : null;
  };

  const summary = summarizeRoutinePrices([routineData], offersByProductId, region)[routineData.id];
  const totalPrice = summary.priced > 0 ? summary.total : null;
  const totalItems = finalRoutine.reduce(
    (acc, step) => acc + step.products.length,
    0,
  );
  const pricedItems = finalRoutine
    .flatMap((step) => step.products)
    .filter((product) => getDisplayPrice(product.id) !== null).length;
  const missingPriceCount = totalItems - pricedItems;
  const authorName = routineData.author?.name || "Clearup User";
  const shareCard = buildRoutineCardData({
    title: routineData.name,
    author: routineData.author?.name ?? null,
    skinTypes: routineData.skinTypeTags.map(skinTypeLabel),
    currency,
  }, finalRoutine.flatMap((slot) => slot.products), getDisplayPrice);
  const description = routineData.description?.trim();

  return (
    <div className="relative min-h-screen w-full bg-[#F8F8F8]">
      <ProceduralWave
        seed={123}
        frequency={2}
        height={190}
        gradientFrom="#e9f6ff"
        gradientTo="#f0f8fc"
        flip={true}
      />
      <div className="relative z-1 max-w-6xl mx-auto px-4 pt-28 pb-20 sm:px-6 sm:pt-32">
        <header className="mb-8 grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_17rem] md:gap-8 lg:grid-cols-[minmax(0,1fr)_19rem] lg:gap-12">
          <div className="min-w-0">
            <h1 className="text-[1.75rem] font-bold leading-tight tracking-tight text-zinc-900 [overflow-wrap:anywhere] sm:text-4xl">
              {routineData.name}
            </h1>
            <p className="mt-2 text-sm text-zinc-600">
              by <span className="font-medium text-zinc-800">{authorName}</span>
            </p>

            {description ? (
              <section aria-labelledby="routine-description-title" className="mt-2 min-w-0">
                <div className="flex min-h-11 items-center gap-3">
                  <h2 id="routine-description-title" className="text-sm font-semibold text-zinc-900">About this routine</h2>
                  {canEditRoutine && (
                    <RoutineDetailsEditor routineId={routineData.id} canEdit initialDescription={routineData.description} />
                  )}
                </div>
                <div className="max-w-[65ch] space-y-3 text-base leading-7 text-zinc-800 [overflow-wrap:anywhere]">
                  {description.split(/\n\s*\n/).map((paragraph, index) => (
                    <p key={index} className="whitespace-pre-wrap">{paragraph}</p>
                  ))}
                </div>
              </section>
            ) : canEditRoutine ? (
              <div className="mt-1 -ml-2">
                <RoutineDetailsEditor routineId={routineData.id} canEdit initialDescription={routineData.description} />
              </div>
            ) : null}
          </div>

          <aside
            aria-label="Routine total price"
            className="min-w-0 border-t border-zinc-200 pt-5 md:border-t-0 md:border-l md:pt-1 md:pl-6 lg:pl-8"
          >
            <h2 className="text-sm font-medium text-zinc-600">Estimated total</h2>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-zinc-900">
              {totalPrice === null ? "-" : `${currency} $${totalPrice.toFixed(2)}`}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-zinc-600">
              {totalItems} products
              {missingPriceCount > 0
                ? ` · partial, ${missingPriceCount} missing price${missingPriceCount === 1 ? "" : "s"}`
                : " · all products priced"}
            </p>
            {routineData.skinTypeTags.length > 0 && (
              <p className="mt-3 text-xs leading-relaxed text-zinc-600">
                <span className="font-medium text-zinc-700">Skin types: </span>
                {routineData.skinTypeTags.map(skinTypeLabel).join(" · ")}
              </p>
            )}
            <div className="mt-4 flex items-start gap-2">
              <RoutineSharePanel routineId={id} data={shareCard} isOwnRoutine={effectiveUser?.id === routineData.userId} />
              <RoutineActions routine={{ id: routineData.id, userId: routineData.userId, name: routineData.name, description: routineData.description, skinTypeTags: routineData.skinTypeTags, products: routineProducts }} canDelete={canEditRoutine} isFeatured={Boolean(featuredRoutine)} featuredTitle={featuredRoutine?.name} />
            </div>
          </aside>
        </header>

        <section aria-labelledby="routine-products-title">
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2
              id="routine-products-title"
              className="text-xl font-semibold text-zinc-900"
            >
              The products
            </h2>
          </div>
          {/* Table header */}
          <div className="hidden md:grid grid-cols-12 gap-4 text-zinc-600 font-semibold text-sm border-b border-zinc-200 px-2 pb-2 mb-2">
            <div className="col-span-2">Category</div>
            <div className="col-span-6">Product selection</div>
            <div className="col-span-1 text-center">Seller</div>
            <div className="col-span-2 text-right">Price</div>
            <div className="col-span-1" /> {/* Buy */}
          </div>

          {/* Showing Route */}
          <div>
            {finalRoutine.map((step) => {
              const stepPrice = sumDisplayPrices(step.products);
              return (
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
                    <span className="font-semibold text-zinc-900 text-sm md:text-xs">
                      {step.label}
                    </span>
                    {/* Mobile Price Display, top corner */}
                    {step.products.length > 0 && (
                      <span className="md:hidden font-bold text-zinc-900">
                        {stepPrice === null
                          ? "-"
                          : `$${stepPrice.toFixed(2)}${step.products.some((product) => getDisplayPrice(product.id) === null) ? " partial" : ""}`}
                      </span>
                    )}
                  </div>

                  {step.products.length > 0
                    ? step.products.map((prod) => {
                        if (prod.productId === null) {
                          return (
                            <div key={prod.id} className="col-span-1 md:contents">
                              <div className="flex items-center gap-4 md:col-span-6 md:col-start-3">
                                <div className="size-12 shrink-0 overflow-hidden rounded-md border border-zinc-200 bg-white md:size-16">
                                  <ProductImage
                                    src={prod.imageUrls[0]}
                                    alt={prod.name}
                                    width={64}
                                    height={64}
                                    sizes="(min-width: 768px) 64px, 48px"
                                    className="h-full w-full object-contain p-2 md:p-2.5"
                                  />
                                </div>
                                <div className="min-w-0 text-sm">
                                  <span className="font-medium text-zinc-600">{prod.brand}</span>{" · "}
                                  <span className="font-semibold text-zinc-900">{prod.name}</span>
                                  <p className="mt-1 text-xs text-zinc-500">Custom product</p>
                                  <p className="mt-2 md:hidden">{prod.customPrice === null ? "-" : `${prod.customCurrency !== currency ? `${prod.customCurrency} ` : ""}$${prod.customPrice.toFixed(2)}`}</p>
                                  {prod.customPrice !== null && <p className="mt-1 text-xs text-zinc-500 md:hidden">{prod.customCurrency === currency ? "User-entered price" : `Excluded from ${currency} total`}</p>}
                                </div>
                              </div>
                              <div className="hidden md:block md:col-span-1" />
                              <div className="hidden md:block md:col-span-2 text-right">
                                <span className="font-bold">{prod.customPrice === null ? "-" : `${prod.customCurrency !== currency ? `${prod.customCurrency} ` : ""}$${prod.customPrice.toFixed(2)}`}</span>
                                {prod.customPrice !== null && <p className="text-xs text-zinc-500">{prod.customCurrency === currency ? "User-entered price" : `Excluded from ${currency} total`}</p>}
                              </div>
                              <div className="hidden md:block md:col-span-1" />
                            </div>
                          );
                        }
                        const best = pickLowestPriceOffer(
                          offersByProductId[prod.productId] ?? [],
                        );
                        const displayPrice = getDisplayPrice(prod.id);
                        const merchantName = best?.merchant?.name ?? "Direct";
                        const merchantHref = best?.website?.trim() || undefined;
                        const logo = best?.merchant?.logo?.trim();

                        return (
                          <div key={prod.id} className="col-span-1 md:contents">
                            <div className="flex items-center gap-4 md:col-span-6 md:col-start-3">
                              <div className="w-12 h-12 md:w-16 md:h-16 bg-zinc-100 rounded-md border border-zinc-200 shrink-0 overflow-hidden">
                                {prod.imageUrls && prod.imageUrls[0] ? (
                                  <ProductImage
                                    src={prod.imageUrls[0]}
                                    alt={prod.name}
                                    width={64}
                                    height={64}
                                    className="w-full h-full object-contain"
                                    sizes="64px"
                                  />
                                ) : (
                                  <div className="w-full h-full bg-zinc-200" />
                                )}
                              </div>

                              <div className="grow min-w-0">
                                <Link
                                  href={`/product/id/${prod.productId}`}
                                  aria-label={`${prod.brand} ${prod.name}`}
                                  className="block text-sm leading-5 transition-colors hover:text-blue-800 hover:underline"
                                >
                                  <span className="font-medium text-zinc-600">
                                    {prod.brand}
                                  </span>
                                  <span
                                    aria-hidden="true"
                                    className="mx-1 mb-[0.12em] inline-block size-0.5 rounded-full bg-zinc-500 align-middle"
                                  />
                                  <span className="font-semibold text-zinc-900">
                                    {prod.name}
                                  </span>
                                </Link>
                                <div className="mt-2 flex flex-wrap items-center gap-2 md:hidden">
                                  <span className="text-sm font-medium text-zinc-700">
                                    {displayPrice === null
                                      ? "-"
                                      : `$${displayPrice.toFixed(2)}`}
                                  </span>
                                  <span className="text-xs text-zinc-500">
                                    via
                                  </span>
                                  {merchantHref ? (
                                    <MerchantLink
                                      surface="routine_page"
                                      merchantName={merchantName}
                                      currency={currency}
                                      href={merchantHref}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      aria-label={`Visit ${merchantName} for ${prod.name}`}
                                      className="inline-flex min-h-11 items-center gap-0.5 text-xs font-medium text-[#0e4a84] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0e4a84]"
                                    >
                                      {merchantName}{" "}
                                      <ExternalLink
                                        size={13}
                                        aria-hidden="true"
                                      />
                                    </MerchantLink>
                                  ) : (
                                    <span className="text-xs text-zinc-500">
                                      {merchantName}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="hidden md:flex md:col-span-1 items-center justify-center">
                              <div className="flex items-center gap-2 p-3 bg-white border border-zinc-200 rounded text-xs font-bold text-zinc-700 shadow-sm min-h-[44px]">
                                {logo &&
                                logo !== "-" &&
                                /^https?:\/\//i.test(logo) ? (
                                  <ProductImage
                                    src={logo}
                                    alt={merchantName}
                                    width={20}
                                    height={20}
                                    className="w-5 h-5 rounded object-cover shrink-0"
                                    sizes="20px"
                                  />
                                ) : (
                                  <div className="w-5 h-5 bg-blue-100 rounded-full flex items-center justify-center text-[10px] text-blue-700 shrink-0">
                                    {merchantName.charAt(0).toUpperCase()}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="hidden md:block md:col-span-2 text-right text-lg font-bold text-zinc-900">
                              {displayPrice === null
                                ? "-"
                                : `$${displayPrice.toFixed(2)}`}
                            </div>

                            <div className="hidden md:flex md:col-span-1 items-center justify-end">
                              {merchantHref && (
                                <Button asChild variant="secondary" size="sm">
                                  <MerchantLink
                                    surface="routine_page"
                                    merchantName={merchantName}
                                    currency={currency}
                                    href={merchantHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    aria-label={`Buy ${prod.name} at ${merchantName}`}
                                  >
                                    Buy
                                  </MerchantLink>
                                </Button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    : null}
                </div>
              );
            })}
          </div>
        </section>
        <RoutineUsageSection
          routineId={routineData.id}
          canEdit={canEditRoutine}
          products={routineProducts}
        />
      </div>
    </div>
  );
}
