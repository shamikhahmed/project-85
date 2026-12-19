import { m, useReducedMotion } from 'framer-motion';
import type { ReactNode } from 'react';
import { pageReveal } from '../lib/motion';

/** Soft enter for Train / Progress / Today. Never blocks interaction. */
export function PageReveal({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const reduce = useReducedMotion();
  const v = pageReveal(reduce);
  return (
    <m.div className={className} initial={v.initial} animate={v.animate} transition={v.transition}>
      {children}
    </m.div>
  );
}
