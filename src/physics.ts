import { Euler, Quaternion, Vector3 } from 'three';
import type { Aircraft } from './aircraft/types.ts';
import { density, soundSpeed, clamp, DEG, FORWARD, G, heading, lag, smooth, UP } from './math.ts';
import { newEngines, updateEngine } from './engines.ts';
import { heightAt, surfaceHeight, surfaceType } from './geography.ts';
import { sampleWind } from './weather.ts';

export const STEP = 1/120;
export interface Controls { pitch:number; roll:number; yaw:number; throttle:number; brake:number }
export interface Spawn { position:Vector3; heading:number; speed:number; flightPath?:number; pitch:number; throttle:number; flaps:number; gear:boolean; engines:boolean; parking:boolean; trim?:number }
export interface Telemetry {
  speed:number; groundSpeed:number; ias:number; alpha:number; beta:number; pitch:number; bank:number;
  heading:number; agl:number; g:number; mach:number; vs:number; stall:boolean; overspeed:boolean; terrain:boolean; contact:boolean;
}
export type FlightEvent = 'touchdown'|'heavy'|'crash'|'flap'|'gear'|'brake';
export class FlightPhysics {
  readonly aircraft:Aircraft;
  readonly position = new Vector3();
  readonly previous = new Vector3();
  readonly rotation = new Quaternion();
  readonly previousRotation = new Quaternion();
  readonly velocity = new Vector3();
  readonly omega = new Vector3();
  readonly wind = new Vector3();
  readonly axes: Controls = {pitch:0,roll:0,yaw:0,throttle:0,brake:0};
  readonly tele:Telemetry = {speed:0,groundSpeed:0,ias:0,alpha:0,beta:0,pitch:0,bank:0,heading:0,agl:0,g:1,mach:0,vs:0,stall:false,overspeed:false,terrain:false,contact:false};
  readonly engines;
  readonly events: FlightEvent[]=[];
  readonly payload:number;
  mass=0; fuel=0; initialFuel=0; time=0; distance=0; maxAlt=0; maxSpeed=0; landingRate:number|null=null;
  gear=1; gearDown=true; gearDamage=false; flaps=0; flapStage=0; trim=0; parking=false; reverse=false; afterburn=false; crashed=false;
  throttle=0; weather=1; crosswind=false; windScale=1; thrustVectorLock=false;
  private readonly inverse=new Quaternion();
  private readonly delta=new Quaternion();
  private readonly force=new Vector3();
  private readonly torque=new Vector3();
  private readonly flow=new Vector3();
  private readonly localFlow=new Vector3();
  private readonly up=new Vector3();
  private readonly forward=new Vector3();
  private readonly axis=new Vector3();
  private readonly scratch=new Vector3();
  private readonly lever=new Vector3();
  private readonly right=new Vector3();
  private readonly leftTip=new Vector3();
  private readonly rightTip=new Vector3();
  private readonly wheelVelocity=new Vector3();
  private readonly bodyForce=new Vector3();
  private readonly angles=new Euler(0,0,0,'YXZ');
  private airSince=0;

  constructor(aircraft:Aircraft, spawn:Spawn, fuelLoad:number, payload=aircraft.payload) {
    this.aircraft=aircraft;
    const a=aircraft;
    this.fuel=this.initialFuel=a.fuel*clamp(fuelLoad,.02,1);
    this.payload=clamp(payload,0,Math.max(0,a.maxMass-a.empty-this.fuel));
    this.mass=a.empty+this.payload+this.fuel;
    this.position.copy(spawn.position);
    this.previous.copy(this.position);
    this.rotation.setFromEuler(this.angles.set(spawn.pitch,-spawn.heading,0,'YXZ'));
    this.previousRotation.copy(this.rotation);
    this.velocity.set(Math.sin(spawn.heading)*Math.cos(spawn.flightPath??0),
      Math.sin(spawn.flightPath??0),-Math.cos(spawn.heading)*Math.cos(spawn.flightPath??0)).multiplyScalar(spawn.speed);
    this.engines=newEngines(a,spawn.engines,spawn.throttle);
    this.throttle=this.axes.throttle=spawn.throttle;
    this.flapStage=spawn.flaps;
    this.flaps=a.flaps[spawn.flaps];
    this.gearDown=a.gear.fixed||spawn.gear;
    this.gear=Number(this.gearDown);
    this.parking=spawn.parking;
    this.trim=spawn.trim??0;
    this.tele.contact=spawn.speed===0;
    this.airSince=spawn.speed===0?0:1;
    this.measure();
  }

