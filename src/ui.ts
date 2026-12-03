import { fleet } from './aircraft/index.ts';
import { airports } from './geography.ts';
import { keyGroups } from './input.ts';
import { modes, starts } from './navigation.ts';
import { climates, daylight } from './weather.ts';
import { graphics } from './world.ts';

const icons:Record<string,string>={
  plane:'<path d="M22 2 9.2 14.8M22 2l-8 20-4.8-7.2L2 10l20-8Z"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.3-1.6 2.8-1.9-.5-.3.1a9 9 0 0 1-1.7 1l-.5 1.9h-3.2l-.5-2a7 7 0 0 1-1.8-1l-1.9.5L6 16.4l1.4-1.4a7 7 0 0 1 0-2l-1.4-1.4 1.6-2.8 1.9.5a7 7 0 0 1 1.7-1l.5-2h3.2l.5 2a7 7 0 0 1 1.8 1l1.9-.5 1.6 2.8-1.4 1.4V15Z" transform="translate(-1.3 -2)"/>',
  keyboard:'<rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M6 9h1m4 0h1m4 0h1M6 13h1m4 0h1m4 0h1m-8 3h6"/>',
  map:'<path d="m2 5 7-3 6 3 7-3v17l-7 3-6-3-7 3V5Zm7-3v17m6-14v17"/>',
  camera:'<rect x="3" y="6" width="13" height="12" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
  orbit:'<path d="M12 2a10 10 0 1 1-8 4m0-4v5h5"/><path d="M12 8v8m-4-4h8"/>',
  cloud:'<path d="M18 18H7a4 4 0 0 1-.7-7.9A5.5 5.5 0 0 1 17 9a4.5 4.5 0 1 1 1 9Z"/>',
  pin:'<path d="M19 10c0 5-7 10-7 10s-7-5-7-10a7 7 0 1 1 14 0Z"/><circle cx="12" cy="10" r="2"/>',
  play:'<path d="M8 5v14l11-7L8 5Z" fill="currentColor" stroke="none"/>',
  pause:'<path d="M9 5v14m6-14v14"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  chevron:'<path d="m9 6 6 6-6 6"/>',
  drop:'<path d="m6 9 6 6 6-6"/>',
  direction:'<circle cx="12" cy="12" r="9"/><path d="m16 8-2 6-6 2 2-6 6-2Z"/>',
  engine:'<circle cx="12" cy="12" r="9"/><path d="M12 12c-4-6-8 1 0 0Zm0 0c1 7 8 3 0 0Zm0 0c5-3 0-8 0 0Z"/>',
  cross:'<path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="4"/>',
  alert:'<path d="M12 3 2 21h20L12 3Zm0 6v5m0 3v1"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  minus:'<path d="M5 12h14"/>',
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 3v2m0 14v2M3 12h2m14 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>'
};
export const icon=(name:string,size=18)=>'<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';
icons.list='<path d="m3 6 2 2 3-4m3 3h10M3 14l2 2 3-4m3 3h10"/>';
const logo='<span class="brand-mark">'+icon('plane',21)+'</span><span class="brand-name">SKYWARD<small>FLIGHT SIMULATOR</small></span>';
const short=['AT-802','Grand Caravan','MiG-29','737-800','C-17','Skyhawk','Baron G58','Pitts S-2C'];
const outlines=[
  'M53 7 57 16 58 26 96 31 97 36 58 34 57 45 67 50 66 53 53 51 40 53 39 50 49 45 48 34 9 36 10 31 48 26 49 16Z',
  'M53 4 58 17 58 24 94 23 98 27 96 32 58 33 58 44 70 49 69 53 54 51 38 53 37 49 48 44 48 33 10 32 8 27 12 23 48 24 48 17Z',
  'M53 3 58 17 64 22 85 39 84 44 66 39 67 47 76 52 75 54 61 51 60 56 56 54 53 47 50 54 46 56 45 51 31 54 30 52 39 47 40 39 22 44 21 39 42 22 48 17Z',
  'M53 3 57 11 58 25 94 40 94 45 58 35 58 46 69 52 70 55 54 52 37 55 37 52 48 46 48 35 12 45 12 40 48 25 49 11Z',
  'M53 3 60 12 62 25 98 39 99 44 62 38 61 46 74 51 73 55 53 53 33 55 32 51 45 46 44 38 7 44 8 39 44 25 46 12Z'
];
outlines.push(
  'M53 6 57 14 58 22 89 23 95 27 92 31 58 31 56 44 66 48 65 51 53 49 41 51 40 48 50 44 48 31 14 31 11 27 17 23 48 22 49 14Z',
  'M53 4 57 13 58 23 67 26 69 14 73 14 75 28 94 32 96 36 73 34 71 39 68 33 58 31 56 44 69 50 68 53 53 50 38 53 37 50 50 44 48 31 38 33 35 39 33 34 10 36 12 32 31 28 33 14 37 14 39 26 48 23 49 13Z',
  'M53 8 58 14 58 21 82 20 85 23 83 27 58 28 58 30 80 31 81 35 57 36 56 42 65 45 64 49 53 48 42 49 41 45 50 42 49 36 25 35 26 31 48 30 48 28 23 27 21 23 24 20 48 21 48 14Z'
);
const silhouette=(i:number)=>'<svg viewBox="0 0 106 60" aria-hidden="true"><path d="'+outlines[i]+'" fill="currentColor"/><path d="M51 12h4v13h-4z" fill="#192322" opacity=".65"/></svg>';
const options=(items:readonly string[])=>items.map((s,i)=>'<option value="'+i+'">'+s+'</option>').join('');
const select=(id:string,label:string,items:readonly string[],prefix='')=>'<label class="field"><span>'+label+'</span><span class="select-box">'+(prefix?icon(prefix,15):'')+'<select id="'+id+'">'+options(items)+'</select>'+icon('drop',14)+'</span></label>';
const keyButton=(key:string,label:string,id:string,symbol?:string)=>'<button class="hud-button" type="button" id="'+id+'" aria-label="'+label+'">'+(symbol?icon(symbol,16):'')+'<span>'+label+'</span>'+(key?'<kbd>'+key+'</kbd>':'')+'</button>';
const dialog=(id:string,title:string,brow:string,body:string)=>`<section class="overlay" id="${id}" hidden role="dialog" aria-modal="true" aria-labelledby="${id}-title"><div class="dialog"><div class="dialog-head"><div><div class="eyebrow">${brow}</div><h2 id="${id}-title">${title}</h2></div><button class="icon-button" data-close="${id}" aria-label="Close ${title}">${icon('close')}</button></div>${body}</div></section>`;
const controls=keyGroups.map((g,i)=>'<div><h3>'+['Flight controls','Aircraft systems','Simulator'][i]+'</h3>'+g.map(([key,label])=>'<p class="key-row"><span>'+label+'</span><kbd>'+key+'</kbd></p>').join('')+'</div>').join('');
const miniControls=keyGroups[0].slice(0,5).map(([key,label])=>'<p class="key-row"><span>'+label+'</span><kbd>'+key+'</kbd></p>').join('');
const ladder=Array.from({length:13},(_,i)=>(i-6)*5).filter(i=>i!==0).map(i=>'<div class="pitch-rung '+(i%10===0?'wide':'')+'" style="top:calc(50% + '+(-i*3)+'px)"><span>'+Math.abs(i)+'</span><i></i><span>'+Math.abs(i)+'</span></div>').join('');
const bankTicks=[-60,-45,-30,-20,-10,0,10,20,30,45,60].map(d=>'<i style="transform:rotate('+d+'deg)"></i>').join('');

