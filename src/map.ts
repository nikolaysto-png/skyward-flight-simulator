import { airports, coast, heightAt, runwayPoint, terrainPalette, WORLD } from './geography.ts';
import { clamp, DEG, direction, NM } from './math.ts';
import type { FlightPhysics } from './physics.ts';
import type { Navigation } from './navigation.ts';

let raster:HTMLCanvasElement|undefined;
function mapRaster() {
  if(raster) return raster;
  const c=document.createElement('canvas'), n=490;
  c.width=c.height=n;
  const ctx=c.getContext('2d')!;
  const water='#193d49';
  ctx.fillStyle=water;ctx.fillRect(0,0,n,n);
  const colors:Record<string,string>={'#315f6a':'#193d49','#397b77':'#28545a','#a9a282':'#687464','#aaa99d':'#7d857d','#777865':'#666f63',
    '#56684a':'#455a4d','#426047':'#344e45','#70875a':'#4c6352','#a0a586':'#617261'};
  for(let z=0;z<n;z+=2) for(let x=0;x<n;x+=2) {
    const wx=(x/n*2-1)*WORLD,wz=(z/n*2-1)*WORLD,y=heightAt(wx,wz);
    if(wx>coast(wz)+1000) continue;
    const p=terrainPalette(wx,wz,y);
    ctx.fillStyle=colors[p.color]??(p.field?'#556a56':'#426359');
    ctx.fillRect(x,z,2,2);
    if(y>320&&Math.floor(y/130)!==Math.floor(heightAt(wx+450,wz+450)/130)) {
      ctx.fillStyle='rgba(192,202,162,.15)';ctx.fillRect(x,z,2,2);
    }
  }
  raster=c;return c;
}
export class MapCanvas {
  private readonly ctx:CanvasRenderingContext2D;
  private cx=0;private cz=0;private span:number;
  private pointer:{x:number;y:number;id:number;distance:number}|null=null;
  private zoom=1;
  private drawnWidth=0;private drawnHeight=0;private scale=1;
  private lastFlight?:FlightPhysics;
  private lastNav?:Navigation;
  private lastEdit=false;
  onAirport?:(index:number)=>void;
  onWaypoint?:(x:number,z:number)=>void;
  constructor(readonly canvas:HTMLCanvasElement,private mini:boolean) {
    this.ctx=canvas.getContext('2d')!;
    this.span=mini?31000:210000;
    new ResizeObserver(()=>this.refresh()).observe(canvas);
    if(mini) return;
    canvas.addEventListener('pointerdown', e=>{
      if(e.button!==0) return;
      this.pointer={x:e.clientX,y:e.clientY,id:e.pointerId,distance:0};
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove',e=>{
      const p=this.pointer;if(!p) return;
      const dx=e.clientX-p.x,dy=e.clientY-p.y;
      p.distance+=Math.hypot(dx,dy);p.x=e.clientX;p.y=e.clientY;
      if(p.distance<4) return;
      this.cx-=dx/this.scale;this.cz-=dy/this.scale;this.refresh();
    });
    canvas.addEventListener('pointerup',e=>{
      if(!this.pointer) return;
      const delta=this.pointer.distance;this.pointer=null;
      if(delta>5) return;
      const w=this.location(e.offsetX,e.offsetY);
      if(this.lastEdit) {
        this.onWaypoint?.(clamp(w[0],-WORLD,WORLD),clamp(w[1],-WORLD,WORLD));
        return;
      }
      const i=airports.findIndex(a=>Math.hypot(a.x-w[0],a.z-w[1])*this.scale<18);
      if(i>=0) this.onAirport?.(i);
    });
    canvas.addEventListener('lostpointercapture',()=>this.pointer=null);
    canvas.addEventListener('wheel',e=>{
      e.preventDefault();
      const before=this.location(e.offsetX,e.offsetY);
      this.changeZoom(Math.exp(-e.deltaY*.0011),false);
      const after=this.location(e.offsetX,e.offsetY);
      this.cx+=before[0]-after[0];this.cz+=before[1]-after[1];this.refresh();
    },{passive:false});
  }
  center(x=0,z=0,zoom=1) {this.cx=x;this.cz=z;this.zoom=zoom;this.refresh();}
  changeZoom(factor:number,refresh=true) {
    this.zoom=clamp(this.zoom*factor,.65,85);
    this.scale=this.calcScale();
    if(refresh) this.refresh();
  }
  private calcScale() {return (this.mini?this.drawnWidth:Math.min(this.drawnWidth,this.drawnHeight))/this.span*this.zoom;}
  private location(x:number,y:number) {
    return [this.cx+(x-this.drawnWidth/2)/this.scale,this.cz+(y-this.drawnHeight/2)/this.scale];
  }
  private refresh() {if(this.lastNav) this.draw(this.lastNav,this.lastFlight,this.lastEdit);}
  draw(nav:Navigation,flight?:FlightPhysics,edit=false) {
    this.lastNav=nav;this.lastFlight=flight;this.lastEdit=edit;
    const ctx=this.ctx,c=this.canvas;
    const w=c.clientWidth,h=c.clientHeight;
    if(!w||!h) return;
    const dpi=Math.min(devicePixelRatio||1,2);
    if(c.width!==Math.round(w*dpi)||c.height!==Math.round(h*dpi)) {
      c.width=Math.round(w*dpi);c.height=Math.round(h*dpi);
    }
    this.drawnWidth=w;this.drawnHeight=h;
    if(this.mini&&flight) {this.cx=flight.position.x;this.cz=flight.position.z;}
    const s=this.scale=this.calcScale();
    const mx=(x:number)=>(x-this.cx)*s+w/2,mz=(z:number)=>(z-this.cz)*s+h/2;
    ctx.setTransform(dpi,0,0,dpi,0,0);
    ctx.clearRect(0,0,w,h);ctx.fillStyle='#192e35';ctx.fillRect(0,0,w,h);
    ctx.drawImage(mapRaster(),mx(-WORLD),mz(-WORLD),2*WORLD*s,2*WORLD*s);
    const interval=this.zoom>18?1000:this.zoom>5?5000:20000;
    const [xa,za]=this.location(0,0),[xb,zb]=this.location(w,h);
    ctx.strokeStyle='rgba(184,197,187,0.16)';ctx.lineWidth=1;ctx.beginPath();
    for(let x=Math.ceil(xa/interval)*interval;x<xb;x+=interval){ctx.moveTo(mx(x),0);ctx.lineTo(mx(x),h);}
    for(let z=Math.ceil(za/interval)*interval;z<zb;z+=interval){ctx.moveTo(0,mz(z));ctx.lineTo(w,mz(z));}
    ctx.stroke();
    ctx.strokeStyle='#ed77c1';ctx.lineWidth=this.mini?1.6:2.4;ctx.beginPath();
    nav.route.forEach((v,i)=>{if(i===0)ctx.moveTo(mx(v.p.x),mz(v.p.z));else ctx.lineTo(mx(v.p.x),mz(v.p.z));});ctx.stroke();
    if(!this.mini) for(let i=1;i<nav.route.length-1;i++) {
      const p=nav.route[i],x=mx(p.p.x),y=mz(p.p.z);
      ctx.fillStyle=i===nav.next?'#ffb9e8':'#e87ebf';ctx.beginPath();ctx.moveTo(x,y-4);ctx.lineTo(x+4,y);ctx.lineTo(x,y+4);ctx.lineTo(x-4,y);ctx.fill();
      this.label(p.name,x+7,y-7,'#ffd3ec',11);
    }
    for(let i=0;i<airports.length;i++) {
      const a=airports[i],x=mx(a.x),y=mz(a.z),selected=i===nav.settings.from||i===nav.settings.to;
      if(x<-35||y<-35||x>w+35||y>h+35) continue;
      ctx.strokeStyle=selected?'#ffe5ae':'#c6d5bd';
      ctx.lineWidth=selected?1.8:1;
      ctx.beginPath();ctx.arc(x,y,selected?6:4,0,Math.PI*2);ctx.stroke();
      if(this.zoom>4||this.mini) {
        for(const r of a.runways) {
          const v=runwayPoint(a,r,-r.length/2),q=runwayPoint(a,r,r.length/2);
          ctx.beginPath();ctx.moveTo(mx(v.x),mz(v.z));ctx.lineTo(mx(q.x),mz(q.z));ctx.stroke();
        }
      }
      this.label(a.code,x+10,y-8,selected?'#fff0c8':'#d3dfd2',this.mini?10:12);
      if(!this.mini&&this.zoom<3) this.label(a.name,x+10,y+7,'#c7d2c9',10);
    }
    if(flight) {
      const x=mx(flight.position.x),y=mz(flight.position.z),d=direction(flight.tele.heading);
      ctx.save();ctx.translate(x,y);ctx.rotate(flight.tele.heading);
      ctx.strokeStyle='#101e1c';ctx.fillStyle='#effef1';ctx.lineWidth=2;ctx.beginPath();
      ctx.moveTo(0,-10);ctx.lineTo(7,7);ctx.lineTo(0,4);ctx.lineTo(-7,7);ctx.closePath();ctx.stroke();ctx.fill();ctx.restore();
      if(!this.mini) {
        ctx.strokeStyle='#c2dfd7';ctx.setLineDash([4,5]);ctx.beginPath();ctx.moveTo(x+d.x*12,y+d.z*12);
        ctx.lineTo(x+d.x*35,y+d.z*35);ctx.stroke();ctx.setLineDash([]);
      }
    }
    const unit=this.mini?4:this.zoom>18?1:this.zoom>4?5:15;
    ctx.strokeStyle='rgba(216,236,220,.75)';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(13,h-11);ctx.lineTo(13,h-15);
    ctx.lineTo(13+NM*unit*s,h-15);ctx.lineTo(13+NM*unit*s,h-11);ctx.stroke();
    this.label(unit+' NM',15,h-20,'#d7e5d8',10);
    this.label('N',w-19,19,'#e5e9d8',11);
    ctx.beginPath();ctx.moveTo(w-15,23);ctx.lineTo(w-15,34);ctx.stroke();
    if(edit&&!this.mini) this.label('CLICK TO PLACE WAYPOINT',18,24,'#ffb9e8',12);
  }
  private label(label:string,x:number,y:number,color:string,size:number) {
    const ctx=this.ctx;
    ctx.font='600 '+size+'px ui-monospace, Consolas, monospace';ctx.lineJoin='round';
    ctx.strokeStyle='rgba(14,26,25,.75)';ctx.lineWidth=3;ctx.strokeText(label,x,y);
    ctx.fillStyle=color;ctx.fillText(label,x,y);
  }
}
