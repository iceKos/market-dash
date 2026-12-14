import { TICK_RATE } from '../shared/game.ts';

const tickMs=1000/TICK_RATE;

// Only interpolated rivals run behind real time. Keep one snapshot plus
// rendering headroom on good connections, and absorb late batches on uneven ones.
export class RemoteClock {
  private jitter=0;
  private delay=100;
  private previous?:{tick:number; received:number; at:number};
  private lastFrame?:number;

  sample(tick:number, received:number) {
    let at=received;
    if (this.previous) {
      const step=(tick-this.previous.tick)*tickMs;
      const variation=Math.abs(received-this.previous.received-step);
      this.jitter+=(Math.min(80,variation)-this.jitter)*.125;
      const expected=this.previous.at+step;
      at=expected+Math.max(-60,Math.min(60,received-expected))*.15;
    }
    this.previous={tick,received,at};
    return at;
  }

  target(now:number) {
    const dt=Math.max(0,Math.min(100,now-(this.lastFrame??now)));
    this.lastFrame=now;
    const desired=Math.min(150,2.5*tickMs+2*this.jitter);
    // Never rewind or visibly speed through the queue when the delay changes.
    this.delay+=Math.max(-dt*.025,Math.min(dt*.08,desired-this.delay));
    return now-this.delay;
  }
}
