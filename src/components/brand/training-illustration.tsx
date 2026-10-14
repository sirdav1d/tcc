import Image from "next/image";
const illustrations = {
  practice: "/illustrations/practice.webp",
  crm: "/illustrations/crm.webp",
  progress: "/illustrations/progress.webp",
};
const illustrationWidth = 1448;
const illustrationHeight = 1086;

export function TrainingIllustration({
  kind,
  className,
  sizes = "(min-width: 1024px) 40vw, 90vw",
  preload = false,
}: {
  kind: keyof typeof illustrations;
  className?: string;
  sizes?: string;
  preload?: boolean;
}) {
  return <Image alt="" aria-hidden="true" className={className} height={illustrationHeight} preload={preload} sizes={sizes} src={illustrations[kind]} width={illustrationWidth} />;
}
