"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Currency } from "@/lib/region";
import type { CustomBuilderProduct } from "@/types/builder";
import type { ProductCategory } from "@/types/product";

const emptySubscribe = () => () => {};

const categories: { value: ProductCategory; label: string }[] = [
  { value: "cleanser", label: "Cleanser" },
  { value: "toner", label: "Toner" },
  { value: "essence", label: "Essence" },
  { value: "serum", label: "Serum" },
  { value: "eyecare", label: "Eye care" },
  { value: "moisturizer", label: "Moisturizer" },
  { value: "sunscreen", label: "Sunscreen" },
  { value: "other", label: "Other" },
];

export type CustomProductDetails = {
  brand: string;
  name: string;
  category: ProductCategory;
  price: number | null;
  currency: Currency | null;
};

type CustomProductModalProps = {
  isOpen: boolean;
  onClose: () => void;
  initialProduct?: CustomBuilderProduct;
  defaultCurrency: Currency;
  onSave: (details: CustomProductDetails) => void;
};

function CustomProductModalBody({
  onClose,
  initialProduct,
  defaultCurrency,
  onSave,
}: Omit<CustomProductModalProps, "isOpen">) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [brand, setBrand] = useState(initialProduct?.brand ?? "");
  const [name, setName] = useState(initialProduct?.name ?? "");
  const [category, setCategory] = useState<ProductCategory>(initialProduct?.category ?? "cleanser");
  const [price, setPrice] = useState(initialProduct?.price == null ? "" : String(initialProduct.price));
  const [currency, setCurrency] = useState<Currency>(initialProduct?.currency ?? defaultCurrency);
  const [error, setError] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    dialog?.querySelector<HTMLInputElement>("input")?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        if (!previousFocus.matches(":disabled")) previousFocus.focus();
      }
    };
  }, []);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedBrand = brand.trim();
    const trimmedName = name.trim();
    if (!trimmedBrand || !trimmedName) {
      setError("Enter a brand and product name.");
      return;
    }
    if (trimmedBrand.length > 255 || trimmedName.length > 255) {
      setError("Brand and product name must be 255 characters or fewer.");
      return;
    }
    const trimmedPrice = price.trim();
    if (trimmedPrice && !/^\d+(\.\d{1,2})?$/.test(trimmedPrice)) {
      setError("Enter a price with no more than two decimal places.");
      return;
    }
    const parsedPrice = trimmedPrice ? Number(trimmedPrice) : null;
    if (parsedPrice !== null && (!Number.isFinite(parsedPrice) || parsedPrice > 99999999.99)) {
      setError("Price must be between 0 and 99,999,999.99.");
      return;
    }

    onSave({
      brand: trimmedBrand,
      name: trimmedName,
      category,
      price: parsedPrice,
      currency: parsedPrice === null ? null : currency,
    });
    onClose();
  };

  const isEditing = Boolean(initialProduct);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-description`}
      className="fixed m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-lg overflow-y-auto rounded-lg border-0 bg-white p-0 text-zinc-900 shadow-xl backdrop:bg-black/50"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      onKeyDown={(event) => {
        if (event.key !== "Tab") return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled)',
        )).filter((element) => element.getClientRects().length > 0);
        if (event.shiftKey && document.activeElement === controls[0]) {
          event.preventDefault();
          controls.at(-1)?.focus();
        } else if (!event.shiftKey && document.activeElement === controls.at(-1)) {
          event.preventDefault();
          controls[0]?.focus();
        }
      }}
    >
      <form onSubmit={handleSubmit} className="relative p-5 sm:p-6">
        <button
          type="button"
          aria-label="Close custom product dialog"
          onClick={onClose}
          className="absolute right-2 top-2 flex size-11 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-[#0E4B84]"
        >
          <X size={20} aria-hidden="true" />
        </button>
        <h2 id={`${id}-title`} className="mb-2 pr-8 text-xl font-semibold">
          {isEditing ? "Edit custom product" : "Add custom product"}
        </h2>
        <p id={`${id}-description`} className="mb-5 text-sm text-zinc-600">
          Add a product that is not in the Clearup catalog.
        </p>

        <div className="space-y-4">
          <label className="block text-sm font-medium" htmlFor={`${id}-brand`}>
            Brand <span aria-hidden="true">*</span>
            <input id={`${id}-brand`} required maxLength={255} value={brand} onChange={(event) => setBrand(event.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-zinc-300 bg-white px-3 transition-[border-color,box-shadow] focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none" />
          </label>
          <label className="block text-sm font-medium" htmlFor={`${id}-name`}>
            Product name <span aria-hidden="true">*</span>
            <input id={`${id}-name`} required maxLength={255} value={name} onChange={(event) => setName(event.target.value)} className="mt-1 min-h-11 w-full rounded-md border border-zinc-300 bg-white px-3 transition-[border-color,box-shadow] focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none" />
          </label>
          <label className="block text-sm font-medium" htmlFor={`${id}-category`}>
            Category
            <span className="relative mt-1 block">
              <select id={`${id}-category`} value={category} onChange={(event) => setCategory(event.target.value as ProductCategory)} className="min-h-11 w-full appearance-none rounded-md border border-zinc-300 bg-white py-2 pl-3 pr-10 transition-[border-color,box-shadow] focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none">
                {categories.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
              </select>
              <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
            </span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm font-medium" htmlFor={`${id}-price`}>
              Price <span className="font-normal text-zinc-600">(optional)</span>
              <input id={`${id}-price`} inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} placeholder="Price" className="mt-1 min-h-11 w-full rounded-md border border-zinc-300 bg-white px-3 transition-[border-color,box-shadow] focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none" />
            </label>
            <label className="block text-sm font-medium" htmlFor={`${id}-currency`}>
              Currency
              <span className="relative mt-1 block">
                <select id={`${id}-currency`} value={currency} onChange={(event) => setCurrency(event.target.value as Currency)} className="min-h-11 w-full appearance-none rounded-md border border-zinc-300 bg-white py-2 pl-3 pr-10 transition-[border-color,box-shadow] focus:border-brand focus:ring-2 focus:ring-brand/20 focus:outline-none">
                  <option value="CAD">CAD</option>
                  <option value="USD">USD</option>
                </select>
                <ChevronDown aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-zinc-500" />
              </span>
            </label>
          </div>
        </div>

        {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
        <p className="my-5 text-sm text-zinc-600">
          Saving your routine also submits this product for review for the Clearup catalog.
        </p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" className="min-h-11" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="secondary" className="min-h-11">{isEditing ? "Save changes" : "Add product"}</Button>
        </div>
      </form>
    </dialog>
  );
}

export default function CustomProductModal(props: CustomProductModalProps) {
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  if (!props.isOpen || !mounted) return null;
  return createPortal(
    <CustomProductModalBody
      key={props.initialProduct?.id ?? "new"}
      onClose={props.onClose}
      initialProduct={props.initialProduct}
      defaultCurrency={props.defaultCurrency}
      onSave={props.onSave}
    />,
    document.body,
  );
}
