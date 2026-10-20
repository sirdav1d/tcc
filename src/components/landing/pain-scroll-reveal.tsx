"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { PAIN_REVEAL_COMPLETE_PROGRESS, PAIN_REVEAL_SCROLL_DISTANCE } from "@/constants/landing";
import { useReducedMotion } from "@/hooks/use-reduced-motion";

export function PainScrollReveal({ children }: { children: ReactNode }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<HTMLElement>(null);
  const [sceneHeight, setSceneHeight] = useState(0);
  const reducedMotion = useReducedMotion();
  const pinned = !reducedMotion && sceneHeight > 0;

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const grid = scene.querySelector<HTMLElement>(".landing-pain-grid");
    const measure = () => {
      const bounds = scene.getBoundingClientRect();
      if (grid) {
        const gridBounds = grid.getBoundingClientRect();
        scene.style.setProperty("--pain-grid-center", `${gridBounds.top - bounds.top + gridBounds.height / 2}px`);
      }
      setSceneHeight(bounds.height);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(scene);
    if (grid) observer.observe(grid);
    measure();
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={trackRef} className="landing-pain-scroll" data-pinned={pinned} style={{
      "--pain-scene-height": `${sceneHeight}px`,
      "--pain-scroll-distance": PAIN_REVEAL_SCROLL_DISTANCE,
    } as CSSProperties}>
      <section ref={sceneRef} className="landing-pain" aria-labelledby="pain-title">
        {pinned ? <PainRevealBackground trackRef={trackRef} sceneHeight={sceneHeight} /> : (
          <div className="landing-pain-background" aria-hidden="true" style={{
            transform: reducedMotion ? "translateY(0%)" : "translateY(100%)",
          }} />
        )}
        {children}
      </section>
    </div>
  );
}

function PainRevealBackground({ trackRef, sceneHeight }: { trackRef: RefObject<HTMLDivElement | null>; sceneHeight: number }) {
  const { scrollYProgress } = useScroll({
    target: trackRef,
    offset: [`${sceneHeight}px end`, "end end"],
    trackContentSize: true,
  });
  const transform = useTransform(scrollYProgress, [0, PAIN_REVEAL_COMPLETE_PROGRESS, 1], ["translateY(100%)", "translateY(0%)", "translateY(0%)"]);
  return <motion.div className="landing-pain-background" aria-hidden="true" style={{ transform }} />;
}
