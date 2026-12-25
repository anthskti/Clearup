"use client";

import { useEffect, useRef, useState } from "react";
import { captureAnalytics } from "@/lib/analytics";
import { useAnalyticsViewer } from "@/components/AnalyticsTracker";
import { useRouter } from "next/navigation";
import DeleteRoutineModal from "@/components/routine/DeleteRoutineModal";
import { Copy, Ellipsis, Trash2 } from "lucide-react";
import { AlertDialog, DropdownMenu } from "radix-ui";
import { Button } from "@/components/ui/button";
import { getPublicFeaturedRoutines } from "@/lib/routines";
import { useRegion } from "@/components/RegionProvider";

import { copyRoutineToBuilder, hasBuilderDraft } from "@/lib/copyRoutineToBuilder";
import type { RoutineWithProducts } from "@/types/routine";

interface Props {
  routine: Pick<RoutineWithProducts, "id" | "userId" | "name" | "description" | "skinTypeTags" | "products">;
  canDelete: boolean;
}

export default function RoutineActions({ routine, canDelete }: Props) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmCopy, setConfirmCopy] = useState(false);
  const [copyError, setCopyError] = useState("");
  const router = useRouter();
  const viewer = useAnalyticsViewer();
  const region = useRegion();
  const lastViewedId = useRef<number | null>(null);
  const productCount = routine.products?.length ?? 0;
  const relationship = viewer?.userId === routine.userId ? "own" : "other";

  useEffect(() => {
    if (!viewer || lastViewedId.current === routine.id) return;
    let active = true;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 4000);
    void getPublicFeaturedRoutines(region, controller.signal).then((featuredRoutines) => {
      if (!active) return;
      lastViewedId.current = routine.id;
      const featuredRoutine = featuredRoutines.find((item) => item.routineId === routine.id);
      captureAnalytics("routine_viewed", {
        surface: "routine", product_count: productCount, routine_relationship: relationship,
        is_featured: featuredRoutine !== undefined,
        featured_routine_id: featuredRoutine?.routineId,
      });
    }).catch(() => {
      if (!active) return;
      lastViewedId.current = routine.id;
      captureAnalytics("routine_viewed", {
        surface: "routine", product_count: productCount, routine_relationship: relationship,
      });
    }).finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [viewer, routine.id, productCount, relationship, region]);

  function copy(replace: boolean) {
    setCopyError("");
    try {
      if (!replace && hasBuilderDraft()) {
        setConfirmCopy(true);
        return;
      }
      copyRoutineToBuilder(routine);
      if (viewer) {
        captureAnalytics("routine_copied_to_builder", {
          surface: "routine", product_count: productCount, routine_relationship: relationship,
        });
      }
      setConfirmCopy(false);
      router.push("/builder");
    } catch (error) {
      setConfirmCopy(false);
      setCopyError(error instanceof DOMException
        ? "Couldn't copy this routine to the builder on this device."
        : error instanceof Error ? error.message : "Couldn't copy this routine.");
    }
  }

  return (
    <div className="shrink-0">
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <Button variant="outline" size="icon" className="size-11 border-zinc-200 bg-white text-zinc-600 shadow-sm hover:bg-zinc-50" aria-label="Routine actions">
            <Ellipsis size={18} aria-hidden="true" />
          </Button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="end" sideOffset={6} className="z-50 min-w-44 rounded-lg border border-zinc-200 bg-white p-1 shadow-lg">
            <DropdownMenu.Item
              onSelect={() => copy(false)}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-medium outline-none data-[highlighted]:bg-zinc-100"
            >
              <Copy size={16} aria-hidden="true" /> Copy to builder
            </DropdownMenu.Item>
            {canDelete && <DropdownMenu.Item
              onSelect={() => setIsModalOpen(true)}
              className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-3 text-sm font-medium text-red-700 outline-none data-[highlighted]:bg-red-50"
            >
              <Trash2 size={16} aria-hidden="true" /> Delete routine
            </DropdownMenu.Item>}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <AlertDialog.Root open={confirmCopy} onOpenChange={setConfirmCopy}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-50 bg-black/50" />
          <AlertDialog.Content className="fixed top-1/2 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-lg bg-white p-6 shadow-xl">
            <AlertDialog.Title className="text-xl font-semibold">Replace builder draft?</AlertDialog.Title>
            <AlertDialog.Description className="mt-2 text-sm text-zinc-600">This will overwrite your current builder.</AlertDialog.Description>
            <div className="mt-5 flex justify-end gap-2">
              <AlertDialog.Cancel asChild><Button variant="outline" className="min-h-11">Cancel</Button></AlertDialog.Cancel>
              <Button variant="destructive" className="min-h-11" onClick={() => copy(true)}>Replace draft</Button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      {copyError && <p role="alert" className="mt-2 text-sm text-red-700">{copyError}</p>}
      {canDelete && <DeleteRoutineModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        routineId={routine.id}
        onSuccess={() => {
          router.refresh();
          router.push("/profile/created-routines");
        }}
      />}
    </div>
  );
}
