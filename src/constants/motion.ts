export const FADE_BLUR_VARIANTS = {
  hidden: { opacity: 0, filter: "blur(2px)" },
  visible: { opacity: 1, filter: "blur(0px)" },
} as const;

export const FADE_BLUR_TRANSITION = { duration: 0.3, ease: "easeInOut" } as const;
