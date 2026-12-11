"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { Dialog } from "radix-ui";
import { Check, Loader2, X } from "lucide-react";
import { setShoppingRegion } from "@/app/actions/region";
import { useRegion } from "@/components/RegionProvider";
import { REGIONS, type Region } from "@/lib/region";
import { authButtonClass } from "./navConfig";
import { cn } from "@/lib/utils";

export default function RegionSelector() {
  const region = useRegion();
  const current = REGIONS.find((option) => option.region === region)!;
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  function selectRegion(nextRegion: Region) {
    setOpen(false);
    if (nextRegion === region) return;
    const returnPath = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    startTransition(() => setShoppingRegion(nextRegion, returnPath));
  }

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button
          type="button"
          className={cn(authButtonClass, "size-11 shrink-0 justify-center px-0 disabled:pointer-events-none disabled:opacity-50")}
          aria-label={`Shopping region: ${current.name} (${current.currency}). Change region`}
          title={`Shopping region: ${current.name} (${current.currency})`}
          disabled={isPending}
          aria-busy={isPending}
        >
          {isPending ? (
            <Loader2 className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
          ) : (
            <Image src={current.flag} alt="" width={28} height={28} className="size-7 rounded-full object-cover object-center" />
          )}
        </button>
      </Dialog.Trigger>
      <span role="status" className="sr-only">{isPending ? "Updating shopping region…" : ""}</span>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-zinc-950/40" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl outline-none">
          <Dialog.Title className="pr-10 text-lg font-semibold tracking-tight text-zinc-950">
            Shopping region
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm leading-6 text-zinc-500">
            Choose where you shop to see local retailers and prices.
          </Dialog.Description>
          <Dialog.Close asChild>
            <button
              type="button"
              aria-label="Close region selection"
              className="absolute right-3 top-3 flex size-11 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-brand"
            >
              <X className="size-4" aria-hidden />
            </button>
          </Dialog.Close>
          <div className="mt-5 flex flex-col gap-2">
            {REGIONS.map((option) => (
              <button
                key={option.region}
                type="button"
                aria-pressed={option.region === region}
                onClick={() => selectRegion(option.region)}
                className={`flex min-h-16 w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-brand ${
                  option.region === region
                    ? "border-brand/30 bg-brand/5"
                    : "border-zinc-200 hover:border-zinc-300 hover:bg-zinc-50"
                }`}
              >
                <Image src={option.flag} alt="" width={28} height={28} className="size-7 shrink-0 rounded-full object-cover object-center" />
                <span className="flex-1">
                  <span className="block text-sm font-semibold text-zinc-900">{option.name}</span>
                  <span className="block text-xs text-zinc-500">{option.currency}</span>
                </span>
                {option.region === region && <Check className="size-4 text-brand" aria-hidden />}
              </button>
            ))}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
