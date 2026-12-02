import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fleet } from '../src/aircraft/index.ts';
import { Autopilot } from '../src/autopilot.ts';
import { airports, runwayPoint, surfaceType } from '../src/geography.ts';
import { DEG, KNOT } from '../src/math.ts';
import { createSpawn, Navigation } from '../src/navigation.ts';
import { FlightPhysics, STEP } from '../src/physics.ts';
import type { Aircraft } from '../src/aircraft/types.ts';
import type { Controls } from '../src/physics.ts';

const fuel=.60;
const controls:Controls={pitch:0,roll:0,yaw:0,throttle:0,brake:0};
const flightPlan=()=>({from:0,to:1,departure:0,arrival:0,via:[] as [number,number][],markers:false});
const seconds=(duration:number)=>Math.round(duration/STEP);
const makeFlight=(a:Aircraft,nav:Navigation,mode:number)=>{
  const f=new FlightPhysics(a,createSpawn(a,nav,mode,0,fuel),fuel);
  f.weather=0;
  return f;
};
function rotate(f:FlightPhysics,threshold:number) {
  if(f.tele.ias<threshold) return 0;
  return Math.min(1,Math.max(-.55,(9-f.tele.pitch/DEG)*.15+(f.aircraft.id==='tractor'?.22:.18)));
}

for(const a of fleet) {
  test(a.name+' takes off at both airports',()=>{
    for(let i=0;i<2;i++) {
      const nav=new Navigation({...flightPlan(),from:i,to:1-i},a);
      const f=makeFlight(a,nav,2), cmd={...controls,throttle:1};
      const apt=airports[i], runway=apt.runways[0], center=runwayPoint(apt,runway);
      for(let j=0;j<seconds(65)&&f.tele.agl<a.gear.height+5&&!f.crashed;j++) {
        cmd.pitch=rotate(f,a.speeds.approach*.89);
        f.step(STEP,cmd);
      }
      assert.equal(f.crashed,false,apt.name);
      assert.equal(f.tele.contact,false,apt.name);
      assert.ok(f.tele.agl>=a.gear.height+5,apt.name);
      assert.ok(Math.hypot(f.position.x-center.x,f.position.z-center.z)<runway.length*.66,apt.name);
    }
  });

  test(a.name+' holds cruise, banks into a turn, and can stall and recover',()=>{
    const nav=new Navigation(flightPlan(),a);
    const f=makeFlight(a,nav,3);
    const start=f.position.y, initialHeading=f.tele.heading;
    const ap=new Autopilot();
    ap.capture(f);ap.toggle(f);
    const cmd={...controls,throttle:f.throttle};
    for(let i=0;i<seconds(70);i++) {
      nav.update(f);f.step(STEP,ap.command(f,nav,cmd,STEP,false));
    }
    assert.ok(Math.abs(f.position.y-start)<55);
    assert.ok(Math.abs(f.tele.heading-initialHeading)<3*DEG);
    assert.ok(f.fuel<f.initialFuel);
    for(let i=0;i<seconds(14);i++) {
      cmd.roll=i<seconds(5)?.8:Math.max(-.8,Math.min(.8,(.40-f.tele.bank)*3));
      cmd.pitch=.12;
      f.step(STEP,ap.command(f,nav,cmd,STEP,false));
    }
    assert.equal(ap.active,false);
    assert.ok(f.tele.heading-initialHeading>6*DEG);
    assert.ok(Math.abs(f.rotation.length()-1)<1e-8);
    const spawn=createSpawn(a,nav,3,0,fuel);
    const slow=new FlightPhysics(a,{...spawn,position:spawn.position.clone().setY(4500),speed:a.speeds.approach*.91,pitch:9*DEG,throttle:0,trim:.15},fuel);
    slow.weather=0;
    let stalled=false,recovered=false;
    for(let i=0;i<seconds(34)&&!slow.crashed;i++) {
      slow.step(STEP,{...controls,pitch:stalled?-.77:1,throttle:stalled?.95:0});
      if(slow.tele.stall) {stalled=true;slow.trim=0;}
      if(stalled&&!slow.tele.stall&&slow.tele.alpha<9*DEG&&slow.tele.ias>a.speeds.approach*.85) {recovered=true;break;}
    }
    assert.ok(stalled);
    assert.ok(recovered);
  });

  test(a.name+' lands on Southport 17 and brakes to a stop',()=>{
    const nav=new Navigation(flightPlan(),a);
    const f=makeFlight(a,nav,4);
    f.weather=1;
    nav.findLeg(f.position);
    const ap=new Autopilot();ap.capture(f);ap.lateral='approach';ap.vertical='route';ap.toggle(f);
    const cmd={...controls,throttle:f.throttle};
    for(let i=0;i<seconds(240)&&!f.crashed;i++) {
      nav.update(f);
      if(f.tele.contact) {cmd.brake=1;cmd.throttle=0;}
      f.step(STEP,ap.command(f,nav,cmd,STEP,false));
      if(f.tele.contact&&f.tele.groundSpeed<1) break;
    }
    assert.equal(f.crashed,false);
    assert.equal(f.gearDamage,false);
    assert.ok(f.landingRate!==null&&f.landingRate>-4.3);
    assert.equal(surfaceType(f.position.x,f.position.z),'paved');
    assert.ok(f.tele.contact&&f.tele.groundSpeed<1);
  });
}

