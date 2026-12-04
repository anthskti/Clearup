import "server-only";
import { cookies, headers } from "next/headers";
import { parseRegion, type Region } from "@/lib/region";

export async function getRequestRegion(): Promise<Region> {
  const requestHeaders = await headers();
  const forwardedRegion = requestHeaders.get("x-clearup-region");
  if (forwardedRegion === "CA" || forwardedRegion === "US") return forwardedRegion;
  const cookieStore = await cookies();
  return parseRegion(cookieStore.get("clearup-region")?.value);
}
