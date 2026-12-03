import { cockpitView } from './flight-deck.ts';
import * as T from 'three';
import { type Airframe, buildModel } from './aircraft/model.ts';
import type { Aircraft } from './aircraft/types.ts';
import { makeAirports, setAirfieldLights, updatePapi } from './airport-scene.ts';
import { FlightCamera } from './camera.ts';
import { hash, WORLD } from './geography.ts';
import { DEG, UP } from './math.ts';
import type { Navigation } from './navigation.ts';
import type { FlightPhysics } from './physics.ts';
import { Terrain } from './terrain.ts';
import { climates, daylight } from './weather.ts';

export const graphics=[
  {name:'Low',ratio:.73,range:34000,terrain:28,shadow:0,clouds:.58},
  {name:'Medium',ratio:1,range:51500,terrain:40,shadow:1024,clouds:.76},
  {name:'High',ratio:1.35,range:71000,terrain:52,shadow:1536,clouds:1},
  {name:'Ultra',ratio:1.75,range:96000,terrain:66,shadow:2048,clouds:1.25}
];
const skyVert=`
varying vec3 worldDir;
void main() {
  worldDir=position;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}`;
const skyFrag=`
uniform vec3 upperColor;
uniform vec3 horizonColor;
uniform vec3 sunColor;
uniform vec3 sunDir;
uniform float night;
varying vec3 worldDir;
void main() {
  vec3 d=normalize(worldDir);
  vec3 c=mix(horizonColor,upperColor,pow(clamp(d.y*2.10,0.0,1.0),0.48));
  float light=clamp(dot(d,sunDir),0.0,1.0);
  c=mix(c,sunColor,0.24*pow(light,12.0)*(1.0-night));
  c+=sunColor*pow(light,1080.0)*1.35*(1.0-night);
  vec2 seed=floor(vec2(atan(d.z,d.x)*730.0,asin(d.y)*730.0));
  float n=fract(sin(dot(seed,vec2(12.9898,78.233)))*43758.5453);
  c+=vec3(.59,.65,.82)*step(.9991,n)*night*smoothstep(.03,.46,d.y);
  gl_FragColor=vec4(c,1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
const oceanVert=`
varying vec3 localPosition;
varying vec3 worldPosition;
void main(){
 localPosition=position;
 worldPosition=(modelMatrix*vec4(position,1.)).xyz;
 gl_Position=projectionMatrix*viewMatrix*vec4(worldPosition,1.);
}`;
const oceanFrag=`
varying vec3 localPosition;
varying vec3 worldPosition;
uniform float time;
uniform vec3 water;
uniform vec3 sky;
uniform vec3 sun;
uniform float range;
void main(){
 vec3 v=cameraPosition-worldPosition; float dist=length(v); v=normalize(v);
 float x=localPosition.x; float z=localPosition.y;
 float small=sin(x*.037+z*.016+time*.6)+sin(x*.011-z*.059+time*.74)+sin(x*.22+z*.2+time*1.0)*.24;
 vec3 n=normalize(vec3(.021*small,1.,.026*sin(z*.039-x*.015-time*.75)));
 float fresnel=pow(1.-clamp(dot(v,n),0.,1.),3.);
 vec3 c=mix(water*(1.+small*.047),sky,.70*fresnel);
 float shine=pow(max(0.,dot(reflect(-sun,n),v)),55.);
 c+=vec3(.59,.51,.37)*shine*.50*max(0.,sun.y);
 c=mix(c,sky,smoothstep(range*.23,range*.90,dist));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
interface Cloud {mesh:T.Sprite;x:number;z:number;y:number;size:number;rank:number}
function cloudTexture(seed:number) {
  const c=document.createElement('canvas');c.width=512;c.height=192;
  const ctx=c.getContext('2d')!;
  for(let i=0;i<42;i++) {
    const x=75+363*hash(i+seed,93,0),y=45+93*hash(i,seed+21,0);
    const u=(x-256)/215;
    const r=(23+hash(i+seed,55,563)*55)*(1-.3*Math.abs(u));
    const gradient=ctx.createRadialGradient(x,y-r*.10,r*.065,x,y,r);
    const shade=Math.round(230+24*hash(i,seed));
    gradient.addColorStop(0,'rgba('+shade+','+(shade+1)+',255,0.56)');
    gradient.addColorStop(.52,'rgba('+shade+','+(shade+1)+',255,0.32)');
    gradient.addColorStop(1,'rgba(182,200,215,0)');
    ctx.fillStyle=gradient;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;return texture;
}
export class WorldView {
  readonly renderer:T.WebGLRenderer;
  readonly canvas:HTMLCanvasElement;
  readonly scene=new T.Scene();
  readonly camera=new T.PerspectiveCamera(45,1,.46,110000);
  readonly rig:FlightCamera;
  readonly origin=new T.Vector3();
  readonly terrain=new Terrain();
  readonly airfields=makeAirports();
  private airframe?:Airframe;
  private lastAircraft?:Aircraft;
  private readonly models=new Map<string,Airframe>();
  private readonly sky:T.Mesh;
  private readonly water:T.Mesh;
  private readonly sun=new T.DirectionalLight();
  private readonly hemisphere=new T.HemisphereLight('#e4f0f4','#99916d',1.45);
  private readonly clouds:Cloud[]=[];
  private readonly markers=new T.Group();
  private markerMeshes:T.Mesh[]=[];
  private markerMaterial=new T.MeshBasicMaterial({color:'#e975d6',transparent:true,opacity:.76,depthWrite:false,wireframe:true});
  private markerGeo=new T.OctahedronGeometry(50);
  private readonly rendered=new T.Vector3();
  private readonly q=new T.Quaternion();
  private readonly temp=new T.Vector3();
  private readonly sunDir=new T.Vector3();
  private skyUniforms={upperColor:{value:new T.Color()},horizonColor:{value:new T.Color()},sunColor:{value:new T.Color()},sunDir:{value:this.sunDir},night:{value:0}};
  private waterUniforms={time:{value:0},water:{value:new T.Color('#346b73')},sky:{value:new T.Color()},sun:{value:this.sunDir},range:{value:60000}};
  private viewConfig=graphics[1];
  private climate=1;
  private clock=0;
  private shadowCenter=new T.Vector3();
  private live=false;
  private previewYaw=0;
  private previewPitch=0;
  private previewFrame=0;
  private renderedFrames=0;
  private readonly showcase=new T.Vector3(39400,1630,61600);

  constructor(host:HTMLElement,isLive:()=>boolean) {
    this.renderer=new T.WebGLRenderer({antialias:true,powerPreference:'high-performance'});
    this.renderer.outputColorSpace=T.SRGBColorSpace;
    this.renderer.toneMapping=T.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure=1.03;
    this.renderer.shadowMap.type=T.PCFSoftShadowMap;
    this.canvas=this.renderer.domElement;
    this.canvas.setAttribute('aria-label','3D flight viewport');
    this.canvas.tabIndex=-1;
    host.append(this.canvas);
    this.canvas.addEventListener('pointerdown',event=>{
      if(this.live||event.button!==0) return;
      this.canvas.setPointerCapture(event.pointerId);
    });
    this.canvas.addEventListener('pointermove',event=>{
      if(this.live||!this.canvas.hasPointerCapture(event.pointerId)) return;
      this.previewYaw+=event.movementX*.009;
      this.previewPitch=T.MathUtils.clamp(this.previewPitch+event.movementY*.006,-.78,.78);
    });
    this.rig=new FlightCamera(this.camera,this.canvas,isLive);
    this.scene.fog=new T.Fog('#abbfc4',6000,65000);
    this.sky=new T.Mesh(new T.SphereGeometry(93000,64,32),new T.ShaderMaterial({uniforms:this.skyUniforms,vertexShader:skyVert,fragmentShader:skyFrag,side:T.BackSide,depthWrite:false,fog:false}));
    this.sky.frustumCulled=false;this.sky.renderOrder=-10;this.scene.add(this.sky);
    this.water=new T.Mesh(new T.PlaneGeometry(WORLD*2.7,WORLD*2.7),new T.ShaderMaterial({uniforms:this.waterUniforms,vertexShader:oceanVert,fragmentShader:oceanFrag}));
    this.water.rotation.x=-Math.PI/2;
    this.scene.add(this.water,this.sun,this.sun.target,this.hemisphere,this.terrain.group,this.markers);
    for (const a of this.airfields) this.scene.add(a.group);
    this.sun.castShadow=true;
    this.sun.shadow.normalBias=.25;this.sun.shadow.bias=-.00015;this.sun.shadow.radius=2;
    const cam=this.sun.shadow.camera;
    cam.left=cam.bottom=-83;cam.top=cam.right=83;cam.near=3;cam.far=1400;cam.updateProjectionMatrix();
    const textures=[cloudTexture(348),cloudTexture(22),cloudTexture(677)];
    for(let i=0;i<192;i++) {
      const local=i>=182, index=i-182;
      const size=local?2480+hash(i,91)*2150:1400+hash(i,91)*4800;
      const x=local?17900+index*1880+(hash(i,13)-.5)*3100:(hash(i,13)-.5)*155000;
      const z=local?69000+hash(i,75)*19900:(hash(i,75)-.5)*166000;
      const m=new T.SpriteMaterial({map:textures[i%textures.length],transparent:true,depthWrite:false,color:'#f7f4ed',opacity:.68,fog:true});
      const mesh=new T.Sprite(m);
      mesh.scale.set(size,size*.325,1);
      this.scene.add(mesh);
      this.clouds.push({mesh,x,z,y:local?2610+hash(i,57)*980:2400+hash(i,57)*2200,size,rank:local?.20+hash(i,79)*.35:hash(i,79)});
    }
    new ResizeObserver(()=>this.resize()).observe(host);
    this.setGraphics(1,1);
    this.environment(1,1);
    this.resize();
  }
  resize() {
    const area=this.canvas.parentElement!;
    if(!area.clientWidth||!area.clientHeight) return;
    this.renderer.setSize(area.clientWidth,area.clientHeight,false);
    this.camera.aspect=area.clientWidth/area.clientHeight;
    this.camera.updateProjectionMatrix();
  }
  setGraphics(index:number,scale:number) {
    const next=graphics[index];
    this.viewConfig=next;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio||1,next.ratio)*scale);
    this.renderer.shadowMap.enabled=Boolean(next.shadow);
    this.sun.shadow.mapSize.set(next.shadow||512,next.shadow||512);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map=null;
    this.resize();
    this.environment(this.climate,this.timePreset);
  }
  private timePreset=1;
  environment(weather:number,time:number) {
    this.climate=weather;this.timePreset=time;
    const c=climates[weather], d=daylight[time];
    this.skyUniforms.upperColor.value.set(d.sky).lerp(new T.Color('#718087'),c.cover*.25*Number(time!==3));
    this.skyUniforms.horizonColor.value.set(d.horizon).lerp(new T.Color('#a9b5b4'),c.cover*.30*Number(time!==3));
    this.skyUniforms.sunColor.value.set(d.sun);
    this.sunDir.set(Math.cos(d.az)*Math.cos(d.angle),Math.sin(d.angle),Math.sin(d.az)*Math.cos(d.angle)).normalize();
    this.skyUniforms.night.value=Number(time===3);
    this.sun.color.set(d.sun);this.sun.intensity=d.light*(1-c.cover*.55);
    this.hemisphere.intensity=d.ambient*(1-c.cover*.12);
    this.hemisphere.color.set(time===3?'#7186a4':time===2||time===0?'#ead6bf':'#daeafa');
    (this.scene.fog as T.Fog).color.copy(this.skyUniforms.horizonColor.value);
    const vis=Math.min(c.visibility,this.viewConfig.range);
    (this.scene.fog as T.Fog).near=vis*(weather===4?.07:.105);
    (this.scene.fog as T.Fog).far=vis;
    this.waterUniforms.sky.value.copy(this.skyUniforms.horizonColor.value);
    this.waterUniforms.water.value.set(time===3?'#132c42':'#356f78');
    this.waterUniforms.range.value=vis;
    const cloudCount=.23+c.cover*.83;
    for(const cloud of this.clouds) {
      cloud.mesh.visible=cloud.rank<cloudCount*this.viewConfig.clouds;
      cloud.mesh.material.color.set(time===3?'#3f5470':weather===6?'#aab0b1':weather===2?'#d1d2c8':'#fff7e8');
      cloud.mesh.material.opacity=weather===6?.92:.76;
    }
    setAirfieldLights(time===3);
  }
  loadAircraft(a:Aircraft,live:boolean) {
    this.live=live;
    if(a!==this.lastAircraft) {
      const old=this.airframe?.root;
      old?.removeFromParent();
      this.airframe=this.models.get(a.id)??buildModel(a);
      this.models.set(a.id,this.airframe);
      this.scene.add(this.airframe.root);
      this.lastAircraft=a;
    }
    this.rig.reset();
    this.previewFrame=0;
  }
  private scenery(center:T.Vector3,prime:boolean) {
    if(Math.hypot(center.x-this.origin.x,center.z-this.origin.z)>2100) {
      const nx=Math.round(center.x/4096)*4096,nz=Math.round(center.z/4096)*4096;
      this.temp.set(nx-this.origin.x,0,nz-this.origin.z);
      this.rig.shift(this.temp);
      this.origin.x=nx;this.origin.z=nz;
    }
    const cfg=this.viewConfig;
    const range=Math.min(cfg.range,climates[this.climate].visibility*1.21)+(this.live?0:6000);
    this.terrain.stream(center.x,center.z,this.origin,range,cfg.terrain,cfg.terrain>33,prime);
    for(const a of this.airfields) {
      a.group.position.set(a.airport.x-this.origin.x,a.airport.elev,a.airport.z-this.origin.z);
      a.group.visible=Math.hypot(center.x-a.airport.x,center.z-a.airport.z)<22500;
      if(a.group.visible&&this.renderedFrames%8===0) updatePapi(a,center);
    }
    this.shadowCenter.copy(center).sub(this.origin);
    this.sun.position.copy(this.shadowCenter).addScaledVector(this.sunDir,700);
    this.sun.target.position.copy(this.shadowCenter);
    this.water.position.set(-this.origin.x,0,-this.origin.z);
    this.waterUniforms.time.value=this.clock;
    for(const c of this.clouds) if(c.mesh.visible) {
      const w=climates[this.climate].wind;
      c.mesh.position.set(c.x-this.origin.x+w[0]*this.clock,c.y+(this.climate===6?-750:0),c.z-this.origin.z+w[1]*this.clock);
    }
  }
  preview(dt:number) {
    this.live=false; this.clock+=dt;
    const a=this.lastAircraft,model=this.airframe;
    if(!model||!a) return;
    this.scenery(this.showcase,this.previewFrame++===0);
    model.update(dt);
    const l=Math.max(a.span,a.length);
    model.root.visible=true;
    model.root.position.copy(this.showcase).sub(this.origin);
    model.root.rotation.set(this.previewPitch+.019+Math.sin(this.clock*.55)*.018,this.previewYaw-.22+Math.sin(this.clock*.30)*.21,-.076,'YXZ');
    const angle=Math.sin(this.clock*.29)*.145;
    this.camera.position.copy(model.root.position).add(this.temp.set(l*(1.21+angle),l*.315,-l*(1.045-angle)));
    this.camera.up.copy(UP);
    this.camera.fov=44;
    const wide=this.camera.aspect>1.55;
    this.camera.lookAt(this.temp.set(model.root.position.x+l*(wide?.14:.064),model.root.position.y-l*(wide?.155:.215),model.root.position.z+l*(wide?.24:.08)));
    this.camera.updateProjectionMatrix();
    this.markers.visible=false;
    this.draw();
  }
  flight(dt:number,alpha:number,f:FlightPhysics,nav:Navigation) {
    const model=this.airframe;
    if(!model) return;
    this.live=true;this.clock+=dt;
    this.scenery(f.position,this.previewFrame++===0);
    this.rendered.copy(f.previous).lerp(f.position,alpha);
    this.q.slerpQuaternions(f.previousRotation,f.rotation,alpha);
    model.root.position.copy(this.rendered).sub(this.origin);
    model.root.quaternion.copy(this.q);
    model.root.visible=this.rig.mode!==3&&this.rig.mode!==cockpitView;
    model.update(dt,f);
    this.rig.update(dt,f,this.rendered,this.q,this.origin);
    this.markers.visible=nav.settings.markers;
    if(this.markers.visible) {
      while(this.markerMeshes.length<nav.route.length) {
        const m=new T.Mesh(this.markerGeo,this.markerMaterial);this.markers.add(m);this.markerMeshes.push(m);
      }
      this.markerMeshes.forEach((m,i)=>{
        m.visible=i>=nav.next&&i<nav.route.length&&i<nav.route.length-1;
        if(m.visible) {
          m.position.copy(nav.route[i].p).sub(this.origin);
          m.rotation.y=this.clock*.30;
        }
      });
    }
    this.draw();
  }
  private draw() {
    this.sky.position.copy(this.camera.position);
    this.renderer.render(this.scene,this.camera);
    this.renderedFrames++;
  }
}
