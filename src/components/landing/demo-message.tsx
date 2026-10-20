"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { TypingAnimation } from "@/components/ui/typing-animation";
import { DEMO_TYPING_SPEED_MS } from "@/constants/landing";
import { Message } from "@/components/ui/message";
import { Bubble, BubbleContent } from "@/components/ui/bubble";
import type { DemoMessage as MessageData } from "@/types/landing";
import { preventOrphan } from "@/helpers/prevent-orphan";

const AnimatedMessage = motion.create(Message);

export function DemoMessage({ message, animate = false, paused = false, onTypingComplete }: { message: MessageData; animate?: boolean; paused?: boolean; onTypingComplete?: () => void }) {
  const [typed, setTyped] = useState(false);
  const isSeller = message.speaker === "Vendedor";
  const align = isSeller ? "end" : "start";
  const [before, after] = message.highlight ? message.text.split(message.highlight) : [];
  const content = message.highlight ? <>{before}<mark>{message.highlight}</mark>{preventOrphan(after)}</> : preventOrphan(message.text);
  return (
    <AnimatedMessage align={align} initial={animate ? { opacity: 0, transform: "translateY(8px)" } : false} animate={{ opacity: 1, transform: "translateY(0px)" }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
      <Bubble className="landing-bubble" variant={isSeller ? "tinted" : "outline"} align={align}><BubbleContent>
        <span className="landing-message-speaker">{message.speaker}</span>
        <p>{animate && !typed ? <>
          <span className="landing-message-measure" aria-hidden="true">{content}</span>
          <TypingAnimation className="landing-message-typing" duration={DEMO_TYPING_SPEED_MS} paused={paused} startOnView={false} onTypingComplete={() => { setTyped(true); onTypingComplete?.(); }}>{preventOrphan(message.text)}</TypingAnimation>
        </> : content}</p>
      </BubbleContent></Bubble>
    </AnimatedMessage>
  );
}
