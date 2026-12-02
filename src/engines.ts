import type { Aircraft } from './aircraft/types.ts';
import { clamp, lag, mix } from './math.ts';

export interface EngineState {
  running: boolean;
  command: number;
  lever: number | null;
  output: number;
  rpm: number;
  fuelFlow: number;
  temperature: number;
  thrust: number;
}
export function newEngines(a:Aircraft, running:boolean, spool:number) {
  return a.engine.positions.map(():EngineState=>({
    running,command:spool,lever:null,output:running?spool:0,rpm:running?28+72*spool:0,
    fuelFlow:0,temperature:running?375:20,thrust:0
  }));
}
export function updateEngine(a:Aircraft,e:EngineState,dt:number,throttle:number,speed:number,rho:number,mach:number,fuel:boolean,ab:boolean,reverse:boolean) {
  const prop=a.engine.kind==='prop';
  e.command=clamp(e.lever ?? throttle,0,1);
  const firing=e.running && fuel;
  const demand=firing?(reverse?Math.max(.34,e.command):e.command):0;
  e.output=lag(e.output,demand,dt,a.engine.spool*(demand>e.output?1:.66));
  e.rpm=lag(e.rpm,firing?mix(prop?52:27,100,Math.sqrt(e.output)):0,dt,firing?.57:1.55);
  const burner=firing && ab && e.output>.68 ? clamp((e.output-.68)/.25,0,1) : 0;
  const idle=firing ? (prop?.027:.052) : 0;
  const available=rho/1.225;
  const staticSpeed=prop?35:1;
  const useful=firing?idle+e.output*(1-idle):0;
  e.thrust=prop
    ? a.engine.power*.84*available**.57*useful / Math.sqrt(speed*speed+staticSpeed*staticSpeed)
    : mix(a.engine.power, a.engine.afterburn ?? a.engine.power,burner)*available**.70*useful*clamp(1-mach*.12,.72,1);
  if(reverse) e.thrust*=-.59;
  e.fuelFlow=firing?a.engine.burn*(.07+.93*e.output)*(1+1.9*burner):0;
  e.temperature=lag(e.temperature,firing?270+473*e.output+185*burner:20,dt,4);
}