test('Northfield to Southport route reaches the runway and stops',()=>{
  const a=fleet[1],nav=new Navigation(flightPlan(),a);
  const f=makeFlight(a,nav,5);f.weather=1;
  const cmd={...controls,throttle:1},ap=new Autopilot();
  const routeLegs=new Set<string>();
  let departed=false, prepared=false;
  for(let i=0;i<seconds(2350)&&!f.crashed;i++) {
    const g=nav.update(f);routeLegs.add(g.name);
    if(!departed) {
      cmd.pitch=rotate(f,41);
      if(f.tele.agl>165) {
        departed=true;cmd.pitch=0;ap.capture(f);ap.speed=129;ap.lateral='route';ap.vertical='route';ap.toggle(f);
      }
    }
    if(departed&&!prepared&&g.name==='FAF') {
      ap.speed=Math.round(a.speeds.approach/KNOT);f.setFlap(2);prepared=true;
    }
    if(departed&&f.tele.contact) {cmd.brake=1;cmd.throttle=0;}
    f.step(STEP,ap.command(f,nav,cmd,STEP,false));
    if(departed&&f.landingRate!==null&&f.tele.contact&&f.tele.groundSpeed<1) break;
  }
  assert.equal(f.crashed,false);
  assert.deepEqual([...routeLegs],['DEP','CLIMB','TOD','IAF','FAF','KSPR 17']);
  assert.ok(f.distance>125000&&f.distance<139000);
  assert.ok(f.tele.contact&&f.tele.groundSpeed<1);
  assert.equal(surfaceType(f.position.x,f.position.z),'paved');
  assert.ok(Math.hypot(f.position.x-airports[1].x,f.position.z-airports[1].z)<1500);
});

test('Independent engines can spool, shut down, and yaw the airframe',()=>{
  const a=fleet[2],nav=new Navigation(flightPlan(),a);
  const f=new FlightPhysics(a,createSpawn(a,nav,3,0,fuel),fuel); f.weather=0;
  f.engines[0].running=false;
  for(let i=0;i<seconds(6);i++) f.step(STEP,{...controls,throttle:.79});
  assert.ok(f.engines[1].output>.7);
  assert.equal(f.engines[0].thrust,0);
  assert.ok(Math.abs(f.omega.y)>.002);
  assert.ok(f.engines[0].rpm<f.engines[1].rpm);
  f.engines[0].running=true;
  for(let i=0;i<seconds(9);i++) f.step(STEP,{...controls,throttle:.79});
  assert.ok(Math.abs(f.engines[0].output-f.engines[1].output)<.01);
});

test('MiG-29 afterburners can push the aircraft through Mach 1 in level flight',()=>{
  const a=fleet[2],nav=new Navigation(flightPlan(),a);
  const f=makeFlight(a,nav,3),ap=new Autopilot();
  const altitude=f.position.y;
  f.afterburn=true;
  ap.capture(f);ap.toggle(f);ap.autothrottle=false;
  const cmd={...controls,throttle:1};
  for(let i=0;i<seconds(90);i++) {
    nav.update(f);f.step(STEP,ap.command(f,nav,cmd,STEP,false));
  }
  assert.ok(f.tele.mach>1.15);
  assert.ok(Math.abs(f.position.y-altitude)<65);
  assert.equal(f.crashed,false);
});

test('Reverse thrust requires wheel contact',()=>{
  const a=fleet[3],nav=new Navigation(flightPlan(),a);
  const air=makeFlight(a,nav,3);
  air.setReverse();assert.equal(air.reverse,false);
  const f=makeFlight(a,nav,2);
  for(let i=0;i<seconds(2);i++) f.step(STEP,controls);
  assert.ok(f.tele.contact);
  f.setReverse();assert.equal(f.reverse,true);
  for(let i=0;i<seconds(2);i++) f.step(STEP,{...controls,brake:1});
  assert.ok(f.engines.every(e=>e.thrust<0));
});

test('Waypoints and reciprocal runway choices are reflected in the route',()=>{
  const settings=flightPlan(), a=fleet[1];
  settings.departure=3;settings.arrival=1;settings.via=[[12000,7500]];
  const nav=new Navigation(settings,a);
  assert.equal(nav.route[0].name,'KNFI 27');
  assert.equal(nav.route.at(-1)?.name,'KSPR 35');
  assert.ok(nav.route.some(w=>w.name==='WPT 1'&&w.p.x===12000&&w.p.z===7500));
});
