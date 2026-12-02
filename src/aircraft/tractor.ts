import type { Aircraft } from './types.ts';
export const tractor: Aircraft = {
  id: 'tractor', name: 'Air Tractor AT-802', type: 'Agricultural turboprop', paint: '#f4b52f',
  description: 'A big-winged taildragger built for low passes and short grass strips.',
  length: 10.96, span: 18.06, area: 37.25, empty: 2950, maxMass: 7257, payload: 1340, fuel: 980,
  engine: { kind: 'prop', power: 1007000, positions: [[0, .28, -3.55]], spool: 1.2, burn: .106 },
  aero: { cl0: .31, liftSlope: 5.3, cd0: .036, induced: .061, stall: 17,
    deflection: [26, 28, 27], inertia: [16800, 30000, 22500], stability: [.68, .26, .08], authority: [.68, .37, .31], damping: [2.4, 1.3, .7] },
  flaps: [0, 10, 20, 30], speeds: { limit: 105, mach: .5, cruise: 75, approach: 40 },
  gear: { fixed: true, height: 1.46, pitch: 8, wheels: [
    {position: [-1.7,-1.23,-.83],radius: .48}, {position: [1.7,-1.23,-.83],radius: .48}, {position:[0,-.55,4.35],radius:.28,steering:-.52}
  ]}, g: [-1.5, 3.8], cg: [0, -.10, .12]
};
