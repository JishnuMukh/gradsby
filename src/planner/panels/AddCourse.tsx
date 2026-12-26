import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import { typedCode } from '../../core/parser';
import type { Course, DegreeAudit } from '../../core/schema';
import { Button, NumberField } from '../ui/controls';

interface AddCourseProps {
  audit: DegreeAudit;
  onAdd: (course: Pick<Course, 'code' | 'title' | 'credits'>) => void;
  onClose: () => void;
}

const INPUT = 'mt-1 h-8 w-full rounded-md border border-rule-strong bg-sheet px-2';

export function AddCourse({ audit, onAdd, onClose }: AddCourseProps) {
  const id = useId();
  const codeInput = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [credits, setCredits] = useState(3);
  const [problem, setProblem] = useState('');
  useEffect(() => codeInput.current?.focus(), []);

  function submit(event: FormEvent) {
    event.preventDefault();
    const normalized = typedCode(code);
    if (!normalized) setProblem('Enter a course code such as CS 201.');
    else if (audit.courses.some((course) => course.id === normalized)) {
      setProblem(`${normalized} is already listed.`);
    } else onAdd({ code: normalized, title: title.trim(), credits });
  }

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="border-rule-strong border-b pb-4"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <h2 id={`${id}-title`} className="font-bold font-display text-[15px]">
        Add a course
      </h2>
      <form onSubmit={submit} className="mt-2">
        <div className="grid grid-cols-[8rem_1fr] gap-3">
          <label>
            Code
            <input
              ref={codeInput}
              className={`figure ${INPUT}`}
              maxLength={20}
              value={code}
              aria-invalid={problem !== ''}
              aria-describedby={problem ? `${id}-problem` : undefined}
              onChange={(event) => {
                setCode(event.target.value);
                setProblem('');
              }}
            />
          </label>
          <label>
            Title, optional
            <input
              className={INPUT}
              maxLength={200}
              value={title}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
        </div>
        <NumberField label="Credits" max={30} step={0.5} value={credits} onCommit={setCredits} />
        {problem ? (
          <p id={`${id}-problem`} role="alert" className="mb-2 text-stop">
            {problem}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" variant="primary">
            Add course
          </Button>
          <Button onClick={onClose}>Cancel</Button>
        </div>
      </form>
    </section>
  );
}
