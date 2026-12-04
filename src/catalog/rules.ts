import { allowedPatterns } from '../engine/layout';
import type { PatternId } from '../engine/types';
import type { Accessory, AccessoryKind, Brand, Product } from './types';

/** Used when neither the product nor the brand sets a rule. Waste by pattern from the Thai calculators in the report. */
export const PLATFORM_DEFAULTS = {
  sparePercent: 5,
  wastePercent: {
    straight: 10,
    'offset-half': 12,
    'offset-third': 12,
    'offset-random': 10,
    herringbone: 18,
    basketweave: 12,
  } as Record<PatternId, number>,
};

/** Extra waste for any pattern laid on the diagonal (45 degrees). */
export const DIAGONAL_EXTRA_WASTE = 5;

export interface EffectiveRules {
  jointMm: number;
  sparePercent: number;
  patterns: PatternId[];
  wastePercent: Record<PatternId, number>;
  accessory(kind: AccessoryKind): Accessory | undefined;
}

/** Product rule beats brand rule beats platform default. */
export function effectiveRules(p: Product, b: Brand): EffectiveRules {
  const pr = p.rules ?? {};
  const br = b.rules ?? {};
  const allowed = allowedPatterns(p.tile);
  const wanted = pr.patterns ?? br.patterns;
  return {
    jointMm: pr.jointMm ?? br.jointMm ?? p.recommendedJointMm,
    sparePercent: pr.sparePercent ?? br.sparePercent ?? PLATFORM_DEFAULTS.sparePercent,
    patterns: wanted ? allowed.filter((x) => wanted.includes(x)) : allowed,
    wastePercent: { ...PLATFORM_DEFAULTS.wastePercent, ...br.wastePercent, ...pr.wastePercent } as Record<PatternId, number>,
    accessory: (kind) =>
      pr.accessories?.find((a) => a.kind === kind) ?? br.accessories?.find((a) => a.kind === kind) ?? b.accessories.find((a) => a.kind === kind),
  };
}
