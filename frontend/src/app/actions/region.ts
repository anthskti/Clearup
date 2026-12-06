"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { Region } from "@/lib/region";

export async function setShoppingRegion(region: Region, returnPath: string): Promise<never> {
  if (region !== "CA" && region !== "US") throw new Error("Invalid shopping region");
  // Only allow local navigation, even when the action is called outside the UI.
  const target = new URL(returnPath, "https://clearup.local");
  if (target.origin !== "https://clearup.local" || target.pathname.startsWith("//")) {
    throw new Error("Invalid return path");
  }
  for (const key of ["region", "page", "minPrice", "maxPrice"]) target.searchParams.delete(key);

  const cookieStore = await cookies();
  cookieStore.set("clearup-region", region, {
    path: "/",
    maxAge: 31_536_000,
    sameSite: "lax",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
  });
  // Setting a cookie in a Server Action invalidates the client Router Cache.
  // Redirect after the write so the destination renders entirely in the new market.
  redirect(`${target.pathname}${target.search}${target.hash}`);
}
