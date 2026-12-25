import type { Node } from '@xyflow/react';
import { useEffect, useRef, useState } from 'react';

const DURATION_MS = 260;

function easeOut(progress: number): number {
  return 1 - (1 - progress) ** 3;
}

/**
 * Moves nodes from where they are to where the layout wants them. Animating positions rather than
 * CSS transforms keeps the edges attached during the move. `heldId` is the node being dragged, whose
 * position belongs to the pointer.
 */
export function useAnimatedNodes<T extends Node>(target: T[], heldId: string | null) {
  const [nodes, setNodes] = useState<T[]>(target);
  const current = useRef(nodes);
  current.current = nodes;

  useEffect(() => {
    const from = new Map(current.current.map((node) => [node.id, node.position]));
    if (heldId !== null) {
      setNodes((shown) => {
        const held = shown.find((node) => node.id === heldId);
        return target.map((node) =>
          held && node.id === heldId
            ? { ...node, position: held.position, dragging: held.dragging }
            : node,
        );
      });
      return;
    }
    const moves = target.some((node) => {
      const start = from.get(node.id);
      return start && (start.x !== node.position.x || start.y !== node.position.y);
    });
    if (!moves || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setNodes(target);
      return;
    }
    const startedAt = performance.now();
    let frame = 0;
    const step = (now: number) => {
      const progress = easeOut(Math.min(1, Math.max(0, now - startedAt) / DURATION_MS));
      setNodes(
        target.map((node) => {
          const start = from.get(node.id);
          if (!start) return node;
          return {
            ...node,
            position: {
              x: start.x + (node.position.x - start.x) * progress,
              y: start.y + (node.position.y - start.y) * progress,
            },
          };
        }),
      );
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, heldId]);

  return [nodes, setNodes] as const;
}
