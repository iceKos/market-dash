// One continuous noise source, split into a sharp snap, a midrange rip
// audible on small speakers, and a rolling low end. Cache the result per game.
export function thunderClap(ctx: BaseAudioContext) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.ceil(rate * 2.2), rate);
  const out = buffer.getChannelData(0);
  const pole = (hz:number) => 1 - Math.exp(-2*Math.PI*hz/rate);
  const air = pole(3600), mid = pole(930), bass = pole(170), sub = pole(38);
  const decay = (seconds:number) => Math.exp(-1/(rate*seconds));
  const snapDecay = decay(.029), ripDecay = decay(.113), rollDecay = decay(.35);
  // Reflections arrive at irregular intervals and lose high frequencies first.
  const echoes = [
    [0, .54, .95, .85], [.036, .32, .65, .4], [.103, .22, .60, .3],
    [.21, .06, .38, .52], [.39, 0, .19, .37], [.68, 0, .11, .32],
    [.92, 0, .04, .20], [1.29, 0, 0, .12],
  ];
  let snap=0, rip=0, roll=0, next=0;
  let high=0, body=0, low=0, dc=0;
  for (let i=0;i<out.length;i++) {
    if (next<echoes.length && i>=echoes[next][0]*rate) {
      const [,s,r,b]=echoes[next++];
      snap+=s; rip+=r; roll+=b;
    }
    const white=Math.random()*2-1;
    high+=air*(white-high);
    body+=mid*(high-body);
    low+=bass*(body-low);
    dc+=sub*(low-dc);
    const sample=snap*(white-high)+rip*(body-low)*1.42+roll*(low-dc)*3.6;
    const fade=Math.min(1,i/(rate*.001),(out.length-i)/(rate*.085));
    out[i]=Math.tanh(sample)*fade;
    snap*=snapDecay; rip*=ripDecay; roll*=rollDecay;
  }
  return buffer;
}
