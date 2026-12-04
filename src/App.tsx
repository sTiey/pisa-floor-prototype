import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { brandOf, products } from './catalog/demo';
import { effectiveRules } from './catalog/rules';
import type { Look, Product } from './catalog/types';
import { quoteFromArea, quoteFromLayout } from './engine/estimate';
import { bbox, rectRoom } from './engine/geometry';
import { layoutRoom } from './engine/layout';
import { buildRegion, quadFromSides, templateParts, unionParts, wallsOf } from './engine/region';
import type { FloorRegion, PatternId, Polygon } from './engine/types';
import { discardsWork, enterDetail, newProject, newRoomShape, resizeTemplate, roomOutline, roomRegion, wallsPolygon, type Room } from './project/model';
import { loadProject, saveProject } from './project/storage';
import type { FloorScene, ViewMode } from './render/scene';
import { T } from './text';
import { DimEditor } from './ui/DimEditor';
import { DimOverlay } from './ui/DimOverlay';
import { ObstacleList } from './ui/ObstacleList';
import { angleFor, dirOptions, PatternStep } from './ui/PatternStep';
import { AngleEditor, CornerOverlay } from './ui/CornerOverlay';
import { addTargets, newPartOnWall, partDims, wallDims } from './ui/roomDims';
import { QuotePage } from './ui/QuotePage';
import { RoomStep, type Mode } from './ui/RoomStep';
import { SummaryStep } from './ui/SummaryStep';
import { TileStep } from './ui/TileStep';
import { Viewer } from './ui/Viewer';

const DEFAULT_GROUT: Record<Look, string> = { wood: 'brown', stone: 'white', plain: 'light-grey' };

