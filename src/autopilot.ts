import { clamp, DEG, FT, G, KNOT, smooth } from './math.ts';
import { headingError, type Navigation } from './navigation.ts';
import type { Controls, FlightPhysics } from './physics.ts';

class PID {
  private integral=0;
  private kp:number;private ki:number;private kd:number;private limit:number;
  constructor(kp:number,ki:number,kd:number,limit:number) {
    this.kp=kp;this.ki=ki;this.kd=kd;this.limit=limit;
  }
  run(error:number,rate:number,dt:number) {
    const provisional=this.kp*error+this.ki*this.integral-this.kd*rate;
    if(Math.abs(provisional)<this.limit||Math.sign(provisional)!==Math.sign(error)) {
      this.integral=clamp(this.integral+error*dt,-this.limit/Math.max(this.ki,.00001),this.limit/Math.max(this.ki,.00001));
    }
    return clamp(provisional,-this.limit,this.limit);
  }
  reset() { this.integral=0; }
}
export class Autopilot {
  active=false;
  director=true;
  autothrottle=true;
  lateral='heading';
  vertical='altitude';
  heading=0; altitude=0; vs=0; speed=0;
  pitchTarget=0; bankTarget=0;
  private pitch=new PID(3.9,.45,1.65,.83);
  private roll=new PID(3.35,.17,1.0,.90);
  private speedController=new PID(.024,.0036,0,.82);
  private output:Controls={pitch:0,roll:0,yaw:0,throttle:0,brake:0};
  private throttleRef=0;
  private captured=false;

  capture(f:FlightPhysics) {
    this.heading=Math.round(f.tele.heading/DEG)%360;
    this.altitude=Math.round(f.position.y/FT/100)*100;
    this.vs=Math.round(f.tele.vs/FT*60/100)*100;
    this.speed=Math.round(f.tele.ias/KNOT);
    this.captured=true;
  }
  toggle(f:FlightPhysics) {
    if(this.active) { this.disengage(); return; }
    if(f.tele.contact||f.crashed) return;
    if(!this.captured) this.capture(f);
    this.active=true;
    this.throttleRef=f.throttle;
    this.pitch.reset(); this.roll.reset(); this.speedController.reset();
  }
  disengage() { this.active=false; }
  command(f:FlightPhysics,nav:Navigation,manual:Controls,dt:number,assist:boolean) {
    const t=f.tele, g=nav.guidance, a=f.aircraft;
    const override=Math.abs(manual.pitch)+Math.abs(manual.roll)+Math.abs(manual.yaw)>.2;
    if(this.active&&(override||t.contact||f.crashed)) this.disengage();
    const follow=this.lateral==='route', approach=this.lateral==='approach';
    const final=(approach||follow&&g.phase==='Final')&&g.ils;
    const routeCourse=follow||approach?g.bearing:this.heading*DEG;
    const runway=nav.approachCourse();
    const crosswind=f.wind.x*Math.cos(runway)+f.wind.z*Math.sin(runway);
    const course=final?runway-clamp(g.cross/Math.max(170,t.groundSpeed*7),-.25,.25)-Math.asin(clamp(crosswind/Math.max(20,t.speed),-.45,.45)):routeCourse;
    const bankLimit=final&&g.along<200?.11:.44;
    this.bankTarget=clamp(headingError(course,t.heading)*.78,-bankLimit,bankLimit);
    const routeAltitude=g.altitude;
    const climbLimit=a.engine.kind==='prop'?6.6:a.engine.kind==='fighter'?16:10;
    let desiredVS=this.vertical==='vs'?this.vs*FT/60:clamp(((this.vertical==='route'?routeAltitude:this.altitude*FT)-f.position.y)*.055,-9,climbLimit);
    const flaring=final&&g.along<100&&t.agl<a.gear.height+9;
    if(final) desiredVS=clamp(-t.groundSpeed*Math.tan(3*DEG)-g.slopeError*.12,-8.4,-.8);
    if(flaring) desiredVS=clamp(-.65-(t.agl-a.gear.height)*.145,-1.9,-.66);
    const terminal=final||(follow||approach)&&g.phase==='Approach'&&f.gearDown&&f.flapStage>0;
    const iasGoal=terminal?clamp(this.speed*KNOT,a.speeds.approach*.98,a.speeds.approach*1.12):
      clamp(this.speed*KNOT,Math.max(19,a.speeds.approach*.77),a.speeds.limit*.94);
    if(this.active&&this.autothrottle&&!final&&desiredVS>0) {
      desiredVS-=clamp((iasGoal-t.ias-4)*.26,0,desiredVS+1.6);
    }
    const mass=f.mass;
    const q=.5*1.225*t.ias*t.ias;
    const cl=mass*G/Math.max(350,q*a.area)/Math.max(.7,Math.cos(this.bankTarget));
    const groundEffect=1-smooth(a.gear.height,a.span*.82,t.agl);
    const alpha=clamp((cl/(1+.11*groundEffect)-a.aero.cl0-.84*f.flaps/40)/a.aero.liftSlope,-.08,a.aero.stall*DEG*.66);
    this.pitchTarget=clamp(alpha+Math.atan2(desiredVS,Math.max(19,t.groundSpeed))+
      clamp((desiredVS-t.vs)*.013,-.15,.16),-.26,.38);
    if(!this.active) {
      if(!assist||t.contact||override) return manual;
      this.output.pitch=clamp(-f.omega.x*.9-clamp(t.alpha-a.aero.stall*DEG*.66,0,.3)*3,-.56,.36);
      this.output.roll=clamp(-t.bank*1.25+f.omega.z*.65,-.50,.50);
      this.output.yaw=clamp(t.beta*.65,-.35,.35);
      this.output.throttle=manual.throttle; this.output.brake=manual.brake;
      return this.output;
    }
    this.output.pitch=this.pitch.run(this.pitchTarget-t.pitch,f.omega.x,dt);
    this.output.roll=this.roll.run(this.bankTarget-t.bank,-f.omega.z,dt);
    this.output.yaw=clamp(t.beta*.6,-.38,.38);
    this.output.throttle=this.autothrottle?clamp(this.throttleRef+this.speedController.run(iasGoal-t.ias,0,dt),0,1):manual.throttle;
    if(flaring&&this.autothrottle) {
      this.output.throttle=Math.min(this.output.throttle,clamp((t.agl-a.gear.height-1.6)*.035,0,.38));
    }
    this.output.brake=manual.brake;
    return this.output;
  }
}
