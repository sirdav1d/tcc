"use client";

import { Children, createContext, useContext, useEffect, useRef, type ComponentProps } from "react";
import { MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem, MessageScrollerProvider, MessageScrollerViewport } from "@/components/ui/message-scroller";
import { cn } from "@/lib/utils";

type ConversationBehavior = "smooth" | "instant";
type ConversationProps = ComponentProps<typeof MessageScroller> & {
  initial?: ConversationBehavior;
  resize?: ConversationBehavior;
};
const ConversationBehaviorContext = createContext({ initial: "smooth", resize: "smooth", decorative: false } as { initial: ConversationBehavior; resize: ConversationBehavior; decorative: boolean });

export function Conversation({ className, initial = "smooth", resize = "smooth", ...props }: ConversationProps) {
  return (
    <ConversationBehaviorContext value={{ initial, resize, decorative: props["aria-hidden"] === true || props["aria-hidden"] === "true" }}>
      <MessageScrollerProvider autoScroll defaultScrollPosition="end">
        <MessageScroller className={cn("flex-1", className)} role="log" {...props} />
      </MessageScrollerProvider>
    </ConversationBehaviorContext>
  );
}

type ConversationContentProps = ComponentProps<typeof MessageScrollerContent>;

export function ConversationContent({ className, children, ...props }: ConversationContentProps) {
  const { initial, resize, decorative } = useContext(ConversationBehaviorContext);
  const viewportRef = useRef<HTMLDivElement>(null);
  // The primitive uses behavior:auto for initial positioning and following.
  // CSS scroll-behavior supplies smooth motion; instant explicitly overrides it.
  useEffect(() => {
    if (viewportRef.current) viewportRef.current.style.scrollBehavior = resize === "instant" ? "auto" : "smooth";
  }, [resize]);

  return (
    <MessageScrollerViewport ref={viewportRef} aria-label="Mensagens" tabIndex={decorative ? -1 : 0} style={{ scrollBehavior: initial === "instant" ? "auto" : "smooth" }}>
      <MessageScrollerContent className={cn("gap-8 p-4", className)} role="presentation" {...props}>
        {Children.map(children, (child, index) => child && <MessageScrollerItem key={index}>{child}</MessageScrollerItem>)}
      </MessageScrollerContent>
    </MessageScrollerViewport>
  );
}

type ConversationScrollButtonProps = ComponentProps<typeof MessageScrollerButton>;

export function ConversationScrollButton({ ...props }: ConversationScrollButtonProps) {
  const { resize } = useContext(ConversationBehaviorContext);
  return <MessageScrollerButton aria-label="Ver mensagens mais recentes" behavior={resize === "instant" ? "instant" : "smooth"} size="icon" variant="outline" {...props} />;
}
