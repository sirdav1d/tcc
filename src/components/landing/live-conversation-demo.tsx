"use client";

import { Pause, Play, Sparkles } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  CONVERSATION_FEEDBACK,
  CONVERSATION_MESSAGES,
  CONVERSATION_STAGES,
} from "@/constants/landing";
import { PatienceBar } from "@/components/simulation/patience-bar";
import { Button } from "@/components/ui/button";

const FINAL_STAGE = CONVERSATION_STAGES.length - 1;
const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(onStoreChange: () => void) {
  const media = window.matchMedia(REDUCED_MOTION_QUERY);
  media.addEventListener("change", onStoreChange);
  return () => media.removeEventListener("change", onStoreChange);
}

function getReducedMotionSnapshot() {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

function subscribeDocumentVisibility(onStoreChange: () => void) {
  document.addEventListener("visibilitychange", onStoreChange);
  return () => document.removeEventListener("visibilitychange", onStoreChange);
}

function getDocumentVisibilitySnapshot() {
  return document.visibilityState !== "hidden";
}

function getDocumentVisibilityServerSnapshot() {
  return true;
}

export function LiveConversationDemo() {
  const [stage, setStage] = useState(0);
  const [inViewport, setInViewport] = useState(false);
  const [playing, setPlaying] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
  const documentVisible = useSyncExternalStore(
    subscribeDocumentVisibility,
    getDocumentVisibilitySnapshot,
    getDocumentVisibilityServerSnapshot,
  );
  const visibleStage = reducedMotion ? FINAL_STAGE : stage;
  const presentation = CONVERSATION_STAGES[visibleStage];

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    if (typeof window.IntersectionObserver !== "function") {
      const frame = window.requestAnimationFrame(() => setInViewport(true));
      return () => window.cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        setInViewport(entry?.isIntersecting ?? false);
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion) return;
    if (!playing || !inViewport || !documentVisible) return;
    const timeout = window.setTimeout(() => {
      setStage((current) => (current >= FINAL_STAGE ? 0 : current + 1));
    }, CONVERSATION_STAGES[stage]?.delayMs ?? 900);
    return () => window.clearTimeout(timeout);
  }, [documentVisible, inViewport, playing, reducedMotion, stage]);

  return (
    <div
      className="overflow-hidden rounded-xl border bg-card shadow-sm"
      data-playing={playing}
      data-stage={visibleStage}
      data-testid="live-conversation-demo"
      ref={rootRef}
    >
      <ol aria-label="Transcrição da simulação" className="sr-only">
        {CONVERSATION_MESSAGES.map((message) => (
          <li key={`${message.speaker}-${message.text}`}>
            {message.speaker}: {message.text}
          </li>
        ))}
      </ol>

      <div aria-hidden="true">
        <div className="flex items-center justify-between border-b bg-muted/30 px-5 py-4">
          <div className="space-y-1">
            <p className="font-heading text-sm font-semibold">Simulação em andamento</p>
            <p className="font-mono text-xs text-muted-foreground">Cenário · objeção inicial</p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-full border bg-background px-3 py-1 font-mono text-xs text-muted-foreground">
            <span className="size-2 rounded-full bg-success" />
            AO VIVO
          </span>
        </div>

        <div className="grid min-h-[25rem] gap-5 p-5 sm:p-6">
          <div className="space-y-4">
            {CONVERSATION_MESSAGES.slice(0, presentation.visibleMessageCount).map(
              (message) => (
                <div
                  className={`flex ${message.side === "seller" ? "justify-end" : "justify-start"}`}
                  key={`${message.speaker}-${message.text}`}
                >
                  <div
                    className={`max-w-[85%] space-y-1 rounded-lg border px-4 py-3 sm:max-w-[76%] ${
                      message.side === "seller"
                        ? "border-primary/30 bg-primary/10"
                        : "bg-background"
                    }`}
                  >
                    <p className="font-mono text-[0.6875rem] uppercase tracking-wider text-muted-foreground">
                      {message.speaker}
                    </p>
                    <p className="text-sm leading-6">{message.text}</p>
                  </div>
                </div>
              ),
            )}

            {presentation.typing ? (
              <div className="flex justify-start">
                <div className="flex gap-1 rounded-lg border bg-background px-4 py-3">
                  {[0, 1, 2].map((dot) => (
                    <span className="size-1.5 rounded-full bg-muted-foreground" key={dot} />
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          <div className="mt-auto space-y-4">
            {presentation.feedbackVisible ? (
              <div className="flex gap-3 rounded-lg border border-success/30 bg-success/10 p-4">
                <Sparkles className="mt-0.5 size-4 shrink-0 text-success" />
                <div className="space-y-1">
                  <p className="text-sm font-semibold">{CONVERSATION_FEEDBACK.title}</p>
                  <p className="text-sm leading-5 text-muted-foreground">
                    {CONVERSATION_FEEDBACK.detail}
                  </p>
                </div>
              </div>
            ) : null}
            <PatienceBar value={presentation.patience} />
          </div>
        </div>
      </div>

      <div className="flex justify-end border-t bg-muted/20 px-5 py-3">
        <Button
          aria-label={playing ? "Pausar demonstração" : "Reproduzir demonstração"}
          onClick={() => setPlaying((current) => !current)}
          size="icon"
          type="button"
          variant="outline"
        >
          {playing ? <Pause /> : <Play />}
        </Button>
      </div>
    </div>
  );
}
