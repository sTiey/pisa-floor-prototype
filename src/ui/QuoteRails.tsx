import { bbox } from '../engine/geometry';
import { stairOf } from '../engine/stair';
import type { Plan } from '../plan/types';
import { railPieces } from '../plan/rails';
import type { RailLook } from '../rail/design';
import { standsIn } from '../rail/parts';
import { fmt, T } from '../text';
import COLORS from '../vendor/railSystem/data/colors.json';
import THEMES from '../vendor/railSystem/data/themes.json';

/** A rail's colours by the name Pisa gives the set; mixed by hand: each part's code. */
function colorNames(c: RailLook['colors']): string {
  const set = THEMES.themes.find((t) => t.top_rail === c.topRail && t.bot_rail === c.botRail && t.picket === c.picket && t.post === c.post);
  return set ? set.name : [...new Set([c.topRail, c.botRail, c.picket, c.post])].join(' · ');
}
const chips = (c: RailLook['colors']) => {
  const all = COLORS.colors as Record<string, { hex: string }>;
  return [...new Set([c.topRail, c.botRail, c.picket, c.post].map((k) => all[k]?.hex).filter(Boolean))];
};

/**
 * The stairs' and balconies' rails (spec 2026-12-19 stair-balcony §7): each in the finished room, as one standing
 * there sees it, then what it is. No price: the sum says it is without them.
 */
export function QuoteRails({ plan, eyes }: { plan: Plan; eyes: Record<string, string> }) {
  const pieces = railPieces(plan);
  if (!pieces.length) return null;
  return (
    <section className="quote-section quote-rails">
      <h2>{T.rail.section}</h2>
      {pieces.map(({ id, kind, room, rail, stair }) => {
        const what = kind === 'stair' ? T.obstacleKinds.stair : T.balcony;
        const look = rail?.look, steps = stair && stairOf(stair)?.steps, b = bbox(room.poly), q = T.rail.q;
        const rows: [string, string][] = [
          ...(rail ? [[q.lengths, `${T.rail.sizes(rail.lengths)}${rail.lengths.length > 1 ? ` (${q.total(fmt(rail.lengths.reduce((t, n) => t + n, 0) / 100))})` : ''}`] as [string, string]] : []),
          ...(look
            ? ([
                [q.rail, q.railValue(look.handrail, look.spec, look.pillarSize)],
                [q.pickets, look.patterns.filter((p) => p.id !== 'NONE').map((p) => p.id).join(' + ') || q.none],
                [q.colors, colorNames(look.colors)],
                [q.made, T.rail.made[look.designMode]],
              ] as [string, string][])
            : []),
          steps
            ? [q.stairs, q.stairsValue(steps.length, fmt(steps[steps.length - 1].top / 1000), fmt((rail && 'widthMm' in rail ? rail.widthMm : stair!.stair?.widthMm ?? 0) / 1000))]
            : [q.floor, `${fmt((b.maxX - b.minX) / 1000)} × ${fmt((b.maxY - b.minY) / 1000)} ${T.metre}`],
        ];
        return (
          <div key={id} className="quote-rail">
            {eyes[id] && <img src={eyes[id]} alt={what} />}
            <div className="quote-rail-text">
              <p className="quote-tile-brand">{kind === 'stair' ? T.rail.inRoom(what, room.name) : room.name}</p>
              <h3>{[rail ? T.rail.shapes[rail.shape] : what, rail?.name].filter(Boolean).join(' · ')}</h3>
              {look && (
                <span className="quote-rail-colors" aria-hidden="true">
                  {chips(look.colors).map((h) => (
                    <i key={h} style={{ backgroundColor: h }} />
                  ))}
                </span>
              )}
              <dl>
                {rows.map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              {look && standsIn(look, kind) && <p className="quote-rail-note">{T.rail.standsIn}</p>}
            </div>
          </div>
        );
      })}
    </section>
  );
}
