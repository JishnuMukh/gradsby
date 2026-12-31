import { Handle, type Node, type NodeProps, Position } from '@xyflow/react';
import type { TermCost } from '../../core/finance';
import { type Course, termLabel } from '../../core/schema';
import { money, plural } from '../format';
import type { MapColumn } from './layout';

export type CourseTone = 'satisfied' | 'blocked' | 'bottleneck' | 'plain';

export type CourseNodeData = {
  course: Course;
  tone: CourseTone;
  note: string;
  dimmed: boolean;
  chosen: boolean;
};
export type CourseFlowNode = Node<CourseNodeData, 'course'>;

export type TermNodeData = {
  column: MapColumn;
  cost: TermCost | null;
  fullTimeCredits: number;
  dropTarget: boolean;
};
export type TermFlowNode = Node<TermNodeData, 'term'>;
export type MapNode = CourseFlowNode | TermFlowNode;

const TONE: Record<CourseTone, string> = {
  satisfied: 'border-foam-2/60 text-foam',
  blocked: 'border-stop bg-stop-wash text-ink shadow-float',
  bottleneck: 'border-transparent bg-warn-wash text-ink shadow-float',
  plain: 'border-transparent bg-sheet text-ink shadow-float',
};
const NOTE_TONE: Record<CourseTone, string> = {
  satisfied: 'text-foam-2',
  blocked: 'font-semibold text-stop',
  bottleneck: 'font-semibold text-warn',
  plain: 'text-ink-2',
};

export function CourseNode({ data }: NodeProps<CourseFlowNode>) {
  const { course, tone, note, dimmed, chosen } = data;
  return (
    <div
      title={`${course.code}, ${course.title}`}
      className={`flex h-full flex-col justify-center rounded-md border px-2.5 ${TONE[tone]} ${course.placeholder ? 'border-rule-strong! border-dashed' : ''} ${chosen ? 'outline-3 outline-accent outline-offset-2' : ''}`}
    >
      <Handle
        type="target"
        position={Position.Left}
        aria-label={`Prerequisites of ${course.code}`}
      />
      <div className={dimmed ? 'opacity-70' : undefined}>
        <div className="figure flex items-baseline justify-between gap-2 text-[13px]">
          <span
            className={`truncate font-bold font-display ${course.placeholder ? 'text-[12px] tracking-tight' : ''}`}
          >
            {course.code}
          </span>
          {tone === 'satisfied' ? null : (
            <span className="shrink-0 text-ink-2">{course.credits} cr</span>
          )}
        </div>
        {tone === 'satisfied' ? null : (
          <div className="line-clamp-2 text-[13px] leading-[1.3]">{course.title}</div>
        )}
        {note ? (
          <div className={`truncate text-[12px] leading-[1.35] ${NOTE_TONE[tone]}`}>{note}</div>
        ) : null}
      </div>
      <Handle
        type="source"
        position={Position.Right}
        aria-label={`Courses that need ${course.code}`}
      />
    </div>
  );
}

function columnTitle(column: MapColumn): string {
  if (column.term) return termLabel(column.term);
  return column.kind === 'before' ? 'Done or in progress' : 'Not placed';
}

function TermStatus({ cost, fullTimeCredits }: Pick<TermNodeData, 'cost' | 'fullTimeCredits'>) {
  if (!cost) return null;
  const total = cost.credits + cost.communityCollegeCredits;
  if (total === 0) return null;
  const partTime = cost.term.season !== 'Summer' && cost.credits < fullTimeCredits;
  return (
    <>
      <div className="figure flex justify-between text-[13px]">
        <span>{total} cr</span>
        <span>{money(cost.net)}</span>
      </div>
      {partTime ? (
        <div className="font-semibold text-[12px] text-foam-warn">Below full-time</div>
      ) : null}
    </>
  );
}

export function TermNode({ data }: NodeProps<TermFlowNode>) {
  const { column, cost, fullTimeCredits, dropTarget } = data;
  const empty = column.kind === 'term' && column.courseIds.length === 0;
  return (
    <section
      aria-label={`${columnTitle(column)}, ${plural(column.courseIds.length, 'course')}`}
      className={`h-full rounded-lg border pt-2.5 text-foam ${empty ? 'px-1' : 'px-2.5'} ${dropTarget ? 'border-foam bg-deck-strong' : 'border-transparent bg-deck'}`}
    >
      <h3
        className={`font-bold font-display text-[15px] leading-tight ${empty ? 'whitespace-nowrap font-medium text-foam-2 [writing-mode:vertical-rl]' : ''}`}
      >
        {columnTitle(column)}
      </h3>
      <TermStatus cost={cost} fullTimeCredits={fullTimeCredits} />
    </section>
  );
}
