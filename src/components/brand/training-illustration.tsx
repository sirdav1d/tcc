import Image from "next/image";
const illustrations = {
  practice: { src: "/illustrations/practice.webp", width: 1448, height: 1086 },
  foundationsSdr: { src: "/illustrations/level-zero-sdr-intro.webp", width: 600, height: 600 },
  foundationsDisc: { src: "/illustrations/level-zero-disc-characters.webp", width: 560, height: 560 },
  foundationsCrm: { src: "/illustrations/level-zero-crm-intro-v2.webp", width: 560, height: 560 },
  foundationsComplete: { src: "/illustrations/level-zero-foundations-complete-medal.webp", width: 640, height: 640 },
  foundationsPractice: { src: "/illustrations/level-zero-practice-quiz.webp", width: 640, height: 640 },
  foundationsCaseError: { src: "/illustrations/level-zero-case-error.webp", width: 440, height: 440 },
  foundationsCompanyContext: { src: "/illustrations/level-zero-company-context.webp", width: 440, height: 440 },
};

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
  return <Image alt="" aria-hidden="true" className={className} preload={preload} sizes={sizes} {...illustrations[kind]} />;
}
