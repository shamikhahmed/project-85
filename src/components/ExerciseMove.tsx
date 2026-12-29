import { lazy, Suspense } from 'react';
import './ExerciseMedia.css';
import { isNear, move3dFor, stillOf } from '../move3d/names';

const Body3D = lazy(() => import('../move3d/Body3D'));

/** The whole movement, start to finish, by our own 3D body on black. Small: one still picture for lists. */
export function ExerciseMove({ name, size = 'lg' }: { name: string; size?: 'lg' | 'sm' }) {
  const id = move3dFor(name);
  if (size === 'sm') return id ? <img className="ex-thumb" src={stillOf(id)} alt="" width={44} height={44} loading="lazy" decoding="async" /> : <span className="ex-thumb ex-thumb-empty" aria-hidden />;
  if (!id) return null;
  return (
    <figure className="ex-move">
      <Suspense fallback={<div className="b3"><img src={stillOf(id)} alt="" /></div>}><Body3D id={id} label={name} /></Suspense>
      {isNear(name) && <figcaption>Same movement, different equipment</figcaption>}
    </figure>
  );
}
