/** Tabs and Accordion, with full keyboard support. */
import { ChevronDown } from "lucide-react";
import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

interface TabsProps {
  label: string;
  tabs: { id: string; label: string; content: ReactNode }[];
}

/** WAI-ARIA tabs: arrow keys move between tabs, only the active tab is in the tab order. */
export function Tabs({ label, tabs }: TabsProps) {
  const [active, setActive] = useState(tabs[0]?.id);
  const baseId = useId();
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  function onKeyDown(event: KeyboardEvent, index: number) {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    let next = index;
    if (event.key in moves) next = (index + moves[event.key] + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    setActive(tabs[next].id);
    refs.current[tabs[next].id]?.focus();
  }

  return (
    <div>
      <div
        role="tablist"
        aria-label={label}
        className="mb-5 flex gap-1 overflow-x-auto border-b border-border"
      >
        {tabs.map((tab, index) => {
          const selected = tab.id === active;
          return (
            <button
              key={tab.id}
              ref={(element) => {
                refs.current[tab.id] = element;
              }}
              role="tab"
              type="button"
              id={`${baseId}-tab-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${baseId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(tab.id)}
              onKeyDown={(event) => onKeyDown(event, index)}
              className={`min-h-11 shrink-0 border-b-[3px] px-4 text-[0.9375rem] font-semibold whitespace-nowrap transition-colors ${
                selected
                  ? "border-primary text-primary"
                  : "border-transparent text-text-muted hover:text-text"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${baseId}-panel-${tab.id}`}
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          hidden={tab.id !== active}
          tabIndex={0}
        >
          {tab.id === active && tab.content}
        </div>
      ))}
    </div>
  );
}

export function Accordion({ items }: { items: { id: string; title: string; content: ReactNode }[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const baseId = useId();
  return (
    <div className="divide-y divide-border rounded-control border border-border bg-surface">
      {items.map((item) => {
        const expanded = open === item.id;
        return (
          <div key={item.id}>
            <h3 className="font-sans text-base">
              <button
                type="button"
                aria-expanded={expanded}
                aria-controls={`${baseId}-${item.id}`}
                onClick={() => setOpen(expanded ? null : item.id)}
                className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-3 text-start font-semibold text-text"
              >
                {item.title}
                <ChevronDown
                  size={18}
                  aria-hidden="true"
                  className={`shrink-0 text-primary transition-transform ${expanded ? "rotate-180" : ""}`}
                />
              </button>
            </h3>
            <div id={`${baseId}-${item.id}`} hidden={!expanded} className="px-4 pb-4 text-text-muted">
              {item.content}
            </div>
          </div>
        );
      })}
    </div>
  );
}
