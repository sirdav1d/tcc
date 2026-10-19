"use client";

import { useState } from "react";
import { motion } from "motion/react";
import { TypingAnimation } from "@/components/ui/typing-animation";
import { DEMO_TYPING_SPEED_MS } from "@/constants/landing";
import type { DemoMessage as Message } from "@/types/landing";
import { preventOrphan } from "@/helpers/prevent-orphan";

export function DemoMessage({ message, animate = false, paused = false, onTypingComplete }: { message: Message; animate?: boolean; paused?: boolean; onTypingComplete?: () => void }) {
  const [typed, setTyped] = useState(false);
  const [before, after] = message.highlight ? message.text.split(message.highlight) : [];
  const content = message.highlight ? <>{before}<mark>{message.highlight}</mark>{preventOrphan(after)}</> : preventOrphan(message.text);
  return (
    <motion.div className="landing-message-row" data-speaker={message.speaker} initial={animate ? { opacity: 0, transform: "translateY(8px)" } : false} animate={{ opacity: 1, transform: "translateY(0)" }} transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}>
      <div className="landing-bubble">
        <span className="landing-message-speaker">{message.speaker}</span>
        <p>{animate && !typed ? <>
          <span className="landing-message-measure" aria-hidden="true">{content}</span>
          <TypingAnimation className="landing-message-typing" duration={DEMO_TYPING_SPEED_MS} paused={paused} startOnView={false} onTypingComplete={() => { setTyped(true); onTypingComplete?.(); }}>{preventOrphan(message.text)}</TypingAnimation>
        </> : content}</p>
      </div>
    </motion.div>
  );
}
