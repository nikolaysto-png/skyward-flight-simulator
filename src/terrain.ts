import * as T from 'three';
import { airports, coast, forest, hash, heightAt, noise, river, terrainPalette } from './geography.ts';
import { clamp } from './math.ts';

const groundMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:.97});
const unitBox=new T.BoxGeometry(1,1,1);
const trunkMat=new T.MeshStandardMaterial({color:'#5d5140',roughness:1});
const foliage=new T.MeshStandardMaterial({color:'#ffffff',roughness:1,flatShading:true});
const treeGeo=new T.ConeGeometry(1,1,6);
const roofs=new T.MeshStandardMaterial({color:'#ffffff',roughness:.91});
const roadMat=new T.MeshStandardMaterial({color:'#71786b',roughness:1,side:T.DoubleSide});
const bridgeMat=new T.MeshStandardMaterial({color:'#818583',roughness:.8});
const settlementCenters=[
  {x:20100,z:58700,size:2400,city:true},{x:-21600,z:-54000,size:1500,city:false},
  {x:33100,z:57200,size:900,city:false},{x:-35800,z:25100,size:1150,city:false},
  {x:-11900,z:36200,size:970,city:false},{x:1600,z:-6700,size:1100,city:false},
  {x:22300,z:21690,size:1050,city:false},{x:-20700,z:10500,size:830,city:false},
  {x:-3200,z:-36300,size:1400,city:false}
];
const surfaceColors=new Map<string,T.Color>();
const colorOf=(name:string)=>{
  let c=surfaceColors.get(name);
  if(!c) { c=new T.Color(name); surfaceColors.set(name,c); }
  return c;
};
interface Tile {
  key:string; x:number; z:number; size:number; detail:number; objects:boolean;
}
interface Chunk {spec:Tile; group:T.Group}
function tiles(x:number,z:number,distance:number,maxDetail:number,enhanced:boolean) {
  const base=4096, result:Tile[]=[];
  function visit(cx:number,cz:number,size:number) {
    const edge=Math.hypot(Math.max(0,Math.abs(cx+size/2-x)-size/2),Math.max(0,Math.abs(cz+size/2-z)-size/2));
    if(edge>distance) return;
    if(size>base && edge<size*(enhanced?1.18:.93)) {
      const h=size/2;
      visit(cx,cz,h);visit(cx+h,cz,h);visit(cx,cz+h,h);visit(cx+h,cz+h,h);
    } else {
      const detail=size===base?(edge<5000?maxDetail:Math.round(maxDetail*.66)):size===base*2?26:24;
      result.push({key:cx+','+cz+','+size,x:cx,z:cz,size,detail,objects:size===base&&edge<(enhanced?7200:4500)});
    }
  }
  for(let j=-3;j<3;j++) for(let i=-3;i<3;i++) visit(i*65536,j*65536,65536);
  return result.sort((a,b)=>Math.hypot(a.x+a.size/2-x,a.z+a.size/2-z)-Math.hypot(b.x+b.size/2-x,b.z+b.size/2-z));
}
function createGround(s:Tile,neighbors:Tile[]) {
  const pos:number[]=[], col:number[]=[], idx:number[]=[];
  const n=s.detail,stride=n+1,d=s.size/n;
  for(let j=0;j<=n;j++) for(let i=0;i<=n;i++) {
    const x=s.x+i*d,z=s.z+j*d;
    let y=heightAt(x,z);
    // Match fine tile edges to the coarser neighbor's sampled surface. This removes
    // T-junction cracks when the view changes terrain level of detail.
    const edges:[boolean,number,number][]=[
      [i===0,s.x,z], [i===n,s.x+s.size,z], [j===0,s.z,x], [j===n,s.z+s.size,x]
    ];
    for(let edge=0;edge<edges.length;edge++) {
      const [onEdge,fixed,along]=edges[edge];
      if(!onEdge) continue;
      const neighbor=neighbors.find(v=>edge===0?v.x+v.size===fixed&&along>=v.z&&along<=v.z+v.size:
        edge===1?v.x===fixed&&along>=v.z&&along<=v.z+v.size:
        edge===2?v.z+v.size===fixed&&along>=v.x&&along<=v.x+v.size:
        v.z===fixed&&along>=v.x&&along<=v.x+v.size);
      if(!neighbor) continue;
      const step=neighbor.size/neighbor.detail;
      if(step<=d*1.001) continue;
      const start=edge<2?neighbor.z:neighbor.x,end=start+neighbor.size;
      const a=clamp(start+Math.floor((along-start)/step)*step,start,end);
      const b=Math.min(end,a+step),blend=b===a?0:(along-a)/(b-a);
      const h0=edge<2?heightAt(fixed,a):heightAt(a,fixed);
      const h1=edge<2?heightAt(fixed,b):heightAt(b,fixed);
      y=h0+(h1-h0)*blend;
    }
    const p=terrainPalette(x,z,y);
    const base=colorOf(p.color);
    const jitter=1+(noise(x/101,z/101)-.5)*p.spread+(noise(x/2200,z/2200)-.5)*.11;
    const dx=heightAt(x+38,z)-heightAt(x-38,z);
    const dz=heightAt(x,z+38)-heightAt(x,z-38);
    const slope=clamp(1+dx*.004+dz*.0019,.68,1.20);
    pos.push(i*d,y,j*d); col.push(base.r*jitter*slope,base.g*jitter*slope,base.b*jitter*slope);
  }
  for(let j=0;j<n;j++) for(let i=0;i<n;i++) {
    const v=j*stride+i;
    idx.push(v,v+stride,v+1,v+1,v+stride,v+stride+1);
  }
  const perimeter=[
    ...Array.from({length:stride},(_,i)=>i),...Array.from({length:n},(_,i)=>(i+2)*stride-1),
    ...Array.from({length:n},(_,i)=>stride*stride-2-i),...Array.from({length:n-1},(_,i)=>(n-1-i)*stride)
  ];
  const start=pos.length/3;
  for(const v of perimeter) {
    pos.push(pos[v*3],pos[v*3+1]-(18+s.size*.008),pos[v*3+2]);
    col.push(col[v*3]*.83,col[v*3+1]*.83,col[v*3+2]*.83);
  }
  for(let i=0;i<perimeter.length;i++) {
    const j=(i+1)%perimeter.length;
    idx.push(perimeter[i],start+i,perimeter[j],perimeter[j],start+i,start+j);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const uv:number[]=[];
  for(let i=0;i<pos.length;i+=3) uv.push(pos[i]+s.x,pos[i+2]+s.z);
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setAttribute('color',new T.Float32BufferAttribute(col,3));
  geo.setIndex(idx);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,groundMaterial);mesh.receiveShadow=true;
  return mesh;
}
const dummy=new T.Object3D();
interface Instance {x:number;y:number;z:number;w:number;h:number;d:number;yaw:number;color?:string}
function instanced(group:T.Group,items:Instance[],geo:T.BufferGeometry,mat:T.Material,shadows=false) {
  if(!items.length) return;
  const mesh=new T.InstancedMesh(geo,mat,items.length);
  items.forEach((v,i)=>{
    dummy.position.set(v.x,v.y,v.z);dummy.scale.set(v.w,v.h,v.d);dummy.rotation.set(0,v.yaw,0);
    dummy.updateMatrix();mesh.setMatrixAt(i,dummy.matrix);
    if(v.color) mesh.setColorAt(i,colorOf(v.color));
  });
  mesh.receiveShadow=shadows;mesh.castShadow=false;group.add(mesh);
}
function scenery(s:Tile,group:T.Group) {
  const leaves:Instance[]=[], trunks:Instance[]=[], buildings:Instance[]=[];
  const greens=['#3c5a43','#4f6c4a','#5a7149','#365a45','#6e804e'];
  const wallColors=['#babba7','#a1ada2','#909e99','#bbb093','#a67f69','#a8aba3'];
  for(let i=0;i<840;i++) {
    const x=hash(s.x+i,s.z,632)*s.size,z=hash(i+217,s.z+s.x,111)*s.size;
    const wx=s.x+x,wz=s.z+z;
    const h=heightAt(wx,wz), f=forest(wx,wz);
    if(h<14||h>1875||f<.53||hash(i,s.x+3,33)>clamp((f-.52)*5,.05,.97)) continue;
    if(airports.some(a=>Math.abs(wx-a.x)<1780&&Math.abs(wz-a.z)<a.runways[0].length/2+390)) continue;
    if(settlementCenters.some(city=>Math.hypot(city.x-wx,city.z-wz)<city.size*.65)) continue;
    const size=5+14*hash(i,s.z,43), yaw=hash(i,s.x)*6.28;
    const color=greens[Math.floor(hash(i,17,s.x)*greens.length)];
    trunks.push({x,y:h+size*.22,z,w:size*.14,h:size*.55,d:size*.13,yaw});
    leaves.push({x,y:h+size*.61,z,w:size*.32,h:size,d:size*.31,yaw,color});
    if(i%3===0) leaves.push({x:x+size*.10,y:h+size*.37,z,w:size*.39,h:size*.70,d:size*.36,yaw,color});
  }
  for(const city of settlementCenters) {
    if(city.x+city.size<s.x||city.z+city.size<s.z||city.x-city.size>s.x+s.size||city.z-city.size>s.z+s.size) continue;
    const step=city.city?91:123,count=Math.ceil(city.size/step);
    for(let i=-count;i<=count;i++) for(let j=-count;j<=count;j++) {
      const a=hash(i,j,city.x), radius=Math.hypot(i*step,j*step)/city.size;
      if(radius>.99||a<(city.city?.16:.58)+radius*.18) continue;
      const x=city.x+i*step+(hash(i,j,city.z)-.5)*48,z=city.z+j*step+(hash(j,i,city.x)-.5)*55;
      if(x<s.x||x>=s.x+s.size||z<s.z||z>=s.z+s.size||airports.some(a=>Math.hypot(a.x-x,a.z-z)<1150)) continue;
      const y=heightAt(x,z);
      if(y<8) continue;
      const size=(city.city?13:8)+a*(city.city?44:23);
      const h=city.city?7+(1-radius)*a*a*107:4+a*9;
      buildings.push({x:x-s.x,y:y+h*.47,z:z-s.z,w:size,h,d:size*(.65+hash(i,j)*.53),yaw:.06,color:wallColors[Math.floor(hash(i,j,322)*wallColors.length)]});
    }
  }
  for(let i=0;i<18;i++) {
    const x=hash(i+133,s.x,2923)*s.size,z=hash(i,s.z,2222)*s.size;
    const wx=s.x+x,wz=s.z+z,h=heightAt(wx,wz);
    if(h<44||h>137||hash(i,s.z,27)<.68||forest(wx,wz)>.58||airports.some(a=>Math.hypot(a.x-wx,a.z-wz)<2200)) continue;
    buildings.push({x,y:h+4,z,w:33,h:8,d:64,yaw:hash(i,s.x)*3,color:'#a2a3a0'});
  }
  instanced(group,trunks,unitBox,trunkMat);
  instanced(group,leaves,treeGeo,foliage);
  instanced(group,buildings,unitBox,roofs,true);
}
function roads(s:Tile,g:T.Group) {
  if(s.size>16384) return;
  const vertices:number[]=[], index:number[]=[], bridges:Instance[]=[];
  const draw=(road:(u:number)=>[number,number],start:number,end:number,width:number)=>{
    // Adjacent tiles share a global sample grid. Each segment belongs to one tile.
    for(let u=Math.floor(start/98)*98;u<=end;u+=98) {
      const [x,z]=road(u),[nx,nz]=road(u+98);
      const mx=(x+nx)/2,mz=(z+nz)/2;
      if(mx<s.x||mx>=s.x+s.size||mz<s.z||mz>=s.z+s.size||mx>coast(mz)-260||
        airports.some(a=>Math.abs(mx-a.x)<1700&&Math.abs(mz-a.z)<a.runways[0].length/2+420)) continue;
      const n=vertices.length/3;
      for(const t of [u,u+98]) {
        const [cx,cz]=road(t),[ax,az]=road(t-1),[bx,bz]=road(t+1);
        const scale=width*.5/Math.hypot(bx-ax,bz-az),px=-(bz-az)*scale,pz=(bx-ax)*scale;
        for(const side of [1,-1]) {
          const vx=cx+side*px,vz=cz+side*pz;
          vertices.push(vx-s.x,Math.max(2.2,heightAt(vx,vz))+.62,vz-s.z);
        }
      }
      index.push(n,n+1,n+2,n+1,n+3,n+2);
      if(heightAt(mx,mz)<2&&Math.abs(mz-river(mx))<800) {
        bridges.push({x:mx-s.x,y:1.55,z:mz-s.z,w:width*.95,h:2.2,d:Math.hypot(nx-x,nz-z),yaw:Math.atan2(nx-x,nz-z),color:'#727a77'});
      }
    }
  };
  draw(z=>[coast(z)-7000+Math.sin(z/19400)*3600,z],s.z-196,s.z+s.size+196,24);
  draw(z=>[-19300+Math.sin(z/8500)*2400+Math.sin(z/3700)*900,z],s.z-196,s.z+s.size+196,18);
  for(const band of [-54500,35000,59100]) draw(x=>[x,band+Math.sin(x/6800+band)*1500],s.x-196,s.x+s.size+196,20);
  if(index.length) {
    const geo=new T.BufferGeometry();geo.setIndex(index);geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.computeVertexNormals();
    g.add(new T.Mesh(geo,roadMat));
  }
  instanced(g,bridges,unitBox,bridgeMat);
}
export class Terrain {
  private readonly chunks=new Map<string,Chunk>();
  private queue:Tile[]=[];
  private currentTiles:Tile[]=[];
  private staged=new Map<string,Chunk>();
  private wanted=new Set<string>();
  private lastX=Infinity;private lastZ=Infinity;private signature='';
  private readonly pool:T.Group[]=[];
  readonly group=new T.Group();
  stream(x:number,z:number,origin:T.Vector3,distance:number,detail:number,enhanced:boolean,prime=false) {
    const signature=distance+':'+detail+':'+enhanced;
    if(Math.hypot(x-this.lastX,z-this.lastZ)>1050||signature!==this.signature) {
      this.lastX=x;this.lastZ=z;this.signature=signature;
      const render=tiles(x,z,distance,detail,enhanced);
      this.currentTiles=render;
      this.wanted=new Set(render.map(s=>s.key));
      for(const [key,c] of this.staged) {
        if(!this.wanted.has(key)) {this.recycle(c.group);this.staged.delete(key);}
      }
      this.queue=render.filter(s=>{
        const chunk=this.staged.get(s.key)??this.chunks.get(s.key);
        return !chunk||Math.abs(chunk.spec.detail-s.detail)>8||chunk.spec.objects!==s.objects;
      });
    }
    for(let n=0;n<(prime?17:2)&&this.queue.length;n++) {
      const spec=this.queue.shift()!;
      const old=this.staged.get(spec.key);
      if(old) this.recycle(old.group);
      const group=this.pool.pop()??new T.Group();
      const neighbors=this.currentTiles.filter(v=>v!==spec&&(
        ((v.x+v.size===spec.x||spec.x+spec.size===v.x)&&Math.min(v.z+v.size,spec.z+spec.size)>Math.max(v.z,spec.z))||
        ((v.z+v.size===spec.z||spec.z+spec.size===v.z)&&Math.min(v.x+v.size,spec.x+spec.size)>Math.max(v.x,spec.x))));
      group.add(createGround(spec,neighbors));
      if(spec.objects) scenery(spec,group);
      roads(spec,group);
      this.staged.set(spec.key,{spec,group});
    }
    // Swap the complete coverage between frames so parent and child surfaces never overlap.
    if(!this.chunks.size||!this.queue.length) {
      for(const [key,c] of this.staged) {
        const old=this.chunks.get(key);
        if(old) this.recycle(old.group);
        this.group.add(c.group);
        this.chunks.set(key,c);
      }
      this.staged.clear();
    }
    for(const [key,c] of this.chunks) {
      if(!this.wanted.has(key)&&this.queue.length===0) {
        this.recycle(c.group);this.chunks.delete(key);continue;
      }
      c.group.position.set(c.spec.x-origin.x,0,c.spec.z-origin.z);
    }
  }
  private recycle(group:T.Group) {
    group.removeFromParent();
    for(const child of group.children) {
      const mesh=child as T.Mesh;
      if(mesh.geometry!==unitBox&&mesh.geometry!==treeGeo) mesh.geometry?.dispose();
      if(mesh instanceof T.InstancedMesh) mesh.dispose();
    }
    group.clear();
    if(this.pool.length<36) this.pool.push(group);
  }
}

