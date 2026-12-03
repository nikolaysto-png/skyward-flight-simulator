import { clamp } from './math.ts';
import type { Controls } from './physics.ts';
export const keyGroups: [string,string][][] = [
  [['W / S','Pitch down / up'],['A / D','Roll left / right'],['Q / E','Yaw left / right'],['Shift / Ctrl','Increase / decrease throttle'],['Z / X','Maximum throttle / idle'],['[ / ]','Trim down / up']],
  [['F / V','Extend / retract flaps'],['G','Toggle landing gear'],['B / P','Wheel / parking brake'],['T / R','Afterburner / reverse thrust'],['I','Toggle all engines']],
  [['C','Cycle camera'],['1','Cockpit / chase view'],['U','Flight checklist'],['M','Navigation map'],['H','Toggle HUD'],['J','Toggle autopilot'],['K','Restart current flight'],['Esc','Pause / back']]
];
const watches=new Set(['KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ShiftLeft','ControlLeft','KeyX','KeyZ','KeyB','KeyP','KeyG','KeyF','KeyV','KeyR','KeyT','KeyY','KeyI','KeyC','Digit1','KeyU','KeyM','KeyH','KeyJ','KeyK','Escape','BracketLeft','BracketRight']);
export class Keyboard {
  private keys=new Set<string>();
  readonly controls:Controls={pitch:0,roll:0,yaw:0,throttle:0,brake:0};
  constructor(enabled:()=>boolean, pressed:(key:string)=>void) {
    addEventListener('keydown', e=>{
      if(!enabled()||!watches.has(e.code)) return;
      const target=e.target as HTMLElement|null;
      if(e.code!=='Escape' && target?.closest('input, select, textarea, [contenteditable=true]')) return;
      if((e.metaKey||e.altKey||e.ctrlKey)&&e.code!=='ControlLeft'&&e.code!=='Escape'&&!this.keys.has('ControlLeft')) return;
      e.preventDefault();
      this.keys.add(e.code);
      if(!e.repeat) pressed(e.code);
    });
    addEventListener('keyup', e=>this.keys.delete(e.code));
    addEventListener('blur',()=>this.clear());
  }
  clear() { this.keys.clear(); }
  read(dt:number,invert:boolean) {
    const c=this.controls, n=(key:string)=>Number(this.keys.has(key));
    c.pitch=(n('KeyS')-n('KeyW'))*(invert?-1:1);
    c.roll=n('KeyD')-n('KeyA');
    c.yaw=n('KeyE')-n('KeyQ');
    c.brake=n('KeyB');
    c.throttle=clamp(c.throttle+(n('ShiftLeft')-n('ControlLeft'))*dt*.55,0,1);
    return c;
  }
}
