import { Check, PencilLine, X } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { T } from '../text';
import type { Change } from './formulaForm';

/**
 * Any value the back office edits in place: words until tapped, then a field with ✓ and ✕ (a page of forms was "only
 * text boxes", Tai 2026-12-14; a phone has no Esc, UX review 2026-12-14). Enter or ✓ saves; Esc or ✕ puts it back;
 * leaving the field saves a good value and drops a bad one. A bad value is never saved: the field stays open in red
 * and says why. What happened floats under the value and fades, so the row does not grow. Only a value typed
 * differently from what the field opened with is saved (a field re-opened on a stale value must never write it back).
 */
export function ValueEdit<V>(props: {
  /** What the field opens with. */
  start: string;
  change: (text: string, opened: string) => Change<V>;
  onSave: (v: V) => Promise<boolean>;
  /** Names the value: the field's and the button's label. */
  label: string;
  /** The value as words, and a small word under it (the formulas page: standard or the shop's own). */
  shown: ReactNode;
  sub?: ReactNode;
  /** The value as a screen reader says it on the button (default: what the field opens with). */
  spoken?: string;
  /** Before and after the field while it is open. */
  prefix?: string;
  unit?: string;
  /** Why a value is refused. */
  bad: string;
  /** Under the field while it is open: where the standard value comes from. */
  help?: ReactNode;
  /** A way back to the standard value, while open. */
  reset?: { label: string; run: () => Promise<boolean> };
  text?: boolean;
  /** big: the product page's price · rate: a row's value on the formulas page · quiet: words in a line · line: the shop's own words, read as data. */
  look?: 'big' | 'rate' | 'quiet' | 'line';
  /** Shown, not editable (a shop's staff on the shop's details). */
  readOnly?: boolean;
  /** The phone keyboard to open (default: text for `text`, else numbers); `plain`: no capitals or corrections (an ID). */
  inputMode?: 'text' | 'decimal' | 'tel' | 'url';
  plain?: boolean;
  maxLength?: number;
  /** A value saving, as it will read (a pasted map link shows as its place, not the link). */
  format?: (v: V) => string;
}) {
  const [editing, setEditing] = useState(false);
  const [bad, setBad] = useState(false);
  // why a value was refused, when the reason is the value's own (a short map link), not the field's
  const [why, setWhy] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; bad?: boolean } | null>(null);
  // what was typed, shown at once while it saves (the old value stayed up until the server answered, UX review 2026-12-14)
  const [pending, setPending] = useState<string | null>(null);
  // what was typed when its save failed: the field opens again on it, nothing to type twice (UX review 2026-12-14)
  const [draft, setDraft] = useState<string | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // after the field closes by key or ✓/✕, the keyboard is back on the value, not lost on the page
  const refocus = useRef(false);
  // closed already (by a key or ✓/✕): the field's leaving as it goes away must not act a second time
  const closed = useRef(false);
  // after the key that closed the field is done: moving focus inside it let that Enter press the value again
  // and re-open the field on the old value (UX review 2026-12-14)
  useEffect(() => {
    if (editing || !refocus.current) return;
    refocus.current = false;
    const id = requestAnimationFrame(() => button.current?.focus());
    return () => cancelAnimationFrame(id);
  }, [editing]);
  const opened = useRef('');
  const close = (focusBack: boolean) => ((closed.current = true), (refocus.current = focusBack), setBad(false), setEditing(false));
  const saved = async (run: () => Promise<boolean>, shown?: string, typed?: string) => {
    if (shown !== undefined) setPending(shown);
    const ok = await run();
    setPending(null);
    if (ok) return setNote({ text: T.admin.products.savedRow });
    if (typed === undefined) return;
    setDraft(typed);
    closed.current = false;
    opened.current = props.start;
    setEditing(true);
  };
  const commit = async (focusBack: boolean) => {
    if (closed.current) return;
    const c = props.change(field.current?.value ?? '', opened.current);
    if (c.kind === 'bad') {
      setWhy(c.why ?? null);
      if (focusBack) return setBad(true), field.current?.focus();
      // left the field with a bad value: the old one stays, and says why
      close(false);
      return setNote({ text: `${c.why ?? props.bad} (${T.admin.formulas.kept})`, bad: true });
    }
    const typed = field.current?.value.trim() ?? '';
    close(focusBack);
    if (c.kind === 'save') await saved(() => props.onSave(c.value), props.format ? props.format(c.value) : typed || undefined, typed);
  };
  // ✓, ✕ and the way back act before the field's leaving (which would save) gets in first
  const keep = (e: React.PointerEvent) => e.preventDefault();
  const look = props.look ? ` ${props.look}` : '';
  if (props.readOnly)
    return (
      <span className={`adm-val-wrap${look}`}>
        <span className="adm-val read">{props.shown}</span>
        {props.sub && <small className="adm-val-sub">{props.sub}</small>}
      </span>
    );
  return (
    <span className={`adm-val-wrap${look}`}>
      {editing ? (
        <>
          <span className={bad ? 'adm-val editing bad' : 'adm-val editing'}>
            {props.prefix && <span aria-hidden="true">{props.prefix}</span>}
            <input
              ref={field}
              type="text"
              inputMode={props.inputMode ?? (props.text ? 'text' : 'decimal')}
              defaultValue={draft ?? props.start}
              maxLength={props.maxLength}
              {...(props.plain ? { autoCapitalize: 'none', autoCorrect: 'off', spellCheck: false } : {})}
              aria-label={props.label}
              aria-invalid={bad}
              autoFocus
              onFocus={(e) => e.target.select()}
              onChange={() => bad && setBad(false)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== 'Escape') return;
                e.preventDefault();
                if (e.key === 'Enter') void commit(true);
                else close(true);
              }}
              onBlur={() => void commit(false)}
            />
            {props.unit && <small>{props.unit}</small>}
            <button type="button" className="adm-val-act ok" aria-label={T.admin.save} onPointerDown={keep} onClick={() => void commit(true)}>
              <Check size={16} aria-hidden="true" />
            </button>
            <button type="button" className="adm-val-act" aria-label={T.admin.products.cancelEdit} onPointerDown={keep} onClick={() => close(true)}>
              <X size={16} aria-hidden="true" />
            </button>
          </span>
          {(props.help || props.reset) && !bad && (
            <span className="adm-val-help">
              {props.help}
              {props.reset && (
                <button type="button" className="adm-link" onPointerDown={keep} onClick={() => (close(true), void saved(props.reset!.run))}>
                  {props.reset.label}
                </button>
              )}
            </span>
          )}
        </>
      ) : (
        <button
          ref={button}
          type="button"
          className="adm-val"
          onClick={() => ((closed.current = false), (opened.current = props.start), setNote(null), setDraft(null), setEditing(true))}
          aria-label={`${props.label} ${props.spoken ?? props.start}`}
        >
          <PencilLine size={14} aria-hidden="true" className="adm-val-pen" />
          {pending !== null ? (
            <span className="adm-val-pending">
              <b>
                {props.prefix}
                {pending}
              </b>
              {props.unit && <small>{props.unit}</small>}
            </span>
          ) : (
            props.shown
          )}
        </button>
      )}
      {!editing && props.sub && <small className="adm-val-sub">{props.sub}</small>}
      {/* why a value was refused stays, wrapped, under the field until it changes (a floating line ran off the screen and faded, UX review 2026-12-14) */}
      {(bad || note?.bad) && (
        <small className="adm-val-why" role="alert">
          {bad ? (why ?? props.bad) : note!.text}
        </small>
      )}
      {note && !note.bad && !bad && (
        <small className="adm-val-note" key={note.text} role="status" onAnimationEnd={(e) => e.animationName === 'adm-note-out' && setNote(null)}>
          <Check size={12} aria-hidden="true" />
          {note.text}
        </small>
      )}
    </span>
  );
}
