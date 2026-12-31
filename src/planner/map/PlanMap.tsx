import '@xyflow/react/dist/base.css';
import {
  ControlButton,
  Controls,
  type OnNodesChange,
  ReactFlow,
  useReactFlow,
} from '@xyflow/react';
import { type KeyboardEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type GraphAnalysis,
  type PlanIssue,
  type PlanIssueKind,
  validatePlan,
} from '../../core/dag';
import type { ScenarioCost } from '../../core/finance';
import {
  type Course,
  type DegreeAudit,
  type PlanScenario,
  type Season,
  type Term,
  termFromIndex,
  termIndex,
  termKey,
  termLabel,
} from '../../core/schema';
import { moveInPlan, termOfCourse } from '../state';
import { buildEdges, isSettled } from './edges';
import {
  columnAt,
  layoutByPrerequisite,
  layoutByTerm,
  mapCourses,
  NODE_WIDTH,
  nodeSize,
} from './layout';
import { CourseNode, type CourseTone, type MapNode, TermNode } from './nodes';
import { relatedCourses } from './related';
import { useAnimatedNodes } from './useAnimatedNodes';

export type MapMode = 'term' | 'prerequisite';

interface PlanMapProps {
  audit: DegreeAudit;
  scenario: PlanScenario;
  cost: ScenarioCost;
  issues: PlanIssue[];
  analysis: GraphAnalysis;
  mode: MapMode;
  /** Off when the page itself scrolls, so the wheel does not get stuck on the map. */
  scrollsWithWheel: boolean;
  selectedId: string | null;
  fullTimeCredits: number;
  onSelect: (courseId: string | null, byKeyboard?: boolean) => void;
  onMove: (courseId: string, term: Term | null) => void;
  onConnect: (from: string, to: string) => void;
}

const HINT_ID = 'map-keys';
const NODE_TYPES = { course: CourseNode, term: TermNode };
/** Lines the first column up with the panels above and below the map. */
const MARGIN = 20;
const TOP = 2;
/** Below this the course titles stop being readable, so a long plan scrolls instead. */
const READABLE_ZOOM = 0.8;
const MIN_ZOOM = 0.35;

const BLOCKED_NOTE: Record<PlanIssueKind, string> = {
  'prerequisite-order': 'Too early',
  'corequisite-order': 'Too early',
  'not-offered': 'Not offered then',
  'over-credit-limit': 'Over the credit limit',
  unplaced: 'Not placed',
  cycle: 'Prerequisite loop',
};

interface DragPreview {
  columnKey: string;
  issues: PlanIssue[];
}

function describeCourse(course: Course, term: Term | null, note: string): string {
  const name = course.title ? `${course.code}, ${course.title}` : course.code;
  const when = term ? `, ${termLabel(term)}` : '';
  return `${name}, ${course.credits} credits${when}. ${note}`.trim();
}

function seasonNote(offered: Season[]): string {
  return offered.length === 1 ? `${offered[0]} only` : '';
}