  setGear(down:boolean) {
    if(this.aircraft.gear.fixed||this.gearDamage||(!down&&this.tele.contact)||down===this.gearDown) return;
    this.gearDown=down;
    this.events.push('gear');
  }
  setFlap(stage:number) {
    const next=clamp(stage,0,this.aircraft.flaps.length-1);
    if(next===this.flapStage) return;
    this.flapStage=next;
    this.events.push('flap');
  }
  setReverse() {
    if(this.aircraft.engine.reverse&&this.tele.contact) this.reverse=!this.reverse;
  }

  private measure() {
    const t=this.tele;
    this.forward.copy(FORWARD).applyQuaternion(this.rotation);
    this.angles.setFromQuaternion(this.rotation,'YXZ');
    t.speed=this.flow.copy(this.velocity).sub(this.wind).length();
    t.ias=(t.contact?Math.max(0,this.flow.dot(this.forward)):t.speed)*Math.sqrt(density(this.position.y)/1.225);
    t.groundSpeed=Math.hypot(this.velocity.x,this.velocity.z);
    t.pitch=Math.asin(clamp(this.forward.y,-1,1));
    t.bank=-this.angles.z;
    t.heading=heading(this.forward);
    t.agl=Math.max(0,this.position.y-surfaceHeight(this.position.x,this.position.z));
    t.mach=t.speed/soundSpeed(this.position.y);
    t.vs=this.velocity.y;
  }

