import { type ReactNode, useEffect, useRef } from 'react';
import { Button } from './controls';

interface SheetProps {
  title: string;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}

/** The native dialog element supplies the focus trap, Escape handling and inert background. */
export function Sheet({ title, open, onClose, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      className="m-0 ml-auto h-dvh max-h-none w-[440px] max-w-full border-rule-strong border-l bg-paper p-0 text-ink backdrop:bg-black/35"
    >
      {open ? (
        <div className="flex h-full flex-col">
          <header className="flex items-center justify-between border-rule border-b px-5 py-3">
            <h2 className="font-bold font-display text-[17px]">{title}</h2>
            <Button onClick={onClose}>Close</Button>
          </header>
          <div className="flex-1 overflow-y-auto px-5 pb-8">{children}</div>
        </div>
      ) : null}
    </dialog>
  );
}

export function SheetSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-rule border-b py-4 last:border-b-0">
      <h3 className="mb-1.5 font-bold font-display text-[14px]">{title}</h3>
      {children}
    </section>
  );
}
