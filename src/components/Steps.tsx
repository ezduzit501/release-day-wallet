export type StepItem = { key: string; label: string };

/** A vertical progress list. Steps before `active` are done; `done` marks all complete. */
export function Steps({ items, active, done = false }: { items: StepItem[]; active: string | null; done?: boolean }) {
  const idx = items.findIndex((i) => i.key === active);
  return (
    <ol className="steps" aria-live="polite">
      {items.map((it, i) => {
        const state = done || (idx >= 0 && i < idx) ? "done" : i === idx ? "active" : "";
        return (
          <li key={it.key} className={state}>
            <span className="dot" aria-hidden="true" />
            <span>{it.label}</span>
          </li>
        );
      })}
    </ol>
  );
}
