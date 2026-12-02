import type { Aircraft } from './types.ts';
export const boeing: Aircraft = {
  id: 'boeing', name: 'Boeing 737-800', type: 'Passenger jet', paint: '#126b79',
  description: 'A swept-wing airliner that rewards careful energy management and a stabilised approach.',
  length: 39.5, span: 35.8, area: 124.6, empty: 41413, maxMass: 79015, payload: 12000, fuel: 20890,
  engine: {kind:'jet', power:121400, reverse:true, positions:[[-5.65,-1.26,-3],[5.65,-1.26,-3]], spool:4.15, burn:1.55},
  aero: { cl0: .23, liftSlope: 5.55, cd0: .024, induced: .055, stall: 16.5,
    deflection: [22, 24, 21], inertia: [4000000, 5650000, 2150000], stability: [.88, .47, .12], authority: [.66, .36, .27], damping: [3.0, 1.7, .91] },
  flaps: [0, 1, 5, 10, 15, 25, 30, 40], speeds: {limit:175,mach:.82,cruise:215,approach:74},
  gear: { fixed: false, height: 3.24, pitch: 0, wheels: [
    {position:[-2.85,-2.83,1.55],radius:.65}, {position:[2.85,-2.83,1.55],radius:.65}, {position:[0,-3.02,-13.6],radius:.46,steering:.49}
  ]}, g:[-1,2.5],cg:[0,-.13,.20]
};
