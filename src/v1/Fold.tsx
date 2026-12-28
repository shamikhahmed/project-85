import { useState, type ReactNode } from 'react';

/** A closed section that opens on a tap. A link straight to it (#/settings?open=id) opens it. */
export function Fold({ title, id, children }: { title: string; id?: string; children: ReactNode }) {
  const [open, setOpen] = useState(() => !!id && window.location.href.includes(id));
  return (
    <details className="panel v-fold" id={id} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open && <div className="stack" style={{ paddingTop: 8 }}>{children}</div>}
    </details>
  );
}
