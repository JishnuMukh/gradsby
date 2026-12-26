import { type ChangeEvent, useId, useState } from 'react';
import { parseImport } from '../../core/export';
import { parsePastedCourses } from '../../core/parser';
import type { DegreeAudit } from '../../core/schema';
import { initialState, type PlannerState, stateFromWorkspace } from '../state';
import { Button, NumberField } from '../ui/controls';

interface ImportFormProps<T> {
  /** Names the saved audit this would replace, or null when nothing is saved. */
  replaces: string | null;
  onOpen: (opened: T) => void;
}

interface ReplaceCheckProps {
  name: string;
  note: string;
  onReplace: () => void;
  onKeep: () => void;
}

function ReplaceCheck({ name, note, onReplace, onKeep }: ReplaceCheckProps) {
  return (
    <div role="alert" className="mt-2 border border-warn bg-warn-wash px-3 py-2">
      <p>
        This replaces the courses and plan you have saved ({name}). {note}
      </p>
      <div className="mt-2 flex gap-2">
        <Button variant="primary" onClick={onReplace}>
          Replace it
        </Button>
        <Button onClick={onKeep}>Keep it</Button>
      </div>
    </div>
  );
}

const PASTE_EXAMPLE = `CS 101 | Intro to Programming | 4
CS 201 | Data Structures | 4 | needs CS 101 | Fall
MATH 220 | Linear Algebra | 3`;

function ErrorList({ errors }: { errors: string[] }) {
  if (errors.length === 0) return null;
  return (
    <ul role="alert" className="mt-2 border border-stop bg-stop-wash px-3 py-2">
      {errors.slice(0, 6).map((error) => (
        <li key={error}>{error}</li>
      ))}
    </ul>
  );
}

export function ImportFile({ replaces, onOpen }: ImportFormProps<PlannerState>) {
  const id = useId();
  const [errors, setErrors] = useState<string[]>([]);
  const [waiting, setWaiting] = useState<PlannerState | null>(null);

  async function read(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    const result = parseImport(await file.text());
    // Clearing the input lets the same file be chosen again after it is corrected.
    input.value = '';
    if (result.kind === 'error') {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    const next =
      result.kind === 'workspace'
        ? stateFromWorkspace(result.workspace)
        : initialState(result.audit);
    // The sample is never saved, so opening a copy of it replaces nothing.
    if (replaces && next.audit.source !== 'sample') setWaiting(next);
    else onOpen(next);
  }

  return (
    <div>
      <label
        htmlFor={id}
        className="inline-flex h-8 cursor-pointer items-center rounded-md border border-rule-strong bg-sheet px-3 font-medium hover:bg-well has-focus-visible:outline-2 has-focus-visible:outline-ink"
      >
        Open saved plan
        <input
          id={id}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          onChange={read}
        />
      </label>
      {waiting && replaces ? (
        <ReplaceCheck
          name={replaces}
          note="Prices and aid come from the file."
          onReplace={() => onOpen(waiting)}
          onKeep={() => setWaiting(null)}
        />
      ) : null}
      <ErrorList errors={errors} />
    </div>
  );
}

export function PasteCourses({ replaces, onOpen }: ImportFormProps<DegreeAudit>) {
  const id = useId();
  const [text, setText] = useState('');
  const [earned, setEarned] = useState(0);
  const [errors, setErrors] = useState<string[]>([]);
  const [waiting, setWaiting] = useState<DegreeAudit | null>(null);

  function submit() {
    const result = parsePastedCourses(text, new Date(), earned);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    if (replaces) setWaiting(result.audit);
    else onOpen(result.audit);
  }

  return (
    <div>
      <label htmlFor={id}>
        One course per line. Put <span className="figure">|</span> between code, title, credits,
        prerequisites and terms offered. Only the code is required.
      </label>
      <textarea
        id={id}
        rows={6}
        spellCheck={false}
        className="figure mt-2 w-full rounded-md border border-rule-strong bg-sheet p-2 text-[12px]"
        placeholder={PASTE_EXAMPLE}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setWaiting(null);
        }}
      />
      <NumberField
        label="Credits you already have"
        hint="Used for yearly loan limits"
        max={300}
        value={earned}
        onCommit={(credits) => {
          setEarned(credits);
          setWaiting(null);
        }}
      />
      <Button className="mt-1" disabled={text.trim() === ''} onClick={submit}>
        Plan these courses
      </Button>
      {waiting && replaces ? (
        <ReplaceCheck
          name={replaces}
          note="Your prices and aid settings stay."
          onReplace={() => onOpen(waiting)}
          onKeep={() => setWaiting(null)}
        />
      ) : null}
      <ErrorList errors={errors} />
    </div>
  );
}
