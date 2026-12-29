import { useState } from 'react';
import './ExerciseMedia.css';
import { demoUrl } from '../domain/exerciseMedia';
import { forGym } from '../domain/gym';
import { ExerciseMove } from './ExerciseMove';

/** Warm-up / cool-down rows: thumbnail, dose, cue; tap to see the animation and a video link. */
export function WarmupList({ rows }: { rows: (string[] | [string, string, string?])[] }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <ul className="wu-list">
      {rows.map(([asked, dose, said]) => {
        const name = forGym(asked);
        const cue = name === asked ? said : 'Very light and slow.';
        const isOpen = open === name;
        return (
          <li key={name} className={isOpen ? 'open' : ''}>
            <button type="button" className="wu-row" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : name)}>
              <ExerciseMove name={name} size="sm" />
              <span className="wu-text">
                <strong>{name}</strong>
                {cue && <span className="dim">{cue}</span>}
              </span>
              <span className="wu-dose">{dose}</span>
            </button>
            {isOpen && (
              <div className="wu-detail">
                <ExerciseMove name={name} />
                <a className="btn" href={demoUrl(name)} target="_blank" rel="noopener">
                  ▶ {'Watch form video'}
                </a>
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
