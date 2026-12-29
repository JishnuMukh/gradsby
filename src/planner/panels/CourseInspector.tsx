import { type FormEvent, useEffect, useId, useRef, useState } from 'react';
import type { CourseGraphInfo } from '../../core/dag';
import {
  type Course,
  type CourseCorrection,
  type CourseStatus,
  type DegreeAudit,
  type PlanScenario,
  type PrereqEdge,
  type Season,
  type Term,
  termFromKey,
  termKey,
  termLabel,
} from '../../core/schema';
import { plural } from '../format';
import { termOfCourse } from '../state';
import { Button, CheckField, NumberField, Segmented } from '../ui/controls';

interface CourseInspectorProps {
  audit: DegreeAudit;
  course: Course;
  info: CourseGraphInfo | null;
  scenario: PlanScenario;
  termChoices: Term[];
  /** Moves focus here, for a keyboard user or when the details open below the map. */
  takeFocus: boolean;
  onClose: () => void;
  onMove: (term: Term | null) => void;
  onCorrect: (patch: CourseCorrection) => void;
  onRemove: () => void;
  onToggleCommunityCollege: () => void;
  onAddPrerequisite: (from: string) => void;
  onRemovePrerequisite: (edge: PrereqEdge) => void;
}

const STATUSES = [
  { value: 'remaining', label: 'Still needed' },
  { value: 'in-progress', label: 'In progress' },
  { value: 'completed', label: 'Already done' },
] as const satisfies readonly { value: CourseStatus; label: string }[];
const SEASONS: Season[] = ['Fall', 'Spring', 'Summer'];
const SOURCE_NOTE: Record<PrereqEdge['source'], string> = {
  audit: 'from Degree Works',
  user: 'added by you',
  sample: 'sample data',
};

function scheduleSummary(info: CourseGraphInfo): string {
  if (info.unlocksCount === 0) return 'No remaining course depends on this one.';
  const unlocks = `${plural(info.unlocksCount, 'remaining course')} ${info.unlocksCount === 1 ? 'depends' : 'depend'} on this one.`;
  return info.slackTerms === 0
    ? `${unlocks} Delaying it delays graduation.`
    : `${unlocks} It can slip ${plural(info.slackTerms, 'term')}.`;
}

