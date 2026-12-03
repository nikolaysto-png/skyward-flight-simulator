import * as T from 'three';
import { airports, runwayDirection, runwayNumber, runwayPoint, type Airport, type Runway } from './geography.ts';
import { DEG } from './math.ts';

const box=new T.BoxGeometry(1,1,1);
const paint=(color:string,roughness=.86)=>new T.MeshStandardMaterial({color,roughness});
const asphalt=paint('#444b48'), apron=paint('#777d75'), concrete=paint('#a8aba0'), roof=paint('#66747a');
const white=paint('#e9ecdb'), yellow=paint('#d7ba62'), grass=paint('#73815a'), window=paint('#344f58',.31);
// Pull successive ground layers forward in depth-buffer units at long viewing distances.
for(const [material,layer] of [[apron,1],[asphalt,2],[grass,2],[yellow,3],[white,4]] as const) {
  material.polygonOffset=true;
  material.polygonOffsetFactor=-layer*.12;
  material.polygonOffsetUnits=-layer*3;
}
const daylights: T.MeshBasicMaterial[]=[];
const light=(color:string)=>{
  const m=new T.MeshBasicMaterial({color,toneMapped:false});
  daylights.push(m);return m;
};
const whiteLight=light('#ffeed7'), blueLight=light('#6698ff'), greenLight=light('#80ff99'), redLight=light('#ff5047');

