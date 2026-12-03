import type { FlightPhysics } from './physics.ts';
import { clamp, DEG, FT, KNOT } from './math.ts';

export const cockpitView=5;

function dial(ctx:CanvasRenderingContext2D,x:number,title:string,unit:string,value:number,max:number,step:number,digital=value) {
  const bearing=(v:number)=>(-225+270*clamp(v/max,0,1))*DEG;
  ctx.save();ctx.translate(x,65);
  ctx.fillStyle='#10191b';ctx.strokeStyle='#65706d';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(0,0,57,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.fillStyle='#d5ddd1';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='9px monospace';
  for(let i=0;i<=max;i+=step/2) {
    const angle=bearing(i),major=i%step===0;
    ctx.save();ctx.rotate(angle);ctx.fillRect(major?42:46,-1,major?9:5,2);ctx.restore();
    if(major) ctx.fillText(String(i),Math.cos(angle)*34,Math.sin(angle)*34);
  }
  ctx.fillStyle='#a5bbb5';ctx.fillText(title,0,-13);
  ctx.fillStyle='#f9cd85';ctx.font='bold 12px monospace';ctx.fillText(Math.round(digital)+' '+unit,0,32);
  ctx.rotate(bearing(value));ctx.fillStyle='#f6f1db';ctx.beginPath();
  ctx.moveTo(-8,-3);ctx.lineTo(45,0);ctx.lineTo(-8,3);ctx.fill();
  ctx.fillStyle='#9ea9a3';ctx.beginPath();ctx.arc(0,0,4,0,2*Math.PI);ctx.fill();ctx.restore();
}

export function paintDeck(canvas:HTMLCanvasElement,f:FlightPhysics) {
  const ctx=canvas.getContext('2d');if(!ctx) return;
  ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,540,132);
  const max=f.aircraft.engine.kind==='fighter'?800:f.aircraft.engine.kind==='jet'?400:f.aircraft.id==='baron'?240:180;
  dial(ctx,65,'AIRSPEED','KT',f.tele.ias/KNOT,max,max%6===0?max/6:max/8);
  ctx.save();ctx.translate(199,65);
  ctx.beginPath();ctx.arc(0,0,54,0,2*Math.PI);ctx.clip();
  ctx.rotate(-f.tele.bank);ctx.translate(0,clamp(f.tele.pitch/DEG,-80,80)*1.6);
  ctx.fillStyle='#4c88a0';ctx.fillRect(-220,-290,440,290);
  ctx.fillStyle='#88654a';ctx.fillRect(-220,0,440,290);
  ctx.fillStyle='#f3f0d7';ctx.fillRect(-100,-1,200,2);
  for(let n=-60;n<=60;n+=10) if(n) ctx.fillRect(-12,n*1.6,24,1);
  ctx.restore();ctx.strokeStyle='#65706d';ctx.lineWidth=3;ctx.beginPath();ctx.arc(199,65,56,0,2*Math.PI);ctx.stroke();
  ctx.fillStyle='#ffd07e';ctx.fillRect(165,64,23,3);ctx.fillRect(210,64,23,3);ctx.fillRect(197,63,4,4);
  const altitude=f.position.y/FT;
  dial(ctx,333,'ALT ×1000','FT',altitude/1000,f.aircraft.engine.kind==='prop'?20:50,f.aircraft.engine.kind==='prop'?4:10,altitude);
  const hdg=(Math.round(f.tele.heading/DEG)+360)%360;
  ctx.save();ctx.translate(466,65);ctx.fillStyle='#10191b';ctx.strokeStyle='#65706d';ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(0,0,57,0,2*Math.PI);ctx.fill();ctx.stroke();
  for(let i=0;i<360;i+=10) {
    const angle=(i-hdg-90)*DEG;
    ctx.save();ctx.rotate(angle);ctx.fillStyle='#c8d7ce';ctx.fillRect(44,-1,7,2);ctx.restore();
    if(i%30===0) {
      ctx.font='10px monospace';ctx.textAlign='center';ctx.fillStyle='#e6ece3';
      ctx.fillText(({0:'N',90:'E',180:'S',270:'W'} as Record<number,string>)[i]??String(i/10),Math.cos(angle)*34,Math.sin(angle)*34+3);
    }
  }
  ctx.fillStyle='#f9cd85';ctx.fillRect(-2,-54,4,12);ctx.fillText(String(hdg).padStart(3,'0')+'°',0,4);ctx.restore();
}

interface CheckItem { label:string; hint:string; test?:(f:FlightPhysics)=>boolean; applicable?:(f:FlightPhysics)=>boolean }
const flapEquipped=(f:FlightPhysics)=>f.aircraft.flaps.length>1;
const lists:CheckItem[][]=[
  [{label:'Route reviewed',hint:'M opens the world map.'},
   {label:'Fuel on board',hint:'Check the fuel quantity.',test:f=>f.fuel>0},
   {label:'Engines running',hint:'I starts all engines.',test:f=>f.engines.every(e=>e.running&&e.rpm>20)},
   {label:'Takeoff flaps',hint:'F extends flaps one stage.',applicable:flapEquipped,test:f=>f.flapStage>0},
   {label:'Parking brake released',hint:'P toggles the parking brake.',test:f=>!f.parking}],
  [{label:'Positive climb',hint:'Check vertical speed.',test:f=>!f.tele.contact&&f.tele.vs>0},
   {label:'Landing gear up',hint:'G retracts the landing gear.',applicable:f=>!f.aircraft.gear.fixed,test:f=>f.gear<.1},
   {label:'Flaps retracted',hint:'V retracts flaps one stage.',applicable:flapEquipped,test:f=>f.flaps<.5},
   {label:'Cruise power set',hint:'Set power for your planned cruise.'}],
  [{label:'Runway reviewed',hint:'Check the arrival runway on the map.'},
   {label:'Gear down',hint:'G lowers retractable gear.',test:f=>f.gear>.95&&!f.gearDamage},
   {label:'Approach flaps',hint:'F extends flaps.',applicable:flapEquipped,test:f=>f.flapStage>0},
   {label:'Approach speed',hint:'Hold within 15% of the aircraft’s approach speed.',test:f=>Math.abs(f.tele.ias/f.aircraft.speeds.approach-1)<.15}]
];

export class FlightChecklist {
  private phase=-1;
  private manual=new Set<string>();
  constructor(private container:HTMLElement,private summary:HTMLElement) {}
  reset() {this.phase=-1;this.manual.clear();}
  update(phase:number,f:FlightPhysics) {
    const items=lists[phase].filter(row=>!row.applicable||row.applicable(f));
    if(this.phase!==phase) {
      this.phase=phase;this.container.replaceChildren();
      for(const row of items) {
        const label=document.createElement('label'), box=document.createElement('input'), copy=document.createElement('span');
        box.type='checkbox';box.disabled=Boolean(row.test);box.checked=this.manual.has(row.label);
        box.onchange=()=>box.checked?this.manual.add(row.label):this.manual.delete(row.label);
        const title=document.createElement('strong'),hint=document.createElement('small');
        title.textContent=row.label;hint.textContent=row.hint;copy.append(title,hint);label.append(box,copy);this.container.append(label);
      }
    }
    const boxes=this.container.querySelectorAll('input');
    let ready=0;
    items.forEach((item,i)=>{if(item.test) boxes[i].checked=item.test(f);if(boxes[i].checked)ready++;});
    this.summary.textContent=ready+' of '+items.length+' complete';
  }
}