function PrerequisiteEditor(
  props: Pick<
    CourseInspectorProps,
    'audit' | 'course' | 'onAddPrerequisite' | 'onRemovePrerequisite'
  >,
) {
  const { audit, course, onAddPrerequisite, onRemovePrerequisite } = props;
  const id = useId();
  const [choice, setChoice] = useState('');
  const edges = audit.edges.filter((edge) => edge.to === course.id);
  const taken = new Set([course.id, ...edges.map((edge) => edge.from)]);
  const candidates = audit.courses.filter((other) => !taken.has(other.id) && !other.placeholder);
  const code = new Map(audit.courses.map((other) => [other.id, other.code]));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (choice) onAddPrerequisite(choice);
    setChoice('');
  }

  return (
    <div>
      <h3 className="mt-3 font-semibold">Prerequisites</h3>
      {edges.length === 0 ? <p className="text-ink-2">None recorded.</p> : null}
      <ul>
        {edges.map((edge) => (
          <li key={`${edge.from}:${edge.kind}`} className="flex items-center justify-between">
            <span>
              <span className="figure">{code.get(edge.from) ?? edge.from}</span>
              <span className="text-ink-2">
                {edge.kind === 'coreq' ? ', same term allowed' : ''} ({SOURCE_NOTE[edge.source]})
              </span>
            </span>
            <Button
              variant="quiet"
              aria-label={`Remove prerequisite ${code.get(edge.from) ?? edge.from}`}
              onClick={() => onRemovePrerequisite(edge)}
            >
              Remove
            </Button>
          </li>
        ))}
      </ul>
      <form className="mt-1 flex gap-2" onSubmit={submit}>
        <label htmlFor={id} className="sr-only">
          Course that must come first
        </label>
        <select
          id={id}
          className="figure h-9 min-w-0 flex-1 rounded-md border border-rule-strong bg-sheet px-2"
          value={choice}
          onChange={(event) => setChoice(event.target.value)}
        >
          <option value="">Choose a course</option>
          {candidates.map((other) => (
            <option key={other.id} value={other.id}>
              {other.code} {other.title}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={!choice}>
          Add prerequisite
        </Button>
      </form>
    </div>
  );
}

export function CourseInspector(props: CourseInspectorProps) {
  const { audit, course, info, scenario, termChoices } = props;
  const { takeFocus, onClose, onMove, onCorrect, onRemove, onToggleCommunityCollege } = props;
  const termId = useId();
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    if (takeFocus) section.current?.focus();
  }, [takeFocus]);
  const term = termOfCourse(scenario, course.id);
  const remaining = course.status === 'remaining';
  const block = audit.blocks.find((entry) => entry.id === course.blockId);

  function toggleSeason(season: Season, on: boolean) {
    const next = SEASONS.filter((entry) =>
      entry === season ? on : course.offered.includes(entry),
    );
    if (next.length > 0) onCorrect({ offered: next });
  }

  return (
    <section
      ref={section}
      tabIndex={-1}
      aria-labelledby="inspector-title"
      className="border-rule border-b pb-5 outline-none"
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
    >
      <div className="flex items-start justify-between gap-3">
        <h2
          id="inspector-title"
          className="font-bold font-display text-[22px] leading-tight tracking-tight"
        >
          <span className="figure block text-[14px] text-ink-2 tracking-normal">{course.code}</span>
          {course.title}
        </h2>
        <Button onClick={onClose}>Close</Button>
      </div>
      {block ? <p className="mt-1 text-ink-2">{block.title}</p> : null}
      <div className="mt-3">
        <Segmented
          label="Status"
          value={course.status === 'transfer' ? 'completed' : course.status}
          options={STATUSES}
          onChange={(status) => onCorrect({ status })}
        />
      </div>
      <NumberField
        label="Credits"
        max={30}
        step={0.5}
        value={course.credits}
        onCommit={(credits) => onCorrect({ credits })}
      />
      {remaining && info ? <p className="mt-2">{scheduleSummary(info)}</p> : null}
      {remaining ? (
        <>
          <div className="mt-3 flex items-center gap-2">
            <label htmlFor={termId}>Take it in</label>
            <select
              id={termId}
              className="h-9 rounded-md border border-rule-strong bg-sheet px-2"
              value={term ? termKey(term) : ''}
              onChange={(event) =>
                onMove(event.target.value ? termFromKey(event.target.value) : null)
              }
            >
              <option value="">Not placed</option>
              {termChoices.map((choice) => (
                <option key={termKey(choice)} value={termKey(choice)}>
                  {termLabel(choice)}
                </option>
              ))}
            </select>
          </div>
          <CheckField
            label="Take it at a community college (summer only)"
            checked={scenario.communityCollegeIds.includes(course.id)}
            disabled={term?.season !== 'Summer'}
            onChange={onToggleCommunityCollege}
          />
          <fieldset className="flex items-center gap-4">
            <legend className="float-left mr-4 font-semibold">Offered</legend>
            {SEASONS.map((season) => (
              <CheckField
                key={season}
                label={season}
                checked={course.offered.includes(season)}
                onChange={(on) => toggleSeason(season, on)}
              />
            ))}
          </fieldset>
          <PrerequisiteEditor
            {...props}
            onRemovePrerequisite={(edge) => {
              section.current?.focus();
              props.onRemovePrerequisite(edge);
            }}
          />
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-ink-2">Met by another course, or listed by mistake?</span>
            <Button onClick={onRemove}>Not needed</Button>
          </div>
        </>
      ) : (
        <p className="mt-2">
          {course.status === 'in-progress'
            ? 'In progress. The plan assumes you pass it.'
            : 'Finished. It satisfies prerequisites for the plan.'}
        </p>
      )}
    </section>
  );
}
