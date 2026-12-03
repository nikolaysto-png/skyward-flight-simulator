import { Vector3 } from 'three';

export const climates = [
  {name:'Calm', detail:'Almost no wind', wind:[0,0], gust:.2, cover:.13, visibility:63000},
  {name:'Partly cloudy', detail:'Light coastal breeze', wind:[3,1], gust:.2, cover:.38, visibility:56000},
  {name:'Overcast', detail:'High cloud ceiling', wind:[5,-2], gust:.45, cover:.83, visibility:38000},
  {name:'Strong winds', detail:'Gusty easterlies', wind:[-23,5], gust:7, cover:.34, visibility:52000},
  {name:'Fog', detail:'Low visibility', wind:[2,1], gust:.2, cover:.67, visibility:4000},
  {name:'Light turbulence', detail:'Variable wind', wind:[6,3], gust:3.3, cover:.43, visibility:44000},
  {name:'Stormy', detail:'Heavy cloud and gusts', wind:[24,-11], gust:13, cover:.97, visibility:12000},
  {name:'Extreme winds',detail:'Severe crosswind and violent gusts',wind:[-38,17],gust:22,cover:.80,visibility:18000}
];
export const daylight = [
  { name:'Sunrise', sky:'#667f95', horizon:'#efd2a3', sun:'#ffbf81', light:2.05, ambient:1.27, angle:.14, az:-.85 },
  { name:'Daytime', sky:'#527f9d', horizon:'#d1e0df', sun:'#fff4d9', light:2.55, ambient:1.85, angle:.65, az:-.79 },
  { name:'Sunset', sky:'#465975', horizon:'#e8a47a', sun:'#ffa066', light:2.25, ambient:1.0, angle:.17, az:1.85 },
  { name:'Night', sky:'#0a122e', horizon:'#293852', sun:'#798ac8', light:.29, ambient:.57, angle:-.20, az:1.85 }
];
export function sampleWind(out:Vector3, preset:number, crosswind:boolean, t:number, p:Vector3) {
  const w = climates[preset];
  const gust = w.gust;
  return out.set(w.wind[0] + (crosswind ? 7 : 0) + gust*Math.sin(t*.83 + p.z*.0007),
    gust*.53*Math.sin(t*1.83 + p.x*.0012), w.wind[1] + gust*.63*Math.sin(t*.61 + p.x*.0008));
}
