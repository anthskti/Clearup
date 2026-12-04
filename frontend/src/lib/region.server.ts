import "server-only";
import { cookies } from "next/headers";
import { parseRegion, type Region } from "@/lib/region";

export async function getRequestRegion(): Promise<Region> {
  const cookieStore = await cookies();
  return parseRegion(cookieStore.get("clearup-region")?.value);
}