  step(dt:number, input:Controls) {
    if(this.crashed) return;
    const a=this.aircraft, t=this.tele, aero=a.aero;
    const wasContact=t.contact;
    this.previous.copy(this.position);
    this.previousRotation.copy(this.rotation);
    this.time+=dt;
    this.axes.pitch=lag(this.axes.pitch,clamp(input.pitch,-1,1),dt,.16);
    this.axes.roll=lag(this.axes.roll,clamp(input.roll,-1,1),dt,.15);
    this.axes.yaw=lag(this.axes.yaw,clamp(input.yaw,-1,1),dt,.21);
    this.axes.brake=lag(this.axes.brake,this.parking?1:input.brake,dt,.12);
    this.throttle=this.axes.throttle=clamp(input.throttle,0,1);
    this.flaps=lag(this.flaps,a.flaps[this.flapStage],dt,.82);
    this.gear=lag(this.gear,Number(this.gearDown),dt,1);
    if(!wasContact) this.reverse=false;
    sampleWind(this.wind,this.weather,this.crosswind,this.time,this.position);
    this.wind.multiplyScalar(this.windScale);
    if(this.aircraft.engine.thrustVectoring&&this.thrustVectorLock)this.axes.pitch=clamp(this.axes.pitch+this.axes.yaw*.82,-1,1);
    const rho=density(this.position.y);
    const speed=this.flow.copy(this.velocity).sub(this.wind).length();
    const mach=speed/soundSpeed(this.position.y);
    const q=.5*rho*speed*speed, qa=q*a.area;
    this.inverse.copy(this.rotation).invert();
    this.localFlow.copy(this.flow).applyQuaternion(this.inverse);
    const alpha=speed>2?Math.atan2(-this.localFlow.y,-this.localFlow.z):0;
    const beta=speed>2?Math.asin(clamp(this.localFlow.x/speed,-1,1)):0;
    this.up.copy(UP).applyQuaternion(this.rotation);
    this.right.set(1,0,0).applyQuaternion(this.rotation);
    this.force.set(0,-this.mass*G,0);
    this.torque.set(0,0,0);
    const flap=this.flaps/40;
    const stallAngle=(aero.stall-2*flap)*DEG;
    const departure=smooth(stallAngle*.91,stallAngle+.15,Math.abs(alpha));
    const flowEffect=smooth(1,16,-this.localFlow.z);
    const cl=(aero.cl0 + .84*flap + aero.liftSlope*clamp(alpha,-stallAngle,stallAngle)+.11*this.axes.pitch)*
      (1-.76*departure)*flowEffect;
    const agl=this.position.y-surfaceHeight(this.position.x,this.position.z);
    const groundEffect=1-smooth(a.gear.height,a.span*.82,agl);
    const wave=a.engine.kind==='fighter' ? .022*smooth(.83,1.01,mach)*(1-.66*smooth(1.02,1.55,mach)) : .06*smooth(.72,.93,mach);
    const cd=aero.cd0 + aero.induced*cl*cl*(1-.38*groundEffect) + .088*flap*flap + this.gear*(a.gear.fixed?.003:.021) +
      .31*departure + .28*(1-flowEffect) + .12*beta*beta + wave;
    if(speed>.05) {
      this.axis.copy(this.flow).multiplyScalar(1/speed);
      this.scratch.copy(this.up).addScaledVector(this.axis,-this.up.dot(this.axis)).normalize();
      this.force.addScaledVector(this.scratch,qa*cl*(1+.11*groundEffect));
      this.force.addScaledVector(this.axis,-qa*cd);
      this.force.addScaledVector(this.right,-qa*.52*beta*flowEffect);
    }
    const scaledQ = qa/(1+q/(a.engine.kind==='fighter'?57000:21800));
    const chord=a.area/a.span;
    const active=(1-.64*departure)*flowEffect;
    const controlPitch=this.axes.pitch*aero.deflection[0]*DEG;
    const controlYaw=this.axes.yaw*aero.deflection[1]*DEG;
    const controlRoll=this.axes.roll*aero.deflection[2]*DEG;
    this.torque.x=scaledQ*chord*(aero.authority[0]*(controlPitch+this.trim)*active -
      aero.stability[0]*(clamp(alpha,-.6,.6)-.045-.024*flap)*flowEffect - aero.damping[0]*this.omega.x -
      .15*departure*Math.sign(alpha)*flowEffect);
    this.torque.y=scaledQ*a.span*(-aero.stability[1]*beta*.17*flowEffect -
      aero.authority[1]*.19*controlYaw*active - aero.damping[1]*.14*this.omega.y);
    this.torque.z=scaledQ*a.span*(-aero.authority[2]*.27*controlRoll*active -
      -aero.stability[2]*beta*.18*flowEffect - aero.damping[2]*.23*this.omega.z+
      departure*.008*Math.sin(this.time*3.6)*flowEffect);
    let burn=0;
    for(let i=0;i<this.engines.length;i++) {
      const e=this.engines[i];
      updateEngine(a,e,dt,this.throttle,speed,rho,mach,this.fuel>0,this.afterburn,this.reverse);
      burn+=e.fuelFlow;
      this.bodyForce.set(0,0,-e.thrust);
      this.force.add(this.scratch.copy(this.bodyForce).applyQuaternion(this.rotation));
      this.lever.fromArray(a.engine.positions[i]).sub(this.scratch.fromArray(a.cg));
      this.torque.add(this.scratch.crossVectors(this.lever,this.bodyForce).multiplyScalar(.50));
    }
    this.fuel=Math.max(0,this.fuel-burn*dt);
    this.mass=a.empty+this.payload+this.fuel;
    let contacts=0, deepest=0, hardRate=0;
    if(this.gear>.68 && agl<a.gear.height+a.length*.23&&!this.gearDamage) {
      const share=this.mass/a.gear.wheels.length;
      for (const wheel of a.gear.wheels) {
        this.lever.fromArray(wheel.position);
        const rWorld=this.scratch.copy(this.lever).applyQuaternion(this.rotation);
        const x=this.position.x+rWorld.x,z=this.position.z+rWorld.z;
        const surface=surfaceType(x,z);
        const compression=surfaceHeight(x,z)-(this.position.y+rWorld.y-wheel.radius);
        if(compression<=0 || surface==='water') continue;
        contacts++;
        deepest=Math.max(deepest,compression);
        this.wheelVelocity.crossVectors(this.omega,this.lever).applyQuaternion(this.rotation).add(this.velocity);
        if(!wasContact) hardRate=Math.min(hardRate,this.wheelVelocity.y);
        const spring=share*82;
        const normal=clamp(spring*compression-share*11*this.wheelVelocity.y,0,share*G*9);
        const steer=this.axes.yaw*(wheel.steering??0)*(1-smooth(14,49,t.groundSpeed));
        this.axis.set(Math.sin(steer),0,-Math.cos(steer)).applyQuaternion(this.rotation);
        this.axis.y=0;
        this.axis.normalize();
        this.bodyForce.set(-this.axis.z,0,this.axis.x);
        const side=this.wheelVelocity.dot(this.bodyForce), rolling=this.wheelVelocity.dot(this.axis);
        const paved=surface==='paved';
        const grip=paved?.87:.60;
        const drag=paved?.021:.065;
        this.bodyForce.multiplyScalar(-Math.tanh(side*.49)*normal*grip);
        this.bodyForce.addScaledVector(this.axis,-Math.tanh(rolling*1.25)*normal*(drag+this.axes.brake*(paved?.66:.43)));
        this.bodyForce.y=normal;
        this.force.add(this.bodyForce);
        this.bodyForce.applyQuaternion(this.inverse);
        this.torque.add(this.axis.crossVectors(this.lever,this.bodyForce));
      }
    }
    t.contact=contacts>0;
    if(t.contact&&!wasContact&&(this.airSince>.35&&hardRate<-.03||hardRate<-2)) {
      this.landingRate=hardRate;
      this.events.push(hardRate<-4.3?'heavy':'touchdown');
      if(hardRate<-(a.engine.kind==='prop'?7.8:8.6)) this.gearDamage=true;
    }
    this.airSince=t.contact?0:this.airSince+dt;
    const ix=aero.inertia[0],iy=aero.inertia[1],iz=aero.inertia[2];
    const inertiaScale=this.mass/(a.empty+a.payload+a.fuel*.45);
    this.scratch.set((iz-iy)*this.omega.y*this.omega.z,(ix-iz)*this.omega.z*this.omega.x,(iy-ix)*this.omega.x*this.omega.y);
    this.omega.x+=dt*(this.torque.x/ix/inertiaScale-this.scratch.x/ix);
    this.omega.y+=dt*(this.torque.y/iy/inertiaScale-this.scratch.y/iy);
    this.omega.z+=dt*(this.torque.z/iz/inertiaScale-this.scratch.z/iz);
    const angularSpeed=this.omega.length();
    if(angularSpeed>3.1) this.omega.multiplyScalar(3.1/angularSpeed);
    if(angularSpeed>.000001) this.rotation.multiply(this.delta.setFromAxisAngle(this.axis.copy(this.omega).normalize(),this.omega.length()*dt)).normalize();
    const properG=(this.force.dot(this.up)/this.mass+G*this.up.y)/G;
    this.velocity.addScaledVector(this.force,dt/this.mass).clampLength(0,940);
    if(t.contact&&deepest>.52) {
      this.position.y+=(deepest-.52)*.44;
      this.velocity.y=Math.max(this.velocity.y,-1.7);
    }
    this.position.addScaledVector(this.velocity,dt);
    this.measure();
    const ground=surfaceHeight(this.position.x,this.position.z);
    const water=heightAt(this.position.x,this.position.z)<0;
    const belly=a.gear.height*(a.engine.kind==='prop'?.28:.49);
    const tipClearance=a.span*.49;
    this.leftTip.set(-tipClearance,0,0).applyQuaternion(this.rotation).add(this.position);
    this.rightTip.set(tipClearance,0,0).applyQuaternion(this.rotation).add(this.position);
    const tipHit=this.leftTip.y<surfaceHeight(this.leftTip.x,this.leftTip.z)-.24||this.rightTip.y<surfaceHeight(this.rightTip.x,this.rightTip.z)-.24;
    this.leftTip.set(0,-belly*.48,-a.length*.43).applyQuaternion(this.rotation).add(this.position);
    this.rightTip.set(0,a.gear.fixed?.23:belly*.03,a.length*.45).applyQuaternion(this.rotation).add(this.position);
    const bodyHit=this.leftTip.y<surfaceHeight(this.leftTip.x,this.leftTip.z)-.23||this.rightTip.y<surfaceHeight(this.rightTip.x,this.rightTip.z)-.25;
    if(t.agl<belly || (water&&t.agl<a.gear.height*.98) || tipHit || bodyHit || this.gearDamage&&t.agl<a.gear.height*.82) {
      this.position.y=Math.max(this.position.y,ground+belly);
      this.velocity.set(0,0,0);
      this.omega.set(0,0,0);
      this.gearDamage ||= wasContact;
      this.crashed=true;
      this.events.push('crash');
    }
    if(t.contact&&this.axes.brake>.8&&t.groundSpeed<.18&&speed<15&&this.throttle<.03&&!this.reverse) {
      this.velocity.x*=.88;
      this.velocity.z*=.88;
    }
    t.g=lag(t.g,properG,dt,.23);
    t.alpha=wasContact&&t.groundSpeed<9?0:alpha;
    t.beta=wasContact&&t.groundSpeed<9?0:beta;
    t.stall=!t.contact&&Math.abs(alpha)>stallAngle*.89&&speed>14;
    t.overspeed=t.ias>a.speeds.limit||t.mach>a.speeds.mach;
    t.terrain=!t.contact&&t.agl<Math.max(28,-t.vs*5.5) && t.vs<-2.2 && t.speed>20 && (!this.gearDown||t.vs<-5.3);
    this.distance+=t.groundSpeed*dt;
    this.maxAlt=Math.max(this.maxAlt,this.position.y);
    this.maxSpeed=Math.max(this.maxSpeed,t.ias);
  }
}
