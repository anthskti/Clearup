import { BUILDER_DRAFT_KEYS } from "@/lib/copyRoutineToBuilder";
import {
  useCallback,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import type {
  BuilderItemId,
  BuilderProductNoteEntry,
  BuilderNoteRow,
} from "@/types/builder";
import type { ProductCategory } from "@/types/product";
import type { TimeOfDay } from "@/types/routine";
import { useBuilderDraftPersistence } from "@/hooks/useBuilderDraftPersistence";

const STORAGE_KEY = BUILDER_DRAFT_KEYS.notes;
const emptySubscribe = () => () => {};

function emptyEntry(
  product: { id: BuilderItemId; name: string; brand: string },
  category: ProductCategory,
): BuilderProductNoteEntry {
  return {
    productId: product.id,
    productName: product.name,
    productBrand: product.brand,
    category,
    amNote: "",
    pmNote: "",
    amStepOrder: null,
    pmStepOrder: null,
  };
}

function reindexAmSteps(entries: BuilderProductNoteEntry[]): BuilderProductNoteEntry[] {
  const amIds = entries
    .filter((e) => e.amStepOrder !== null)
    .sort((a, b) => (a.amStepOrder ?? 0) - (b.amStepOrder ?? 0))
    .map((e) => e.productId);
  const amOrder = new Map(amIds.map((id, i) => [id, i + 1]));
  return entries.map((e) =>
    e.amStepOrder !== null
      ? { ...e, amStepOrder: amOrder.get(e.productId) ?? e.amStepOrder }
      : e,
  );
}

function reindexPmSteps(entries: BuilderProductNoteEntry[]): BuilderProductNoteEntry[] {
  const pmIds = entries
    .filter((e) => e.pmStepOrder !== null)
    .sort((a, b) => (a.pmStepOrder ?? 0) - (b.pmStepOrder ?? 0))
    .map((e) => e.productId);
  const pmOrder = new Map(pmIds.map((id, i) => [id, i + 1]));
  return entries.map((e) =>
    e.pmStepOrder !== null
      ? { ...e, pmStepOrder: pmOrder.get(e.productId) ?? e.pmStepOrder }
      : e,
  );
}

function reindexAll(entries: BuilderProductNoteEntry[]): BuilderProductNoteEntry[] {
  return reindexPmSteps(reindexAmSteps(entries));
}

function dropEmptyEntries(entries: BuilderProductNoteEntry[]): BuilderProductNoteEntry[] {
  return entries.filter(
    (e) => e.amStepOrder !== null || e.pmStepOrder !== null || e.amNote !== "" || e.pmNote !== "",
  );
}

function toDisplayRow(
  entry: BuilderProductNoteEntry,
  timeOfDay: TimeOfDay,
): BuilderNoteRow {
  const isAm = timeOfDay === "AM";
  return {
    productId: entry.productId,
    timeOfDay,
    stepOrder: isAm ? entry.amStepOrder : entry.pmStepOrder,
    userNote: isAm ? entry.amNote : entry.pmNote,
    productName: entry.productName,
    productBrand: entry.productBrand,
    category: entry.category,
  };
}

function serializeNotes(entries: BuilderProductNoteEntry[]) {
  const active = dropEmptyEntries(entries);
  if (active.length === 0) {
    return null;
  }
  return JSON.stringify(active);
}

function readStoredEntries(): BuilderProductNoteEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((entry): entry is BuilderProductNoteEntry => {
      if (!entry || typeof entry !== "object") return false;
      const validId = typeof entry.productId === "number"
        ? Number.isSafeInteger(entry.productId) && entry.productId > 0
        : typeof entry.productId === "string" && entry.productId.startsWith("custom:");
      const validStep = (step: unknown) => step === null || (typeof step === "number" && Number.isSafeInteger(step) && step > 0);
      return validId && typeof entry.productName === "string" && typeof entry.productBrand === "string" &&
        typeof entry.category === "string" && typeof entry.amNote === "string" && typeof entry.pmNote === "string" &&
        validStep(entry.amStepOrder) && validStep(entry.pmStepOrder);
    }) : [];
  } catch (e) {
    console.error("Failed to parse product notes", e);
    return [];
  }
}

