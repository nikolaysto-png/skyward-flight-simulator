import './style.css';
import { cockpitView, paintDeck, FlightChecklist } from './flight-deck.ts';
import { fleet } from './aircraft/index.ts';
import { FlightAudio } from './audio.ts';
import { Autopilot } from './autopilot.ts';
import { views } from './camera.ts';
import { airports, runwayPoint, surfaceType } from './geography.ts';
import { Keyboard } from './input.ts';
import { MapCanvas } from './map.ts';
import { clamp, DEG, FT, headingText, KNOT, NM, signed } from './math.ts';
import { createSpawn, formatDistance, formatTime, getCruise, modes, Navigation, type NavSettings, runwayChoices, selection } from './navigation.ts';
import { FlightPhysics, STEP } from './physics.ts';
import { icon, mount } from './ui.ts';
import { WorldView } from './world.ts';

interface Prefs {
  aircraft:number; mode:number; start:number; weather:number; time:number; fuel:number; payload:number;
  assist:boolean; graphics:number; scale:number; invert:boolean; crosswind:boolean; shake:boolean; windScale:number;
  debug:boolean; audio:boolean; volume:number; nav:NavSettings;
}
const baseline:Prefs={aircraft:1,mode:0,start:0,weather:1,time:1,fuel:60,payload:100,assist:false,graphics:1,scale:2,
  invert:false,crosswind:false,shake:true,windScale:100,debug:false,audio:true,volume:72,
  nav:{from:0,to:1,departure:0,arrival:0,via:[],markers:false}};
function persisted():Prefs {
  const defaults=structuredClone(baseline);
  try {
    const raw=JSON.parse(localStorage.getItem('skyward-settings-v1')??'null');
    if(!raw||typeof raw!=='object') return defaults;
    const max:Partial<Record<keyof Prefs,number>>={aircraft:fleet.length-1,mode:6,start:3,weather:7,time:3,fuel:100,graphics:3,scale:3,volume:100,windScale:200};
    for(const k of Object.keys(defaults) as (keyof Prefs)[]) {
      if(k==='nav') continue;
      if(typeof defaults[k]==='boolean'&&typeof raw[k]==='boolean') Object.assign(defaults,{[k]:raw[k]});
      if(typeof defaults[k]==='number'&&typeof raw[k]==='number'&&Number.isFinite(raw[k])) {
        Object.assign(defaults,{[k]:clamp(Math.round(raw[k]),k==='fuel'?2:0,max[k]??100)});
      }
    }
    const n=raw.nav;
    if(n&&typeof n==='object') {
      const integer=(value:unknown,fallback:number,hi:number)=>typeof value==='number'&&Number.isFinite(value)?clamp(Math.round(value),0,hi):fallback;
      const from=integer(n.from,0,airports.length-1);
      let to=integer(n.to,1,airports.length-1);if(to===from) to=from===0?1:0;
      defaults.nav={from,to,departure:integer(n.departure,0,runwayChoices(from).length-1),arrival:integer(n.arrival,0,runwayChoices(to).length-1),
        markers:typeof n.markers==='boolean'?n.markers:false,
        via:Array.isArray(n.via)?n.via.filter((v:unknown)=>Array.isArray(v)&&v.length===2&&v.every(x=>typeof x==='number'&&Number.isFinite(x))).slice(0,12):[]};
    }
  } catch { /* Browser storage is optional. */ }
  return defaults;
}
const prefs=persisted();
const save=()=>{try {localStorage.setItem('skyward-settings-v1',JSON.stringify(prefs));}catch {/* Private browsing may disable storage. */}};
const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id) as T;
const button=(id:string)=>$<HTMLButtonElement>(id);
const input=(id:string)=>$<HTMLInputElement>(id);
const select=(id:string)=>$<HTMLSelectElement>(id);
const set=(id:string,v:number|string)=>{const el=$(id),s=String(v);if(el.textContent!==s)el.textContent=s;};
const val=(id:string,v:number|string)=>{const e=input(id);if(e!==document.activeElement)e.value=String(v);};
const choice=(id:string,f:(n:number)=>void)=>select(id).addEventListener('change',()=>f(Number(select(id).value)));
const check=(id:string,f:(checked:boolean)=>void)=>input(id).addEventListener('change',()=>f(input(id).checked));
const click=(id:string,f:()=>void)=>button(id).addEventListener('click',f);
const slider=(id:string,f:(n:number)=>void)=>input(id).addEventListener('input',()=>f(Number(input(id).value)));
const int=new Intl.NumberFormat('en-US',{maximumFractionDigits:0});
const scales=[.70,.85,1,1.25];
const noMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const app=$('app');
mount(app);
const checklist=new FlightChecklist($('check-items'),$('check-summary'));
let flight:FlightPhysics|undefined;
let nav=new Navigation(prefs.nav,fleet[prefs.aircraft]);
let draft:Navigation|undefined;
let ap=new Autopilot();
let game=false, overlay='', previousOverlay='', mapEditing=false, failed=false, tookOff=false, landed=false, finished=false;
let lastFocus:HTMLElement|undefined;
let toastId:number|undefined;
let accumulated=0, frameMS=16.67, lastRender=0, updateUI=0, updateMap=0, stepsPerRender=0, missionHint='';
let world:WorldView;
let fatal=false;
try {
  world=new WorldView($('preview-slot'),()=>game&&!overlay);
} catch {
  $('preview-slot').innerHTML='<div class="fatal">WebGL 2 is unavailable. Enable browser hardware acceleration and reload.</div>';
  button('start-flight').disabled=true;
  fatal=true;
}
const keys=new Keyboard(()=>game&&!overlay,flightKey);
const audio=new FlightAudio();
const fullMap=new MapCanvas($<HTMLCanvasElement>('full-map'),false);
const miniMap=new MapCanvas($<HTMLCanvasElement>('minimap'),true);

