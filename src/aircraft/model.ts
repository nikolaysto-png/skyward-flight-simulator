import * as T from 'three';
import type { Aircraft, Point } from './types.ts';
import type { FlightPhysics } from '../physics.ts';
import { DEG } from '../math.ts';

const mat=(color:string,metalness=.17,roughness=.56)=>new T.MeshStandardMaterial({color,metalness,roughness});
const rubber=mat('#202628',.03,.86), metal=mat('#8b9797',.54,.41), black=mat('#202d31',.16,.60);
const glass=mat('#263f50',.36,.18), glassRim=mat('#788b8d',.25,.4);
const silver=mat('#c0c6c4',.40,.42), white=mat('#e5e3d6',.18,.54);
const landing=new T.MeshBasicMaterial({color:'#fff4d1',toneMapped:false});
const red=new T.MeshBasicMaterial({color:'#ff3730',toneMapped:false});
const green=new T.MeshBasicMaterial({color:'#62ff9f',toneMapped:false});
const wheelGeometry=new T.CylinderGeometry(1,1,1,18);
const round=new T.SphereGeometry(1,16,10);
const cube=new T.BoxGeometry(1,1,1);
const lights=[red,green];

function item(parent:T.Group, geo:T.BufferGeometry, material:T.Material, pos:Point, scale:Point) {
  const mesh=new T.Mesh(geo,material);
  mesh.position.fromArray(pos); mesh.scale.fromArray(scale);
  mesh.castShadow=true; mesh.receiveShadow=true;
  parent.add(mesh);
  return mesh;
}
const ball=(p:T.Group,m:T.Material,pos:Point,scale:Point)=>item(p,round,m,pos,scale);
const box=(p:T.Group,m:T.Material,pos:Point,scale:Point)=>item(p,cube,m,pos,scale);
function strut(parent:T.Group,material:T.Material,a:Point,b:Point,r:number) {
  const p=new T.Vector3(...a),d=new T.Vector3(...b).sub(p);
  const mesh=item(parent,wheelGeometry,material,p.addScaledVector(d,.5).toArray(),[r,d.length(),r]);
  mesh.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());
  return mesh;
}
type Section=[z:number,rx:number,ry:number,y?:number];
function shell(p:T.Group,sections:Section[],material:T.Material,paint?:T.Material,bottom?:T.Material,sidePaint=false) {
  const v:number[]=[], indices:number[][]=[[],[],[]], size=32;
  for(const [z,rx,ry,y=0] of sections) for(let j=0;j<size;j++) {
    const theta=j/size*2*Math.PI;
    v.push(rx*Math.cos(theta),y+ry*Math.sin(theta),z);
  }
  const g=new T.BufferGeometry();
  for(let i=0;i<sections.length-1;i++) for(let j=0;j<size;j++) {
    const n=(j+1)%size, r=i*size, h=r+size;
    const y=Math.sin((j+.5)/size*2*Math.PI);
    const stripe=sidePaint&&y>-.55&&y<-.34;
    indices[y<-.86&&bottom?2:stripe&&paint?1:0].push(r+j,r+n,h+j,r+n,h+n,h+j);
  }
  let start=0;
  for(let i=0;i<indices.length;i++) {
    if(indices[i].length) g.addGroup(start,indices[i].length,i);
    start+=indices[i].length;
  }
  g.setIndex(indices.flat()); g.setAttribute('position',new T.Float32BufferAttribute(v,3)); g.computeVertexNormals();
  const mesh=new T.Mesh(g,[material,paint??material,bottom??material]);
  mesh.castShadow=true; mesh.receiveShadow=true; p.add(mesh);
}
interface Wing { x:number; y:number; front:number; back:number; thickness:number }
interface WingControl { pivot:T.Group; side:number; flap:boolean }
function wing(p:T.Group,material:T.Material, stations:Wing[]) {
  const v:number[]=[], indices:number[]=[];
  for(const s of stations) {
    const center=s.front+(s.back-s.front)*.37;
    v.push(s.x,s.y,s.front,s.x,s.y+s.thickness,center,s.x,s.y,s.back,s.x,s.y-s.thickness*.62,center);
  }
  for(let i=0;i<stations.length-1;i++) for(let k=0;k<4;k++) {
    const a=i*4+k,b=i*4+(k+1)%4;
    indices.push(a,b,a+4,b,b+4,a+4);
  }
  const e=v.length/3-4;
  indices.push(0,2,1,0,3,2,e,e+1,e+2,e,e+2,e+3);
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(v,3));
  g.setIndex(indices); g.computeVertexNormals();
  const mesh=new T.Mesh(g,material);
  mesh.castShadow=true; mesh.receiveShadow=true; p.add(mesh);
}
function pair(p:T.Group,material:T.Material, stations:Wing[]) {
  wing(p,material,stations);
  wing(p,material,stations.map(w=>({...w,x:-w.x})).reverse());
}
function fin(p:T.Group,material:T.Material,x:number,base:number,rootFront:number,rootBack:number,topFront:number,topBack:number,height:number, lean=0) {
  const fin=new T.Group();
  fin.position.set(x,base,0); fin.rotation.z=Math.PI/2+lean;
  wing(fin,material,[{x:0,y:0,front:rootFront,back:rootBack,thickness:height*.045},
    {x:height*.82,y:0,front:topFront,back:topBack,thickness:height*.018},
    {x:height,y:0,front:topFront+.20,back:topBack-.16,thickness:.015}]);
  p.add(fin);
}
function wingSet(p:T.Group,skin:T.Material,accent:T.Material,span:number,y:number, rootFront:number,rootBack:number,tipFront:number,tipBack:number,swept:boolean,winglets:boolean) {
  const tip=span*.5;
  const surfaces:WingControl[]=[];
  const stations=[
    { x:0,y,front:rootFront,back:rootBack,thickness:(rootBack-rootFront)*.069 },
    { x:tip*.39,y:y+.10,front:rootFront+(tipFront-rootFront)*.42,back:rootBack+(tipBack-rootBack)*.63,thickness:(rootBack-rootFront)*.040 },
    { x:tip*.91,y:y+(swept?tip*.046:.23),front:tipFront-.16,back:tipBack+.11,thickness:(rootBack-rootFront)*.016 },
    { x:tip,y:y+(swept?tip*.052:.25),front:tipFront,back:tipBack,thickness:.034 }
  ];
  pair(p,skin,stations);
  for(const s of [-1,1]) {
    const t=stations[3];
    if(winglets) fin(p,accent,t.x*s,t.y,t.front-.12,t.back,t.front+(.074*span),t.back+.045*span,.052*span,-s*.22);
    ball(p,lights[Number(s>0)],[s*(t.x-.035),t.y,t.front+.19],[span*.009,span*.004,span*.017]).castShadow=false;
    const root=stations[1];
    strut(p,metal,[s*root.x,root.y+.009,root.back-(root.back-root.front)*.115],
      [s*t.x*.92,t.y+.008,t.back-(t.back-t.front)*.14],span*.0013);
    for(let i=1;i<3;i++) {
      const a=stations[i-1],b=stations[i],flap=i===1;
      const x0=flap?a.x+(b.x-a.x)*.31:a.x+.03*tip;
      const start=(x0-a.x)/(b.x-a.x);
      const outer=b.x-.017*tip;
      const end=(outer-a.x)/(b.x-a.x);
      const hinge0=T.MathUtils.lerp(a.back,b.back,start)-span*.012;
      const hinge1=T.MathUtils.lerp(a.back,b.back,end)-span*.012;
      const y0=T.MathUtils.lerp(a.y,b.y,start)+span*.0027;
      const y1=T.MathUtils.lerp(a.y,b.y,end)+span*.0027;
      const pivot=new T.Group();
      const angle=Math.atan2(hinge1-hinge0,s*(outer-x0));
      const width=Math.hypot(outer-x0,hinge1-hinge0), depth=span*(flap?.017:.012);
      pivot.position.set(s*(outer+x0)*.5,(y0+y1)*.5,(hinge0+hinge1)*.5);
      pivot.rotation.order='YXZ';pivot.rotation.y=-angle;
      box(pivot,flap?skin:silver,[0,0,s*depth*.44],[width,span*.0024,depth]);
      p.add(pivot);surfaces.push({pivot,side:s,flap});
    }
  }
  return surfaces;
}
function cabinWindows(p:T.Group,x:number,y:number,from:number,to:number,n:number,w:number,h:number) {
  for(let i=0;i<n;i++) {
    const z=from+(to-from)*i/Math.max(1,n-1);
    for(const s of [-1,1]) ball(p,glass,[s*x,y,z],[w*.32,h,w]);
  }
}
function windshield(p:T.Group,base:number,y:number,width:number,core=T.Euler.DEFAULT_ORDER) {
  for(const s of [-1,1]) {
    const g=ball(p,glass,[s*width*.46,y,base],[width*.52,width*.265,width*.44]);
    g.rotation.set(.29,s*.43,s*-.24,core);
    ball(p,glass,[s*width*.81,y-.045,base+width*.52],[width*.14,width*.228,width*.43]);
  }
}
function titleDecal(p:T.Group,text:string,color:string,x:number,y:number,z:number,width:number) {
  const c=document.createElement('canvas'); c.width=512;c.height=96;
  const ctx=c.getContext('2d')!;
  ctx.font='bold 64px Arial'; ctx.fillStyle=color; ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(text,256,50,510);
  const tex=new T.CanvasTexture(c); tex.colorSpace=T.SRGBColorSpace;
  for(const s of [-1,1]) {
    const m=new T.Mesh(new T.PlaneGeometry(width,width*.1875),new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));
    m.position.set(s*x,y,z);m.rotation.y=s*Math.PI/2;p.add(m);
  }
}
export interface Airframe {
  root:T.Group;
  update(dt:number,f?:FlightPhysics):void;
}
export function buildModel(a:Aircraft):Airframe {
  const root=new T.Group();
  const skin=mat(a.id==='tractor'?'#f7ba34':a.id==='fulcrum'?'#80938b':a.id==='globemaster'?'#aab0a6':'#f1efe4');
  const accent=mat(a.paint,.24,.47);
  const deep=mat(a.id==='tractor'?'#384754':a.id==='fulcrum'?'#62726e':a.id==='boeing'?'#216879':a.id==='globemaster'?'#7b857e':'#cac9bd');
  const blades:T.Group[]=[];
  const fans:T.Group[]=[];
  const plumes:T.Mesh[]=[];
  const gear:T.Group[]=[];
  let wingControls:WingControl[]=[];
  let beacon:T.Mesh;
  const props=a.engine.kind==='prop';
  const propeller=(y:number,z:number,r:number,count:number)=>{
    const prop=new T.Group(); prop.position.set(0,y,z); root.add(prop); blades.push(prop);
    for(let i=0;i<count;i++) {
      const set=new T.Group(); set.rotation.z=i/count*Math.PI*2;
      const blade=ball(set,black,[.055,r*.52,0],[r*.083,r*.49,r*.033]); blade.rotation.z=-.106;
      ball(set,white,[r*.117,r*.92,0],[r*.057,r*.073,r*.032]);
      prop.add(set);
    }
    ball(root,metal,[0,y,z-.13],[r*.16,r*.16,r*.38]);
    const disk=new T.Mesh(new T.CircleGeometry(r,36),new T.MeshBasicMaterial({color:'#bac9c9',side:T.DoubleSide,transparent:true,opacity:.08,depthWrite:false}));
    disk.position.set(0,y,z+.03); prop.add(disk);
  };
  if(a.id==='tractor') {
    shell(root,[[-4.34,.13,.14,.20],[-4.10,.49,.50,.23],[-3.14,.59,.65,.22],[-2.08,.75,.81,.19],
      [-.95,.87,.82,.22],[.56,.86,.92,.19],[1.38,.67,.67,.08],[3.32,.37,.38,.17],[4.92,.17,.22,.33],[5.45,.045,.045,.36]],skin,deep,deep,true);
    ball(root,glassRim,[0,1.02,.52],[.58,.73,1.15]);
    ball(root,glass,[0,1.16,.44],[.54,.56,1.05]);
    box(root,skin,[0,1.65,.57],[.88,.085,.93]);
    wingControls=wingSet(root,skin,deep,a.span,-.28,-2.16,1.24,-1.34,.90,false,false);
    pair(root,skin,[{x:0,y:.36,front:3.26,back:5.25,thickness:.11},{x:2.71,y:.42,front:3.91,back:5.21,thickness:.065}]);
    fin(root,skin,0,.32,2.77,5.48,4.07,5.10,2.11);
    for(const s of [-1,1]) {
      strut(root,silver,[s*.88,-.41,.7],[s*7.75,-.42,.84],.035);
      for(let j=0;j<8;j++) box(root,deep,[s*(1.5+j*.87),-.49,.84],[.06,.14,.058]);
    }
    titleDecal(root,'AT-802','#2a3440',.83,.57,-.61,1.65);
    propeller(.30,-4.32,1.52,5);
  } else if(a.id==='caravan') {
    shell(root,[[-5.40,.12,.17,.18],[-5.03,.38,.46,.16],[-4.15,.62,.56,.11],[-3.20,.79,.78,.15],[-2.30,.90,1.02,.16],
      [1.50,.90,1.00,.15],[2.28,.73,.82,.17],[4.48,.46,.53,.23],[5.94,.18,.27,.39],[6.62,.03,.07,.45]],skin,accent,deep,true);
    windshield(root,-2.97,.78,.85);
    cabinWindows(root,.856,.47,-2.05,1.59,6,.189,.19);
    for(const s of [-1,1]) {
      strut(root,silver,[s*.80,-.58,.11],[s*4.06,1.18,.10],.082);
      strut(root,accent,[s*.77,-.697,.68],[s*.76,-.70,1.6],.036);
    }
    ball(root,deep,[0,-.76,-.15],[.77,.42,2.91]);
    wingControls=wingSet(root,skin,accent,a.span,1.15,-1.12,1.02,-.88,.62,false,false);
    fin(root,accent,0,.51,2.66,6.42,5.11,6.33,2.49);
    pair(root,skin,[{x:0,y:.56,front:4.54,back:6.37,thickness:.14},{x:2.77,y:.65,front:5.20,back:6.19,thickness:.05}]);
    titleDecal(root,'SKYWARD','#a9311e',.86,-.04,.00,2.80);
    propeller(.20,-5.30,1.39,4);
  } else if(a.id==='fulcrum') {
    shell(root,[[-8.75,.035,.038,.12],[-7.75,.38,.31,.16],[-6.50,.62,.46,.22],[-4.2,.82,.66,.28],
      [-2.4,1.04,.75,.18],[-.35,1.08,.69,.14],[3.5,.87,.57,.02],[6.72,.47,.29,.02],[7.3,.09,.07,.02]],skin);
    ball(root,glass,[0,.80,-3.65],[.63,.66,1.90]);
    ball(root,glassRim,[0,.92,-2.67],[.65,.025,.10]);
    pair(root,deep,[{x:0,y:.12,front:-5.40,back:3.62,thickness:.22},{x:1.55,y:.10,front:-4.68,back:4.51,thickness:.29},{x:3.1,y:.14,front:-.52,back:3.15,thickness:.09}]);
    wingControls=wingSet(root,skin,deep,a.span,.22,-3.08,3.52,.68,2.57,true,false);
    pair(root,skin,[{x:.77,y:.13,front:3.52,back:6.94,thickness:.14},{x:3.84,y:.07,front:5.31,back:6.86,thickness:.054}]);
    for(const s of [-1,1]) {
      const pod=new T.Group(); pod.position.x=s*1.03; root.add(pod);
      shell(pod,[[-2.56,.48,.54,-.54],[-1.95,.73,.64,-.42],[3.83,.68,.60,-.34],[5.97,.61,.53,-.25],[6.51,.49,.44,-.25]],deep);
      box(pod,black,[0,-.52,-2.58],[.87,.72,.15]);
      fin(root,deep,s*1.20,.41,2.28,6.30,4.72,6.31,2.47,-s*.15);
      const glow=new T.Mesh(new T.ConeGeometry(.52,3.2,18,1,true),
        new T.MeshBasicMaterial({color:'#ff9241',transparent:true,opacity:.64,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending}));
      glow.rotation.x=Math.PI/2; glow.position.set(s*1.03,-.25,7.53);root.add(glow);plumes.push(glow);
      ball(pod,black,[0,-.25,6.36],[.48,.44,.28]);
      ring(pod,metal,[0,-.25,6.48],.465,.076);
    }
    titleDecal(root,'29','#ece8d1',.84,.49,-3.14,1.15);
    ball(root,red,[0,1.43,-3.04],[.06,.05,.06]);
  } else {
    const cargo=a.id==='globemaster';
    const L=a.length, R=cargo?3.08:1.89, front=cargo?-.49:-.52;
    shell(root,[[L*front,.09,.14,.04],[L*(front+.021),R*.48,R*.45,.0],[L*(front+.059),R*.79,R*.82,.10],
      [L*(front+.115),R*.96,R*.99,.03],[L*(front+.19),R,R*(cargo?1.12:1.0),.02],
      [L*.24,R,R*(cargo?1.12:1.0),.02],[L*.32,R*.86,R*.92,.28],[L*.43,R*.49,R*.47,R*.39],
      [L*.51,R*.075,R*.11,R*.57],[L*.523,.04,.05,R*.59]],skin,accent,deep,!cargo);
    windshield(root,L*(front+.070),R*.59,R*.84);
    if(cargo) {
      cabinWindows(root,2.68,.64,L*-.365,L*-.295,3,.18,.21);
      for(const s of [-1,1]) ball(root,deep,[s*2.85,-1.44,.15],[1.16,.92,6.75]);
      pair(root,skin,[{x:0,y:8.10,front:17.2,back:24.3,thickness:.34},{x:9.55,y:8.63,front:20.9,back:24.17,thickness:.16}]);
      fin(root,deep,0,1.3,8.35,26.6,17.00,24.76,7.44);
      titleDecal(root,'GLOBAL LIFT','#465953',3.08,1.25,-8.5,8.8);
    } else {
      cabinWindows(root,1.834,.53,-15.0,12.5,32,.136,.171);
      pair(root,white,[{x:0,y:.41,front:11.2,back:19.75,thickness:.32},{x:6.73,y:1.42,front:15.15,back:19.65,thickness:.12}]);
      fin(root,accent,0,1.12,6.85,19.65,15.2,18.96,6.45);
      titleDecal(root,'SKYWARD','#166073',1.879,.99,-10.54,6.1);
    }
    const y=cargo?1.85:-1.05;
    wingControls=wingSet(root,white,accent,a.span,y,cargo?-9:-5.9,cargo?7:4,cargo?5.4:3.4,cargo?10.3:6.1,true,true);
    for(const [x,ey,ez] of a.engine.positions) {
      const pod=new T.Group(); pod.position.set(x,ey,ez); root.add(pod);
      const r=cargo?1.52:1.04, len=cargo?5.11:3.02;
      shell(pod,[[-len*.53,r*.85,r*.85],[-len*.40,r,r],[-len*.05,r*.98,r*.93],[len*.31,r*.72,r*.70],[len*.5,r*.46,r*.44]],cargo?deep:accent);
      ring(pod,metal,[0,0,-len*.52],r*.79,r*.107);
      ball(pod,black,[0,0,-len*.48],[r*.79,r*.79,r*.17]);
      const spinner=new T.Group();spinner.position.z=-len*.54; pod.add(spinner);fans.push(spinner);
      for(let j=0;j<12;j++) {
        const blade=box(spinner,metal,[Math.cos(j*Math.PI/6)*r*.43,Math.sin(j*Math.PI/6)*r*.43,0],[r*.57,r*.086,.038]);
        blade.rotation.z=j*Math.PI/6+.19;
      }
      ball(spinner,silver,[0,0,-r*.10],[r*.22,r*.22,r*.25]);
      ring(pod,metal,[0,0,len*.49],r*.43,r*.065);
      ball(root,landing,[x*.56,y-.10,ez-.65],[r*.18,r*.11,r*.11]).castShadow=false;
    }
  }
  for(const wheel of a.gear.wheels) {
    const g=new T.Group();
    const [x,y,z]=wheel.position;
    const top=a.id==='caravan'&&Math.abs(x)>1?.28:-a.gear.height*.30;
    g.position.set(x*.85,top,z);
    strut(g,metal,[0,0,0],[x*.15,y-top,0],wheel.radius*.19);
    const twins=!a.gear.fixed&&a.engine.kind==='jet';
    for(const shift of twins?[-.23,.23]:[0]) {
      const dx=x*.15+shift*wheel.radius*2.15;
      const tire=item(g,wheelGeometry,rubber,[dx,y-top,0],[wheel.radius,wheel.radius*.49,wheel.radius]); tire.rotation.z=Math.PI/2;
      const hub=item(g,wheelGeometry,metal,[dx,y-top,0],[wheel.radius*.54,wheel.radius*.53,wheel.radius*.54]);hub.rotation.z=Math.PI/2;
    }
    root.add(g);gear.push(g);
  }
  beacon=ball(root,red,[0,a.id==='globemaster'?3.74:a.id==='boeing'?1.98:1.68,a.length*.17],[.065*a.length/10,.055*a.length/10,.065*a.length/10]);
  beacon.castShadow=false;
  let time=0;
  return {root,update(dt,f) {
    time+=dt;
    blades.forEach((g,i)=>g.rotation.z=(g.rotation.z+dt*(f?f.engines[i].rpm*.72:25))%(Math.PI*2));
    fans.forEach((g,i)=>g.rotation.z=(g.rotation.z+dt*(f?f.engines[i].rpm*.44:14))%(Math.PI*2));
    plumes.forEach((g,i)=>{
      g.visible=Boolean(f?.afterburn&&f.engines[i].running&&f.engines[i].output>.68);
      g.scale.setScalar(1+Math.sin(time*82+i)*.15);
    });
    for(let i=0;i<gear.length;i++) {
      gear[i].visible=(f?.gear??1)>.075;
      if(!a.gear.fixed) gear[i].rotation.z=(1-(f?.gear??1))*(i%2===0?1:-1)*1.44;
    }
    for(const surface of wingControls) {
      surface.pivot.rotation.x=surface.flap?(f?.flaps??0)*DEG*surface.side:-(f?.axes.roll??0)*a.aero.deflection[2]*DEG;
    }
    beacon.visible=time%1.35<.21;
  }};
}
function ring(p:T.Group,m:T.Material,pos:Point,r:number,t:number) {
  return item(p,new T.TorusGeometry(r,t,8,24),m,pos,[1,1,1]);
}
