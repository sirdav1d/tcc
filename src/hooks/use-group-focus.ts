"use client";

import { useEffect, useRef } from "react";

// The control the player was using is gone, and the focus with it. It goes to the group, so a stray Space or Enter sends nothing. A player
// who is typing somewhere else, such as the CRM, keeps the focus there.
export function useGroupFocus<T extends HTMLElement = HTMLDivElement>(active = true) {
  const groupRef = useRef<T>(null);
  useEffect(() => {
    const group = groupRef.current;
    const focused = document.activeElement;
    if (active && group && (!focused || focused === document.body || group.contains(focused))) group.focus({ preventScroll: true });
  }, [active]);
  return groupRef;
}
