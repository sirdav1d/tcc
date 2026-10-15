"use client";

import { useRef, useState } from "react";

export function useLevelZeroReview() {
  const [isOpen, setIsOpen] = useState(false);
  const triggerRef = useRef<HTMLElement | null>(null);

  function open(origin?: HTMLElement) {
    triggerRef.current = origin ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    setIsOpen(true);
  }

  function close() {
    setIsOpen(false);
    const trigger = triggerRef.current;
    requestAnimationFrame(() => {
      if (trigger?.isConnected) trigger.focus();
    });
  }

  return { isOpen, open, close };
}