export function useBuilderProductNotes() {
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const [entries, setEntries] = useState<BuilderProductNoteEntry[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  if (isClient && !isLoaded) {
    setEntries(readStoredEntries());
    setIsLoaded(true);
  }

  const persistence = useBuilderDraftPersistence(STORAGE_KEY, entries, isLoaded, serializeNotes);

  const addProductNote = useCallback(
    (
      product: { id: BuilderItemId; name: string; brand: string },
      category: ProductCategory,
      timeOfDay: TimeOfDay,
      userNote: string,
    ) => {
      setEntries((prev) => {
        const idx = prev.findIndex((e) => e.productId === product.id);
        const isAm = timeOfDay === "AM";
        const amCount = prev.filter((e) => e.amStepOrder !== null).length;
        const pmCount = prev.filter((e) => e.pmStepOrder !== null).length;

        if (idx === -1) {
          const next = emptyEntry(product, category);
          if (isAm) {
            next.amNote = userNote;
            next.amStepOrder = amCount + 1;
          } else {
            next.pmNote = userNote;
            next.pmStepOrder = pmCount + 1;
          }
          return reindexAll([...prev, next]);
        }

        const existing = prev[idx];
        if (isAm && existing.amStepOrder !== null) return prev;
        if (!isAm && existing.pmStepOrder !== null) return prev;

        const updated = [...prev];
        updated[idx] = {
          ...existing,
          productName: product.name,
          productBrand: product.brand,
          category,
          ...(isAm
            ? { amNote: userNote, amStepOrder: amCount + 1 }
            : { pmNote: userNote, pmStepOrder: pmCount + 1 }),
        };
        return reindexAll(updated);
      });
    },
    [],
  );

  const updateProductNote = useCallback(
    (productId: BuilderItemId, timeOfDay: TimeOfDay, userNote: string) => {
      setEntries((prev) =>
        prev.map((e) => {
          if (e.productId !== productId) return e;
          return timeOfDay === "AM"
            ? { ...e, amNote: userNote }
            : { ...e, pmNote: userNote };
        }),
      );
    },
    [],
  );

  const removeProductNote = useCallback(
    (productId: BuilderItemId, timeOfDay: TimeOfDay) => {
      setEntries((prev) => {
        const updated = prev.map((e) => {
          if (e.productId !== productId) return e;
          return timeOfDay === "AM"
            ? { ...e, amNote: "", amStepOrder: null }
            : { ...e, pmNote: "", pmStepOrder: null };
        });
        return reindexAll(dropEmptyEntries(updated));
      });
    },
    [],
  );

  const removeNotesForProduct = useCallback((productId: BuilderItemId) => {
    setEntries((prev) => reindexAll(prev.filter((e) => e.productId !== productId)));
  }, []);

  const updateProductDetails = useCallback((
    product: { id: BuilderItemId; name: string; brand: string },
    category: ProductCategory,
  ) => {
    setEntries((prev) => prev.map((entry) => entry.productId === product.id
      ? { ...entry, productName: product.name, productBrand: product.brand, category } : entry));
  }, []);

  const clearProductNotes = useCallback(() => {
    setEntries([]);
  }, []);

  const morningNotes = useMemo(
    () =>
      entries
        .filter((e) => e.amStepOrder !== null || e.amNote !== "")
        .sort((a, b) => (a.amStepOrder ?? Infinity) - (b.amStepOrder ?? Infinity))
        .map((e) => toDisplayRow(e, "AM")),
    [entries],
  );

  const eveningNotes = useMemo(
    () =>
      entries
        .filter((e) => e.pmStepOrder !== null || e.pmNote !== "")
        .sort((a, b) => (a.pmStepOrder ?? Infinity) - (b.pmStepOrder ?? Infinity))
        .map((e) => toDisplayRow(e, "PM")),
    [entries],
  );

  return {
    entries,
    isLoaded,
    persistence,
    morningNotes,
    eveningNotes,
    addProductNote,
    updateProductNote,
    removeProductNote,
    removeNotesForProduct,
    updateProductDetails,
    clearProductNotes,
  };
}
