import { useMemo } from 'react';
import { derivePlanner } from './derive';
import { finishLabel, money, SCENARIO_NAMES } from './format';
import { byFinish } from './routes';
import { sampleState } from './state';

interface Point {
  x: number;
  y: number;
}

/** Places on the start picture, in the units of its 1440 by 900 frame. */
const TODAY: Point = { x: 520, y: 752 };
/** Nearest shore first, so an earlier graduation is also a shorter trip. */
const LANDINGS: { shore: Point; leave: Point; approach: Point }[] = [
  { shore: { x: 900, y: 574 }, leave: { x: 640, y: 716 }, approach: { x: 770, y: 604 } },
  { shore: { x: 884, y: 420 }, leave: { x: 600, y: 640 }, approach: { x: 716, y: 462 } },
  { shore: { x: 948, y: 256 }, leave: { x: 600, y: 570 }, approach: { x: 740, y: 326 } },
  { shore: { x: 1032, y: 148 }, leave: { x: 590, y: 500 }, approach: { x: 740, y: 214 } },
];
const FRAME = { width: 1440, height: 900 };

function along(t: number, a: Point, b: Point, c: Point, d: Point): Point {
  const u = 1 - t;
  const mix = (axis: 'x' | 'y') =>
    u ** 3 * a[axis] + 3 * u * u * t * b[axis] + 3 * u * t * t * c[axis] + t ** 3 * d[axis];
  return { x: mix('x'), y: mix('y') };
}

/** The sample student's real plans, each drawn from today to the shore with a stop for every term. */
export function StartRoutes() {
  const routes = useMemo(() => {
    const plans = byFinish(derivePlanner(sampleState()).scenarios);
    return plans.flatMap((plan, index) => {
      const landing = LANDINGS[index];
      return landing ? [{ plan, ...landing }] : [];
    });
  }, []);
  return (
    // The picture and the routes share one frame, so a route always ends on the beach.
    <div className="chart:-z-10 chart:absolute chart:top-[max(50dvh,340px)] chart:right-0 chart:aspect-[16/10] chart:w-[max(100%,160dvh,1088px)] chart:-translate-y-1/2 chart:bg-(image:--scene-start) chart:bg-cover">
      <svg
        viewBox={`0 0 ${FRAME.width} ${FRAME.height}`}
        aria-hidden="true"
        className="absolute inset-0 hidden size-full chart:block"
      >
        {routes.map(({ plan, shore, leave, approach }, index) => {
          const terms = plan.cost.terms;
          const delay = `${100 + index * 90}ms`;
          return (
            <g key={plan.scenario.id}>
              <path
                d={`M${TODAY.x} ${TODAY.y}C${leave.x} ${leave.y} ${approach.x} ${approach.y} ${shore.x} ${shore.y}`}
                pathLength={1}
                fill="none"
                stroke="var(--foam)"
                strokeWidth={3}
                strokeDasharray={1}
                style={{ animation: `sail 900ms cubic-bezier(.3,0,.1,1) ${delay} backwards` }}
              />
              <g style={{ animation: `arrive 250ms ease-out ${800 + index * 90}ms backwards` }}>
                {terms.slice(0, -1).map((term, stop) => {
                  const point = along((stop + 1) / terms.length, TODAY, leave, approach, shore);
                  return (
                    <circle
                      key={`${term.term.year}${term.term.season}`}
                      cx={point.x}
                      cy={point.y}
                      r={6}
                      fill="var(--foam)"
                    />
                  );
                })}
                <circle
                  cx={shore.x}
                  cy={shore.y}
                  r={11}
                  fill="var(--accent)"
                  stroke="var(--foam)"
                  strokeWidth={5}
                />
              </g>
            </g>
          );
        })}
        <circle cx={TODAY.x} cy={TODAY.y} r={9} fill="var(--foam)" />
        <text
          x={TODAY.x}
          y={TODAY.y + 36}
          fill="var(--foam)"
          textAnchor="middle"
          className="font-bold font-display text-[17px]"
        >
          Today
        </text>
      </svg>
      <ul
        aria-label="One sample student, four ways to finish"
        className="relative mt-10 grid max-w-[680px] grid-cols-2 gap-3 px-6 chart:absolute chart:inset-0 chart:m-0 chart:block chart:max-w-none chart:p-0"
      >
        {routes.map(({ plan, shore }) => (
          <li
            key={plan.scenario.id}
            className="panel px-4 py-3 chart:absolute chart:min-w-[196px] chart:-translate-y-1/2"
            style={{
              left: `${((shore.x + 30) / FRAME.width) * 100}%`,
              top: `${(shore.y / FRAME.height) * 100}%`,
            }}
          >
            <span className="flex items-baseline justify-between gap-5 font-bold font-display text-[22px] leading-tight tracking-tight">
              <span>{finishLabel(plan.cost.lastTerm)}</span>
              <span>{money(plan.cost.net)}</span>
            </span>
            <span className="block text-[13px] text-ink-2">{SCENARIO_NAMES[plan.scenario.id]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
