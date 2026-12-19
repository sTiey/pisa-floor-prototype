import type { ProductInput } from './backoffice';
import { settle } from './kindForm';
import type { Product } from './types';

/** What a shop types in, as the product the app and the check see: its kind's own figures put in (kindForm.ts). */
export function productFromInput(typed: ProductInput, id = 'form', brandId = 'form'): Product {
  const i = settle(typed);
  return {
    id,
    brandId,
    code: i.code.trim(),
    name: i.name.trim(),
    materialType: i.materialType,
    usedOn: i.usedOn,
    look: i.look,
    tile: { lengthMm: i.lengthMm, widthMm: i.widthMm },
    thicknessMm: i.thicknessMm,
    pcsPerBox: i.pcsPerBox,
    m2PerBox: i.m2PerBox,
    priceThb: i.priceThb,
    priceUnit: i.priceUnit,
    rectified: i.rectified,
    finish: i.finish,
    faces: i.faces,
    recommendedJointMm: i.jointMm,
    texture: i.texture ?? { kind: 'cement', base: '#cccccc', spread: 0 },
    ...(i.pack ? { pack: i.pack } : {}),
    ...(i.relief ? { relief: i.relief } : {}),
  };
}

/** A product back into the shop's form. */
export function inputFromProduct(p: Product, brandName: string): ProductInput {
  return {
    code: p.code,
    name: p.name,
    brandName,
    materialType: p.materialType,
    usedOn: p.usedOn,
    look: p.look,
    lengthMm: p.tile.lengthMm,
    widthMm: p.tile.widthMm,
    thicknessMm: p.thicknessMm,
    pcsPerBox: p.pcsPerBox,
    m2PerBox: p.m2PerBox,
    priceThb: p.priceThb,
    priceUnit: p.priceUnit,
    rectified: p.rectified,
    finish: p.finish,
    faces: p.faces,
    jointMm: p.recommendedJointMm,
    texture: p.texture,
    ...(p.pack ? { pack: p.pack } : {}),
    ...(p.relief ? { relief: p.relief } : {}),
  };
}
