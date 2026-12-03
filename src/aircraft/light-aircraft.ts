import type { Aircraft } from './types.ts';

// Distances are metres, masses are kilograms and propeller power is watts per engine.
export const skyhawk: Aircraft = {
  id: 'skyhawk', name: 'Cessna 172 Skyhawk', type: 'Piston trainer', paint: '#2667a1',
  description: 'A strut-braced high wing and gentle controls make this four-seat trainer an easy way to learn the circuit.',
  length: 8.28, span: 11, area: 16.17, empty: 762, maxMass: 1157, payload: 175, fuel: 144,
  engine: { kind: 'prop', piston: true, power: 134200, positions: [[0, .12, -2.55]], spool: .65, burn: .010 },
  aero: { cl0: .32, liftSlope: 5.3, cd0: .028, induced: .051, stall: 16,
    deflection: [26, 28, 22], inertia: [2400, 3400, 1550], stability: [.82,.4,.14], authority: [.7,.34,.26], damping: [3,1.6,.88] },
  flaps: [0,10,20,30], speeds: { limit: 84, mach: .35, cruise: 60, approach: 33 },
  gear: { fixed: true, height: 1.10, pitch: 0, wheels: [
    {position:[-1.22,-.91,.37],radius:.26}, {position:[1.22,-.91,.37],radius:.26},
    {position:[0,-.96,-1.62],radius:.20,steering:.55}
  ]}, g: [-1.52,3.8], cg: [0,-.07,0]
};

export const baron: Aircraft = {
  id: 'baron', name: 'Beechcraft Baron G58', type: 'Piston twin', paint: '#314865',
  description: 'A six-seat touring twin with retractable gear. Each wing-mounted engine has its own throttle and propeller.',
  length: 9.09, span: 11.53, area: 18.5, empty: 1801, maxMass: 2495, payload: 158, fuel: 528,
  engine: { kind: 'prop', piston: true, power: 223700, positions: [[-1.93,.05,-2.14],[1.93,.05,-2.14]], spool: .76, burn: .020 },
  aero: { cl0: .28, liftSlope: 5.4, cd0: .022, induced: .048, stall: 17,
    deflection: [25,28,23], inertia: [6400,9400,5700], stability: [.84,.40,.12], authority: [.72,.38,.28], damping: [3.1,1.65,.83] },
  flaps: [0,15,30], speeds: {limit:115,mach:.48,cruise:95,approach:46},
  gear: {fixed:false,height:1.28,pitch:0,wheels:[
    {position:[-1.86,-1.10,.64],radius:.29}, {position:[1.86,-1.10,.64],radius:.29},
    {position:[0,-1.13,-2.55],radius:.24,steering:.48}
  ]}, g:[-1.52,3.8], cg:[0,-.04,0]
};

export const pitts: Aircraft = {
  id:'pitts', name:'Pitts S-2C Special', type:'Aerobatic biplane', paint:'#bc273b',
  description:'Two short, staggered wings, tandem seating and a powerful piston engine give this taildragger a quick roll response.',
  length:5.41, span:6.10, area:11.85, empty:524, maxMass:771, payload:108, fuel:79,
  engine:{kind:'prop',piston:true,power:193900,positions:[[0,.16,-2.13]],spool:.48,burn:.019},
  aero:{cl0:.24,liftSlope:5.1,cd0:.034,induced:.061,stall:18,
    deflection:[32,30,30],inertia:[880,1150,480],stability:[.65,.33,.08],authority:[.80,.44,.60],damping:[2.15,1.34,.57]},
  flaps:[0], speeds:{limit:92,mach:.39,cruise:69,approach:37},
  gear:{fixed:true,height:.99,pitch:8,wheels:[
    {position:[-.86,-.82,-.50],radius:.26},{position:[.86,-.82,-.50],radius:.26},
    {position:[0,-.50,2.38],radius:.15,steering:-.58}
  ]},g:[-3,6],cg:[0,-.03,0]
};
