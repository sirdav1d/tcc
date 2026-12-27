import { cache, type ReactNode } from "react";
import { AfterLoader } from "@/components/brand/after-loader";
import { restOfLoaderCycle } from "@/helpers/loader-cycle";

// The private layout calls it when it is ready, which is when the browser receives the loader.
export const loaderSentAt = cache(() => Date.now());

const endOfFirstCycle = (sentAt: number) => new Promise<void>((resolve) => setTimeout(resolve, restOfLoaderCycle(Date.now() - sentAt)));

// What a page with the brand loader returns, so its loading screen never leaves in the middle of the animation.
export function LoadedPage({ children }: { children: ReactNode }) {
  return <AfterLoader documentReady={endOfFirstCycle(loaderSentAt())}>{children}</AfterLoader>;
}
