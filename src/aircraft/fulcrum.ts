import type { Aircraft } from './types.ts';
export const fulcrum: Aircraft = {
  id: 'fulcrum', name: 'MiG-29 Fulcrum', type: 'Twin-engine fighter', paint: '#839792',
  description: 'Fast roll response, twin afterburners and the thrust to pass Mach 1 in level flight.',
  length: 17.32, span: 11.36, area: 38, empty: 11000, maxMass: 18480, payload: 1150, fuel: 4365,
  engine: { kind: 'fighter', power: 50400, afterburn: 81300, positions: [[-1.06,-.29,4.2],[1.06,-.29,4.2]], spool: 1.9, burn: 1.13 },
  aero: { cl0: .18, liftSlope: 4.65, cd0: .019, induced: .079, stall: 24,
    deflection: [30, 27, 38], inertia: [111000, 157000, 41400], stability: [.56, .28, .054], authority: [.92, .32, .52], damping: [1.45, 1.04, .52] },
  flaps: [0, 12, 24], speeds: { limit: 395, mach: 2.26, cruise: 231, approach: 77 },
  gear: { fixed: false, height: 1.79, pitch: 0, wheels: [
    {position:[-1.65,-1.59,1.43],radius:.39}, {position:[1.65,-1.59,1.43],radius:.39}, {position:[0,-1.67,-4.65],radius:.31,steering:.50}
  ]}, g: [-3, 9], cg: [0,-.07,.05]
};
