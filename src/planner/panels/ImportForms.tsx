import { type ChangeEvent, useId, useState } from 'react';
import { parseImport } from '../../core/export';
import { parsePastedCourses } from '../../core/parser';
import { initialState, type PlannerState, stateFromWorkspace } from '../state';
import { Button } from '../ui/controls';

interface ImportFormProps {
  onLoad: (state: PlannerState, warnings: string[]) => void;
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

export function ImportFile({ onLoad }: ImportFormProps) {
  const id = useId();
  const [errors, setErrors] = useState<string[]>([]);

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
    onLoad(
      result.kind === 'workspace'
        ? stateFromWorkspace(result.workspace)
        : initialState(result.audit),
      [],
    );
  }

  return (
    <div>
      <label
        htmlFor={id}
        className="inline-flex h-8 cursor-pointer items-center rounded-md border border-rule-strong bg-sheet px-3 font-medium hover:bg-well has-focus-visible:outline-2 has-focus-visible:outline-ink"
      >
        Import JSON
        <input
          id={id}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          onChange={read}
        />
      </label>
      <ErrorList errors={errors} />
    </div>
  );
}

export function PasteCourses({ onLoad }: ImportFormProps) {
  const id = useId();
  const [text, setText] = useState('');
  const [errors, setErrors] = useState<string[]>([]);

  function submit() {
    const result = parsePastedCourses(text, new Date());
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors([]);
    onLoad(initialState(result.audit), result.warnings);
  }

  return (
    <div>
      <label htmlFor={id}>
        One course per line: code, title, credits, prerequisites, term. Only the code is required.
      </label>
      <textarea
        id={id}
        rows={6}
        spellCheck={false}
        className="figure mt-2 w-full rounded-md border border-rule-strong bg-sheet p-2 text-[12px]"
        placeholder={PASTE_EXAMPLE}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      <Button className="mt-1" disabled={text.trim() === ''} onClick={submit}>
        Plan these courses
      </Button>
      <ErrorList errors={errors} />
    </div>
  );
}