export default function App() {
  const [project, setProject] = useState(() => loadProject(localStorage) ?? newProject());
  const [step, setStep] = useState(0);
  const [view, setView] = useState<ViewMode>('room');
  const [showCuts, setShowCuts] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [editingAngle, setEditingAngle] = useState<number | null>(null);
  const [addMode, setAddMode] = useState(false);
  const [fitKey, setFitKey] = useState(0);
  const [hintSeen, setHintSeen] = useState(false);
  const [quoteShot, setQuoteShot] = useState<string | null | undefined>(undefined);
  const sceneRef = useRef<FloorScene | null>(null);
  const refit = () => setFitKey((k) => k + 1);

  useEffect(() => saveProject(localStorage, project), [project]);

  const room = project.rooms[project.activeRoom];
  const updateRoom = (f: (r: Room) => Room) =>
    setProject((p) => ({ ...p, updatedAt: new Date().toISOString(), rooms: p.rooms.map((r, i) => (i === p.activeRoom ? f(r) : r)) }));
  const fin = room.finish;
  const setFinish = (patch: Partial<Room['finish']>) => updateRoom((r) => ({ ...r, finish: { ...r.finish, ...patch } }));

  const product = products.find((p) => p.id === fin.productId) ?? products[0];
  const brand = brandOf(product);
  const grout = brand.groutColors.find((g) => g.id === fin.groutId) ?? brand.groutColors[0];

  // The floor to show and count. Area-only rooms show a square of the same area.
  const regionRes = useMemo(() => roomRegion(room), [room]);
  const { region, outline, error, areaOnly } = useMemo((): { region: FloorRegion; outline: Polygon; error?: string; areaOnly?: { areaM2: number; perimeterM: number } } => {
    if ('region' in regionRes) {
      const o = roomOutline(room);
      return { region: regionRes.region, outline: 'error' in o ? regionRes.region.outer : o };
    }
    if ('areaM2' in regionRes) {
      const side = Math.sqrt(regionRes.areaM2) * 1000;
      const sq = rectRoom(side, side);
      return { region: buildRegion(sq, [], []), outline: sq, areaOnly: regionRes };
    }
    // a detached added part: show the template alone and say why
    const s = room.shape.mode === 'parts' ? room.shape : newRoomShape();
    const fallback = s.mode === 'parts' ? unionParts(templateParts(s.template, s.dims)) : { error: 'empty' as const };
    const o = 'outer' in fallback ? fallback.outer : rectRoom(4200, 3400);
    return { region: buildRegion(o, room.obstacles, room.doors), outline: o, error: T.disjoint };
  }, [regionRes, room]);

  const b = bbox(region.outer);
  const roomWider = b.maxX - b.minX >= b.maxY - b.minY;
  const angleDeg = angleFor(fin.pattern, fin.dir, roomWider);
  const params = useMemo(
    () => ({ tile: product.tile, jointMm: fin.jointMm, pattern: fin.pattern, angleDeg, start: fin.start, seed: 11 }),
    [product.tile, fin.jointMm, fin.pattern, angleDeg, fin.start],
  );
  const input = useDeferredValue({ region, outline, params });
  const layout = useMemo(() => layoutRoom(input.region, input.params), [input]);
  const opts = { jointMm: fin.jointMm, sparePercent: fin.sparePercent, pattern: fin.pattern, angleDeg };
  const quote = areaOnly
    ? quoteFromArea(areaOnly.areaM2, areaOnly.perimeterM, product, brand, room.site, opts)
    : quoteFromLayout(input.region, layout, product, brand, room.site, opts);

  const chooseProduct = (p: Product) => {
    const r = effectiveRules(p, brandOf(p));
    setFinish({
      productId: p.id,
      jointMm: r.jointMm,
      sparePercent: r.sparePercent,
      pattern: r.patterns.includes(fin.pattern) ? fin.pattern : r.patterns.includes('offset-third') && p.look === 'wood' ? 'offset-third' : r.patterns[0],
      ...(p.look !== product.look ? { groutId: DEFAULT_GROUT[p.look] } : {}),
    });
  };
  const choosePattern = (id: PatternId) => setFinish({ pattern: id, ...(dirOptions(product, id).includes(fin.dir) ? {} : { dir: 'along' }) });

  // ---- room sizes edited on the 3D view or in the form
  const wallsInfo = useMemo(() => {
    if (room.shape.mode !== 'walls') return null;
    const wp = wallsPolygon(room.shape);
    const w = room.shape.walls;
    const n = w.length;
    const lengths = w.map((x) => x.lengthMm);
    return {
      poly: wp.poly,
      lengths,
      angles: w.map((_, i) => 180 - w[(i - 1 + n) % n].turnDeg),
      gapMm: wp.gapMm,
      mismatchMm: n === 4 ? Math.max(Math.abs(lengths[0] - lengths[2]), Math.abs(lengths[1] - lengths[3])) : 0,
      diagonalMm: n === 4 ? Math.hypot(wp.poly[2].x - wp.poly[0].x, wp.poly[2].y - wp.poly[0].y) : 0,
    };
  }, [room.shape]);
  const dims = wallsInfo ? wallDims(wallsInfo.poly, wallsInfo.lengths) : partDims(room);
  const editDef = dims.find((d) => d.key === editing);
  const rangeOf = (key: string): [number, number] => {
    if (room.shape.mode !== 'parts') return [300, 30000];
    const { w, d } = room.shape.dims;
    if (key === 'w' || key === 'd') return [600, 30000];
    if (key === 'a') return [300, w - 300];
    if (key === 'b') return [300, d - 300];
    if (key.endsWith('offset')) return [0, 20000];
    return [300, 20000];
  };
  const setAngle = (i: number, deg: number) =>
    updateRoom((r) => {
      if (r.shape.mode !== 'walls') return r;
      const n = r.shape.walls.length;
      const walls = r.shape.walls.map((w, j) => (j === (i - 1 + n) % n ? { ...w, turnDeg: 180 - deg } : w));
      return { ...r, shape: { ...r.shape, walls } };
    });
  const setDim = (key: string, mm: number) =>
    updateRoom((r) => {
      const wm = /^wall(\d+)$/.exec(key);
      if (wm && r.shape.mode === 'walls') {
        const walls = r.shape.walls.map((w, j) => (j === Number(wm[1]) ? { ...w, lengthMm: mm } : w));
        return { ...r, shape: { ...r.shape, walls } };
      }
      if (r.shape.mode !== 'parts') return r;
      const m = /^e(\d+)(len|depth|offset)$/.exec(key);
      if (m) {
        const extra = r.shape.extra.map((e, i) => (i === Number(m[1]) ? { ...e, [m[2]]: mm } : e));
        return { ...r, shape: { ...r.shape, extra } };
      }
      return resizeTemplate(r, { ...r.shape.dims, [key]: mm });
    });
  const setMode = (m: Mode) => {
    if (m === room.shape.mode) return;
    if (discardsWork(room, m) && !window.confirm(m === 'walls' ? T.detailWarn : T.discardWarn)) return;
    if (m === 'walls') {
      updateRoom((r) => enterDetail(r));
    } else if (m === 'area') updateRoom((r) => ({ ...r, shape: { mode: 'area', areaM2: Math.round(quote.areaM2 * 100) / 100 || 12 } }));
    else updateRoom((r) => ({ ...r, shape: newRoomShape() }));
    setEditing(null);
    setAddMode(false);
    refit();
  };

  const onFooter = () => {
    if (step < 3) setStep(3);
    else setQuoteShot(sceneRef.current?.snapshot() ?? null);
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
        <Viewer
          room={input.outline}
          region={input.region}
          obstacles={areaOnly ? [] : room.obstacles}
          doors={areaOnly ? [] : room.doors}
          layout={layout}
          product={product}
          groutHex={grout.hex}
          showCuts={showCuts}
          view={view}
          fitKey={fitKey}
          overlay={(scene) => {
            sceneRef.current = scene;
            return areaOnly ? null : (
              <>
              {wallsInfo && !addMode && (
                <CornerOverlay
                  scene={scene}
                  poly={wallsInfo.poly}
                  angles={wallsInfo.angles}
                  active={editingAngle}
                  onPick={(i) => {
                    setEditing(null);
                    setEditingAngle(i);
                  }}
                />
              )}
              <DimOverlay
                scene={scene}
                dims={dims}
                active={editing}
                onPick={(k) => {
                  setEditingAngle(null);
                  setEditing(k);
                  setHintSeen(true);
                }}
                targets={addMode ? addTargets(outline) : undefined}
                onTarget={(edge) => {
                  const a = outline[edge], bb = outline[(edge + 1) % outline.length];
                  updateRoom((r) => (r.shape.mode === 'parts' ? { ...r, shape: { ...r.shape, extra: [...r.shape.extra, newPartOnWall(a, bb)] } } : r));
                  setAddMode(false);
                  refit();
                }}
              />
              </>
            );
          }}
        />
        <span className="badge-sim">{T.simulated}</span>
        {!hintSeen && !editing && !addMode && !areaOnly && room.shape.mode === 'parts' && <p className="viewer-hint">{T.dimHint}</p>}
        {wallsInfo && editingAngle !== null ? (
          <AngleEditor
            label={T.cornerN(editingAngle + 1)}
            deg={wallsInfo.angles[editingAngle] ?? 90}
            onChange={(d) => setAngle(editingAngle, d)}
            onDone={() => {
              setEditingAngle(null);
              refit();
            }}
          />
        ) : editDef ? (
          <DimEditor
            label={editDef.label}
            valueMm={editDef.valueMm}
            minMm={rangeOf(editDef.key)[0]}
            maxMm={rangeOf(editDef.key)[1]}
            onChange={(mm) => setDim(editDef.key, mm)}
            onDone={() => {
              setEditing(null);
              refit();
            }}
          />
        ) : (
          <div className="viewer-tools">
            <div className="seg" role="group" aria-label="มุมมอง">
              {(['room', 'top'] as ViewMode[]).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => {
                    setView(v);
                    refit();
                  }}
                >
                  {v === 'room' ? T.viewRoom : T.viewTop}
                </button>
              ))}
            </div>
            <button type="button" className="pill-btn" aria-pressed={showCuts} onClick={() => setShowCuts(!showCuts)}>
              {showCuts ? T.hideCuts : T.showCuts}
            </button>
          </div>
        )}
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
          <RoomStep
            room={room}
            areaM2={quote.areaM2}
            error={error}
            addMode={addMode}
            onMode={setMode}
            onTemplate={(t) => {
              updateRoom((r) => (r.shape.mode === 'parts' ? { ...r, shape: { ...r.shape, template: t } } : r));
              refit();
            }}
            onDim={(k, mm) => {
              setDim(k, mm);
              refit();
            }}
            onRemovePart={(i) => updateRoom((r) => (r.shape.mode === 'parts' ? { ...r, shape: { ...r.shape, extra: r.shape.extra.filter((_, j) => j !== i) } } : r))}
            onAddMode={setAddMode}
            onArea={(m2) => updateRoom((r) => ({ ...r, shape: { mode: 'area', areaM2: m2 } }))}
            onSite={(site) => updateRoom((r) => ({ ...r, site }))}
            walls={wallsInfo ? { count: wallsInfo.lengths.length, gapMm: wallsInfo.gapMm, mismatchMm: wallsInfo.mismatchMm, diagonalMm: wallsInfo.diagonalMm } : undefined}
            onDiagonal={(mm) => {
              if (!wallsInfo || wallsInfo.lengths.length !== 4) return false;
              const q = quadFromSides(wallsInfo.lengths as [number, number, number, number], mm);
              if ('error' in q) return false;
              updateRoom((r) => (r.shape.mode === 'walls' ? { ...r, shape: { ...r.shape, walls: wallsOf(q) } } : r));
              return true;
            }}
            more={
              areaOnly ? null : (
                <ObstacleList
                  outline={outline}
                  obstacles={room.obstacles}
                  doors={room.doors}
                  onObstacles={(obstacles) => updateRoom((r) => ({ ...r, obstacles }))}
                  onDoors={(doors) => updateRoom((r) => ({ ...r, doors }))}
                />
              )
            }
            onRestart={() => {
              updateRoom((r) => ({ ...r, shape: newRoomShape(), doors: [], obstacles: [] }));
              setEditing(null);
              setEditingAngle(null);
              refit();
            }}
          />
        )}
        {step === 1 && <TileStep product={product} onProduct={chooseProduct} />}
        {step === 2 && (
          <PatternStep
            product={product}
            brand={brand}
            pattern={fin.pattern}
            dir={fin.dir}
            roomWider={roomWider}
            start={fin.start}
            joint={fin.jointMm}
            groutId={grout.id}
            onPattern={choosePattern}
            onDir={(dir) => setFinish({ dir })}
            onStart={(start) => setFinish({ start })}
            onJoint={(jointMm) => setFinish({ jointMm })}
            onGrout={(groutId) => setFinish({ groutId })}
          />
        )}
        {step === 3 && (
          <SummaryStep
            error={error}
            q={quote}
            brand={brand}
            grout={grout}
            spare={fin.sparePercent}
            showCuts={showCuts}
            onSpare={(sparePercent) => setFinish({ sparePercent })}
            onShowCuts={setShowCuts}
          />
        )}
      </main>

      <footer className="footer">
        <div className="sum">
          <b>{T.baht(quote.totals.all)}</b>
          <span>
            {T.boxes(quote.boxes)} {product.name}
          </span>
        </div>
        <button type="button" className="primary" onClick={onFooter} disabled={step === 3 && !!error}>
          {step < 3 ? T.steps[3] : T.requestQuote}
        </button>
      </footer>
      {quoteShot !== undefined && (
        <QuotePage
          q={quote}
          product={product}
          brand={brand}
          grout={grout}
          outline={outline}
          holes={areaOnly ? [] : region.holes}
          layout={areaOnly ? null : layout}
          snapshot={quoteShot}
          onClose={() => setQuoteShot(undefined)}
        />
      )}
    </div>
  );
}
