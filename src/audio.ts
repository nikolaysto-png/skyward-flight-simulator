import { clamp, FT } from './math.ts';
import type { FlightEvent, FlightPhysics } from './physics.ts';

export class FlightAudio {
  private ctx?:AudioContext;
  private master?:GainNode;
  private hum?:OscillatorNode;
  private harmonic?:OscillatorNode;
  private jet?:BiquadFilterNode;
  private wind?:BiquadFilterNode;
  private humGain?:GainNode;
  private jetGain?:GainNode;
  private windGain?:GainNode;
  private nextWarning=0;
  private nextBrake=0;
  private lastAltitude=Infinity;
  enabled=true;volume=.72;
  start() {
    if(!this.enabled) return;
    if(this.ctx) {if(this.ctx.state==='suspended') void this.ctx.resume().catch(()=>{});return;}
    try {
      const ctx=this.ctx=new AudioContext(), master=this.master=ctx.createGain();
      master.gain.value=0;master.connect(ctx.destination);
      this.hum=ctx.createOscillator();this.hum.type='triangle';
      this.harmonic=ctx.createOscillator();this.harmonic.type='sine';
      this.humGain=ctx.createGain();this.humGain.gain.value=0;
      const filter=ctx.createBiquadFilter();filter.type='lowpass';filter.frequency.value=620;
      this.hum.connect(filter);this.harmonic.connect(filter);filter.connect(this.humGain);this.humGain.connect(master);
      this.hum.start();this.harmonic.start();
      const sample=ctx.createBuffer(1,ctx.sampleRate*3,ctx.sampleRate), data=sample.getChannelData(0);
      let n=0;
      for(let i=0;i<data.length;i++){n=(n+Math.random()*.056-.028)/1.028;data[i]=n*3.1+(Math.random()*2-1)*.14;}
      const noise=ctx.createBufferSource();noise.buffer=sample;noise.loop=true;
      this.jet=ctx.createBiquadFilter();this.jet.type='lowpass';this.jet.frequency.value=200;
      this.wind=ctx.createBiquadFilter();this.wind.type='bandpass';this.wind.frequency.value=580;this.wind.Q.value=.53;
      this.jetGain=ctx.createGain();this.windGain=ctx.createGain();this.jetGain.gain.value=0;this.windGain.gain.value=0;
      noise.connect(this.jet).connect(this.jetGain).connect(master);
      noise.connect(this.wind).connect(this.windGain).connect(master);
      noise.start();void ctx.resume().catch(()=>{});
    } catch {this.enabled=false;}
  }
  reset() {this.lastAltitude=Infinity;}
  private sound(hz:number,end:number,duration:number,level:number,type:OscillatorType='sine',delay=0) {
    if(!this.ctx||!this.master) return;
    const ctx=this.ctx, osc=ctx.createOscillator(), gain=ctx.createGain(), start=ctx.currentTime+delay;
    osc.type=type;osc.frequency.setValueAtTime(hz,start);osc.frequency.exponentialRampToValueAtTime(end,start+duration);
    gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(level,start+.035);
    gain.gain.exponentialRampToValueAtTime(.0001,start+duration);
    osc.connect(gain);gain.connect(this.master);osc.start(start);osc.stop(start+duration+.01);
    osc.onended=()=>{osc.disconnect();gain.disconnect();};
  }
  event(e:FlightEvent) {
    if(e==='gear') this.sound(105,55,1.3,.09,'triangle');
    if(e==='flap') this.sound(181,149,.53,.065,'triangle');
    if(e==='touchdown'||e==='heavy') {this.sound(86,28,.26,e==='heavy'?.17:.09,'triangle');this.sound(790,180,.20,.045,'sawtooth');}
    if(e==='crash') this.sound(91,21,.58,.21,'sawtooth');
    if(e==='brake') this.sound(287,118,.35,.035,'triangle');
  }
  update(f:FlightPhysics,active:boolean) {
    const ctx=this.ctx;
    if(!ctx||!this.master) return;
    const now=ctx.currentTime,t=f.tele;
    this.master.gain.setTargetAtTime(this.enabled&&active?this.volume:0,now,.12);
    if(!active||!this.enabled) return;
    const prop=f.aircraft.engine.kind==='prop',fighter=f.aircraft.engine.kind==='fighter';
    const n=f.engines.reduce((v,e)=>v+e.rpm,0)/f.engines.length/100;
    this.hum!.frequency.setTargetAtTime(prop?27+76*n:fighter?43+59*n:29+77*n,now,.15);
    this.harmonic!.frequency.setTargetAtTime(prop?48+152*n:120+325*n,now,.2);
    this.humGain!.gain.setTargetAtTime(n*(prop?.11:fighter?.072:.049),now,.18);
    this.jet!.frequency.setTargetAtTime(130+n*(fighter?480:320)+Number(f.afterburn)*920,now,.2);
    this.jetGain!.gain.setTargetAtTime(n*(prop?.16:fighter?.50:.31)+Number(f.afterburn)*n*.28,now,.2);
    this.wind!.frequency.setTargetAtTime(430+t.speed*9,now,.24);
    this.windGain!.gain.setTargetAtTime(clamp(t.speed/240,0,1)*.58,now,.2);
    if(t.contact&&t.groundSpeed>9&&f.axes.brake>.66&&now>this.nextBrake) {this.event('brake');this.nextBrake=now+.41;}
    if(now>this.nextWarning&&(t.stall||t.overspeed||t.terrain)) {
      if(t.terrain){this.sound(520,310,.27,.11,'triangle');this.sound(520,310,.29,.11,'triangle',.29);}
      else if(t.stall)this.sound(380,325,.42,.105,'sawtooth');
      else {this.sound(960,760,.17,.08);this.sound(960,760,.17,.08,'sine',.21);}
      this.nextWarning=now+(t.terrain?.76:1);
    }
    const alt=t.agl/FT;
    const callouts=[500,100,50,40,30,20,10];
    if(!t.contact&&t.vs<-.9&&f.gearDown&&Number.isFinite(this.lastAltitude)) {
      const threshold=callouts.find(h=>this.lastAltitude>h&&alt<=h);
      if(threshold&&this.enabled&&'speechSynthesis' in window) {
        const voice=new SpeechSynthesisUtterance(String(threshold));voice.rate=1.13;voice.volume=this.volume*.72;
        if(!speechSynthesis.speaking) speechSynthesis.speak(voice);
      }
    }
    this.lastAltitude=alt;
  }
}
