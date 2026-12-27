import { useId } from "react";
import { CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { leadRef } from "@/helpers/game/level-three-progress";
import { startsUpper } from "@/helpers/game/level-two-progress";
import { useGroupFocus } from "@/hooks/use-group-focus";
import type { AttemptSale } from "@/types/simulation";

// Level 5: the free times of the closer, in the place of the message field. The lead has just said when it can, and a time that does not fit
// brings the choice back.
export function MeetingPrompt({ leadName, slots, disabled, onChoose }: {
  leadName: string | null | undefined;
  slots: NonNullable<AttemptSale["slots"]>;
  disabled: boolean;
  onChoose: (label: string) => void;
}) {
  const promptId = useId();
  // Waiting for the lead disables the buttons, and the browser drops their focus.
  const groupRef = useGroupFocus(!disabled);
  return (
    <div ref={groupRef} role="group" aria-labelledby={promptId} tabIndex={-1} className="flex w-full flex-col gap-3 outline-none">
      <p id={promptId} className="text-sm leading-6">Em qual destes horários {leadRef(leadName)} pode falar com o closer?</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {slots.map(({ id, label }) => (
          <Button key={id} variant="outline" className="h-auto min-h-11 whitespace-normal" disabled={disabled} onClick={() => onChoose(label)}>
            <CalendarClock aria-hidden="true" data-icon="inline-start" />
            {startsUpper(label)}
          </Button>
        ))}
      </div>
    </div>
  );
}
