// made by scripts/sync-rail-system.mjs
export interface Piece { code: string; pieceId: string; pos: [number, number, number]; addRotY?: number; rotZ?: number;
  scaleLen?: number; scaleY?: number; centerY?: boolean; mirrorY?: boolean; mirrorZ?: boolean; jointLen?: number; fitTo?: string;
  endOff?: Record<string, number[]> }
export interface Seg { o: number; slope: number; parts: Piece[] }
