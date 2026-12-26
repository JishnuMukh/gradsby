import { Button } from '../ui/controls';

export const CHANGE_BAR_ID = 'last-change';

interface ChangeBarProps {
  status: string;
  canUndo: boolean;
  canReset: boolean;
  onUndo: () => void;
  onReset: () => void;
}

/** Says what the last change did, next to the button that takes it back. */
export function ChangeBar({ status, canUndo, canReset, onUndo, onReset }: ChangeBarProps) {
  return (
    <section
      id={CHANGE_BAR_ID}
      tabIndex={-1}
      aria-label="Last change"
      className="outline-none flex min-h-10 items-center justify-between gap-4 border-rule border-t px-4 py-1"
    >
      {status ? null : (
        <p className="text-ink-2">Select a course to trace or correct it. Drag it to move it.</p>
      )}
      <p role="status" className="empty:hidden">
        {status}
      </p>
      <span className="flex shrink-0 gap-2">
        {canReset ? (
          <Button variant="quiet" onClick={onReset}>
            Discard custom plan
          </Button>
        ) : null}
        {canUndo ? <Button onClick={onUndo}>Undo</Button> : null}
      </span>
    </section>
  );
}