export function PlanMap(props: PlanMapProps) {
  const { audit, scenario, cost, issues, analysis, mode, selectedId, fullTimeCredits } = props;
  const { onSelect, onMove, onConnect } = props;
  const flow = useReactFlow();
  const [preview, setPreview] = useState<DragPreview | null>(null);

  const courses = useMemo(() => mapCourses(audit), [audit]);
  const layout = useMemo(
    () =>
      mode === 'term'
        ? layoutByTerm(audit, scenario, courses)
        : layoutByPrerequisite(courses, analysis),
    [mode, audit, scenario, courses, analysis],
  );
  const related = useMemo(
    () => (selectedId ? relatedCourses(selectedId, courses.edges) : null),
    [selectedId, courses],
  );
  const shownIssues = preview?.issues ?? issues;

  const target = useMemo((): MapNode[] => {
    const costByTerm = new Map(cost.terms.map((entry) => [termKey(entry.term), entry]));
    const blockedKind = new Map(
      shownIssues
        .filter((issue) => issue.kind !== 'over-credit-limit')
        .map((issue) => [issue.courseId, issue.kind] as const),
    );
    const columns = layout.columns.map(
      (column): MapNode => ({
        id: `column:${column.key}`,
        type: 'term',
        position: { x: column.x, y: 0 },
        width: column.width,
        height: column.height,
        draggable: false,
        selectable: false,
        focusable: false,
        zIndex: -1,
        data: {
          column,
          cost: costByTerm.get(column.key) ?? null,
          fullTimeCredits,
          dropTarget: preview?.columnKey === column.key,
        },
      }),
    );
    const cards = [...courses.satisfied, ...courses.remaining].map((course): MapNode => {
      const info = analysis.info[course.id];
      const satisfied = course.status !== 'remaining';
      const communityCollege = scenario.communityCollegeIds.includes(course.id);
      const tone: CourseTone = satisfied
        ? 'satisfied'
        : blockedKind.has(course.id)
          ? 'blocked'
          : info?.bottleneck
            ? 'bottleneck'
            : 'plain';
      const notes: Record<CourseTone, string> = {
        satisfied: course.status === 'in-progress' ? 'In progress' : 'Done',
        blocked: BLOCKED_NOTE[blockedKind.get(course.id) ?? 'prerequisite-order'],
        bottleneck: `Holds up ${info?.unlocksCount ?? 0} courses`,
        plain: communityCollege ? 'Community college' : seasonNote(course.offered),
      };
      return {
        id: course.id,
        type: 'course',
        position: layout.positions.get(course.id) ?? { x: 0, y: 0 },
        ...nodeSize(course),
        draggable: mode === 'term' && !satisfied,
        ariaRole: 'button',
        domAttributes: { 'aria-describedby': HINT_ID },
        ariaLabel: describeCourse(course, termOfCourse(scenario, course.id), notes[tone]),
        data: {
          course,
          tone,
          note: notes[tone],
          dimmed: related !== null && !related.has(course.id),
          chosen: selectedId === course.id,
        },
      };
    });
    return [...columns, ...cards];
  }, [
    layout,
    cost,
    courses,
    analysis,
    scenario,
    mode,
    related,
    selectedId,
    shownIssues,
    preview,
    fullTimeCredits,
  ]);

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [nodes, setNodes] = useAnimatedNodes(target, draggingId);

  const edges = useMemo(
    () =>
      buildEdges(courses, analysis, shownIssues, related).filter(
        (edge) => mode === 'prerequisite' || !isSettled(edge, layout.columns, related),
      ),
    [courses, analysis, shownIssues, related, mode, layout.columns],
  );

  const frame = useRef<HTMLDivElement>(null);
  const fitMap = useCallback(
    (smallest: number) => {
      const box = frame.current?.getBoundingClientRect();
      if (!box || layout.width === 0) return;
      const fit = Math.min(
        (box.width - MARGIN * 2) / layout.width,
        (box.height - TOP * 2) / layout.height,
      );
      const zoom = Math.min(1.05, Math.max(smallest, fit));
      void flow.setViewport({ x: MARGIN, y: TOP, zoom }, { duration: 200 });
    },
    [flow, layout.width, layout.height],
  );
  useEffect(() => fitMap(READABLE_ZOOM), [fitMap]);

  const onNodesChange: OnNodesChange<MapNode> = useCallback(
    (changes) => setNodes((current) => changes.applyTo(current)),
    [setNodes],
  );

  function dropColumn(node: MapNode) {
    return columnAt(layout.columns, node.position.x + NODE_WIDTH / 2);
  }

  function handleDrag(node: MapNode) {
    const column = dropColumn(node);
    if (!column || column.key === preview?.columnKey) return;
    const moved = moveInPlan(scenario, node.id, column.term);
    setPreview({ columnKey: column.key, issues: validatePlan(audit, moved) });
  }

  function handleDrop(node: MapNode) {
    const column = dropColumn(node);
    setPreview(null);
    setDraggingId(null);
    if (column && !column.courseIds.includes(node.id)) onMove(node.id, column.term);
  }

  function handleKey(event: KeyboardEvent<HTMLDivElement>) {
    if (!(event.target instanceof HTMLElement)) return;
    const courseId = event.target.closest('.react-flow__node-course')?.getAttribute('data-id');
    if (!courseId) return;
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelect(courseId, true);
      return;
    }
    const direction = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    const term = termOfCourse(scenario, courseId);
    if (direction === 0 || mode !== 'term' || !term) return;
    event.preventDefault();
    const next = termFromIndex(termIndex(term) + direction);
    if (termIndex(next) >= termIndex(audit.startTerm)) onMove(courseId, next);
  }

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: delegates keys from focusable course nodes
    <div ref={frame} className="h-full" onKeyDown={handleKey}>
      <p id={HINT_ID} className="sr-only">
        Press Enter for details. Press the left or right arrow key to move the course one term.
      </p>
      <ReactFlow<MapNode>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        onNodesChange={onNodesChange}
        onNodeClick={(_, node) => {
          if (node.type === 'course') onSelect(node.id);
        }}
        onPaneClick={() => onSelect(null)}
        onNodeDragStart={(_, node) => setDraggingId(node.id)}
        onNodeDrag={(_, node) => handleDrag(node)}
        onNodeDragStop={(_, node) => handleDrop(node)}
        onConnect={(link) => onConnect(link.source, link.target)}
        disableKeyboardA11y
        edgesFocusable={false}
        nodeDragThreshold={4}
        deleteKeyCode={null}
        panOnScroll={props.scrollsWithWheel}
        zoomOnScroll={false}
        preventScrolling={props.scrollsWithWheel}
        minZoom={MIN_ZOOM}
        maxZoom={1.6}
        attributionPosition="bottom-left"
      >
        <Controls
          showInteractive={false}
          showFitView={false}
          orientation="horizontal"
          position="bottom-right"
        >
          <ControlButton onClick={() => fitMap(MIN_ZOOM)} title="Fit the whole plan on screen">
            Fit
          </ControlButton>
        </Controls>
      </ReactFlow>
    </div>
  );
}
