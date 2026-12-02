import { Vector3 } from 'three';
import { DEG, clamp, direction, mix, smooth } from './math.ts';

export interface Runway {
  id: string;
  heading: number;
  length: number;
  width: number;
  offset: [number, number];
  grass?: boolean;
}
export interface Airport {
  code: string;
  name: string;
  region: string;
  x: number;
  z: number;
  elev: number;
  runways: Runway[];
}
export const airports: Airport[] = [
  {code:'KNFI', name:'Northfield International', region:'North Basin', x:-18500,z:-59000,elev:78,runways:[
    {id:'18 / 36', heading:180,length:3600,width:54,offset:[0,0]},
    {id:'09 / 27', heading:90,length:2450,width:43,offset:[940,780]}
  ]},
  {code:'KSPR', name:'Southport Regional', region:'South Coast', x:21300,z:64600,elev:26,runways:[
    {id:'17 / 35',heading:170,length:2400,width:44,offset:[0,0]}
  ]},
  {code:'WBRK',name:'Willowbrook Strip',region:'Farmland',x:-18500,z:8900,elev:63,runways:[
    {id:'15 / 33',heading:150,length:910,width:26,offset:[0,0],grass:true}
  ]},
  {code:'ECHO',name:'Echo Farm Strip',region:'Western Range',x:-45600,z:35400,elev:104,runways:[
    {id:'04 / 22',heading:40,length:800,width:24,offset:[0,0],grass:true}
  ]}
];
export const airportsMain = airports.slice(0, 2);
export const runwayDirection = (r: Runway, reverse = false) => direction((r.heading + (reverse ? 180 : 0)) * DEG);
export function runwayPoint(a: Airport, r: Runway, along = 0, across = 0, reverse = false) {
  const d = runwayDirection(r, reverse);
  return new Vector3(a.x+r.offset[0]+d.x*along-d.z*across, a.elev, a.z+r.offset[1]+d.z*along+d.x*across);
}
export const runwayNumber = (r:Runway, reverse=false) => r.id.split(' / ')[Number(reverse)];
export const WORLD = 100000;
export const SEED = 84271;
export function hash(x:number,z:number, seed=SEED) {
  let n = Math.imul(x | 0, 1836311903) ^ Math.imul(z | 0, 2971215073) ^ seed;
  n = Math.imul(n ^ (n >>> 15), 2246822519);
  return ((n ^ (n >>> 13)) >>> 0) / 4294967296;
}
export function noise(x:number,z:number) {
  const ix=Math.floor(x), iz=Math.floor(z);
  const fx=smooth(0,1,x-ix), fz=smooth(0,1,z-iz);
  return mix(mix(hash(ix,iz),hash(ix+1,iz),fx), mix(hash(ix,iz+1),hash(ix+1,iz+1),fx),fz);
}
export const coast = (z:number) => 42400 + Math.sin(z/21000)*11000 + Math.sin(z/7300)*4900 + Math.sin(z/2800)*1350;
export const river = (x:number) => 26100+Math.sin(x/11000)*4400+Math.sin(x/4200)*1100+Math.sin(x/1290)*250;
export const forest = (x:number,z:number) => noise(x/3750+18,z/3750-7)*.72+noise(x/560,z/560)*.28;
export function heightAt(x:number,z:number) {
  const shore = coast(z)-x;
  const detail = noise(x/1170+52,z/1170)*18 + noise(x/370,z/370)*5;
  const hills = noise(x/7500,z/7500)*68+noise(x/3150,z/3150)*38+detail;
  const ridgeX = -54000 + Math.sin(z/29000)*9800;
  const belt = Math.exp(-((x-ridgeX)**2)/3.7e8);
  const northern = (1-smooth(50000,84000,z))*smooth(-103000,-85000,z);
  const peaks = (noise(x/15800-9,z/13700)**1.8*2550+noise(x/4100,z/4100)**2*860+noise(x/1440,z/1440)*170);
  let h = mix(-25, 16+hills+belt*northern*peaks, smooth(-400,1800,shore));
  const riverD = Math.abs(z-river(x));
  const lake = Math.hypot((x+24700)/4500, (z-20700)/3100);
  if(shore>0) h = mix(-4,h,Math.min(smooth(115,790,riverD),smooth(.86,1.3,lake)));
  for (const a of airports) {
    const pad = Math.max(Math.abs(x-a.x)/(a.code==='KNFI'?2350:1620),Math.abs(z-a.z)/(a.runways[0].length/2+650));
    if(pad<1.46) h=mix(a.elev,h,smooth(.97,1.46,pad));
  }
  return h;
}
export const surfaceHeight = (x:number,z:number) => Math.max(0,heightAt(x,z));
export function surfaceType(x:number,z:number) {
  if(heightAt(x,z)<0) return 'water';
  for (const a of airportsMain) {
    if(Math.hypot(x-a.x,z-a.z)>3200) continue;
    for (const r of a.runways) {
      const p=r.heading*DEG, dx=x-a.x-r.offset[0], dz=z-a.z-r.offset[1];
      const along=dx*Math.sin(p)-dz*Math.cos(p), across=dx*Math.cos(p)+dz*Math.sin(p);
      if(Math.abs(along)<r.length/2+45&&Math.abs(across)<r.width/2+8) return 'paved';
      if(r===a.runways[0]&&Math.abs(along)<r.length*.48&&Math.abs(across-100)<13) return 'paved';
    }
    if(Math.abs(x-a.x+221)<115&&Math.abs(z-a.z)<475) return 'paved';
  }
  return 'grass';
}
export function parkingPoint(a:Airport,r:Runway) {
  return runwayPoint(a,r,100,r.grass?56:208);
}
export function terrainPalette(x:number,z:number,y:number) {
  const coastDistance=coast(z)-x;
  if(y<0) return {color:y<-20?'#315f6a':'#397b77',spread:.055, field:false};
  if(coastDistance<700 && y<32) return {color:'#a9a282',spread:.12, field:false};
  if(y>1600) return {color:y>2040?'#aaa99d':'#777865',spread:.29,field:false};
  const f=forest(x,z);
  if(y>510 || f>.63) return {color:y>560?'#56684a':'#426047',spread:.30,field:false};
  const field=noise(x/4400+20,z/4300-30)>.29 && (x>-39500||y<130) && coastDistance>1100;
  if(field) {
    const skew = x*.965+z*.26, other = z*.965-x*.26;
    const cellX=Math.floor(skew/730), cellZ=Math.floor(other/520);
    const tones=['#778551','#8b8b53','#9c9b68','#677d52','#858b57','#a5a075','#5b7955','#8e9660'];
    const margin=Math.min((skew/730-cellX)*730,(other/520-cellZ)*520);
    return {color:margin<18?'#a0a586':tones[Math.floor(hash(cellX,cellZ)*tones.length)],spread:.13,field:true};
  }
  return {color:'#70875a',spread:clamp(y/2500,.16,.29),field:false};
}
