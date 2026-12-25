"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { captureAnalytics } from "@/lib/analytics";
import RoutineShareLink from "./RoutineShareLink";
import {
  routineCardLayouts,
  routineCardPalettes,
  usesRoutineCardPeriods,
  type RoutineCardData,
  type RoutineCardLayout,
  type RoutineCardPalette,
} from "@/lib/routineCardData";
import type { prepareRoutineCardImages } from "@/lib/routineCardExport";

const shareButtonStyle = "min-h-11 border-zinc-200 bg-white text-zinc-600 shadow-sm hover:bg-zinc-50";
const downloadButtonStyle = "min-h-11 shadow-sm!";

function Selector<T extends string>({ title, labels, value, onChange, columns }: {
  title: string;
  labels: Record<T, string>;
  value: T;
  onChange: (value: T) => void;
  columns: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1 text-xs font-semibold text-zinc-600">{title}</legend>
      <div className={`grid gap-1 rounded-xl bg-zinc-100 p-1 ${columns}`}>
        {(Object.keys(labels) as T[]).map((option) => (
          <label key={option} className="relative min-w-0 cursor-pointer">
            <input
              type="radio"
              name={title.toLowerCase()}
              checked={value === option}
              onChange={() => onChange(option)}
              className="peer sr-only"
            />
            <span className="flex min-h-11 select-none touch-manipulation items-center justify-center rounded-lg px-1 text-center text-sm font-medium tracking-[-0.01em] text-zinc-600 transition-[background-color,color,box-shadow] duration-150 hover:bg-white/60 peer-checked:bg-white peer-checked:text-zinc-950 peer-checked:shadow-sm peer-checked:ring-1 peer-checked:ring-zinc-950/5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#0e4b84] motion-reduce:transition-none">
              {labels[option]}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type PreparedCard = { source: RoutineCardData; key: string; url: string; file: File; canShare: boolean };

function ShareDialog({ routineId, data, isOwnRoutine, onClose }: { routineId: string; data: RoutineCardData; isOwnRoutine: boolean; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const preview = useRef<HTMLDivElement>(null);
  const imageCache = useRef<Promise<Awaited<ReturnType<typeof prepareRoutineCardImages>>> | null>(null);
  const pngCache = useRef(new Map<string, Blob>());
  const [palette, setPalette] = useState<RoutineCardPalette>("normal");
  const [layout, setLayout] = useState<RoutineCardLayout>("compact");
  const [requestVersion, setRequestVersion] = useState(0);
  const [prepared, setPrepared] = useState<PreparedCard | null>(null);
  const [errorKey, setErrorKey] = useState("");
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState("");
  const selection = `${palette}-${layout}`;
  const request = `${selection}-${requestVersion}`;
  const card = prepared?.key === request && prepared.source === data ? prepared : null;
  const hasError = errorKey === request;
  const hasProducts = data.products.length > 0;
  const productCount = usesRoutineCardPeriods(data, layout) ? data.assignedCount : data.products.length;

  useEffect(() => {
    const panel = dialog.current;
    const opener = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    panel?.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      panel?.close();
      document.body.style.overflow = previousOverflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  useEffect(() => {
    imageCache.current = null;
    const cache = pngCache.current;
    cache.clear();
    return () => cache.clear();
  }, [data]);

  useEffect(() => {
    if (!hasProducts) return;
    let active = true;
    let url: string | undefined;
    async function prepare() {
      try {
        let blob = pngCache.current.get(selection);
        if (!blob) {
          const { prepareRoutineCardImages, renderRoutineCard } = await import("@/lib/routineCardExport");
          if (!active) return;
          imageCache.current ??= prepareRoutineCardImages(data.products);
          const images = await imageCache.current;
          if (!active) return;
          blob = await renderRoutineCard(data, palette, layout, images);
          if (!active) return;
          pngCache.current.set(selection, blob);
        }
        if (!active) return;
        const slug = data.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
        const file = new File([blob], `${slug || "clearup-routine"}-${selection}.png`, { type: "image/png" });
        url = URL.createObjectURL(file);
        const canShare = typeof navigator.share === "function" && navigator.canShare?.({ files: [file] }) === true;
        setPrepared({ source: data, key: request, url, file, canShare });
        if (preview.current) preview.current.scrollTop = 0;
      } catch {
        if (active) setErrorKey(request);
      }
    }
    void prepare();
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [data, hasProducts, layout, palette, request, selection]);

  async function shareImage() {
    if (!card?.canShare || sharing) return;
    setShareError("");
    setSharing(true);
    try {
      await navigator.share({ files: [card.file] });
      captureAnalytics("routine_exported_png", {
        surface: "routine", format: "png", export_method: "share", product_count: productCount,
        layout_mode: layout === "compact" && data.am.length > 0 && data.pm.length > 0 ? "2-col" : "1-col",
      });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setShareError("Couldn't share the image. You can still download it.");
      }
    } finally {
      setSharing(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="routine-share-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl rounded-2xl border border-zinc-200 bg-white p-0 text-zinc-950 shadow-xl backdrop:bg-black/40"
    >
      <div className="flex flex-col gap-4 p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 id="routine-share-title" className="text-xl font-bold tracking-tight">Share routine</h2>
          <Button type="button" variant="outline" size="icon" aria-label="Close share panel" onClick={onClose} className={`${shareButtonStyle} size-11`}>
            <X aria-hidden="true" />
          </Button>
        </div>

        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,2.5fr)]">
          <Selector title="Palette" labels={routineCardPalettes} value={palette} onChange={(value) => {
            setPalette(value);
            setRequestVersion((version) => version + 1);
          }} columns="grid-cols-2" />
          <Selector title="Layout" labels={routineCardLayouts} value={layout} onChange={(value) => {
            setLayout(value);
            setRequestVersion((version) => version + 1);
          }} columns="grid-cols-2 sm:grid-cols-4" />
        </div>

        <div
          ref={preview}
          role="region"
          aria-label="Routine card preview"
          aria-busy={hasProducts && !card && !hasError}
          tabIndex={0}
          className={`max-h-[44dvh] overflow-auto rounded-lg border border-zinc-200 bg-zinc-100 focus-visible:outline-2 focus-visible:outline-[#0e4b84] ${hasProducts && !hasError ? "h-[44dvh]" : ""}`}
        >
          {card ? (
            // The preview displays the actual exported PNG at the available panel width.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={card.url} alt={`${data.title}, ${routineCardLayouts[layout]}, ${productCount} products`} className="mx-auto block h-auto w-full max-w-[640px]" />
          ) : hasProducts && !hasError ? (
            <div aria-hidden="true" className="h-full space-y-3 overflow-hidden p-4">
              <Skeleton className="h-6 w-2/3" />
              {[0, 1, 2, 3].map((row) => (
                <div key={row} className="flex items-center gap-3 border-t border-zinc-200 pt-3">
                  <Skeleton className="size-10 shrink-0" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-2.5 w-1/3" />
                    <Skeleton className="h-3 w-3/4" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid min-h-28 place-content-center gap-2 p-4 text-center text-sm text-zinc-600">
              <p role="status">{hasError ? "Couldn't prepare the image." : "This routine has no products to share."}</p>
              {hasError && <Button variant="outline" className={shareButtonStyle} onClick={() => { imageCache.current = null; setRequestVersion((version) => version + 1); }}>Try again</Button>}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-start gap-2">
          {card ? (
            <Button asChild variant="secondary" className={downloadButtonStyle}>
              <a href={card.url} download={card.file.name} onClick={() => captureAnalytics("routine_exported_png", {
                surface: "routine", format: "png", export_method: "download", product_count: productCount,
                layout_mode: layout === "compact" && data.am.length > 0 && data.pm.length > 0 ? "2-col" : "1-col",
              })}><Download aria-hidden="true" /> Download image</a>
            </Button>
          ) : (
            <Button disabled variant="secondary" className={downloadButtonStyle}><Download aria-hidden="true" /> Download image</Button>
          )}
          {card?.canShare && (
            <Button variant="outline" onClick={shareImage} disabled={sharing} className={shareButtonStyle}>
              <Share2 aria-hidden="true" /> Share image
            </Button>
          )}
          <RoutineShareLink routineId={routineId} compact isOwnRoutine={isOwnRoutine} buttonClassName={shareButtonStyle} />
        </div>
        {shareError && <p role="status" className="text-sm text-zinc-600">{shareError}</p>}
      </div>
    </dialog>
  );
}

export default function RoutineSharePanel({ routineId, data, isOwnRoutine }: { routineId: string; data: RoutineCardData; isOwnRoutine: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} aria-haspopup="dialog" className={shareButtonStyle}>
        <Share2 aria-hidden="true" /> Share routine
      </Button>
      {open && <ShareDialog routineId={routineId} data={data} isOwnRoutine={isOwnRoutine} onClose={() => setOpen(false)} />}
    </>
  );
}
