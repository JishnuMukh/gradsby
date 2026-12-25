import { type FormEvent, useId, useState } from 'react';
import type { CourseGraphInfo } from '../../core/dag';
import {
  type Course,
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
import { Button, CheckField } from '../ui/controls';

interface CourseInspectorProps {
  audit: DegreeAudit;
  course: Course;
  info: CourseGraphInfo | null;
  scenario: PlanScenario;
  termChoices: Term[];
  onClose: () => void;
  onMove: (term: Term | null) => void;
  onEditOffered: (offered: Season[]) => void;
  onToggleCommunityCollege: () => void;
  onAddPrerequisite: (from: string) => void;
  onRemovePrerequisite: (edge: PrereqEdge) => void;
}

const SEASONS: Season[] = ['Fall', 'Spring', 'Summer'];
const SOURCE_NOTE: Record<PrereqEdge['source'], string> = {
  audit: 'from the audit',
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
          className="figure h-8 min-w-0 flex-1 rounded-md border border-rule-strong bg-sheet px-1.5"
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
  const { onClose, onMove, onEditOffered, onToggleCommunityCollege } = props;
  const termId = useId();
  const term = termOfCourse(scenario, course.id);
  const remaining = course.status === 'remaining';
  const block = audit.blocks.find((entry) => entry.id === course.blockId);

  function toggleSeason(season: Season, on: boolean) {
    const next = SEASONS.filter((entry) =>
      entry === season ? on : course.offered.includes(entry),
    );
    if (next.length > 0) onEditOffered(next);
  }

  return (
    <section aria-labelledby="inspector-title" className="border-rule-strong border-b pb-4">
      <div className="flex items-start justify-between gap-3">
        <h2 id="inspector-title" className="font-bold font-display text-[15px] leading-tight">
          <span className="figure block text-[13px]">{course.code}</span>
          {course.title}
        </h2>
        <Button onClick={onClose}>Close</Button>
      </div>
      <p className="mt-1 text-ink-2">
        <span className="figure">{course.credits}</span> credits{block ? `, ${block.title}` : ''}
      </p>
      {remaining && info ? <p className="mt-2">{scheduleSummary(info)}</p> : null}
      {remaining ? (
        <>
          <div className="mt-3 flex items-center gap-2">
            <label htmlFor={termId}>Take it in</label>
            <select
              id={termId}
              className="h-8 rounded-md border border-rule-strong bg-sheet px-1.5"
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
          <PrerequisiteEditor {...props} />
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
