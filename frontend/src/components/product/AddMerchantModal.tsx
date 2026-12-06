"use client";

import { REGIONS, currencyForRegion, type Region } from "@/lib/region";
import { useRegion } from "@/components/RegionProvider";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { X, Check, Loader2 } from "lucide-react";
import { getAllMerchants } from "@/lib/merchants";
import { addMerchantByProductId } from "@/lib/products";
import { Merchant } from "@/types/merchant";
import ProductImage from "@/components/ui/ProductImage";
import { useRouter } from "next/navigation";

interface AddMerchantModalProps {
  isOpen: boolean;
  onClose: () => void;
  productId: number;
}

export default function AddMerchantModal({
  isOpen,
  onClose,
  productId,
}: AddMerchantModalProps) {
  const router = useRouter();
  const selectedRegion = useRegion();

  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [selectedMerchantId, setSelectedMerchantId] = useState<number | null>(
    null,
  );
  const [website, setWebsite] = useState("");
  const [price, setPrice] = useState("");
  const [inStock, setInStock] = useState(true);
  const [shippingInfo, setShippingInfo] = useState("Free Shipping");
  const [region, setRegion] = useState<Region>(selectedRegion);
  const [wasOpen, setWasOpen] = useState(isOpen);

  // Reset only when opening, so a manual offer-region choice survives re-renders.
  if (wasOpen !== isOpen) {
    setWasOpen(isOpen);
    if (isOpen) setRegion(selectedRegion);
  }

  // Merchant modal opens and closes
  useEffect(() => {
    if (isOpen && merchants.length === 0) {
      const fetchMerchants = async () => {
        try {
          const data = await getAllMerchants();
          setMerchants(data);
        } catch (error) {
          console.error(error);
        } finally {
          setIsLoading(false);
        }
      };
      fetchMerchants();
    }
  }, [isOpen, merchants.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMerchantId || !price || !website) return;

    setIsSubmitting(true);
    try {
      await addMerchantByProductId(productId, {
        merchantId: selectedMerchantId,
        website,
        price: parseFloat(price),
        stock: inStock,
        shipping: shippingInfo,
        region,
        currency: currencyForRegion(region),
      });

      // Refresh page data and close
      router.refresh();
      onClose();
      setSelectedMerchantId(null);
      setPrice("");
      setWebsite("");
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Failed to add merchant link";
      console.error("[AddMerchantModal]", error);
      alert(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-zinc-100">
          <h2 className="text-lg font-bold text-zinc-900">Add merchant offer</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close merchant form"
            className="flex size-11 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-100 active:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">
          {isLoading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="animate-spin text-blue-600" />
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-6">
              <fieldset aria-describedby="offer-region-description">
                <legend className="text-sm font-semibold tracking-tight text-zinc-900">Offer region</legend>
                <p id="offer-region-description" className="mt-1 text-sm leading-5 text-zinc-500">
                  Choose where this price is available.
                </p>
                <div className="mt-3 grid grid-cols-1 gap-2 min-[360px]:grid-cols-2">
                  {REGIONS.map((option) => (
                    <label key={option.region} className="relative cursor-pointer">
                      <input
                        type="radio"
                        name="offer-region"
                        value={option.region}
                        checked={region === option.region}
                        onChange={() => setRegion(option.region)}
                        className="peer sr-only"
                      />
                      <span className="flex min-h-16 items-center gap-2.5 rounded-xl border border-zinc-200 bg-white px-3 py-3 text-zinc-700 transition-colors duration-150 hover:bg-zinc-50 active:bg-zinc-100 peer-checked:border-brand/40 peer-checked:bg-brand/5 peer-checked:text-brand peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand motion-reduce:transition-none">
                        <Image src={option.flag} alt="" width={28} height={16} className="h-4 w-7 shrink-0 rounded-xs object-cover" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-semibold leading-5">{option.name}</span>
                          <span className="block text-xs leading-4 text-zinc-500">{option.currency}</span>
                        </span>
                        <Check size={16} aria-hidden className={`shrink-0 ${region === option.region ? "opacity-100" : "opacity-0"}`} />
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {/* Merchant Selection */}
              <div>
                <label className="block text-xs font-bold uppercase text-zinc-500 mb-2">
                  Select Merchant
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {merchants.map((merchant) => (
                    <div
                      key={merchant.id}
                      onClick={() => setSelectedMerchantId(merchant.id)}
                      className={`
                        cursor-pointer flex items-center gap-3 p-2 rounded-lg border transition-all
                        ${
                          selectedMerchantId === merchant.id
                            ? "border-blue-500 bg-blue-50 ring-1 ring-blue-500"
                            : "border-zinc-200 hover:border-zinc-300"
                        }
                      `}
                    >
                      <div className="w-8 h-8 rounded-full bg-white border border-zinc-100 flex items-center justify-center overflow-hidden shrink-0">
                        {/* No logo */}
                        {merchant.logo ? (
                          <ProductImage
                            src={merchant.logo}
                            alt={merchant.name}
                            width={32}
                            height={32}
                            sizes="32px"
                          />
                        ) : (
                          <span className="text-xs font-bold text-zinc-400">
                            {merchant.name[0]}
                          </span>
                        )}
                      </div>
                      <span className="text-sm font-medium text-zinc-700 truncate">
                        {merchant.name}
                      </span>
                      {selectedMerchantId === merchant.id && (
                        <Check size={16} className="ml-auto text-blue-600" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Link */}
              <div className="grid grid-cols-2 gap-4">
                <div className="col-span-2">
                  <label className="block text-xs font-bold uppercase text-zinc-500 mb-1">
                    Product Link
                  </label>
                  <input
                    type="url"
                    required
                    placeholder="https://..."
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
                {/* Price */}
                <div>
                  <label className="block text-xs font-bold uppercase text-zinc-500 mb-1">
                    Price ({currencyForRegion(region)})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    placeholder="0.00"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              {/* In-Stock? */}
              <div className="bg-zinc-50 p-3 rounded-lg border border-zinc-100 space-y-3">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="stock"
                    checked={inStock}
                    onChange={(e) => setInStock(e.target.checked)}
                    className="rounded border-zinc-300 text-blue-600 focus:ring-blue-500"
                  />
                  <label
                    htmlFor="stock"
                    className="text-sm font-medium text-zinc-700 select-none"
                  >
                    Product is In Stock
                  </label>
                </div>
                {/* Shipping Details */}
                <div>
                  <label className="block text-xs font-bold uppercase text-zinc-400 mb-1">
                    Shipping Details
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Free with Prime / Free over $50"
                    value={shippingInfo}
                    onChange={(e) => setShippingInfo(e.target.value)}
                    className="w-full px-3 py-2 bg-white border border-zinc-200 rounded-md text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                  />
                </div>
              </div>

              {/* Adding */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedMerchantId}
                  className="w-full bg-zinc-900 text-white font-bold py-3 rounded-lg hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Add Link
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