function toast(s:string) {
  const element=$('toast');
  element.textContent=s;element.hidden=false;
  clearTimeout(toastId);
  toastId=window.setTimeout(()=>element.hidden=true,2700);
}
function setOverlay(id:string,back='') {
  if(overlay) $(overlay).hidden=true;
  else lastFocus=document.activeElement instanceof HTMLElement?document.activeElement:undefined;
  overlay=id;
  previousOverlay=back;
  $('front').inert=Boolean(id);
  $('flight').inert=Boolean(id);
  keys.clear();
  if(!id) {
    lastFocus?.focus({preventScroll:true});
    return;
  }
  const modal=$(id);modal.hidden=false;
  modal.querySelector<HTMLElement>('button')?.focus({preventScroll:true});
}
function dismissOverlay() {
  if(overlay==='results-overlay'&&flight?.crashed) {toMenu();return;}
  if(overlay==='map-overlay') {draft=undefined;mapEditing=false;}
  setOverlay(previousOverlay);
}
function drawers() {
  for(const id of ['engines-panel','ap-panel','checklist-panel']) $(id).hidden=true;
}
function openDrawer(id:string) {
  const wasHidden=$(id).hidden;
  drawers();$(id).hidden=!wasHidden;
  if(wasHidden) keys.clear();
}
function setRunways(id:string,index:number,picked:number) {
  select(id).innerHTML=runwayChoices(index).map((text,i)=>'<option value="'+i+'">'+text+'</option>').join('');
  select(id).value=String(picked);
}
function setupFields() {
  const approach=arrivalSetup();
  const airport=approach?prefs.nav.to:prefs.nav.from;
  const fields:Record<string,number>={'setup-mode':prefs.mode,'setup-airport':airport,'setup-position':prefs.start,
    'setup-weather':prefs.weather,'setup-time':prefs.time,'setting-gfx':prefs.graphics,'setting-scale':prefs.scale,'setting-weather':prefs.weather,'setting-time':prefs.time};
  for(const [id,n] of Object.entries(fields))select(id).value=String(n);
  const settings:Record<string,boolean>={'setup-assist':prefs.assist,'setting-assist':prefs.assist,'setting-invert':prefs.invert,
    'setting-crosswind':prefs.crosswind,'setting-shake':prefs.shake,'setting-debug':prefs.debug,'setting-audio':prefs.audio};
  for(const [id,on] of Object.entries(settings))input(id).checked=on;
  input('setup-payload').value=String(prefs.payload);
  input('setup-fuel').value=String(prefs.fuel);
  input('setting-wind').value=String(prefs.windScale);
  set('setting-wind-value',prefs.windScale+'%');
  input('setting-volume').value=String(prefs.volume);
  set('setting-volume-value',prefs.volume+'%');
  setRunways('setup-runway',airport,approach?prefs.nav.arrival:prefs.nav.departure);
  select('setup-airport').closest('label')!.querySelector('span')!.textContent=approach?'Arrival airport':'Departure airport';
  updateStart();
  updateFuel();
}
function arrivalSetup() {return prefs.mode===4||prefs.mode===0&&prefs.start===3;}
function updateStart() {
  select('setup-position').disabled=prefs.mode!==0;
  if(prefs.mode===0) select('setup-position').value=String(prefs.start);
  else select('setup-position').value=String([0,1,0,2,3,0,2][prefs.mode]);
}
function payloadKg() {
  const a=fleet[prefs.aircraft];
  return Math.floor(Math.min(a.payload,a.maxMass-a.empty-a.fuel*prefs.fuel/100)*prefs.payload/100);
}
function updateFuel() {
  const a=fleet[prefs.aircraft],loaded=Math.round(Math.min(a.maxMass,a.empty+payloadKg()+a.fuel*prefs.fuel/100));
  set('payload-value',int.format(payloadKg())+' kg');
  set('fuel-pct',prefs.fuel+'%');
  set('fuel-weight',int.format(loaded)+' kg estimated takeoff weight');
}
function chooseAircraft(i:number) {
  prefs.aircraft=(i+fleet.length)%fleet.length;
  const a=fleet[prefs.aircraft];
  if(!game) {nav.plan(a);if(!fatal) world.loadAircraft(a,false);}
  set('plane-name',a.name);
  set('plane-category',a.type.toUpperCase());
  set('plane-description',a.description);
  set('plane-span',a.span.toFixed(1)+' m');
  set('plane-speed',Math.round(a.speeds.cruise/KNOT)+' kt');
  set('plane-engine',a.engine.positions.length+' × '+(a.engine.kind==='prop'?(a.engine.piston?'piston':'turboprop'):'turbofan'));
  set('plane-mass',int.format(a.maxMass)+' kg');
  document.querySelectorAll<HTMLButtonElement>('[data-aircraft]').forEach((el,j)=>el.setAttribute('aria-pressed',String(j===prefs.aircraft)));
  updateFuel();save();
}
function environment() {
  if(!fatal) {
    world.environment(prefs.weather,prefs.time);
    world.rig.shake=prefs.shake;
  }
  if(flight) {flight.weather=prefs.weather;flight.crosswind=prefs.crosswind;flight.windScale=prefs.windScale/100;}
  save();
}
function updateGraphics() {if(!fatal)world.setGraphics(prefs.graphics,scales[prefs.scale]);save();}

