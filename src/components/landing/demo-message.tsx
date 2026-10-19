import type { DemoMessage as Message } from "@/types/landing";
import { preventOrphan } from "@/helpers/prevent-orphan";

export function DemoMessage({ message }: { message: Message }) {
  const [before, after] = message.highlight ? message.text.split(message.highlight) : [];
  return (
    <div className="landing-message-row" data-speaker={message.speaker}>
      <div className="landing-bubble">
        <span className="landing-message-speaker">{message.speaker}</span>
        <p>{message.highlight ? <>{before}<mark>{message.highlight}</mark>{preventOrphan(after)}</> : preventOrphan(message.text)}</p>
      </div>
    </div>
  );
}
