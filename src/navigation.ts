import { Vector3 } from 'three';
import type { Aircraft } from './aircraft/types.ts';
import { airports, runwayDirection, runwayNumber, runwayPoint, parkingPoint, surfaceHeight } from './geography.ts';
import { clamp, DEG, density, FT, G, heading, NM, wrap } from './math.ts';
import type { FlightPhysics, Spawn } from './physics.ts';

export const modes = ['Free Flight','Cold and Dark Startup','Runway Takeoff','Cruise Flight','Landing Practice','Airport-to-Airport Flight','Engine Failure Challenge'];
export const starts = ['On the runway','At a parking stand','En route','Final approach'];
export interface NavSettings {from:number; to:number; departure:number; arrival:number; via:[number,number][]; markers:boolean}
export interface Waypoint { name:string; phase:string; p:Vector3 }
export interface Guidance {
  bearing:number; course:number; deviation:number; distance:number; remaining:number; eta:number;
  altitude:number; localizer:number; glideslope:number; ils:boolean; name:string; phase:string; along:number; cross:number; slopeError:number; threshold:Vector3;
}
export const runwayChoices = (index:number) => airports[index].runways.flatMap(r=>[runwayNumber(r),runwayNumber(r,true)]);
export function selection(airport:number,end:number) {
  const a=airports[airport], r=a.runways[Math.floor(end/2)]??a.runways[0], reverse=end%2===1;
  return {a,r,reverse,d:runwayDirection(r,reverse)};
}
export function getCruise(a:Aircraft) {
  return (a.engine.kind==='prop'?5500:a.engine.kind==='fighter'?12000:10000)*FT;
}
export class Navigation {
  route:Waypoint[]=[];
  next=1;
  private scratch=new Vector3();
  private course=new Vector3();
  private arrivalDirection=new Vector3();
  private arrivalHeading=0;
  private arrivalLength=0;
  private legRemaining:number[]=[];
  private legCourse:number[]=[];
  readonly guidance:Guidance={bearing:0,course:0,deviation:0,distance:0,remaining:0,eta:0,altitude:0,
    localizer:0,glideslope:0,ils:false,name:'',phase:'',along:0,cross:0,slopeError:0,threshold:new Vector3()};
  settings:NavSettings;
  constructor(settings:NavSettings, aircraft:Aircraft) { this.settings=settings;this.plan(aircraft); }
  plan(aircraft:Aircraft) {
    const dep=selection(this.settings.from,this.settings.departure);
    const arr=selection(this.settings.to,this.settings.arrival);
    const start=runwayPoint(dep.a,dep.r,-dep.r.length/2,0,dep.reverse);
    const climb=runwayPoint(dep.a,dep.r,5500,0,dep.reverse); climb.y+=610;
    const threshold=runwayPoint(arr.a,arr.r,-arr.r.length/2,0,arr.reverse);
    const cruise=getCruise(aircraft);
    const final=threshold.clone().addScaledVector(arr.d,-6700); final.y+=6700*Math.tan(3*DEG);
    const descent=threshold.clone().addScaledVector(arr.d,-14500); descent.y+=14500*Math.tan(3*DEG);
    const cruiseEntry=climb.clone().lerp(descent,.27); cruiseEntry.y=cruise;
    const cruiseExit=climb.clone().lerp(descent,.68); cruiseExit.y=cruise;
    const align=(lateral:Vector3) => Math.hypot(lateral.x,lateral.z);
    function fix(p:Vector3, alt:number) { p.y=Math.max(alt,surfaceHeight(p.x,p.z)+420); return p; }
    this.route=[
      {name:dep.a.code+' '+runwayNumber(dep.r,dep.reverse),phase:'Departure',p:start},
      {name:'DEP',phase:'Climb',p:climb},
      ...(align(cruiseEntry.clone().sub(climb))>2200?[{name:'CLIMB',phase:'Climb',p:fix(cruiseEntry,cruise)}]:[]),
      ...this.settings.via.map(([x,z],i)=>({name:'WPT '+(i+1),phase:'Cruise',p:fix(new Vector3(x,0,z),cruise)})),
      ...(align(cruiseExit.clone().sub(descent))>3500?[{name:'TOD',phase:'Cruise',p:fix(cruiseExit,cruise)}]:[]),
      {name:'IAF',phase:'Descent',p:descent},{name:'FAF',phase:'Approach',p:final},
      {name:arr.a.code+' '+runwayNumber(arr.r,arr.reverse),phase:'Final',p:threshold}
    ];
    this.guidance.threshold.copy(threshold);
    this.arrivalDirection.copy(arr.d);
    this.arrivalHeading=heading(arr.d);
    this.arrivalLength=arr.r.length;
    this.legRemaining.length=this.route.length;
    this.legCourse.length=this.route.length;
    this.legRemaining[this.route.length-1]=0;
    for(let i=this.route.length-1;i>0;i--) {
      const step=this.course.copy(this.route[i].p).sub(this.route[i-1].p);
      this.legCourse[i]=heading(step);
      this.legRemaining[i-1]=this.legRemaining[i]+Math.hypot(step.x,step.z);
    }
    this.next=1;
  }
  update(f:FlightPhysics, autoAdvance=true) {
    const p=f.position;
    let dest=this.route[this.next], prev=this.route[this.next-1];
    this.scratch.copy(dest.p).sub(p);
    let dist=Math.hypot(this.scratch.x,this.scratch.z);
    if(autoAdvance&&this.next<this.route.length-1 && dist<clamp(f.tele.groundSpeed*23,400,3200)) {
      dest=this.route[++this.next]; prev=this.route[this.next-1];
      this.scratch.copy(dest.p).sub(p);
      dist=Math.hypot(this.scratch.x,this.scratch.z);
    }
    const g=this.guidance;
    g.bearing=heading(this.scratch);
    g.course=this.legCourse[this.next];
    g.distance=dist;
    g.remaining=dist+this.legRemaining[this.next];
    g.eta=g.remaining/Math.max(1,f.tele.groundSpeed);
    const delta=this.scratch.copy(p).sub(prev.p);
    g.deviation=delta.x*Math.cos(g.course)+delta.z*Math.sin(g.course);
    g.altitude=dest.p.y;
    g.name=dest.name;
    g.phase=dest.phase;
    const axis=this.arrivalDirection;
    delta.copy(p).sub(g.threshold);
    g.along=-delta.dot(axis);
    g.cross=delta.x*-axis.z+delta.z*axis.x;
    g.ils=g.along>-this.arrivalLength*.75&&g.along<18000&&Math.abs(g.cross)<Math.max(185,g.along*.29);
    g.localizer=clamp(-g.cross/Math.max(24,g.along*.048),-1,1);
    g.slopeError=delta.y-Math.max(f.aircraft.gear.height+.12,(g.along+229)*Math.tan(3*DEG)+f.aircraft.gear.height);
    g.glideslope=clamp(-g.slopeError/Math.max(13,g.along*.045),-1,1);
    return g;
  }
  findLeg(p:Vector3) {
    let best=Infinity;
    for(let i=1;i<this.route.length;i++) {
      const start=this.route[i-1].p,end=this.route[i].p, x=end.x-start.x,z=end.z-start.z;
      const t=clamp(((p.x-start.x)*x+(p.z-start.z)*z)/Math.max(x*x+z*z,1),0,.995);
      const d=Math.hypot(p.x-start.x-x*t,p.z-start.z-z*t);
      if(d<best) { best=d; this.next=i; }
    }
  }
  approachCourse() {
    return this.arrivalHeading;
  }
}
export function createSpawn(aircraft:Aircraft, nav:Navigation, mode:number, start:number, fuelLoad:number, payload=aircraft.payload):Spawn {
  const dep=selection(nav.settings.from,nav.settings.departure);
  const arr=selection(nav.settings.to,nav.settings.arrival);
  if(mode===1) start=1;
  if(mode===2||mode===5) start=0;
  if(mode===3||mode===6) start=2;
  if(mode===4) start=3;
  const ground = start===0||start===1;
  const mass=Math.min(aircraft.maxMass,aircraft.empty+payload+aircraft.fuel*fuelLoad);
  const takeoffFlaps=aircraft.id==='boeing'?3:aircraft.id==='globemaster'?2:1;
  const flaps=Math.min(aircraft.flaps.length-1, start===3?Math.max(2,aircraft.flaps.length-2):start===0?takeoffFlaps:0);
  const flap=aircraft.flaps[flaps]/40;
  const geometry=start===3?arr:dep;
  let position=runwayPoint(geometry.a,geometry.r,start===3?-geometry.r.length/2-6700:-geometry.r.length/2+84,0,geometry.reverse);
  let travel=heading(geometry.d);
  let flightPath=0, pitch=aircraft.gear.pitch*DEG, throttle=0, speed=0, trim=0;
  if(start===1) {
    position=parkingPoint(dep.a,dep.r);
    travel=heading(dep.d)+Math.PI/2;
  }
  if(ground) position.y+=aircraft.gear.height+.17;
  else {
    if(start===3) {
      flightPath=-3*DEG;
      position.y+=(6700+229)*Math.tan(-flightPath)+aircraft.gear.height;
      speed=Math.max(aircraft.speeds.approach,1.22*Math.sqrt(mass*G/(.5*density(position.y)*aircraft.area*2.15)));
    } else {
      const prev=nav.route[1].p;
      const dest=nav.route[Math.min(nav.route.length-1,3)].p;
      position=prev.clone().lerp(dest,.34);
      position.y=getCruise(aircraft);
      travel=heading(dest.clone().sub(prev));
      speed=aircraft.speeds.cruise*(aircraft.engine.kind==='prop'?.90:1);
    }
    const rho=density(position.y);
    const engine=aircraft.engine;
    const q=.5*rho*speed*speed, qa=q*aircraft.area;
    const cl=mass*G/qa;
    const alpha=clamp((cl-aircraft.aero.cl0-.84*flap)/aircraft.aero.liftSlope,-.08,.23);
    const drag=qa*(aircraft.aero.cd0+aircraft.aero.induced*cl*cl+.088*flap*flap+(start===3?.021:0));
    const available=engine.kind==='prop'?engine.positions.length*engine.power*.84*(rho/1.225)**.57/Math.hypot(speed,35):engine.positions.length*engine.power*(rho/1.225)**.7*(1-speed/340*.12);
    pitch=alpha+flightPath;
    throttle=clamp((drag+mass*G*Math.sin(flightPath))/available-(engine.kind==='prop'?.021:.045),.04,.94);
    trim=clamp(aircraft.aero.stability[0]*(alpha-.045-.024*flap)/aircraft.aero.authority[0],-.16,.16);
  }
  return {position,heading:travel,speed,flightPath,pitch,throttle,flaps,gear:ground||start===3,engines:mode!==1,parking:start===1,trim};
}
export function formatDistance(m:number) { return (m/NM).toFixed(m<18520?1:0)+' nm'; }
export function formatTime(s:number) {
  if(!Number.isFinite(s)) return '—';
  return Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0');
}
export const headingError = (course:number,current:number) => wrap(course-current);
