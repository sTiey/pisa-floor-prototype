import { ArrowRight, X } from 'lucide-react';
import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { T } from '../text';
import { RailSide, ShapePlan } from '../ui/RailThumb';
import { lookOf, RUN_CM, validDesign, type RailDesign } from './design';
import { SAMPLE_DESIGNS } from './samples';
import { goBack, takeOrder } from './source';
import '../styles.css';

/**
 * A stand-in for Pisa's stair and balcony designer (spec 2026-12-19 stair-balcony §8), said to be one at its top: a
 * rail's look and lengths are chosen here and taken back, so that the whole way out and home can be tried. It goes
 * when this page joins the Pisa app.
 */
function Mock() {
  const [order] = useState(takeOrder);
  const kind = order?.kind === 'balcony' ? 'balcony' : 'stair';
  const was = order?.design && validDesign(order.design) ? order.design : null;
  // a new one: any of the designs whole; a piece of the plan: its own shape and lengths, another rail on it
  const choices: RailDesign[] = was ? [was, ...SAMPLE_DESIGNS.map((d) => ({ ...was, ...lookOf(d), id: `${was.id}~${d.id}`, name: d.name }))] : SAMPLE_DESIGNS.filter((d) => d.itemType === kind);
  const [at, setAt] = useState(0);
  const [lengths, setLengths] = useState<Record<number, string[]>>({});
  const pick = choices[at], typed = lengths[at] ?? pick.lengths.map(String);
  const cm = typed.map(Number), ok = cm.every((n) => Number.isInteger(n) && n >= RUN_CM.min && n <= RUN_CM.max);
  const title = was ? T.railMock.editing : T.railMock.fresh[kind];
  return (
    <div className="mock">
      <div className="pz-progress" />
      <header className="pz-top">
        <button type="button" className="pz-round" aria-label={T.railMock.back} title={T.railMock.back} onClick={() => goBack(order)}>
          <X aria-hidden="true" />
        </button>
        <h1 className="pz-pill">{title}</h1>
        <span className="pz-spacer" />
      </header>
      <main className="pz-scroll">
        <div className="pz-col">
          <p className="mock-banner">
            <b>{T.railMock.banner}</b>
            {T.railMock.about}
          </p>
          <section className="pz-sheet">
            <div className="pz-head">
              <h2>{T.railMock.pickOne}</h2>
              <p>{pick.name}</p>
            </div>
            <div className="mock-grid">
              {choices.map((d, i) => (
                <button key={d.id} type="button" className="rail-design" aria-pressed={i === at} onClick={() => setAt(i)}>
                  <span>
                    <RailSide look={d} kind={kind} />
                  </span>
                  <b>{d.name}</b>
                  <small>{`${d.handrail} · ${T.rail.shapes[d.shape]}`}</small>
                </button>
              ))}
            </div>
          </section>
          <section className="pz-sheet">
            <div className="pz-head">
              <h2>{T.railMock.lengths}</h2>
              <p className="num">{typed.map((v) => v || '–').join(' · ')}</p>
            </div>
            <div className="mock-lengths">
              <span className="pz-icon">
                <ShapePlan shape={pick.shape} />
              </span>
              <div className="pz-runs">
                {typed.map((v, i) => (
                  <label key={i}>
                    {i + 1}
                    <input inputMode="numeric" className="num" value={v} onChange={(e) => setLengths({ ...lengths, [at]: typed.map((x, k) => (k === i ? e.target.value.replace(/\D/g, '').slice(0, 4) : x)) })} />
                  </label>
                ))}
              </div>
            </div>
          </section>
        </div>
      </main>
      <div className="mock-go">
        <div>
          <button type="button" className="pz-back" onClick={() => goBack(order)}>
            {T.railMock.back}
          </button>
          <button type="button" className="pz-go" disabled={!ok} onClick={() => goBack(order, { ...pick, lengths: cm, savedAt: new Date().toISOString(), id: was ? pick.id : `d-${Date.now()}` })}>
            {T.railMock.use}
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Mock />
  </StrictMode>,
);
