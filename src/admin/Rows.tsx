import type { ReactNode } from 'react';

/*
 * The parts the settings pages share (prices and formulas, shop info): a section, a value a row with its drawing, and
 * the way from a preview to a value. One look, one behaviour on both (Tai 2026-12-14).
 */

/** A part of the page: its name, what it is, and its values. */
export function Section(props: { title: string; note?: string; link?: { href: string; label: string }; children: ReactNode }) {
  return (
    <section className="adm-fx-sec" aria-label={props.title}>
      <header>
        <h2 className="adm-fx-h2">{props.title}</h2>
        {props.note && (
          <p className="adm-fx-note">
            {props.note}
            {props.link && (
              <>
                {' '}
                <a className="adm-fx-link" href={props.link.href}>
                  {props.link.label}
                </a>
              </>
            )}
          </p>
        )}
      </header>
      {props.children}
    </section>
  );
}

/** One value: a drawing of what it is, its name, the value under it or large on the right, and when it is used. */
export function Row(props: { id: string; art: ReactNode; title: string; when?: string; detail?: ReactNode; children?: ReactNode }) {
  return (
    <div className="adm-fx-row" id={`fx-${props.id}`}>
      {props.art}
      <div className="adm-fx-what">
        <b>{props.title}</b>
        {props.detail}
        {props.when && <small className="adm-fx-when">{props.when}</small>}
      </div>
      {props.children && <div className="adm-fx-val">{props.children}</div>}
    </div>
  );
}

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * From a preview to the value that made it: brought into view, then the value opens for editing (its open field, the
 * keyboard in it, is the mark of where you are: a tinted band across the row read as decoration, Tai 2026-12-14). A
 * row with no value of that kind (a logo, a list to add to) takes the keyboard on its button or field, with the focus
 * ring held a moment. Nothing happens until the scroll has arrived.
 */
export function jumpTo(id: string) {
  const el = document.getElementById(`fx-${id}`);
  if (!el) return;
  const value = el.querySelector<HTMLElement>('.adm-fx-val button.adm-val') ?? el.querySelector<HTMLElement>('button.adm-val');
  const other = value ? null : ['input:not([type="file"])', 'button'].map((q) => el.querySelector<HTMLElement>(q)).find(Boolean);
  const arrive = () => {
    if (value) return value.click();
    if (!other) return;
    other.focus({ preventScroll: true });
    other.classList.remove('adm-arrive');
    void other.offsetWidth;
    other.classList.add('adm-arrive');
  };
  const box = el.getBoundingClientRect();
  if ((box.top >= 0 && box.bottom <= window.innerHeight) || reduced()) return el.scrollIntoView({ block: 'nearest' }), arrive();
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  let done = false;
  const once = () => (done ? undefined : ((done = true), arrive()));
  (el.closest('.adm') ?? window).addEventListener('scrollend', once, { once: true });
  setTimeout(once, 900);
}
