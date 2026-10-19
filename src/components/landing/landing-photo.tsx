import Image from "next/image";
import { LANDING_PHOTOS } from "@/constants/landing";
import { cn } from "@/lib/utils";

export function LandingPhoto({ scene, preload = false, className }: {
  scene: keyof typeof LANDING_PHOTOS;
  preload?: boolean;
  className?: string;
}) {
  return <Image {...LANDING_PHOTOS[scene]} alt={LANDING_PHOTOS[scene].alt} className={cn("landing-photo", className)} preload={preload} />;
}
