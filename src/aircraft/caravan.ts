import type { Aircraft } from './types.ts';
export const caravan: Aircraft = {
  id: 'caravan', name: 'Cessna 208 Grand Caravan', type: 'Utility turboprop', paint: '#d34a2d',
  description: 'A forgiving high-wing utility aircraft for coastal routes and backcountry strips.',
  length: 12.67, span: 15.88, area: 26.0, empty: 2409, maxMass: 3995, payload: 480, fuel: 1019,
  engine: { kind: 'prop', power: 647000, positions: [[0,.22,-4.95]], spool: 1.55, burn: .071 },
  aero: { cl0: .32, liftSlope: 5.4, cd0: .031, induced: .058, stall: 16,
    deflection: [25, 30, 22], inertia: [14000, 23500, 15800], stability: [.85, .39, .14], authority: [.66, .32, .25], damping: [3.15, 1.65, .86] },
  flaps: [0, 10, 20, 30], speeds: { limit: 90, mach: .45, cruise: 80, approach: 44 },
  gear: { fixed: true, height: 1.65, pitch: 0, wheels: [
    {position:[-1.72,-1.43,.88],radius:.39}, {position:[1.72,-1.43,.88],radius:.39}, {position:[0,-1.49,-3.39],radius:.34,steering:.58}
  ]}, g: [-1.5, 3.8], cg: [0,-.09,.02]
};
