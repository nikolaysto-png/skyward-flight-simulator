import type { Aircraft } from './types.ts';
export const globemaster: Aircraft = {
  id: 'globemaster', name: 'C-17 Globemaster III', type: 'Heavy cargo jet', paint: '#8b9590',
  description: 'Four engines, a high wing and substantial inertia, with strong lift at approach speeds.',
  length: 53.0, span: 51.8, area: 353, empty: 128100, maxMass: 265350, payload: 31000, fuel: 82000,
  engine: {kind:'jet', power:180000, reverse:true, positions:[[-14.5,-.35,-1],[-7.6,.15,-3],[7.6,.15,-3],[14.5,-.35,-1]], spool:4.7, burn:2.29},
  aero: { cl0: .34, liftSlope: 5.65, cd0: .035, induced: .055, stall: 19,
    deflection: [24, 27, 23], inertia: [19000000, 25800000, 11500000], stability: [.92, .55, .16], authority: [.72, .43, .28], damping: [3.4, 1.95, .98] },
  flaps: [0, 10, 20, 30, 40], speeds: {limit:170,mach:.82,cruise:210,approach:69},
  gear: { fixed:false,height:4.28,pitch:0,wheels:[
    {position:[-3.1,-3.94,.6],radius:.68}, {position:[3.1,-3.94,.6],radius:.68},
    {position:[-3.1,-3.94,2.6],radius:.68}, {position:[3.1,-3.94,2.6],radius:.68},
    {position:[0,-4.02,-17],radius:.59,steering:.46}
  ]},g:[-1,2.65],cg:[0,-.20,.31]
};
