"use client";

import { ArrowUp, CornerDownRight, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { DEMO_MESSAGE_INTERVAL_MS, LANDING_DEMOS } from "@/constants/landing";
import { DemoMessage } from "@/components/landing/demo-message";
import { MockFrame } from "@/components/landing/mock-frame";
import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupInput } from "@/components/ui/input-group";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { preventOrphan } from "@/helpers/prevent-orphan";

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


export function LiveConversationDemo({ variant = "qualification" }: { variant?: keyof typeof LANDING_DEMOS }) {
  const demo = LANDING_DEMOS[variant];
  const finalStage = demo.messages.length - 1;
  const [stage, setStage] = useState(0);
  const [completedStage, setCompletedStage] = useState(-1);
  const [replay, setReplay] = useState(0);
  const [inViewport, setInViewport] = useState(false);
  const [playing, setPlaying] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const reducedMotion = useReducedMotion();
  const documentVisible = useSyncExternalStore(subscribeDocumentVisibility, getDocumentVisibilitySnapshot, getDocumentVisibilityServerSnapshot);
  const visibleStage = reducedMotion ? finalStage : stage;

  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    if (typeof window.IntersectionObserver !== "function") {
      const frame = window.requestAnimationFrame(() => setInViewport(true));
      return () => window.cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(([entry]) => setInViewport(entry?.isIntersecting ?? false), { threshold: 0.35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (reducedMotion || !playing || !inViewport || !documentVisible || completedStage !== stage || stage >= finalStage) return;
    const timeout = window.setTimeout(() => setStage((current) => current + 1), DEMO_MESSAGE_INTERVAL_MS);
    return () => window.clearTimeout(timeout);
  }, [completedStage, documentVisible, finalStage, inViewport, playing, reducedMotion, stage]);

  function togglePlayback() {
    if (completedStage === finalStage) {
      setStage(0);
      setCompletedStage(-1);
      setReplay((value) => value + 1);
      setPlaying(true);
      return;
    }
    setPlaying((value) => !value);
  }

  const finished = completedStage === finalStage;
  return (
    <div ref={rootRef} data-stage={visibleStage} data-testid="live-conversation-demo" data-playing={playing}>
      <ol aria-label="Transcrição da simulação" className="sr-only">
        {demo.messages.map((message) => <li key={message.text}>{message.speaker}: {message.text}</li>)}
      </ol>
      <p className="sr-only">{demo.callout.title} {demo.callout.detail}</p>
      <MockFrame title="Conversa" className="landing-conversation" actions={!reducedMotion && (
        <Button variant="ghost-inverse" size="icon-compact" type="button" onClick={togglePlayback} aria-label={finished ? "Reiniciar demonstração" : playing ? "Pausar demonstração" : "Reproduzir demonstração"}>
          {finished ? <RotateCcw /> : playing ? <Pause /> : <Play />}
        </Button>
      )}>
        <div className="landing-conversation-body" aria-hidden="true">
          <Conversation aria-hidden="true" initial="instant" resize={reducedMotion ? "instant" : "smooth"} key={replay}>
          <ConversationContent className="landing-messages">
            {demo.messages.slice(0, visibleStage + 1).map((message, index) => (
              <div className="landing-message-entry" key={message.text}>
                <DemoMessage message={message} animate={!reducedMotion} paused={!playing || !inViewport || !documentVisible} onTypingComplete={() => setCompletedStage(index)} />
                {index === demo.callout.afterMessage && (reducedMotion || completedStage >= index) && (
                  <div className="landing-discovery"><CornerDownRight /><div><strong>{preventOrphan(demo.callout.title)}</strong><p>{preventOrphan(demo.callout.detail)}</p></div></div>
                )}
              </div>
            ))}
          </ConversationContent>
          <ConversationScrollButton tabIndex={-1} />
          </Conversation>
          <div className="landing-demo-input" inert>
            <InputGroup controlSize="md"><InputGroupInput aria-label="Resposta demonstrativa" placeholder="Escreva sua resposta" disabled tabIndex={-1} /></InputGroup>
            <Button size="icon" aria-label="Enviar resposta demonstrativa" disabled tabIndex={-1}><ArrowUp aria-hidden="true" /></Button>
          </div>
        </div>
      </MockFrame>
    </div>
  );
}
