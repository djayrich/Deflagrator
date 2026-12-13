/* Joe DSP: offline stereo mastering. No server, no external dependencies. */
(function(root){'use strict';
const db=x=>20*Math.log10(Math.max(1e-12,x)), gain=x=>Math.pow(10,x/20), clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
// Let the useful middle of the intensity control reach the processed signal sooner.
function artisticBlend(amount){return clamp((Number(amount)||0)/100*1.35,0,1);}
function biquad(type,f,q,g,sr){f=Math.min(f,sr*.45);let w=2*Math.PI*f/sr,c=Math.cos(w),s=Math.sin(w),a=s/(2*q),A=Math.pow(10,g/40),r=2*Math.sqrt(A)*a,b0,b1,b2,a0,a1,a2;
 if(type==='highpass'){b0=(1+c)/2;b1=-(1+c);b2=b0;a0=1+a;a1=-2*c;a2=1-a;}
 else if(type==='bandpass'){b0=a;b1=0;b2=-a;a0=1+a;a1=-2*c;a2=1-a;}
 else if(type==='peak'){b0=1+a*A;b1=-2*c;b2=1-a*A;a0=1+a/A;a1=-2*c;a2=1-a/A;}
 else if(type==='low'){b0=A*((A+1)-(A-1)*c+r);b1=2*A*((A-1)-(A+1)*c);b2=A*((A+1)-(A-1)*c-r);a0=(A+1)+(A-1)*c+r;a1=-2*((A-1)+(A+1)*c);a2=(A+1)+(A-1)*c-r;}
 else{b0=A*((A+1)+(A-1)*c+r);b1=-2*A*((A-1)+(A+1)*c);b2=A*((A+1)+(A-1)*c-r);a0=(A+1)-(A-1)*c+r;a1=2*((A-1)-(A+1)*c);a2=(A+1)-(A-1)*c-r;}
 return [b0/a0,b1/a0,b2/a0,a1/a0,a2/a0];}
function filt(co){let z1=0,z2=0;return x=>{let y=co[0]*x+z1;z1=co[1]*x-co[3]*y+z2;z2=co[2]*x-co[4]*y;return y;};}
// BS.1770 K weighting coefficients, sample-rate-adjusted using bilinear transform.
function kfilters(sr){let K=Math.tan(Math.PI*1681.974450955533/sr),Q=.7071752369554196,Vh=Math.pow(10,3.999843853973347/20),Vb=Math.pow(Vh,.4996667741545416),a0=1+K/Q+K*K;
 let shelf=[(Vh+Vb*K/Q+K*K)/a0,2*(K*K-Vh)/a0,(Vh-Vb*K/Q+K*K)/a0,2*(K*K-1)/a0,(1-K/Q+K*K)/a0];K=Math.tan(Math.PI*38.13547087602444/sr);Q=.5003270373238773;a0=1+K/Q+K*K;return [filt(shelf),filt([1,-2,1,2*(K*K-1)/a0,(1-K/Q+K*K)/a0])];}
function loudness(ch,sr){const step=Math.max(1,Math.round(sr*.1)), n=ch[0].length, blocks=[];let acc=0,count=0, hist=[];const ks=ch.map(()=>kfilters(sr));for(let i=0;i<n;i++){let p=0;for(let c=0;c<ch.length;c++){let y=ks[c][1](ks[c][0](ch[c][i]));p+=y*y;}acc+=p;count++;if(count===step){hist.push(acc/count);if(hist.length>4)hist.shift();if(hist.length===4)blocks.push(hist.reduce((a,b)=>a+b,0)/4);acc=0;count=0;}}
 if(!blocks.length && (hist.length||count))blocks.push((hist.reduce((a,b)=>a+b,0)*step+acc)/(hist.length*step+count));const abs=Math.pow(10,(-70+.691)/10), v=blocks.filter(x=>x>abs);if(!v.length)return -Infinity;const mean=v.reduce((a,b)=>a+b,0)/v.length;const rel=v.filter(x=>x>=mean*.1);return -.691+10*Math.log10(rel.reduce((a,b)=>a+b,0)/rel.length);}
// 4x cubic intersample estimate. Not a certified BS.1770 true-peak meter.
function peak(ch){let p=0;for(let c=0;c<ch.length;c++){let a=ch[c],n=a.length;for(let i=0;i<n;i++){let x=Math.abs(a[i]);if(x>p)p=x;}for(let i=1;i<n-2;i++){let a0=a[i-1],a1=a[i],a2=a[i+1],a3=a[i+2];if(Math.max(Math.abs(a1),Math.abs(a2),Math.abs(a0),Math.abs(a3))<p*.68)continue;let b=.5*(-a0+a2),c=.5*(2*a0-5*a1+4*a2-a3),d=.5*(-a0+3*a1-3*a2+a3);let y1=a1+.25*(b+.25*(c+.25*d)),y2=a1+.5*(b+.5*(c+.5*d)),y3=a1+.75*(b+.75*(c+.75*d));p=Math.max(p,Math.abs(y1),Math.abs(y2),Math.abs(y3));}}return p;}
function analyze(ch,sr){let energy=0,lo=0,hi=0,xy=0,xx=0,yy=0;const n=ch[0].length;let low=0,high=0,lc=1-Math.exp(-2*Math.PI*180/sr),hc=1-Math.exp(-2*Math.PI*4500/sr);for(let i=0;i<n;i++){let l=ch[0][i],r=ch[1]?ch[1][i]:l,m=(l+r)/2;low+=lc*(m-low);high+=hc*(m-high);energy+=(l*l+r*r)/2;lo+=low*low;hi+=(m-high)**2;xy+=l*r;xx+=l*l;yy+=r*r;}let p=peak(ch), rms=Math.sqrt(energy/n);return {lufs:loudness(ch,sr),peak:db(p),crest:db(p)-db(rms),lowRatio:lo/(energy+1e-20),highRatio:hi/(energy+1e-20),corr:xy/Math.sqrt(xx*yy+1e-20)};}
function autoSettings(m){return {warmth:m.lowRatio>.48?3:4.5,depth:m.corr<.15?0.5:2,glue:m.crest<9?1:3,presence:m.highRatio>.10?4:5,air:m.highRatio>.12?3.5:5,output:5};}
// LUFS delivery modes keep a 0.35 dB intersample margin. User peak normalization uses the ceiling directly.
function deliveryTarget(options){return (options.mode==='user'&&options.peakNormalize)||options.mode==='vinyl'?null:options.mode==='streaming'?-14:options.mode==='broadcast'?-23:options.mode==='podcast'?-16:options.mode==='cd'?-12:-14;}
function limiterTarget(options){const v=options.ceiling;return Number.isFinite(v)?clamp(v,-12,-.1):-1;}
function vinylSafety(sr,nc){let side=filt(biquad('highpass',120,.707,0,sr)),filters=Array.from({length:nc},()=>[filt(biquad('highpass',25,.707,0,sr)),filt(biquad('high',6500,.707,-1,sr))]);return v=>{for(let c=0;c<nc;c++)for(let f of filters[c])v[c]=f(v[c]);if(nc===2){let m=(v[0]+v[1])*.5,d=side((v[0]-v[1])*.5);v[0]=m+d;v[1]=m-d;}return v;};}
// Musical controls: calibrated against source level, with stronger independent chip ranges.
const characterProfiles={
 'The Doors':{w:2.1,d:1.9,g:-1.2,p:0.8,a:-1.8,bass:-.8,mid:1.6,high:-1.5,width:-.12,punch:.6},
 'Grunge':{w:1.9,d:-.7,g:.9,p:1.6,a:-1.2,bass:1.0,mid:1.8,high:-1.3,width:.08,punch:1.7},
 'Metal':{w:-.8,d:-1.5,g:1.7,p:1.6,a:.7,bass:1.4,mid:-1.7,high:.4,width:.22,punch:2.6},
 'Muse':{w:2.0,d:1.0,g:2.0,p:1.4,a:1.4,bass:2.0,mid:-.6,high:.8,width:.35,punch:2.3},
 'Pink Floyd':{w:.7,d:3.4,g:-1.7,p:.2,a:1.3,bass:.6,mid:-1.0,high:.7,width:.42,punch:.5},
 'Nu-Metalizer':{w:2.5,d:-1.6,g:1.6,p:1.2,a:-.7,bass:2.6,mid:-2.1,high:-.9,width:.23,punch:3.5},
 'Indie Rock':{w:1.0,d:.9,g:-.8,p:1.2,a:.5,bass:.2,mid:.7,high:.2,width:.15,punch:1.3},
 'Shoegaze':{w:1.7,d:3.8,g:.3,p:-1.5,a:-.8,bass:.5,mid:.4,high:-1.2,width:.48,punch:.1},
 'Soul / Funk':{w:1.4,d:.4,g:-.6,p:.8,a:1.2,bass:1.5,mid:.9,high:.3,width:.07,punch:2.8}
};
function artisticSettings(k,options,sr,nc){
 const chips=options.chips||[],has=x=>chips.indexOf(x)>=0,vinyl=options.mode==='vinyl';
 const profile=characterProfiles[chips.find(x=>Object.prototype.hasOwnProperty.call(characterProfiles,x))]||{}, delta=key=>(profile[key]||0)*1.25;
 const warmth=clamp(k.warmth+delta("w"),0,10),depth=clamp(k.depth+delta("d"),0,10),glue=clamp(k.glue+delta("g"),0,10),presence=clamp(k.presence+delta("p"),0,10),air=clamp(k.air+delta("a"),0,10);
 const ref=Number.isFinite(options.referenceLufs)?options.referenceLufs:-18,level=clamp(gain(-18-ref),.25,8),w=warmth/10,g=glue/10;
 const coeff=[biquad('highpass',has('Remove rumble')?42:has('Nu-Metalizer')?34:24,.707,0,sr),biquad('low',115,.707,(warmth-3)*1.05+delta("bass"),sr),biquad('peak',310,.8,-(has('Clear mud')?4:.22)+w*1.8+delta('mid'),sr),biquad('peak',1850,.55,(presence-5)*1.65,sr),biquad('high',6500,.707,(air-5)*1.8-w*1.3+delta("high"),sr)];
 if(has('Vocal focus'))coeff.push(biquad('peak',2200,.85,2.4,sr));
 const dynamic=[];if(has('Tame bass')||has('Nu-Metalizer'))dynamic.push({f:82,q:.8,max:has('Tame bass')?5:3,threshold:ref-5});if(has('De-ess'))dynamic.push({f:6500,q:1.05,max:7,threshold:ref-12});if(has('Tame harshness')||has('Metal')||has('Nu-Metalizer'))dynamic.push({f:2900,q:1.25,max:5,threshold:ref-10});
 return {coeff,drive:(.04+w*w*9)*level,amb:Math.pow(depth/10,.9)*.82,wide:nc===2&&!vinyl?clamp((has('Wider stereo')?.55:0)+delta('width'),-.25,.65):0,ratio:1+Math.pow(Math.min(glue,vinyl?2:10)/10,1.15)*7,threshold:clamp(ref-3-15*(vinyl?Math.min(g,.2):g),-56,-12),maxGR:vinyl?2.5:14,transient:Math.min(5,(has('Punchier drums')?3.5:0)+delta('punch')),bias:w*.16,glueAmount:vinyl?Math.min(g,.2):g,centerBass:nc===2&&!vinyl&&(has('Center bass')||has('Nu-Metalizer')||has('Metal')),dynamic};
}
// Dedicated hall ambience, independent of the artistic blend and Depth control.
// Predelay and allpass diffusion soften transients before a stereo feedback-delay network.
function rehearsalRoom(sr,nc,amount){
 const control=clamp(amount,0,10)/20,wet=Math.pow(control,.65)*.8;if(!wet)return null;
 const channels=Array.from({length:nc},(_,c)=>{
  const predelay=Array.from({length:Math.max(1,Math.round(sr*(.031+c*.008)))},()=>0),
   diffuser=([.0053+c*.0007,.0081+c*.0011]).map(t=>({line:new Float32Array(Math.max(1,Math.round(sr*t))),pos:0})),
   times=[.053,.061,.071,.083].map((t,j)=>Math.max(1,Math.round(sr*(t+c*(j%2?.006:.004))))),
   lines=times.map(n=>new Float32Array(n)),damped=new Float64Array(4),positions=new Int32Array(4);
  return {predelay,predelayPos:0,diffuser,lines,damped,positions,low:0};
 });
 const damping=1-Math.exp(-2*Math.PI*6200/sr),lowCut=1-Math.exp(-2*Math.PI*125/sr),feedback=.76+.11*control;
 const sends=new Float64Array(nc),tails=Array.from({length:nc},()=>new Float64Array(4)),sums=new Float64Array(nc),outputs=new Float64Array(nc);
 return v=>{
  sums.fill(0);
  for(let c=0;c<nc;c++){
   const state=channels[c];let x=state.predelay[state.predelayPos];state.predelay[state.predelayPos]=v[c];if(++state.predelayPos===state.predelay.length)state.predelayPos=0;
   for(const stage of state.diffuser){const delayed=stage.line[stage.pos],y=delayed-.72*x;stage.line[stage.pos]=x+.72*y;if(++stage.pos===stage.line.length)stage.pos=0;x=y;}
   state.low+=lowCut*(x-state.low);sends[c]=x-state.low;
   for(let j=0;j<4;j++){const pos=state.positions[j],raw=state.lines[j][pos];state.damped[j]+=damping*(raw-state.damped[j]);tails[c][j]=state.damped[j];sums[c]+=state.damped[j];}
  }
  for(let c=0;c<nc;c++){
   const state=channels[c],other=nc===2?1-c:c;
   for(let j=0;j<4;j++){
    const own=tails[c][j]-.5*sums[c],cross=nc===2?tails[other][j]-.5*sums[other]:own;
    state.lines[j][state.positions[j]]=sends[c]*.35+feedback*(own*.82+cross*.18);
    if(++state.positions[j]===state.lines[j].length)state.positions[j]=0;
   }
   outputs[c]=sums[c]*.5;
  }
  for(let c=0;c<nc;c++){const other=nc===2?outputs[1-c]:outputs[c],field=nc===2?outputs[c]*.82+other*.18:outputs[c];v[c]=v[c]*(1-wet*.35)+wet*field*2.25;}
 };
}
// One stateful artistic kernel for live audition and offline rendering. The compressor
// detector runs per sample; its expensive gain calculation runs at control rate.
const eqFrequencies=[31.5,56,100,180,315,560,1000,1800,3150,5600,10000,18000];
// Broad Pultec-inspired curves: low bands use shelves with a gentle selected-
// frequency lift, the power/mid bands use wide MEQ-style bells, and the top
// band opens as a shelf. These are musical approximations, not hardware models.
function pultecBand(f,g,sr){
 if(f<=100){const shelf=biquad('low',f,.707,g*.82,sr),bump=biquad('peak',f*1.55,.82,g*.18,sr);return [shelf,bump];}
 if(f>=18000)return [biquad('high',f,.707,g,sr)];
 const q=f<=5600?.72:f<=10000?.58:.52;
 return [biquad('peak',f,q,g,sr)];
}
function artisticKernel(sr,nc,k,options){
 const vinyl=options.mode==='vinyl',art=artisticSettings(k,options,sr,nc),{coeff,drive,amb,wide,ratio,threshold,maxGR,transient,bias,glueAmount,centerBass,dynamic}=art;
 let blend=artisticBlend(options.amount);const sharedRoom=rehearsalRoom(sr,nc,Number(options.room)||0);
 const eqCoefficients=eqFrequencies.map((f,i)=>f<sr*.45?pultecBand(f,clamp(Number((options.eq||[])[i])||0,-12,12),sr):[[1,0,0,0,0]]);
 const eqFilters=Array.from({length:nc},()=>eqCoefficients.flatMap(group=>group.map(filt)));
 function setEQ(gains){let flatIndex=0;for(let i=0;i<eqFrequencies.length;i++){let f=eqFrequencies[i],next=f<sr*.45?pultecBand(f,clamp(Number(gains?.[i])||0,-12,12),sr):[[1,0,0,0,0]],current=eqCoefficients[i];while(current.length<next.length){const co=next[current.length].slice();current.push(co);for(const channel of eqFilters)channel.splice(flatIndex+current.length-1,0,filt(co));}while(current.length>next.length){current.pop();for(const channel of eqFilters)channel.splice(flatIndex+current.length,1);}for(let n=0;n<next.length;n++)for(let j=0;j<5;j++)current[n][j]=next[n][j];flatIndex+=current.length;}}
 let filters=Array.from({length:nc},()=>coeff.map(filt)),dc=Array.from({length:nc},()=>filt(biquad('highpass',8,.707,0,sr)));
 // Independent, stereo-linked dynamic EQ: only allocate and run enabled stages.
 const bassSide=centerBass?filt(biquad('highpass',135,.707,0,sr)):null;
 const dyn=dynamic.filter(d=>d.f<sr*.45).map(d=>({fs:Array.from({length:nc},()=>filt(biquad('bandpass',d.f,d.q,0,sr))),band:new Float64Array(nc),env:0,cut:0,goal:0,threshold:d.threshold,max:d.max}));
 const dynAttack=Math.exp(-1/(sr*.003)),dynRelease=Math.exp(-1/(sr*.055)),dynSmooth=1-Math.exp(-1/(sr*.003));
 let env=0,fast=0,gr=0,cg=1,cgGoal=1,phase=0;const step=16,attack=Math.exp(-1/(sr*(.015-.009*glueAmount))),det=Math.exp(-1/(sr*(.018-.014*glueAmount))),fastDet=Math.exp(-1/(sr*.0015)),smoothing=1-Math.exp(-1/(sr*.004)),attackBlock=Math.pow(attack,step);
 const offset=Math.tanh(bias),satScale=1/(drive*(1-offset*offset));
 const delays=Array.from({length:nc},(_,c)=>[.019+c*.007,.043+c*.009,.071-c*.012].map(t=>Math.max(1,Math.round(sr*t))));const len=Math.max(...[].concat(...delays))+1,room=Array.from({length:nc},()=>new Float32Array(len)),lp=new Float64Array(nc),vals=new Float64Array(nc),rc=1-Math.exp(-2*Math.PI*3900/sr);let di=0;const safe=vinyl?vinylSafety(sr,nc):null;
 const process=function(input,output,start=0,end=output[0].length){for(let i=start;i<end;i++){
 let m=0;for(let c=0;c<nc;c++){let x=input[c][i],fs=filters[c];for(let j=0;j<fs.length;j++)x=fs[j](x);vals[c]=x;m=Math.max(m,Math.abs(x));}
 let power=m*m;env=det*env+(1-det)*power;if(transient)fast=fastDet*fast+(1-fastDet)*power;
 if(phase===0){let e=10*Math.log10(Math.max(1e-24,env)),over=e-threshold,knee=6,softOver=over<=-knee/2?0:over>=knee/2?over:(over+knee/2)**2/(2*knee),ratioRise=clamp(softOver/12,0,1),variableRatio=1+(ratio-1)*(.4+.6*ratioRise),desired=Math.min(maxGR,softOver*(1-1/variableRatio));if(desired>gr)gr=desired+(gr-desired)*attackBlock;else{const recovery=Math.exp(-step/(sr*(.055+.075*gr)));gr=desired+(gr-desired)*recovery;}let punch=transient?transient*clamp(10*Math.log10(Math.max(1e-24,fast))-e,0,10)/10:0;cgGoal=gain(-gr+punch);}
 // Frequency-selective compression: reduce only the detected band, not the whole mix.
 for(let j=0;j<dyn.length;j++){let d=dyn[j],p=0;for(let c=0;c<nc;c++){let y=d.fs[c](vals[c]);d.band[c]=y;p=Math.max(p,y*y);}let a=p>d.env?dynAttack:dynRelease;d.env=a*d.env+(1-a)*p;if(phase===0){let e=10*Math.log10(Math.max(1e-24,d.env));let gr=clamp((e-d.threshold)*.7,0,d.max);d.goal=1-gain(-gr);}d.cut+=dynSmooth*(d.goal-d.cut);for(let c=0;c<nc;c++)vals[c]-=d.band[c]*d.cut;}
 phase=(phase+1)&15;cg+=smoothing*(cgGoal-cg);
 for(let c=0;c<nc;c++){let y=dc[c]((Math.tanh(vals[c]*cg*drive+bias)-offset)*satScale);if(amb>0){let d=delays[c],line=room[c],a=di-d[0],b=di-d[1],z=di-d[2];if(a<0)a+=len;if(b<0)b+=len;if(z<0)z+=len;let reflection=.51*line[a]+.31*line[b]+.18*line[z];lp[c]+=rc*(reflection-lp[c]);line[di]=y+lp[c]*Math.min(.33,amb*.7);y=y*(1-amb*.20)+amb*lp[c];}vals[c]=y;}
 if(++di===len)di=0;if(wide||bassSide){let m=(vals[0]+vals[1])/2,s=(vals[0]-vals[1])/2*(1+wide);if(bassSide)s=bassSide(s);vals[0]=m+s;vals[1]=m-s;}
 for(let c=0;c<nc;c++){vals[c]=input[c][i]+blend*(vals[c]-input[c][i]);}if(sharedRoom)sharedRoom(vals);for(let c=0;c<nc;c++){let y=vals[c];for(let f of eqFilters[c])y=f(y);vals[c]=y;}if(safe)safe(vals);for(let c=0;c<nc;c++)output[c][i]=vals[c];
 }};process.setEQ=setEQ;return process;
}
const yieldUI=()=>new Promise(r=>setTimeout(r,0));
async function render(src,sr,k,options,progress=()=>{}){let n=src[0].length,nc=src.length,ch=src.map(()=>new Float32Array(n));const vinyl=options.mode==='vinyl',manual=Number.isFinite(options.manualGainDb),process=artisticKernel(sr,nc,k,options);
 for(let start=0;start<n;start+=131072){let end=Math.min(n,start+131072);process(src,ch,start,end);progress(.12+.43*end/n,'Analog chain');await yieldUI();}
 // Delivery mode is authoritative: artistic blend and output knob cannot change the target.
 if(options.mode==='cd'&&ch.length===1){ch.push(ch[0].slice());nc=2;}
 const peakNormalize=options.mode==='user'&&options.peakNormalize;
 let lufs=loudness(ch,sr);progress(.66,peakNormalize?'Peak normalization':'Delivery loudness calibration');await yieldUI();let p=peak(ch);let target=deliveryTarget(options);const ceiling=gain(limiterTarget(options)-(peakNormalize?0:.35));
 if(vinyl){let g=Math.min(manual?gain(options.manualGainDb):1,ceiling/Math.max(1e-12,p));for(let c of ch)for(let i=0;i<n;i++)c[i]*=g;progress(.9,'Vinyl headroom check');await yieldUI();let metrics=analyze(ch,sr);progress(1,'Vinyl premaster ready');return {ch,metrics,target:null,limited:false,previewGainDb:db(g)};}
 if(p<1e-12||(!manual&&!peakNormalize&&!Number.isFinite(lufs))){let metrics=analyze(ch,sr);return {ch,metrics,target:manual?null:target,limited:true,previewGainDb:manual?options.manualGainDb:0};}
 if(peakNormalize){let gdb=db(ceiling/Math.max(1e-12,p)),g=gain(gdb);for(let c of ch)for(let i=0;i<n;i++)c[i]*=g;progress(.9,'Peak-normalized User master');await yieldUI();let metrics=analyze(ch,sr);progress(1,'User master ready');return {ch,metrics,target:null,limited:false,previewGainDb:gdb};}
 // Most delivery renders need only a constant gain change. Skip the block limiter
 // and its repeated full-track LUFS scans when the requested level already has headroom.
 if(!manual){let directDb=clamp(target-lufs,-90,Math.min(36,db(ceiling/p)+8));if(p*gain(directDb)<=ceiling){let g=gain(directDb);for(let c of ch)for(let i=0;i<n;i++)c[i]*=g;progress(.9,'Applying delivery gain');await yieldUI();let metrics=analyze(ch,sr);progress(1,'Master ready');return {ch,metrics,target,limited:!Number.isFinite(metrics.lufs)||Math.abs(metrics.lufs-target)>.15,previewGainDb:directDb};}}
 if(manual){let dbManual=clamp(options.manualGainDb,-90,36);if(p*gain(dbManual)<=ceiling){let g=gain(dbManual);for(let c of ch)for(let i=0;i<n;i++)ch[c][i]*=g;let metrics=analyze(ch,sr);progress(1,'Manual master ready');return {ch,metrics,target:null,limited:false,previewGainDb:dbManual};}}
 // Keep the tonal result untouched, iterate the final output gain and linked limiter.
 // Bound additional peak reduction to 8 dB; safety and transient integrity take priority.
 const hop=Math.max(1,Math.round(sr*.004)), nBlocks=Math.ceil(n/hop), peaks=new Float32Array(nBlocks);
 for(let i=0;i<n;i++){let p=0;for(let c=0;c<nc;c++)p=Math.max(p,Math.abs(ch[c][i]));let b=(i/hop)|0;peaks[b]=Math.max(peaks[b],p);}
 const maxDb=Math.min(36,db(ceiling/p)+8),minDb=Math.min(-90,maxDb),out=ch.map(a=>new Float32Array(a.length));
 let trial=clamp(target-lufs,minDb,maxDb),bestError=Infinity,bestDb=trial,low=minDb,high=maxDb;
 function applyLevel(gdb){const global=gain(gdb);let lg=1;for(let b=0;b<nBlocks;b++){let q=Math.max(peaks[b],peaks[b+1]||0)*global,goal=Math.min(1,ceiling/Math.max(1e-12,q));if(goal<lg)lg=goal;else lg+=.08*(goal-lg);for(let i=b*hop;i<Math.min(n,(b+1)*hop);i++)for(let c=0;c<nc;c++)out[c][i]=ch[c][i]*global*lg;}let finalP=peak(out);if(finalP>ceiling){let f=ceiling/finalP;for(let c of out)for(let i=0;i<n;i++)c[i]*=f;}}
 if(manual){let dbManual=clamp(options.manualGainDb,-90,36);applyLevel(dbManual);let metrics=analyze(out,sr);progress(1,'Manual master ready');return {ch:out,metrics,target:null,limited:gain(metrics.peak)>=ceiling*.995,previewGainDb:dbManual};}
 for(let pass=0;pass<7;pass++){applyLevel(trial);let measured=loudness(out,sr),err=target-measured;if(Number.isFinite(err)&&Math.abs(err)<bestError){bestError=Math.abs(err);bestDb=trial;}if(Math.abs(err)<=.07)break;if(err>0)low=trial;else high=trial;if(high-low<.025||!Number.isFinite(err))break;let next=trial+err*1.12;if(next<=low+.015||next>=high-.015)next=err>0&&high===maxDb?high:(low+high)*.5;trial=clamp(next,low,high);progress(.68+.025*pass,'Matching delivery loudness');await yieldUI();}
 if(Math.abs(trial-bestDb)>1e-8||bestError>.07)applyLevel(bestDb);progress(.9,'Final quality check');await yieldUI();let metrics=analyze(out,sr);progress(1,'Master ready');return {ch:out,metrics,target,limited:!Number.isFinite(metrics.lufs)||Math.abs(metrics.lufs-target)>.15,previewGainDb:bestDb};}
function wav(ch,sr,bits=24){let nc=ch.length,n=ch[0].length,bps=bits/8,len=n*nc*bps;let out=new Uint8Array(44+len),v=new DataView(out.buffer);const str=(p,s)=>{for(let i=0;i<s.length;i++)out[p+i]=s.charCodeAt(i);};str(0,'RIFF');v.setUint32(4,36+len,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,nc,true);v.setUint32(24,sr,true);v.setUint32(28,sr*nc*bps,true);v.setUint16(32,nc*bps,true);v.setUint16(34,bits,true);str(36,'data');v.setUint32(40,len,true);let pos=44, scale=2**(bits-1);for(let i=0;i<n;i++)for(let c=0;c<nc;c++){let x=clamp(Math.round(ch[c][i]*scale+(Math.random()-Math.random())),-scale,scale-1);out[pos++]=x&255;out[pos++]=(x>>8)&255;if(bits===24)out[pos++]=(x>>16)&255;}return out;}
function parseWav(buf){let v=new DataView(buf),s=(p,n)=>String.fromCharCode(...new Uint8Array(buf,p,n));if(v.byteLength<44||s(0,4)!=='RIFF'||s(8,4)!=='WAVE')return null;let fmt=null,data=null;for(let i=12;i+8<=v.byteLength;){let id=s(i,4),len=v.getUint32(i+4,true),o=i+8;if(o+len>v.byteLength)break;if(id==='fmt '&&len>=16){let tag=v.getUint16(o,true);if(tag===65534&&len>=40)tag=v.getUint16(o+24,true);fmt={tag,nc:v.getUint16(o+2,true),sr:v.getUint32(o+4,true),align:v.getUint16(o+12,true),bits:v.getUint16(o+14,true)};}if(id==='data')data={o,len};i=o+len+(len%2);}if(!fmt||!data||![1,3].includes(fmt.tag)||![16,24,32].includes(fmt.bits)||fmt.nc<1||fmt.nc>2||fmt.align<fmt.nc*(fmt.bits/8))return null;let n=Math.floor(data.len/fmt.align),ch=Array.from({length:fmt.nc},()=>new Float32Array(n));for(let i=0;i<n;i++)for(let c=0;c<fmt.nc;c++){let o=data.o+i*fmt.align+c*fmt.bits/8,x;if(fmt.tag===3&&fmt.bits===32)x=v.getFloat32(o,true);else if(fmt.bits===16)x=v.getInt16(o,true)/32768;else if(fmt.bits===24){x=v.getUint8(o)|(v.getUint8(o+1)<<8)|(v.getInt8(o+2)<<16);x/=8388608;}else x=v.getInt32(o,true)/2147483648;ch[c][i]=Number.isFinite(x)?x:0;}return {ch,sr:fmt.sr};}
function createPreview(sr,nc,k,options,referenceLufs){
 const vinyl=options.mode==='vinyl',processArt=artisticKernel(sr,nc,k,options),peakNormalize=options.mode==='user'&&options.peakNormalize;let target=deliveryTarget(options),global=gain(clamp(Number.isFinite(referenceLufs)&&Number.isFinite(target)?target-referenceLufs+(options.mode==='cd'&&nc===1?-3.0103:0):0,-90,36)),ceiling=gain(limiterTarget(options)-(peakNormalize?0:.35)),lg=1;if(vinyl){global=gain(Math.min(0,limiterTarget(options)-.35-(Number.isFinite(options.referencePeak)?options.referencePeak:0)-3));target=Number.isFinite(referenceLufs)?referenceLufs+db(global):-18;}
 if(Number.isFinite(options.manualGainDb)){global=gain(clamp(options.manualGainDb,-90,36));if(vinyl)global=Math.min(global,gain(limiterTarget(options)-.35-(Number.isFinite(options.referencePeak)?options.referencePeak:0)-3));}if(Number.isFinite(options.previewGainDb))global=gain(options.previewGainDb);let globalGoal=global,gainSmooth=1-Math.exp(-1/(sr*.035));
 return {target,lastPreLimitPeak:0,setOutputGainDb(v){if(Number.isFinite(v))globalGoal=gain(v);},setEQ(gains){processArt.setEQ(gains);},process(input,output){processArt(input,output);let n=output[0].length;this.lastPreLimitPeak=0;for(let i=0;i<n;i++){global+=gainSmooth*(globalGoal-global);let p=0;for(let c=0;c<nc;c++){let x=output[c][i]*global;output[c][i]=x;p=Math.max(p,Math.abs(x));}this.lastPreLimitPeak=Math.max(this.lastPreLimitPeak,p);if(vinyl)continue;let goal=Math.min(1,ceiling/Math.max(1e-12,p));lg=goal<lg?goal:lg+.0003*(goal-lg);for(let c=0;c<nc;c++)output[c][i]*=lg;}}};}
async function cdAudio(ch,sr,ceiling){let out=ch;if(sr!==44100){const O=root.OfflineAudioContext||root.webkitOfflineAudioContext;if(!O)throw Error('CD sample-rate conversion unavailable');let ac=new O(ch.length,Math.max(1,Math.round(ch[0].length*44100/sr)),44100),buf=ac.createBuffer(ch.length,ch[0].length,sr);ch.forEach((v,i)=>buf.copyToChannel(v,i));let node=ac.createBufferSource();node.buffer=buf;node.connect(ac.destination);node.start();let rendered=await ac.startRendering();out=Array.from({length:ch.length},(_,i)=>new Float32Array(rendered.getChannelData(i)));}if(out.length===1)out=[out[0],out[0]];let p=peak(out),limit=gain(ceiling-.35);if(p>limit){let g=limit/p;out=out.map(a=>Float32Array.from(a,x=>x*g));}return out;}
root.JoeDSP={eqFrequencies,cdAudio,createPreview,analyze,autoSettings,render,wav,parseWav,db,gain,clamp,loudness,peak,artisticBlend};})(typeof window==='undefined'?globalThis:window);
