export type Point = readonly [number, number, number];
export interface Gear {
  position: Point;
  radius: number;
  steering?: number;
}
export interface Aircraft {
  id: string;
  name: string;
  type: string;
  description: string;
  paint: string;
  length: number;
  span: number;
  area: number;
  empty: number;
  maxMass: number;
  payload: number;
  fuel: number;
  engine: {
    kind: 'prop' | 'jet' | 'fighter';
    piston?: boolean;
    power: number;
    afterburn?: number;
    thrustVectoring?: boolean;
    reverse?: boolean;
    positions: Point[];
    spool: number;
    burn: number;
  };
  aero: {
    cl0: number; liftSlope: number; cd0: number; induced: number; stall: number;
    deflection: Point; inertia: Point; stability: Point; authority: Point; damping: Point;
  };
  flaps: number[];
  speeds: { limit: number; mach: number; cruise: number; approach: number };
  gear: { fixed: boolean; height: number; pitch: number; wheels: Gear[] };
  g: [number, number];
  cg: Point;
}
