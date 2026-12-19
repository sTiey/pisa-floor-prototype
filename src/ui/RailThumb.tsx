import { stairOf } from '../engine/stair';
import { balconyFloor, balconyRuns } from '../rail/balcony';
import { balconyOfShape, stairOfShape, STAIR_RAILS, type BalconyRailShape, type RailKind, type RailLook, type RailShape, type StairRailShape } from '../rail/design';
import { PLAIN } from '../rail/parts';
import COLORS from '../vendor/railSystem/data/colors.json';

/*
 * Small drawings of a rail, made from the same numbers the 3D is (no pictures to keep in step): a shape seen from
 * above, its steps or floor with the rail along it; a design's own handrail, pickets and colours from the side.
 */

const stairShape = (s: RailShape): s is StairRailShape => (STAIR_RAILS as string[]).includes(s);

/** A shape from above. */
export function ShapePlan({ shape }: { shape: RailShape }) {
  const PAD = 90;
  if (stairShape(shape)) {
    const p = stairOf({ kind: 'stair', rail: { ...stairOfShape(shape), lengths: shape === 'I_STAIR' ? [200] : shape === 'OPEN_WELL' ? [130, 100, 130] : shape === 'L_STAIR' ? [130, 130] : [140, 34, 140] } })!;
    // up the page, so the five read alike
    const pts = (q: { x: number; y: number }[]) => q.map((v) => `${v.x.toFixed(0)},${(p.d - v.y).toFixed(0)}`).join(' ');
    return (
      <svg className="shape-plan" viewBox={`${-PAD} ${-PAD} ${p.w + 2 * PAD} ${p.d + 2 * PAD}`} aria-hidden="true">
        {p.steps.map((s, i) => (
          <polygon key={i} points={pts(s.poly ?? [{ x: s.x0, y: s.y0 }, { x: s.x1, y: s.y0 }, { x: s.x1, y: s.y1 }, { x: s.x0, y: s.y1 }])} />
        ))}
        <polyline points={pts(p.rail)} />
      </svg>
    );
  }
  const rail = balconyOfShape(shape as BalconyRailShape), f = balconyFloor(rail);
  return (
    <svg className="shape-plan" viewBox={`${-PAD} ${-PAD - 160} ${f.w + 2 * PAD} ${f.d + 2 * PAD + 160}`} aria-hidden="true">
      <rect x={0} y={0} width={f.w} height={f.d} />
      <line className="wall" x1={-PAD} x2={f.w + PAD} y1={-80} y2={-80} />
      {balconyRuns(rail).map((r) => (
        <line key={r.run} className="rail" x1={r.a.x} y1={r.a.y} x2={r.b.x} y2={r.b.y} />
      ))}
    </svg>
  );
}

type Code = keyof typeof COLORS.colors;
const hexOf = (code: string) => COLORS.colors[code as Code]?.hex ?? '#4b4b50';
const accentOf = (code: string) => COLORS.colors[code as Code]?.accent_hex ?? hexOf(code);

/** A stretch of a design's rail from the side, in its own colours; a stair's on its slope. */
export function RailSide({ look, kind }: { look: RailLook; kind: RailKind }) {
  const W = 150, H = 96, x0 = 14, x1 = W - 14, top = 28, bottom = 70, n = 9;
  const slope = kind === 'stair' ? -0.17 : 0;
  const at = (x: number, y: number) => y + (x - W / 2) * slope;
  const pats = look.patterns.filter((p) => p.id !== 'NONE'), c = look.colors, post = look.pillarSize === '3' ? 6 : 4;
  return (
    <svg className="rail-side" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      {Array.from({ length: n }, (_, i) => {
        const x = x0 + ((x1 - x0) * (i + 1)) / (n + 1), p = pats[i % Math.max(1, pats.length)];
        const a = at(x, top), b = at(x, bottom);
        return p && p.id !== PLAIN ? (
          <g key={i} fill="none" stroke={hexOf(c.picket)} strokeWidth="1.6">
            <ellipse cx={x} cy={(a + b) / 2} rx="4.6" ry={(b - a) / 2} />
            <line x1={x - 5.4} x2={x + 5.4} y1={(a + b) / 2} y2={(a + b) / 2} stroke={accentOf(c.picket)} strokeWidth="3" />
          </g>
        ) : (
          <line key={i} x1={x} x2={x} y1={a} y2={b} stroke={hexOf(c.picket)} strokeWidth="2" />
        );
      })}
      <line x1={x0} x2={x1} y1={at(x0, bottom)} y2={at(x1, bottom)} stroke={hexOf(c.botRail)} strokeWidth="3" />
      {[x0, x1].map((x) => (
        <g key={x}>
          <line x1={x} x2={x} y1={at(x, top) - 4} y2={at(x, bottom) + 10} stroke={hexOf(c.post)} strokeWidth={post} />
          {look.postCap !== 'NONE' && <circle cx={x} cy={at(x, top) - 7} r={post * 0.7} fill={hexOf(c.post)} />}
        </g>
      ))}
      <line x1={x0} x2={x1} y1={at(x0, top)} y2={at(x1, top)} stroke={hexOf(c.topRail)} strokeWidth={look.handrail.startsWith('3') ? 7 : 5} strokeLinecap="round" />
    </svg>
  );
}