function buildEnginePanel(f:FlightPhysics) {
  $('engine-list').innerHTML=f.engines.map((_,i)=>`<section class="engine-row"><label for="engine-lever-${i}"><strong>Engine ${i+1}</strong><small id="engine-state-${i}"></small></label>
    <input type="range" min="0" max="100" step="1" id="engine-lever-${i}" value="0" aria-label="Engine ${i+1} throttle">
    <div class="drawer-actions"><button class="secondary" id="engine-switch-${i}" type="button"></button><button class="secondary" id="engine-link-${i}" type="button">Link to master</button></div></section>`).join('');
  for(let i=0;i<f.engines.length;i++) {
    slider('engine-lever-'+i,n=>f.engines[i].lever=n/100);
    click('engine-link-'+i,()=>{f.engines[i].lever=null;toast('Engine '+(i+1)+' linked to master throttle');});
    click('engine-switch-'+i,()=>{f.engines[i].running=!f.engines[i].running;});
  }
  button('engine-boost').hidden=!f.aircraft.engine.reverse&&!f.aircraft.engine.afterburn;
  button('engine-vector').hidden=!f.aircraft.engine.thrustVectoring;
  engineValues(f);
}
function engineValues(f:FlightPhysics) {
  val('engine-throttle',Math.round(keys.controls.throttle*100));set('engine-master',Math.round(f.throttle*100)+'%');
  f.engines.forEach((e,i)=>{
    val('engine-lever-'+i,Math.round((e.lever??keys.controls.throttle)*100));
    set('engine-state-'+i,Math.round(e.rpm)+'% '+(f.aircraft.engine.kind==='prop'?'RPM':'N1')+'  ·  '+Math.round(e.temperature)+'°C  ·  '+Math.round(e.fuelFlow*3600)+' kg/h');
    set('engine-switch-'+i,e.running?'Shut down':'Start engine');
  });
  if(f.aircraft.engine.afterburn) set('engine-boost',f.afterburn?'Afterburner on':'Afterburner off');
  else set('engine-boost',f.reverse?'Reverse engaged':'Reverse thrust');
  if(f.aircraft.engine.thrustVectoring)set('engine-vector',f.thrustVectorLock?'Vector lock on (Y)':'Vector lock off (Y)');
}
function apValues() {
  const f=flight;if(!f) return;
  set('ap-engage',ap.active?'Disengage autopilot':'Engage autopilot');
  button('hud-ap').dataset.active=String(ap.active);
  const fields:Record<string,number>={'ap-heading':ap.heading,'ap-alt':ap.altitude,'ap-vs':ap.vs,'ap-speed':ap.speed};
  for(const [id,n] of Object.entries(fields))val(id,n);
  select('ap-lateral').value=ap.lateral;
  select('ap-vertical').value=ap.vertical;
  input('ap-at').checked=ap.autothrottle;
  input('ap-fd').checked=ap.director;
}
function setMissionHint() {
  if(prefs.mode===1) missionHint='Cold and dark. Press I to start the engine(s), P to release the parking brake, then taxi.';
  else if(prefs.mode===4) missionHint='Landing practice. Follow the magenta approach guidance and reduce throttle in the flare.';
  else if(prefs.mode===5) missionHint='Fly to '+airports[prefs.nav.to].name+'. Press M to review your route.';
  else if(prefs.mode===6) missionHint='Hold course and altitude. An engine failure will occur shortly.';
  else if(prefs.mode===3) missionHint='En route. Open the autopilot panel to set heading, altitude and speed.';
  else if(flight?.parking) missionHint='Press P to release the parking brake. Use Q and E to steer while taxiing.';
  else if(prefs.mode===0&&prefs.start===2) missionHint='En route. Press M for your route or J to hold your current course and altitude.';
  else if(prefs.mode===0&&prefs.start===3) missionHint='On final approach. Follow the localizer and glideslope, then brake after touchdown.';
  else missionHint='Press Z for takeoff power. Begin rotating with S around '+Math.round(fleet[prefs.aircraft].speeds.approach*.93/KNOT)+' kt IAS.';
}
function launch() {
  if(fatal) return;
  const a=fleet[prefs.aircraft];
  nav=new Navigation(prefs.nav,a);
  const spawn=createSpawn(a,nav,prefs.mode,prefs.start,prefs.fuel/100,payloadKg());
  flight=new FlightPhysics(a,spawn,prefs.fuel/100,payloadKg());
  checklist.reset();select('check-phase').value=String(prefs.mode===4||prefs.mode===0&&prefs.start===3?2:spawn.speed>0?1:0);
  flight.weather=prefs.weather;flight.crosswind=prefs.crosswind;flight.windScale=prefs.windScale/100;
  nav.findLeg(spawn.position);
  nav.update(flight,false);
  ap=new Autopilot();ap.capture(flight);
  if(spawn.speed===0) {
    ap.speed=Math.round(Math.min(a.speeds.cruise*.83,a.speeds.limit*.85)/KNOT);
    ap.altitude=Math.round(getCruise(a)/FT);
    ap.vs=750;
  }
  clearTimeout(toastId);$('toast').hidden=true;
  if(prefs.mode===4) {ap.lateral='approach';ap.vertical='route';}
  if(prefs.mode===5) {ap.lateral='route';ap.vertical='route';}
  setOverlay('');
  game=true;failed=false;tookOff=spawn.speed>0;landed=false;finished=false;accumulated=0;
  $('front').hidden=true;$('flight').hidden=false;$('instruments').hidden=false;
  document.body.classList.add('live');
  drawers();
  $('flight-slot').append(world.canvas);
  world.rig.mode=0;world.rig.distance=1;world.loadAircraft(a,true);world.resize();
  world.canvas.focus({preventScroll:true});
  keys.clear();keys.controls.throttle=spawn.throttle;
  set('live-name',a.name);set('live-mode',modes[prefs.mode]);
  syncCamera();
  setMissionHint();set('flight-hint',missionHint);
  apValues();buildEnginePanel(flight);
  audio.enabled=prefs.audio;audio.volume=prefs.volume/100;audio.reset();audio.start();
  hud(flight);
}
function toMenu() {
  setOverlay('');
  if(!game) return;
  if(flight)audio.update(flight,false);
  game=false;flight=undefined;
  $('flight').hidden=true;$('front').hidden=false;document.body.classList.remove('live');
  $('preview-slot').append(world.canvas);
  world.loadAircraft(fleet[prefs.aircraft],false);world.resize();
  setupFields();
  button('start-flight').focus({preventScroll:true});
}
function results(reason:string) {
  const f=flight;if(!f) return;
  set('result-status',reason);
  const rows=[['Flight duration',formatTime(f.time)],['Distance travelled',(f.distance/NM).toFixed(1)+' nm'],['Maximum altitude',int.format(f.maxAlt/FT)+' ft'],
    ['Maximum IAS',int.format(f.maxSpeed/KNOT)+' kt'],['Fuel consumed',(f.initialFuel-f.fuel).toFixed(1)+' kg'],['Landing vertical speed',f.landingRate===null?'—':signed(f.landingRate/FT*60)+' ft/min']];
  $('result-values').innerHTML=rows.map(([k,v])=>'<div><small>'+k+'</small><strong>'+v+'</strong></div>').join('');
  setOverlay('results-overlay',f.crashed?'':'pause-overlay');
}
function allEngines() {
  if(!flight) return;
  const on=!flight.engines.some(e=>e.running);
  flight.engines.forEach(e=>e.running=on);
  toast(on?'Engine start commanded':'Engines shut down');
}
function boost() {
  if(!flight) return;
  if(flight.aircraft.engine.afterburn) flightKey('KeyT');else flightKey('KeyR');
}
function toggleAP() {
  if(!flight) return;
  if(!ap.active&&flight.tele.contact) {toast('Autopilot is available after takeoff');return;}
  ap.toggle(flight);
  toast(ap.active?'Autopilot engaged':'Autopilot disengaged');
  apValues();
}
function cycleCamera() {
  world.rig.cycle();syncCamera();
}
function syncCamera() {
  const cockpit=world.rig.mode===cockpitView;
  $('flight').classList.toggle('cockpit',cockpit);$('cockpit-panel').hidden=!cockpit;
  set('camera-mode',views[world.rig.mode]);
  if(cockpit&&flight) paintDeck($<HTMLCanvasElement>('cockpit-gauges'),flight);
}
function flightKey(key:string) {
  const f=flight;if(!f) return;
  switch(key) {
    case 'KeyW': case 'KeyS': case 'KeyA': case 'KeyD': case 'KeyQ': case 'KeyE':
      if(ap.active) {ap.disengage();apValues();}
      break;
    case 'ShiftLeft': case 'ControlLeft': ap.autothrottle=false;break;
    case 'KeyX': keys.controls.throttle=0;ap.autothrottle=false;break;
    case 'KeyZ': keys.controls.throttle=1;ap.autothrottle=false;break;
    case 'KeyP': f.parking=!f.parking;toast(f.parking?'Parking brake set':'Parking brake released');break;
    case 'KeyG': f.setGear(!f.gearDown);if(f.aircraft.gear.fixed)toast('Fixed landing gear');break;
    case 'KeyF': f.setFlap(f.flapStage+1);break;
    case 'KeyV': f.setFlap(f.flapStage-1);break;
    case 'KeyR':
      if(!f.aircraft.engine.reverse) toast('Reverse thrust unavailable');
      else if(!f.tele.contact) toast('Reverse thrust requires weight on wheels');
      else {f.setReverse();toast(f.reverse?'Reverse thrust engaged':'Reverse thrust stowed');}
      break;
    case 'KeyT':
      if(f.aircraft.engine.afterburn) {f.afterburn=!f.afterburn;toast(f.afterburn?'Afterburners armed':'Afterburners off');}
      else toast('Afterburner unavailable');
      break;
    case 'KeyY':
      if(f.aircraft.engine.thrustVectoring) {f.thrustVectorLock=!f.thrustVectorLock;toast(f.thrustVectorLock?'Thrust vector lock engaged':'Thrust vector lock disengaged');}
      break;
    case 'KeyI': allEngines();break;
    case 'Digit1':
      world.rig.mode=world.rig.mode===cockpitView?0:cockpitView;world.rig.reset();syncCamera();break;
    case 'KeyU': openChecklist();break;
    case 'KeyC': cycleCamera();break;
    case 'KeyM': openMap();break;
    case 'KeyH': $('instruments').hidden=!$('instruments').hidden;break;
    case 'KeyJ': toggleAP();break;
    case 'KeyK': launch();break;
    case 'Escape': setOverlay('pause-overlay');break;
    case 'BracketLeft': f.trim=clamp(f.trim-.015,-.20,.20);break;
    case 'BracketRight': f.trim=clamp(f.trim+.015,-.20,.20);break;
  }
}
function openMap() {
  draft=new Navigation(structuredClone(prefs.nav),fleet[prefs.aircraft]);
  setOverlay('map-overlay');
  mapEditing=false;
  fullMap.center();
  updateMapFields();
}
const setMapInfo=(index:number)=>{
  const a=airports[index];
  set('map-airport-info',a.code+' · '+int.format(a.elev/FT)+' ft MSL · '+int.format(a.runways[0].length)+' m primary runway');
};
function updateMapFields() {
  const d=draft;if(!d) return;
  select('map-from').value=String(d.settings.from);select('map-to').value=String(d.settings.to);
  setRunways('map-dep',d.settings.from,d.settings.departure);
  setRunways('map-arr',d.settings.to,d.settings.arrival);
  input('map-markers').checked=d.settings.markers;
  setMapInfo(d.settings.to);
  updateChart();
}
function updateChart() {
  const d=draft;if(!d) return;
  const f=flight;
  if(f) {d.findLeg(f.position);d.update(f,false);}
  fullMap.draw(d,f,mapEditing);
  button('map-waypoint').dataset.active=String(mapEditing);
  const a=fleet[prefs.aircraft];
  const total=d.route.reduce((n,w,i)=>i?n+Math.hypot(w.p.x-d.route[i-1].p.x,w.p.z-d.route[i-1].p.z):0,0);
  const g=d.guidance;
  const eta=f?g.eta:total/a.speeds.cruise;
  const rows=[['Distance',formatDistance(f?g.remaining:total)],['Estimated time',f&&f.tele.groundSpeed<1?'—':formatTime(eta)],
    ['Next bearing',f?headingText(g.bearing):'—'],['Cross-track',f?formatDistance(Math.abs(g.deviation))+(g.deviation<0?' L':' R'):'—'],
    ['Cruise altitude',int.format(getCruise(a)/FT)+' ft'],['Custom waypoints',String(d.settings.via.length)]];
  $('nav-readout').innerHTML=rows.map(([label,value])=>'<div><span>'+label+'</span><b>'+value+'</b></div>').join('');
}
function replanDraft() {if(draft) {draft.plan(fleet[prefs.aircraft]);updateMapFields();}}
function applyRoute() {
  if(!draft) return;
  prefs.nav=draft.settings;
  nav=draft;
  if(flight) {nav.findLeg(flight.position);nav.update(flight,false);}
  draft=undefined;mapEditing=false;setOverlay('');
  setupFields();save();toast('Flight route updated');
}
fullMap.onAirport=index=>{
  if(!draft)return;
  if(index!==draft.settings.from) {draft.settings.to=index;draft.settings.arrival=0;replanDraft();}
  setMapInfo(index);
};
fullMap.onWaypoint=(x,z)=>{
  if(!draft)return;
  if(draft.settings.via.length===12) {toast('Maximum of 12 custom waypoints');return;}
  draft.settings.via.push([x,z]);mapEditing=false;replanDraft();
};

