import { FIXED_HOLIDAYS, MEETING_AVAILABILITY, MEETING_HOURS } from "@/constants/handoff";
import { addCalendarDays, calendarDate } from "@/helpers/analytics/calendar";
import { submissionLimit } from "./diagnosis-turn";
import { pick, stableHash } from "./personas";
import type { DiSCProfile } from "@/types/domain";
import type { CrmFieldId, CrmFieldReview, HandoffProgress, HandoffReport, MeetingSlot, SaleMeeting } from "@/types/pedagogy";
import type { ArenaPhase, TurnKind } from "@/types/simulation";

// The six fields of the level, in the order of the screen.
export const HANDOFF_FIELDS: readonly CrmFieldId[] = ["contactName", "budget", "authority", "timing", "pain", "notes"];

const EMPTY_HANDOFF: HandoffProgress = { reports: [], crm: [], triedSlotIds: [], slotId: null };

export function reportsLeft(phase: ArenaPhase, handoff: HandoffProgress | undefined): number {
  return Math.max(0, submissionLimit(phase) - (handoff?.reports.length ?? 0));
}

type SentReport = { text: string; crm: CrmFieldReview[]; review: Omit<HandoffReport, "text">; phase: ArenaPhase };

// The report is spent whatever the verdict, and the last one refused ends the attempt.
export function recordReport(handoff: HandoffProgress | undefined, { text, crm, review, phase }: SentReport): { handoff: HandoffProgress; lost: boolean } {
  const current = handoff ?? EMPTY_HANDOFF;
  const recorded = { ...current, reports: [...current.reports, { text, approved: review.approved, notice: review.notice }], crm };
  return { handoff: recorded, lost: !review.approved && reportsLeft(phase, recorded) === 0 };
}

const WEEKDAYS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();
const isWorkday = (day: string) => weekdayOf(day) % 6 !== 0 && !FIXED_HOLIDAYS.has(day.slice(5));

function nextWorkday(day: string): string {
  const next = addCalendarDays(day, 1);
  return isWorkday(next) ? next : nextWorkday(next);
}

// Two days within the next four workdays, so no weekday is named twice.
function meetingDays(today: string, seed: string): [string, string] {
  const [skipped, apart] = [stableHash(`${seed}:meeting-day`) % 2, 1 + (stableHash(`${seed}:meeting-gap`) % 2)];
  const after = (day: string, workdays: number) => Array.from({ length: workdays }).reduce<string>(nextWorkday, day);
  const first = after(today, 1 + skipped);
  return [first, after(first, apart)];
}

// `from` is when the attempt started. Each day has one time in the morning and one in the afternoon, and the lead can make one of each day:
// the two that do not fit share the day or the period with the ones that do, so the seller has to read the whole sentence.
export function meetingSlots(seed: string, from: string, disc: DiSCProfile = "S"): SaleMeeting {
  const today = /^\d{4}-\d{2}-\d{2}$/.test(from) ? from : calendarDate(from);
  const periods = Object.keys(MEETING_HOURS) as Array<keyof typeof MEETING_HOURS>;
  const drawn = meetingDays(today, seed).flatMap((day) => {
    const fitting = pick(periods, stableHash(`${seed}:${day}:fits`));
    const weekday = WEEKDAYS[weekdayOf(day)];
    return periods.map((period) => {
      const hour = pick(MEETING_HOURS[period], stableHash(`${seed}:${day}:${period}`));
      return { label: `${weekday}-feira, ${day.slice(8)}/${day.slice(5, 7)}, às ${hour}h`, fits: period === fitting, said: `na ${weekday} ${period}` };
    });
  });
  return {
    slots: drawn.map(({ label, fits }, index) => ({ id: `h${index + 1}`, label, fits })),
    availability: MEETING_AVAILABILITY[disc].replace("{horarios}", drawn.filter(({ fits }) => fits).map(({ said }) => said).join(" ou ")),
  };
}

// The button writes the label of the time in the message: none, or more than one, chooses nothing.
export function findSlot(message: string, slots: MeetingSlot[]): MeetingSlot | null {
  const named = slots.filter(({ label }) => message.includes(label));
  return named.length === 1 ? named[0] : null;
}

export function bookSlot(handoff: HandoffProgress | undefined, { id, fits }: MeetingSlot): HandoffProgress {
  const current = handoff ?? EMPTY_HANDOFF;
  return fits ? { ...current, slotId: id } : { ...current, triedSlotIds: [...current.triedSlotIds, id] };
}

type HandoffTurn = { kind: TurnKind; message: string; phase: ArenaPhase; meeting: SaleMeeting | undefined; handoff: HandoffProgress | undefined };

// What the gate cannot tell: whether a report is left, and whether the message names one time of the list.
export function handoffAccepts({ kind, message, phase, meeting, handoff }: HandoffTurn): boolean {
  if (kind === "schedule") return findSlot(message, meeting?.slots ?? []) !== null;
  return kind !== "diagnosis" || reportsLeft(phase, handoff) > 0;
}