export function mount(app:HTMLElement) {
  app.innerHTML=`
  <div id="front">
    <header class="site-header"><div class="site-bar">
      <a class="brand" href="#" aria-label="Skyward flight setup">${logo}</a>
      <nav class="tabs" aria-label="Simulator setup">
        <button class="current" type="button" id="tab-setup">Flight setup</button>
        <button type="button" id="tab-map">${icon('map',16)} World map</button>
        <button type="button" id="tab-controls">${icon('keyboard',17)} Controls</button>
      </nav>
      <button class="settings-button" id="tab-settings" type="button" aria-label="Settings">${icon('settings',18)}<span>Settings</span></button>
    </div></header>
    <main class="setup-shell">
      <div class="setup-intro"><div><div class="eyebrow"><span class="short-rule"></span> PREFLIGHT</div><h1>Flight setup</h1></div><div class="local-status"><i></i> LOCAL SIMULATION</div></div>
      <div class="setup-grid">
        <section class="fleet-column" aria-label="Aircraft selection">
          <div class="hero" id="hero">
            <div class="viewport" id="preview-slot"></div>
            <div class="hero-shade"></div>
            <div class="hero-top"><div class="hero-tag"><span></span> LIVE AIRCRAFT PREVIEW</div><div class="hero-actions"><button class="icon-button" id="prev-plane" title="Previous aircraft" aria-label="Previous aircraft">${icon('chevron',16)}</button><button class="icon-button" id="next-plane" title="Next aircraft" aria-label="Next aircraft">${icon('chevron',16)}</button></div></div>
            <div class="hero-copy"><div class="eyebrow" id="plane-category"></div><h2 id="plane-name"></h2><p id="plane-description"></p>
              <div class="aircraft-details"><div><small>WINGSPAN</small><strong id="plane-span"></strong></div><div><small>CRUISE</small><strong id="plane-speed"></strong></div><div><small>ENGINES</small><strong id="plane-engine"></strong></div><div><small>MAX WEIGHT</small><strong id="plane-mass"></strong></div></div>
            </div>
          </div>
          <div class="fleet-title"><h2>Aircraft</h2><span>${fleet.length} AIRFRAMES</span></div>
          <div class="fleet-list" id="fleet">${fleet.map((a,i)=>'<button type="button" class="aircraft-button" data-aircraft="'+i+'" aria-pressed="false" aria-label="'+a.name+'">'+silhouette(i)+'<strong>'+short[i]+'</strong><span>'+a.type+'</span></button>').join('')}</div>
        </section>
        <section class="setup-panel" aria-label="Departure settings">
          <div class="panel-top"><span class="panel-icon">${icon('direction',20)}</span><div><h2>Departure</h2><p>Configure your flight</p></div></div>
          <div class="setup-form">
            ${select('setup-mode','Flight mode',modes)}
            ${select('setup-airport','Departure airport',airports.map(a=>a.name),'pin')}
            <div class="split-fields">${select('setup-position','Starting position',starts)}${select('setup-runway','Runway',[])}</div>
            <div class="form-divider"></div>
            <div class="split-fields">${select('setup-weather','Weather',climates.map(c=>c.name),'cloud')}${select('setup-time','Time of day',daylight.map(d=>d.name),'sun')}</div>
            <label class="fuel-field" for="setup-fuel"><span>Fuel load</span><strong id="fuel-pct">60%</strong><input id="setup-fuel" type="range" min="2" max="100" step="1" value="60"></label>
            <label class="fuel-field" for="setup-payload"><span>Payload</span><strong id="payload-value"></strong><input id="setup-payload" type="range" min="0" max="100" step="1"><small id="fuel-weight"></small></label>
            <label class="switch-row"><div><strong>Flight assistance</strong><small>Bank and stall recovery assistance</small></div><input id="setup-assist" type="checkbox" class="switch"></label>
          </div>
          <div class="panel-launch"><button class="launch" id="start-flight" type="button">${icon('play',22)} Start flight ${icon('chevron',17)}</button><div class="launch-foot"><kbd>Enter</kbd> to start <span>•</span> <button type="button" id="setup-route">Plan a route</button></div></div>
        </section>
      </div>
      <footer class="setup-footer"><span>COASTAL RANGE <b>·</b> 200 × 200 KM</span><span>NORTHFIELD INTL <b>/</b> SOUTHPORT REGIONAL</span></footer>
    </main>
  </div>
  <main id="flight" hidden>
    <div class="viewport" id="flight-slot"></div>
    <div class="flight-tint"></div>
    <header class="flight-bar"><div class="brand">${logo}</div>
      <div class="current-flight"><strong id="live-name"></strong><small id="live-mode"></small></div>
      <nav aria-label="In-flight panels">
        ${keyButton('C','Camera','hud-camera','camera')}${keyButton('M','Map','hud-map','map')}${keyButton('','Engines','hud-engines','engine')}
        ${keyButton('U','Checklist','hud-checklist','list')}${keyButton('J','Autopilot','hud-ap','direction')}${keyButton('Esc','Pause','hud-pause','pause')}
      </nav>
    </header>
    <div id="instruments">
      <div class="top-instrument">
        <div class="heading" aria-label="Heading"><div id="heading-ticks"></div><div class="heading-notch"></div><strong id="hud-heading">180°</strong><small>HDG</small></div>
        <div id="warnings" role="status"></div>
      </div>
      <div class="side-instrument speed"><span>IAS</span><strong id="ias">000</strong><small>KT</small><span class="instrument-line"></span><span>GS <b id="gs">0</b></span><span>MACH <b id="mach">0.00</b></span></div>
      <div class="side-instrument altitude"><span>ALT MSL</span><strong id="alt">000</strong><small>FT</small><span class="instrument-line"></span><span>AGL <b id="agl">0</b></span><span>V/S <b id="vs">0</b></span></div>
      <div class="flight-director" id="flight-director" aria-label="Flight director" hidden><div id="director-needle"></div><small>FD</small></div>
      <div class="attitude" aria-label="Artificial horizon">
        <div class="attitude-clip"><div id="bank"><div id="pitch"><div class="attitude-world"></div>${ladder}</div></div></div>
        <div class="bank-scales">${bankTicks}</div><div class="bank-pointer" id="bank-pointer"></div>
        <div class="attitude-airframe"><i></i><b></b><i></i></div><span class="bank-value" id="bank-value"></span>
      </div>
      <div id="ils" hidden><div><span>LOC</span><i id="loc-indicator"></i></div><div><span>G/S</span><i id="gs-indicator"></i></div></div>
      <div class="lower-left">
        <div class="flight-chips"><div><small>THROTTLE</small><b id="throttle"></b></div><div><small>FUEL</small><b id="hud-fuel"></b></div><div><small>FLAPS</small><b id="flap"></b></div><div><small>GEAR</small><b id="gear"></b></div><div><small>TRIM</small><b id="trim"></b></div><div><small>BRAKE</small><b id="park"></b></div></div>
        <div class="lower-readouts"><span>AOA <b id="aoa"></b></span><span>LOAD <b id="load"></b></span><span id="engine-quick"></span></div>
      </div>
      <div class="mini-wrap"><div class="mini-head"><span>${icon('map',14)} NAVIGATION</span><button type="button" id="minimap-button" aria-label="Open full navigation map">${icon('chevron',15)}</button></div><canvas id="minimap" aria-label="Moving navigation map"></canvas><div class="mini-foot"><span id="route-point"></span><b id="route-distance"></b></div></div>
    </div>
    <div class="flight-hint" id="flight-hint"></div>
    <div class="live-tools">
      <details class="quick-controls"><summary>${icon('keyboard',15)} Key reference</summary><div>${miniControls}<button class="secondary" id="full-controls">All controls</button></div></details>
      <span class="camera-label" id="camera-mode"></span>
    </div>
    <div class="side-drawer" id="engines-panel" hidden><header><h2>Engine controls</h2><button class="icon-button" data-drawer="engines-panel" aria-label="Close engine panel">${icon('close',16)}</button></header>
      <label class="fuel-field" for="engine-throttle"><span>Master throttle</span><strong id="engine-master"></strong><input type="range" min="0" max="100" value="0" id="engine-throttle"></label>
      <div id="engine-list"></div><div class="drawer-actions"><button class="secondary" type="button" id="engine-all">Toggle all engines</button><button class="secondary" type="button" id="engine-boost"></button><button class="secondary" type="button" id="engine-vector" hidden>Vector lock (Y)</button></div>
    </div>
    <div class="side-drawer" id="ap-panel" hidden><header><h2>Autopilot</h2><button class="icon-button" data-drawer="ap-panel" aria-label="Close autopilot panel">${icon('close',16)}</button></header>
      <button class="launch" type="button" id="ap-engage"></button><div class="split-fields"><label class="field"><span>Lateral mode</span><select id="ap-lateral"><option value="heading">Heading</option><option value="route">Route / waypoints</option><option value="approach">Approach</option></select></label>
      <label class="field"><span>Vertical mode</span><select id="ap-vertical"><option value="altitude">Altitude hold</option><option value="vs">Vertical speed</option><option value="route">Route profile</option></select></label></div>
      <div class="ap-targets"><label class="field"><span>Heading °</span><input type="number" id="ap-heading" min="0" max="359" step="1"></label><label class="field"><span>Altitude ft</span><input type="number" id="ap-alt" min="0" max="50000" step="100"></label><label class="field"><span>V/S ft/min</span><input type="number" id="ap-vs" min="-3500" max="4500" step="100"></label><label class="field"><span>Speed kt IAS</span><input type="number" id="ap-speed" min="35" max="650" step="1"></label></div>
      <label class="switch-row"><strong>Autothrottle</strong><input type="checkbox" class="switch" id="ap-at" checked></label>
      <label class="switch-row"><strong>Flight director</strong><input type="checkbox" class="switch" id="ap-fd" checked></label><button class="secondary" id="ap-capture" type="button">Capture current settings</button>
    </div>
    <div id="cockpit-panel" hidden><div class="deck-glare"></div><canvas id="cockpit-gauges" width="1080" height="264" aria-label="Cockpit airspeed, attitude, altitude and heading"></canvas><div class="deck-controls"><button class="secondary" id="deck-checks">Checklist</button><button class="secondary" id="deck-ap">Autopilot</button></div></div>
    <div class="side-drawer" id="checklist-panel" hidden><header><h2>Flight checklist</h2><button class="icon-button" data-drawer="checklist-panel" aria-label="Close checklist">${icon('close',16)}</button></header>
      ${select('check-phase','Phase',['Before takeoff','Climb and cruise','Before landing'])}
      <div id="check-items"></div><small id="check-summary"></small></div>
    <div id="debug" hidden></div>
  </main>
  ${dialog('controls-overlay','Controls','KEYBOARD & MOUSE',`<div class="control-grid">${controls}</div><div class="dialog-note">${icon('orbit',18)} Drag to orbit the chase camera. Scroll to adjust the camera distance.</div>`)}
  ${dialog('settings-overlay','Settings','SIMULATOR',`<div class="settings-menu">
    ${select('setting-gfx','Graphics quality',graphics.map(g=>g.name))}${select('setting-scale','Render resolution',['70%','85%','100%','125%'])}
    ${select('setting-weather','Weather preset',climates.map(c=>c.name))}${select('setting-time','Time of day',daylight.map(d=>d.name))}
    <label class="switch-row"><strong>Invert pitch</strong><input class="switch" type="checkbox" id="setting-invert"></label>
    <label class="fuel-field" for="setting-wind"><span>Wind strength</span><strong id="setting-wind-value">100%</strong><input id="setting-wind" type="range" min="0" max="200" value="100"><small>0% calm · 100% preset · 200% severe</small></label>
    <label class="switch-row"><strong>Landing crosswind boost</strong><input class="switch" type="checkbox" id="setting-crosswind"></label>
    <label class="switch-row"><strong>Camera shake</strong><input class="switch" type="checkbox" id="setting-shake"></label>
    <label class="switch-row"><strong>Flight assistance</strong><input class="switch" type="checkbox" id="setting-assist"></label>
    <label class="switch-row"><strong>Simulation audio</strong><input class="switch" type="checkbox" id="setting-audio"></label>
    <label class="switch-row"><strong>FPS and physics debug</strong><input class="switch" type="checkbox" id="setting-debug"></label>
    <label class="fuel-field" for="setting-volume"><span>Master volume</span><strong id="setting-volume-value"></strong><input id="setting-volume" type="range" min="0" max="100" value="72"></label>
  </div>`)}
  ${dialog('pause-overlay','Flight paused','SIMULATOR',`<div class="pause-menu"><button class="launch" id="resume-flight">${icon('play',20)} Resume flight</button><button class="secondary" id="pause-restart">Restart flight</button><button class="secondary" id="pause-settings">Settings</button><button class="secondary" id="pause-results">View flight results</button><button class="text-button" id="to-menu">Return to flight setup</button></div>`)}
  ${dialog('results-overlay','Flight results','FLIGHT LOG',`<p class="result-status" id="result-status"></p><div class="result-grid" id="result-values"></div><div class="results-actions"><button class="secondary" id="result-setup">Flight setup</button><button class="launch" id="result-restart">${icon('play',20)} Fly again</button></div>`)}
  <section class="overlay map-overlay" id="map-overlay" hidden role="dialog" aria-modal="true" aria-labelledby="map-title">
    <div class="map-dialog"><header class="dialog-head"><div><div class="eyebrow">COASTAL RANGE</div><h2 id="map-title">Navigation map</h2></div><button class="icon-button" data-close="map-overlay" aria-label="Close navigation map">${icon('close')}</button></header>
      <div class="map-content"><div class="chart"><canvas id="full-map" aria-label="Interactive world map"></canvas><div class="map-tools"><button class="icon-button" id="map-zoom-in" aria-label="Zoom in">${icon('plus')}</button><button class="icon-button" id="map-zoom-out" aria-label="Zoom out">${icon('minus')}</button><button class="icon-button" id="map-center" aria-label="Center aircraft or region">${icon('cross')}</button></div></div>
        <aside class="map-sidebar"><h3>Flight route</h3>${select('map-from','Departure',airports.map(a=>a.name))}${select('map-dep','Departure runway',[])}
          ${select('map-to','Arrival',airports.map(a=>a.name))}${select('map-arr','Arrival runway',[])}
          <p id="map-airport-info"></p><div class="map-buttons"><button class="secondary" id="map-waypoint" type="button">${icon('plus',15)} Add waypoint</button><button class="secondary" id="map-clear" type="button">Clear</button></div>
          <label class="switch-row"><strong>3D route markers</strong><input class="switch" type="checkbox" id="map-markers"></label>
          <div id="nav-readout" class="nav-readout"></div><button class="launch" id="map-apply">${icon('direction',18)} Apply route</button>
        </aside></div>
    </div>
  </section>
  <div id="toast" role="status" hidden></div>`;
}
