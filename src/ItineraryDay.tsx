import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

/** One collapsible day in the trip itinerary. The body animates open/closed via a grid-rows transition. */
export function ItineraryDay({ day, summary, defaultOpen = false, children }: { day: number; summary: string; defaultOpen?: boolean; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  return (
    <div className={`day${open ? ' is-open' : ''}`}>
      <button type="button" className="day-toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen((value) => !value)}>
        <span className="day-label"><b>DAY {day}</b><span>{summary}</span></span>
        <ChevronDown className="day-chevron" size={18} aria-hidden="true" />
      </button>
      <div className="day-collapse" id={bodyId} aria-hidden={!open}>
        <div className="day-collapse-inner">
          <div className="day-content">{children}</div>
        </div>
      </div>
    </div>
  );
}
