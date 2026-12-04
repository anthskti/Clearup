import { getPublicFeaturedRoutines } from "@/lib/routines";
import FeaturedRoutinesClient, {
  type FeaturedRoutineCard,
} from "./FeaturedRoutinesClient";
import { getRequestRegion } from "@/lib/region.server";

export default async function FeaturedRoutinesSection() {
  let cards: FeaturedRoutineCard[] = [];
  try {
    const region = await getRequestRegion();
    const featured = await getPublicFeaturedRoutines(region);
    cards = featured.map((f) => ({
      routineId: f.routineId,
      name: f.name,
      authorLabel: f.author?.name?.trim() || "",
      skinTypeTags: f.skinTypeTags ?? [],
      previewImageUrls: f.previewImageUrls ?? [],
      estimatedTotalPrice: f.estimatedTotalPrice ?? 0,
      pricedProducts: f.pricedProducts ?? 0,
      missingPriceCount: f.missingPriceCount ?? 0,
      currency: region === "US" ? "USD" : "CAD",
    }));
  } catch {
    cards = [];
  }

  return (
    <section className="bg-white pt-4 pb-10 px-4 md:px-8">
      <div className="relative mx-auto max-w-7xl">
        <div className="mb-8 text-center">
          <h2 className="text-2xl font-bold text-zinc-900">
            Featured Skincare Routines
          </h2>
          <p className="mt-2 text-sm text-zinc-500">
            Hand-picked routines from the community.
          </p>
        </div>
        <FeaturedRoutinesClient items={cards} />
      </div>
    </section>
  );
}
