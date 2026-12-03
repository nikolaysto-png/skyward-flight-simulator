import { PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { surfaceHeight } from './geography.ts';
import { clamp, FORWARD, lag, UP } from './math.ts';
import type { FlightPhysics } from './physics.ts';

import { cockpitView } from './flight-deck.ts';
export const views=['Chase','Cinematic','Fixed rear','Forward','Fly-by','Cockpit'];
export class FlightCamera {
  mode=0;
  distance=1;
  shake=true;
  private orbitYaw=0;private orbitPitch=0;private dragging=false;
  private target=new Vector3();private eye=new Vector3();private velocity=new Vector3();
  private fwd=new Vector3();private right=new Vector3();private offset=new Vector3();private look=new Vector3();
  private flyby=new Vector3();private flybyActive=false;private resetPending=true;
  constructor(readonly camera:PerspectiveCamera,canvas:HTMLCanvasElement,isLive:()=>boolean) {
    canvas.addEventListener('pointerdown',e=>{
      if(!isLive()||e.button!==0) return;
      this.dragging=true;canvas.setPointerCapture(e.pointerId);canvas.classList.add('orbiting');
    });
    canvas.addEventListener('pointermove',e=>{
      if(!this.dragging) return;
      this.orbitYaw-=e.movementX*.0065;
      this.orbitPitch=clamp(this.orbitPitch+e.movementY*.006,-.4,1.22);
    });
    canvas.addEventListener('lostpointercapture',()=>{this.dragging=false;canvas.classList.remove('orbiting');});
    canvas.addEventListener('pointerup',()=>{this.dragging=false;canvas.classList.remove('orbiting');});
    canvas.addEventListener('wheel',e=>{
      if(!isLive()) return;
      e.preventDefault();this.distance=clamp(this.distance*Math.exp(e.deltaY*.0011),.5,2.7);
    },{passive:false});
  }
  reset() { this.resetPending=true; this.flybyActive=false;this.orbitYaw=this.orbitPitch=0; }
  cycle() {this.mode=(this.mode+1)%views.length;this.reset();}
  update(dt:number,f:FlightPhysics,world:Vector3,q:Quaternion,origin:Vector3) {
    const c=this.camera, l=Math.max(f.aircraft.length,f.aircraft.span*.76);
    this.fwd.copy(FORWARD).applyQuaternion(q);
    this.right.set(1,0,0).applyQuaternion(q);
    this.target.copy(world).addScaledVector(this.fwd,l*.24);
    const base=l*1.67*this.distance+9;
    const dir=Math.atan2(this.fwd.x,-this.fwd.z);
    let up=base*.31;
    if(this.mode===cockpitView) {
      const a=f.aircraft;
      this.eye.copy(this.offset.set(0,a.gear.height*.58,-a.length*(a.engine.kind==='jet'?.39:.12))).applyQuaternion(q).add(world);
      this.target.copy(this.eye).addScaledVector(this.fwd,100);
      c.up.set(0,1,0).applyQuaternion(q);
    } else if(this.mode===3) {
      this.eye.copy(world).addScaledVector(this.fwd,l*.48);
      this.eye.y+=l*.085;
      this.target.copy(this.eye).addScaledVector(this.fwd,100);
      this.camera.up.set(0,1,0).applyQuaternion(q);
    } else if(this.mode===4) {
      c.up.copy(UP);
      if(!this.flybyActive||this.flyby.distanceToSquared(world)>(l*7+350)**2) {
        this.flyby.copy(world).addScaledVector(this.fwd,l*4+Math.max(52,f.tele.speed*2))
          .addScaledVector(this.right,l*3+25);
        this.flyby.y+=l*.8;
        this.flybyActive=true;
        this.resetPending=true;
      }
      this.eye.copy(this.flyby);
    } else {
      const orbit=this.mode===1?Math.sin(f.time*.24)*1.12+.78:this.mode===2?0:this.orbitYaw;
      const y=this.mode===2?0:this.orbitPitch;
      const theta=dir+orbit;
      up+=base*Math.sin(y);
      this.eye.copy(world).add(this.offset.set(-Math.sin(theta)*base*Math.cos(y),up,-Math.cos(theta)*-base*Math.cos(y)));
      if(this.mode===2) this.eye.copy(world).addScaledVector(this.fwd,-base).addScaledVector(UP,base*.18);
      if(this.shake&&this.mode===0) {
        const shake=Math.abs(f.wind.y)*.105+Number(f.tele.contact)*clamp(f.tele.groundSpeed/43,0,1)*.16;
        this.eye.x+=Math.sin(f.time*19.2)*shake;
        this.eye.y+=Math.sin(f.time*24.8)*shake;
      }
      this.camera.up.copy(UP);
    }
    this.eye.y=Math.max(this.eye.y,surfaceHeight(this.eye.x,this.eye.z)+1.2);
    if(this.resetPending||this.mode===3||this.mode===cockpitView) {
      c.position.copy(this.eye).sub(origin);
      this.velocity.set(0,0,0);
      this.look.copy(this.target);
      this.resetPending=false;
    } else {
      this.offset.copy(this.eye).sub(origin).sub(c.position);
      const spring=this.mode===2?13:8.6;
      this.velocity.addScaledVector(this.offset,dt*spring*spring).multiplyScalar(Math.exp(-dt*spring*1.82));
      c.position.addScaledVector(this.velocity,dt);
      this.look.lerp(this.target,1-Math.exp(-dt*9.5));
    }
    c.position.y=Math.max(c.position.y,surfaceHeight(c.position.x+origin.x,c.position.z+origin.z)+1.1);
    c.lookAt(this.offset.copy(this.look).sub(origin));
    const fov=this.mode===4?42:this.mode===cockpitView?72:this.mode===3?66:clamp(48+f.tele.speed*.054,48,70);
    c.fov=lag(c.fov,fov,dt,.4); c.updateProjectionMatrix();
  }
  shift(delta:Vector3) {this.camera.position.sub(delta);}
}