class Batch {
  private list=new Map<T.Material,T.Matrix4[]>();
  private dummy=new T.Object3D();
  add(m:T.Material,x:number,y:number,z:number,w:number,h:number,l:number,angle=0) {
    this.dummy.position.set(x,y,z); this.dummy.scale.set(w,h,l); this.dummy.rotation.y=angle;
    this.dummy.updateMatrix();
    const instances=this.list.get(m)??[];
    instances.push(this.dummy.matrix.clone());this.list.set(m,instances);
  }
  finish(g:T.Group) {
    for(const [m,instances] of this.list) {
      const mesh=new T.InstancedMesh(box,m,instances.length);
      instances.forEach((v,i)=>mesh.setMatrixAt(i,v));
      mesh.castShadow=false;mesh.receiveShadow=true;g.add(mesh);
    }
  }
}
interface Papi {r:Runway; reverse:boolean; threshold:T.Vector3; dots:T.Mesh[];}
export interface AirportScene { group:T.Group; airport:Airport; papi:Papi[] }
function numberSign(a:Airport,r:Runway,reverse:boolean,g:T.Group) {
  const canvas=document.createElement('canvas');canvas.width=192;canvas.height=192;
  const ctx=canvas.getContext('2d')!;ctx.font='bold 145px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillStyle='#edeee0';ctx.fillText(runwayNumber(r,reverse),96,96);
  const tex=new T.CanvasTexture(canvas);tex.anisotropy=4;tex.colorSpace=T.SRGBColorSpace;
  const m=new T.Mesh(new T.PlaneGeometry(19,23),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-.65,polygonOffsetUnits:-16}));
  m.rotation.order='YXZ';m.rotation.set(-Math.PI/2,-(r.heading+180*Number(reverse))*DEG,0);
  m.position.copy(runwayPoint(a,r,-r.length/2+63,0,reverse)).sub(new T.Vector3(a.x,a.elev,a.z));m.position.y=.17;
  g.add(m);
}
function terminal(b:Batch,x:number,z:number,w:number,d:number,h:number) {
  b.add(concrete,x,h*.5,z,w,h,d);
  b.add(roof,x,h+.68,z,w+5,1.35,d+5);
  for(let n=-w*.44;n<w*.45;n+=10) {
    b.add(window,x+n,h*.61,z+d*.503,7.3,h*.37,.36);
    b.add(window,x+n,h*.61,z-d*.503,7.3,h*.37,.36);
  }
}
export function makeAirports() {
  return airports.map((a):AirportScene=>{
    const group=new T.Group();
    const batch=new Batch(),papi:Papi[]=[];
    for(const r of a.runways) {
      const path=(m:T.Material,along:number,across:number,y:number,width:number,length:number,h=.08,rev=false)=>{
        const p=runwayPoint(a,r,along,across,rev);
        batch.add(m,p.x-a.x,y,p.z-a.z,width,h,length,-(r.heading+(rev?180:0))*DEG);
      };
      if(!r.grass) path(apron,0,0,.052,r.width+15,r.length+28);
      path(r.grass?grass:asphalt,0,0,.083,r.width,r.length);
      if(r.grass) {
        for(const s of [-1,1]) for(const dir of [-1,1]) for(let i=0;i<5;i++) path(white,dir*(r.length/2-i*40),s*r.width*.5,.17,1.3,1.3,.09);
        terminal(batch,45,95,24,16,6);
        continue;
      }
      for(const s of [-1,1]) {
        path(white,0,s*(r.width*.5-1.6),.151,.49,r.length-21,.045);
        for(let l=-r.length/2+6;l<r.length/2;l+=47) path(whiteLight,l,s*(r.width*.5+3),.38,.46,.49,.59);
      }
      for(let l=-r.length/2+124;l<r.length/2-110;l+=49) path(white,l,0,.151,.65,25,.045);
      const threshold=-r.length/2;
      for(const rev of [false,true]) {
        for(let j=0;j<10;j++) path(white,threshold+19,(j-4.5)*(r.width/12),.151,1.53,17,.045,rev);
        for(const s of [-1,1]) {
          path(white,threshold+305,s*r.width*.25,.151,4.2,45,.045,rev);
          for(let j=1;j<=3;j++) path(white,threshold+102*j,s*r.width*.31,.152,.59,17,.044,rev);
        }
        for(let j=0;j<13;j++) {
          path(greenLight,threshold-3,(j-6)*r.width/13,.35,.55,.49,.52,rev);
          path(redLight,threshold-5,(j-6)*r.width/13,.35,.43,.49,.52,rev);
        }
        for(let j=1;j<=9;j++) path(whiteLight,threshold-j*32,0,.52,.56,.52,.70,rev);
        for(let j=-5;j<=5;j++) path(whiteLight,threshold-159,j*3.7,.52,.56,.52,.65,rev);
        numberSign(a,r,rev,group);
        const dots:T.Mesh[]=[];
        for(let j=0;j<4;j++) {
          const pos=runwayPoint(a,r,threshold+255,-r.width/2-10-j*3.8,rev);
          const dot=new T.Mesh(box,whiteLight);
          dot.position.set(pos.x-a.x,.64,pos.z-a.z);
          dot.rotation.y=-(r.heading+Number(rev)*180)*DEG;dot.scale.set(.88,.52,.56);
          group.add(dot);dots.push(dot);
        }
        papi.push({r,reverse:rev,threshold:runwayPoint(a,r,threshold,0,rev),dots});
      }
      if(r===a.runways[0]) {
        path(asphalt,0,100,.10,23,r.length*.93);
        path(yellow,0,100,.166,.35,r.length*.91,.041);
        for(let i=-1;i<=1;i++) {
          path(asphalt,i*r.length*.435,63,.10,124,25);
          path(yellow,i*r.length*.435,63,.17,87,.43,.04);
        }
        for(let l=-r.length*.45;l<r.length*.45;l+=67) {
          path(blueLight,l,86,.31,.38,.38,.46);
          path(blueLight,l,114,.31,.38,.38,.46);
        }
        path(apron,99,211,.10,210,a.code==='KNFI'?780:510);
        for(let i=-2;i<=2;i++) {
          path(yellow,100+i*79,208,.17,58,.38,.044);
          path(yellow,100+i*79,240,.17,.48,26,.046);
        }
        for(const [along,across,w,d,h] of (a.code==='KNFI'?
          [[95,338,95,255,14],[306,322,72,76,11],[-166,345,96,98,14],[-339,310,88,75,13],[430,318,82,69,13]]:
          [[130,301,72,103,10],[-98,298,80,74,11],[285,296,62,69,10]])) {
          const p=runwayPoint(a,r,along,across);
          terminal(batch,p.x-a.x,p.z-a.z,w,d,h);
        }
        const tower=runwayPoint(a,r,444,280);
        batch.add(concrete,tower.x-a.x,17,tower.z-a.z,8,34,8);
        batch.add(window,tower.x-a.x,34.2,tower.z-a.z,14,7,14);
        batch.add(roof,tower.x-a.x,38.2,tower.z-a.z,16,1.8,16);
        batch.add(redLight,tower.x-a.x,39.6,tower.z-a.z,1.0,1.1,1.0);
      }
    }
    batch.finish(group);
    return {group,airport:a,papi};
  });
}
export function updatePapi(scene:AirportScene,pos:T.Vector3) {
  for(const p of scene.papi) {
    const d=runwayDirection(p.r,p.reverse);
    const along=(p.threshold.x-pos.x)*d.x+(p.threshold.z-pos.z)*d.z;
    const angle=Math.atan2(pos.y-p.threshold.y,Math.max(1,along))/DEG;
    const count=along<10?2:angle<2.55?0:angle<2.82?1:angle<3.19?2:angle<3.48?3:4;
    p.dots.forEach((dot,i)=>{dot.material=i<count?whiteLight:redLight;});
  }
}
export function setAirfieldLights(isNight:boolean) {
  for(const m of daylights) m.visible=true;
  whiteLight.color.set(isNight?'#fff5ce':'#ffedde');
}
