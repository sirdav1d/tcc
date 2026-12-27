import { BRAND_LOADER_CYCLE_MS } from "@/constants/brand";

// The dot is still fading in, so ending here looks like the end of the trip before.
const GRACE_MS = 100;

// How long until the dot of a loader that has been on the screen for `elapsed` finishes its trip.
export function restOfLoaderCycle(elapsed: number): number {
  const travelled = elapsed % BRAND_LOADER_CYCLE_MS;
  return elapsed >= BRAND_LOADER_CYCLE_MS && travelled <= GRACE_MS ? 0 : BRAND_LOADER_CYCLE_MS - travelled;
}
