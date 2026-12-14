import { allowedPatterns } from '../engine/layout';
import type { PatternId } from '../engine/types';
import type { FormulaSet } from './formula';
import type { Accessory, AccessoryKind, Product, Supplies } from './types';

export interface EffectiveRules {
  jointMm: number;
  sparePercent: number;
  patterns: PatternId[];
  wastePercent: Record<PatternId, number>;
  diagonalExtraWaste: number;
  accessory(kind: AccessoryKind): Accessory | undefined;
}

/** Product rule beats the shop's formula set for its material type; accessories: the product's, then the shop's. */
export function effectiveRules(p: Product, f: FormulaSet, s: Supplies): EffectiveRules {
  const pr = p.rules ?? {};
  const allowed = allowedPatterns(p.tile);
  return {
    jointMm: pr.jointMm ?? p.recommendedJointMm,
    sparePercent: pr.sparePercent ?? f.sparePercent,
    patterns: pr.patterns ? allowed.filter((x) => pr.patterns!.includes(x)) : allowed,
    wastePercent: { ...f.wastePercent, ...pr.wastePercent } as Record<PatternId, number>,
    diagonalExtraWaste: f.diagonalExtraWaste,
    accessory: (kind) => pr.accessories?.find((a) => a.kind === kind) ?? s.accessories.find((a) => a.kind === kind),
  };
}
