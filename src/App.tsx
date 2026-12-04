import { useDeferredValue, useMemo, useState } from 'react';
import { brandOf, products } from './catalog/demo';
import type { Look, Product } from './catalog/types';
import { estimate } from './engine/estimate';
import { lShapeRoom, polygonArea, rectRoom } from './engine/geometry';
import { allowedPatterns, layoutRoom } from './engine/layout';
import type { PatternId, StartMode } from './engine/types';
import type { ViewMode } from './render/scene';
import { T } from './text';
import { angleFor, dirOptions, PatternStep, type Dir } from './ui/PatternStep';
import { RoomStep, type Dims, type Shape } from './ui/RoomStep';
import { SummaryStep } from './ui/SummaryStep';
import { TileStep } from './ui/TileStep';
import { Viewer } from './ui/Viewer';

const DEFAULT_GROUT: Record<Look, string> = { wood: 'brown', stone: 'white', plain: 'light-grey' };
const startProduct = products.find((p) => p.id === 'b-walnut-20120')!;

export default function App() {
  const [step, setStep] = useState(0);
  const [shape, setShape] = useState<Shape>('rect');
  const [dims, setDims] = useState<Dims>({ w: 4.2, d: 3.4, cw: 1.6, cd: 1.2 });
  const [product, setProduct] = useState<Product>(startProduct);
  const [pattern, setPattern] = useState<PatternId>('offset-third');
  const [dir, setDir] = useState<Dir>('along');
  const [start, setStart] = useState<StartMode>('auto');
  const [joint, setJoint] = useState(startProduct.recommendedJointMm);
  const [groutId, setGroutId] = useState(DEFAULT_GROUT[startProduct.look]);
  const [spare, setSpare] = useState(5);
  const [view, setView] = useState<ViewMode>('room');
  const [showCuts, setShowCuts] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const brand = brandOf(product);
  const grout = brand.grout.colors.find((g) => g.id === groutId) ?? brand.grout.colors[0];

  const cutInvalid = dims.cw > dims.w - 0.3 || dims.cd > dims.d - 0.3;
  const room = useMemo(
    () =>
      shape === 'L' && !cutInvalid
        ? lShapeRoom(dims.w * 1000, dims.d * 1000, dims.cw * 1000, dims.cd * 1000)
        : rectRoom(dims.w * 1000, dims.d * 1000),
    [shape, dims, cutInvalid],
  );

  const roomWider = dims.w >= dims.d;
  const angleDeg = angleFor(pattern, dir, roomWider);
  const params = useMemo(
    () => ({ tile: product.tile, jointMm: joint, pattern, angleDeg, start, seed: 11 }),
    [product.tile, joint, pattern, angleDeg, start],
  );
  const input = useDeferredValue({ room, params });
  const layout = useMemo(() => layoutRoom(input.room, input.params), [input]);
  const est = useMemo(
    () =>
      estimate(
        input.room,
        layout,
        { ...product, allowRotateOffcut: product.look !== 'wood' },
        { adhesive: brand.adhesive, grout: brand.grout },
        { sparePercent: spare, jointMm: input.params.jointMm },
      ),
    [input, layout, product, brand, spare],
  );

  const chooseProduct = (p: Product) => {
    setProduct(p);
    setJoint(p.recommendedJointMm);
    if (!allowedPatterns(p.tile).includes(pattern)) setPattern(p.look === 'wood' ? 'offset-third' : 'straight');
    if (p.look !== product.look) setGroutId(DEFAULT_GROUT[p.look]);
  };
  const choosePattern = (id: PatternId) => {
    setPattern(id);
    if (!dirOptions(product, id).includes(dir)) setDir('along');
  };
  const onFooter = () => {
    if (step < 3) setStep(3);
    else {
      setToast('ต้นแบบนี้ยังไม่ได้ต่อกับตะกร้าของ Pisa');
      setTimeout(() => setToast(null), 2600);
    }
  };

  return (
    <div className="app">
      <header className="header">
        <button type="button" className="icon-btn" aria-label={T.back}>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        <h1>{T.title}</h1>
      </header>

      <section className="viewer" aria-label="ภาพห้อง 3 มิติ">
        <Viewer room={input.room} layout={layout} product={product} groutHex={grout.hex} showCuts={showCuts} view={view} />
        <div className="viewer-tools">
          <div className="seg" role="group" aria-label="มุมมอง">
            {(['room', 'top'] as ViewMode[]).map((v) => (
              <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}>
                {v === 'room' ? T.viewRoom : T.viewTop}
              </button>
            ))}
          </div>
          <button type="button" className="pill-btn" aria-pressed={showCuts} onClick={() => setShowCuts(!showCuts)}>
            {showCuts ? T.hideCuts : T.showCuts}
          </button>
        </div>
      </section>

      <main className="panel">
        <div className="tabs" role="tablist">
          {T.steps.map((s, i) => (
            <button key={s} type="button" role="tab" className="tab" aria-selected={step === i} onClick={() => setStep(i)}>
              {s}
            </button>
          ))}
        </div>
        {step === 0 && (
          <RoomStep shape={shape} dims={dims} areaM2={polygonArea(room) / 1e6} cutInvalid={cutInvalid} onShape={setShape} onDims={setDims} />
        )}
        {step === 1 && <TileStep product={product} onProduct={chooseProduct} />}
        {step === 2 && (
          <PatternStep
            product={product}
            brand={brand}
            pattern={pattern}
            dir={dir}
            roomWider={roomWider}
            start={start}
            joint={joint}
            groutId={grout.id}
            onPattern={choosePattern}
            onDir={setDir}
            onStart={setStart}
            onJoint={setJoint}
            onGrout={setGroutId}
          />
        )}
        {step === 3 && (
          <SummaryStep e={est} brand={brand} grout={grout} spare={spare} showCuts={showCuts} onSpare={setSpare} onShowCuts={setShowCuts} />
        )}
      </main>

      <footer className="footer">
        <div className="sum">
          <b>{T.baht(est.totalThb)}</b>
          <span>
            {T.boxes(est.boxes)} {product.name}
          </span>
        </div>
        <button type="button" className="primary" onClick={onFooter}>
          {step < 3 ? T.steps[3] : T.addToCart}
        </button>
      </footer>
      {toast && (
        <div role="status" style={{ position: 'fixed', left: '50%', bottom: 'calc(var(--footer-h) + 12px)', transform: 'translateX(-50%)', background: 'var(--c-ink)', color: 'var(--c-on-navy)', padding: '10px 16px', borderRadius: 'var(--r-md)', fontSize: 'var(--fs-sm)' }}>
          {toast}
        </div>
      )}
    </div>
  );
}