function hud(f:FlightPhysics) {
  const t=f.tele, g=nav.guidance;
  if(world.rig.mode===cockpitView) paintDeck($<HTMLCanvasElement>('cockpit-gauges'),f);
  if(!$('checklist-panel').hidden) checklist.update(Number(select('check-phase').value),f);
  set('ias',Math.round(t.ias/KNOT).toString().padStart(3,'0'));
  set('gs',Math.round(t.groundSpeed/KNOT));
  set('mach',t.mach.toFixed(2));
  set('alt',int.format(f.position.y/FT));
  set('agl',int.format(t.agl/FT));
  set('vs',signed(t.vs/FT*60));
  set('hud-heading',headingText(t.heading));
  const hdg=t.heading/DEG;
  const base=Math.round(hdg/10)*10;
  const ticks=$('heading-ticks');
  if(ticks.dataset.base!==String(base)) {
    ticks.dataset.base=String(base);
    ticks.innerHTML=[-30,-20,-10,0,10,20,30].map(o=>'<span>'+String((base+o+360)%360).padStart(3,'0')+'</span>').join('');
  }
  set('throttle',Math.round(f.throttle*100)+'%');
  set('hud-fuel',Math.round(f.fuel/f.aircraft.fuel*100)+'%');
  set('flap',Math.round(f.flaps)+'°');
  set('gear',f.gearDamage?'DMG':f.aircraft.gear.fixed?'FIXED':f.gear>.9?'DOWN':f.gear<.1?'UP':'MOV');
  set('trim',signed(f.trim/DEG,1)+'°');set('park',f.parking?'PARK':f.axes.brake>.1?'ON':'OFF');
  set('aoa',signed(t.alpha/DEG,1)+'°');set('load',t.g.toFixed(1)+' G');
  set('engine-quick',f.engines.map((e,i)=>'E'+(i+1)+' '+Math.round(e.rpm)+'%').join('  ·  '));
  set('route-point',g.name);set('route-distance',formatDistance(g.remaining));
  set('bank-value',Math.round(Math.abs(t.bank/DEG))+'° '+(t.bank<-.018?'L':t.bank>.018?'R':''));
  $('bank').style.transform='rotate('+(-t.bank/DEG)+'deg)';
  $('bank-pointer').style.transform='rotate('+(t.bank/DEG)+'deg)';
  $('pitch').style.transform='translateY('+clamp(t.pitch/DEG,-42,42)*3+'px)';
  $('flight-director').hidden=!ap.director||t.contact||!(ap.active||prefs.mode===4||prefs.mode===5||ap.lateral!=='heading');
  $('director-needle').style.transform='translate('+clamp((ap.bankTarget-t.bank)*95,-68,68)+'px,'+clamp((t.pitch-ap.pitchTarget)*150,-65,65)+'px)';
  $('ils').hidden=!g.ils||t.contact;
  $('loc-indicator').style.transform='translateX('+(g.localizer*23)+'px) rotate(45deg)';
  $('gs-indicator').style.transform='translateX('+(g.glideslope*23)+'px) rotate(45deg)';
  const warnings=[t.stall?'STALL':'',t.overspeed?'OVERSPEED':'',t.terrain?'TERRAIN':'',t.g>f.aircraft.g[1]+.2||t.g<f.aircraft.g[0]-.2?'LOAD LIMIT':'',f.afterburn?'AFTERBURNER':'',f.reverse?'REVERSE':''].filter(Boolean);
  const status=warnings.join('|');
  if($('warnings').dataset.status!==status) {
    $('warnings').dataset.status=status;
    $('warnings').innerHTML=warnings.map(w=>'<span class="warning">'+icon('alert',12)+w+'</span>').join('');
  }
  if(!$('engines-panel').hidden) engineValues(f);
  button('hud-ap').dataset.active=String(ap.active);
  if(!$('ap-panel').hidden) {
    set('ap-engage',ap.active?'Disengage autopilot':'Engage autopilot');
    input('ap-at').checked=ap.autothrottle;
  }
  $('debug').hidden=!prefs.debug;
  if(prefs.debug)set('debug',Math.round(1000/frameMS)+' FPS  ·  '+stepsPerRender+' physics steps/frame\n120 Hz fixed step  ·  '+world.renderer.info.render.calls+' draw calls\n'+
    'Mass '+int.format(f.mass)+' kg  ·  wind '+f.wind.length().toFixed(1)+' m/s\n'+
    'x '+f.position.x.toFixed(0)+'   y '+f.position.y.toFixed(1)+'   z '+f.position.z.toFixed(0));
}
function gameTick(f:FlightPhysics) {
  if(prefs.mode===6&&!failed&&f.time>12) {
    failed=true;
    f.engines[f.engines.length-1].running=false;
    missionHint='Engine '+f.engines.length+' failed. Counter the yaw, then use the engine panel to attempt a restart.';
    set('flight-hint',missionHint);
    toast('Engine failure');
  }
  if(!tookOff&&!f.tele.contact&&f.tele.agl>f.aircraft.gear.height+13) {
    tookOff=true;
    if(prefs.mode===2) toast('Takeoff complete');
    if(prefs.mode===0||prefs.mode===2||prefs.mode===5) set('flight-hint','');
  }
  if((prefs.mode===0||prefs.mode===3)&&f.time>11) set('flight-hint','');
  if(f.events.length) {
    for(const e of f.events) {
      audio.event(e);
      if(e==='touchdown'||e==='heavy') {
        landed=tookOff;
        if(e==='heavy') toast('Hard touchdown');
      } else if(e==='crash') {finished=true;results(f.gearDamage?'Flight ended after a hard ground contact.':'Flight ended after a terrain collision.');}
    }
    f.events.length=0;
  }
  if(!finished&&landed&&f.tele.contact&&f.tele.groundSpeed<3.0&&(prefs.mode===4||prefs.mode===5)) {
    const {a,r,reverse}=selection(prefs.nav.to,prefs.nav.arrival);
    const p=runwayPoint(a,r,0,0,reverse);
    if(Math.hypot(f.position.x-p.x,f.position.z-p.z)<r.length*.64&&(r.grass||surfaceType(f.position.x,f.position.z)==='paved')) {
      finished=true;results('Arrival complete at '+a.name+'.');
    }
  }
}
function loop(now:number) {
  const dt=clamp((now-(lastRender||now-16.67))/1000,.001,.12);
  lastRender=now;frameMS=frameMS*.92+dt*80;
  if(!fatal) {
    if(game&&flight) {
      const f=flight;
      if(!overlay) {
        accumulated+=dt;
        let steps=0;
        while(accumulated>=STEP&&steps<12) {
          nav.update(f);
          const manual=keys.read(STEP,prefs.invert);
          f.step(STEP,ap.command(f,nav,manual,STEP,prefs.assist));
          accumulated-=STEP;steps++;
        }
        stepsPerRender=steps;
        if(accumulated>=STEP)accumulated%=STEP;
        gameTick(f);
        world.flight(dt,accumulated/STEP,f,nav);
      }
      if(now-updateUI>73) {
        hud(f);audio.update(f,!overlay);updateUI=now;
      }
      if(now-updateMap>260&&!$('instruments').hidden) {
        miniMap.draw(nav,f);updateMap=now;
      }
    } else if(!overlay||lastRender-updateUI>120) {
      world.preview(noMotion?0:dt);updateUI=now;
    }
  }
  requestAnimationFrame(loop);
}

