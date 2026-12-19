import { useEffect, useMemo, useRef, useState } from 'react';
import { describeAction, parseVoiceLog, type VoiceAction } from '../domain/voiceLog';
import type { FoodLibraryItem } from '../domain/types';

/* Minimal typing for the Web Speech API (not in TS's DOM lib everywhere). */
interface SpeechResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface SpeechRec {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((e: SpeechResultEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}
type SpeechCtor = new () => SpeechRec;

function speechCtor(): SpeechCtor | null {
  const w = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const EXAMPLES = ['500 ml water', 'Weight is 95.8', '8000 steps and 2 rotis'];

/**
 * Speak or type one sentence; see exactly what will be saved; confirm.
 * Speech is handled by the browser's own recogniser (on iPhone, Apple's dictation service).
 */
export function VoiceLogPanel({
  library,
  busy,
  onConfirm,
}: {
  library: FoodLibraryItem[];
  busy: boolean;
  onConfirm: (actions: VoiceAction[]) => void;
}) {
  const [text, setText] = useState('');
  const [listening, setListening] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const recRef = useRef<SpeechRec | null>(null);
  const Ctor = useMemo(() => speechCtor(), []);

  useEffect(() => () => recRef.current?.stop(), []);

  const parsed = useMemo(() => (text.trim() ? parseVoiceLog(text, library) : null), [text, library]);

  const listen = () => {
    if (!Ctor) return;
    if (listening) {
      recRef.current?.stop();
      return;
    }
    setMicError(null);
    const rec = new Ctor();
    rec.lang = 'en-GB';
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      let t = '';
      for (let i = 0; i < e.results.length; i++) t += e.results[i][0].transcript;
      setText(t);
    };
    rec.onerror = (e) => {
      setMicError(e.error === 'not-allowed' ? 'Microphone access is off for this app. You can type instead.' : 'Didn’t catch that. Try again or type it.');
    };
    rec.onend = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      setMicError('Voice input is not available right now. You can type instead.');
    }
  };

  return (
    <div className="stack voice" style={{ gap: 12 }}>
      {Ctor && (
        <button
          type="button"
          className={`voice-mic${listening ? ' on' : ''}`}
          onClick={listen}
          aria-pressed={listening}
          aria-label={listening ? 'Stop listening' : 'Start voice input'}
        >
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden>
            <rect x="9" y="3" width="6" height="11" rx="3" stroke="currentColor" strokeWidth="1.8" />
            <path d="M5.5 11a6.5 6.5 0 0013 0M12 17.5V21" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <span>{listening ? 'Listening… tap to stop' : 'Tap and speak'}</span>
        </button>
      )}
      {micError && (
        <p className="dim" role="status" style={{ margin: 0, fontSize: 'var(--text-footnote)' }}>
          {micError}
        </p>
      )}
      <label>
        <span className="label">{Ctor ? 'Or type it' : 'Type what to log'}</span>
        <input
          className="input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={EXAMPLES.join(' · ')}
          autoComplete="off"
          enterKeyHint="done"
        />
      </label>

      {!parsed && (
        <div className="ql-chips" aria-label="Examples">
          {EXAMPLES.map((x) => (
            <button key={x} type="button" className="ql-chip" onClick={() => setText(x)}>
              {x}
            </button>
          ))}
        </div>
      )}

      {parsed && (
        <div className="voice-preview" aria-live="polite">
          {parsed.actions.length > 0 ? (
            <>
              <span className="label" style={{ margin: 0 }}>
                Will save
              </span>
              <ul>
                {parsed.actions.map((a, i) => (
                  <li key={i}>
                    {describeAction(a)}
                    {a.kind === 'meal' && (
                      <span className="dim">
                        {' '}
                        · {Math.round(a.item.calories * a.portion)} kcal · {Math.round(a.item.proteinG * a.portion)} g protein
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="muted" style={{ margin: 0 }}>
              Nothing to save yet.
            </p>
          )}
          {parsed.unknown.length > 0 && (
            <p className="dim" style={{ margin: 0, fontSize: 'var(--text-footnote)' }}>
              Not understood: {parsed.unknown.map((u) => `“${u}”`).join(', ')}. Meals must match a name in your food library.
            </p>
          )}
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary"
        disabled={busy || !parsed?.actions.length}
        onClick={() => parsed && onConfirm(parsed.actions)}
      >
        {parsed?.actions.length ? `Save ${parsed.actions.length === 1 ? 'it' : `all ${parsed.actions.length}`}` : 'Save'}
      </button>
    </div>
  );
}
