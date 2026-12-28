import { Button } from './controls';

interface ReplaceCheckProps {
  /** Names the saved plan that would go. */
  name: string;
  note: string;
  onReplace: () => void;
  onKeep: () => void;
}

export function ReplaceCheck({ name, note, onReplace, onKeep }: ReplaceCheckProps) {
  return (
    <div role="alert" className="mt-2 border border-warn bg-warn-wash px-3 py-2">
      <p>
        This replaces the courses and plan you have saved ({name}). {note}
      </p>
      <div className="mt-2 flex gap-2">
        <Button variant="primary" onClick={onReplace}>
          Replace it
        </Button>
        <Button autoFocus onClick={onKeep}>
          Keep it
        </Button>
      </div>
    </div>
  );
}