for(const el of document.querySelectorAll<HTMLButtonElement>('[data-aircraft]')) el.onclick=()=>chooseAircraft(Number(el.dataset.aircraft));
click('prev-plane',()=>chooseAircraft(prefs.aircraft-1));click('next-plane',()=>chooseAircraft(prefs.aircraft+1));
click('tab-setup',()=>setOverlay(''));
click('tab-map',openMap);click('setup-route',openMap);
click('tab-settings',()=>setOverlay('settings-overlay'));
click('tab-controls',()=>setOverlay('controls-overlay'));
click('start-flight',launch);
choice('setup-mode',n=>{prefs.mode=n;setupFields();save();});
choice('setup-airport',n=>{
  if(arrivalSetup()) {
    prefs.nav.to=n;prefs.nav.arrival=0;
    if(n===prefs.nav.from){prefs.nav.from=n===0?1:0;prefs.nav.departure=0;}
  } else {
    prefs.nav.from=n;prefs.nav.departure=0;
    if(n===prefs.nav.to){prefs.nav.to=n===0?1:0;prefs.nav.arrival=0;}
  }
  setupFields();nav.plan(fleet[prefs.aircraft]);save();
});
choice('setup-position',n=>{prefs.start=n;setupFields();save();});
choice('setup-runway',n=>{if(arrivalSetup())prefs.nav.arrival=n;else prefs.nav.departure=n;nav.plan(fleet[prefs.aircraft]);save();});
for(const prefix of ['setup','setting']) {
  choice(prefix+'-weather',n=>{prefs.weather=n;setupFields();environment();});
  choice(prefix+'-time',n=>{prefs.time=n;setupFields();environment();});
  check(prefix+'-assist',n=>{prefs.assist=n;setupFields();save();});
}
slider('setup-payload',n=>{prefs.payload=n;updateFuel();save();});
slider('setup-fuel',n=>{prefs.fuel=n;updateFuel();save();});
choice('setting-gfx',n=>{prefs.graphics=n;updateGraphics();});
choice('setting-scale',n=>{prefs.scale=n;updateGraphics();});
check('setting-invert',n=>{prefs.invert=n;save();});
check('setting-crosswind',n=>{prefs.crosswind=n;environment();});
slider('setting-wind',n=>{prefs.windScale=n;set('setting-wind-value',n+'%');environment();});
check('setting-shake',n=>{prefs.shake=n;environment();});
check('setting-debug',n=>{prefs.debug=n;save();});
check('setting-audio',n=>{prefs.audio=audio.enabled=n;if(n&&game)audio.start();save();});
slider('setting-volume',n=>{prefs.volume=n;audio.volume=n/100;set('setting-volume-value',n+'%');save();});
function openChecklist() {
  openDrawer('checklist-panel');
  if(flight) checklist.update(Number(select('check-phase').value),flight);
}
click('hud-checklist',openChecklist);click('deck-checks',openChecklist);
click('deck-ap',()=>{openDrawer('ap-panel');apValues();});
click('hud-camera',cycleCamera);click('hud-map',openMap);click('minimap-button',openMap);
click('hud-pause',()=>setOverlay('pause-overlay'));
click('full-controls',()=>setOverlay('controls-overlay'));
click('hud-engines',()=>openDrawer('engines-panel'));
click('hud-ap',()=>{openDrawer('ap-panel');apValues();});
slider('engine-throttle',n=>{keys.controls.throttle=n/100;ap.autothrottle=false;});
click('engine-all',allEngines);click('engine-boost',boost);
click('engine-vector',()=>flightKey('KeyY'));
click('ap-engage',toggleAP);
click('ap-capture',()=>{if(flight){ap.capture(flight);apValues();toast('Current flight targets captured');}});
select('ap-lateral').addEventListener('change',()=>{ap.lateral=select('ap-lateral').value;});
select('ap-vertical').addEventListener('change',()=>{ap.vertical=select('ap-vertical').value;});
for(const [id,k] of [['ap-heading','heading'],['ap-alt','altitude'],['ap-vs','vs'],['ap-speed','speed']] as const) {
  input(id).addEventListener('change',()=>{
    const e=input(id), v=e.valueAsNumber;
    if(Number.isFinite(v)) ap[k]=clamp(v,Number(e.min),Number(e.max));
    e.value=String(ap[k]);
  });
}
check('ap-at',n=>ap.autothrottle=n);check('ap-fd',n=>ap.director=n);
click('resume-flight',dismissOverlay);click('pause-restart',launch);
click('pause-settings',()=>setOverlay('settings-overlay','pause-overlay'));
click('pause-results',()=>results(finished?'Flight completed.':'Flight statistics at the current position.'));
click('to-menu',toMenu);click('result-setup',toMenu);click('result-restart',launch);
for(const b of document.querySelectorAll<HTMLButtonElement>('[data-close]')) b.onclick=dismissOverlay;
for(const b of document.querySelectorAll<HTMLButtonElement>('[data-drawer]')) b.onclick=drawers;
choice('map-from',n=>{
  if(!draft)return;
  const s=draft.settings;s.from=n;s.departure=0;
  if(s.to===n){s.to=n===0?1:0;s.arrival=0;}
  replanDraft();
});
choice('map-to',n=>{
  if(!draft)return;
  const s=draft.settings;s.to=n;s.arrival=0;
  if(s.from===n){s.from=n===0?1:0;s.departure=0;}
  replanDraft();
});
choice('map-dep',n=>{if(draft){draft.settings.departure=n;replanDraft();}});
choice('map-arr',n=>{if(draft){draft.settings.arrival=n;replanDraft();}});
check('map-markers',n=>{if(draft)draft.settings.markers=n;});
click('map-waypoint',()=>{mapEditing=!mapEditing;updateChart();});
click('map-clear',()=>{if(draft){draft.settings.via=[];mapEditing=false;replanDraft();}});
click('map-zoom-in',()=>fullMap.changeZoom(1.38));
click('map-zoom-out',()=>fullMap.changeZoom(1/1.38));
click('map-center',()=>{if(flight)fullMap.center(flight.position.x,flight.position.z,2.4);else fullMap.center();});
click('map-apply',applyRoute);
addEventListener('keydown',e=>{
  if(e.code==='Escape'&&overlay&&!e.defaultPrevented) {e.preventDefault();dismissOverlay();return;}
  if(e.code==='KeyM'&&overlay==='map-overlay'&&!e.defaultPrevented&&(document.activeElement?.tagName!=='SELECT')) {
    e.preventDefault();dismissOverlay();return;
  }
  if(e.code==='Enter'&&!game&&!overlay&&!e.repeat&&!(e.target as HTMLElement|null)?.closest('button, a, input, select')) {
    e.preventDefault();launch();
  }
});
addEventListener('visibilitychange',()=>{if(document.hidden&&game&&!overlay)setOverlay('pause-overlay');});

setupFields();chooseAircraft(prefs.aircraft);updateGraphics();environment();
requestAnimationFrame(loop);
