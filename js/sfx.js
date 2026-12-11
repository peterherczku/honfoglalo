// Megyeharc – hangeffektek. Minden hang a böngészőben, Web Audio-val készül:
// nincs hangfájl, nincs letöltés. Saját, egyszerű "középkori" hangzás:
// kürt, dob, kardcsörgés, harang.
(function(){
  let ctx=null,master=null,noiseBuf=null;
  let on=true;
  try{const v=localStorage.getItem('megyeharc-sound');if(v!==null)on=JSON.parse(v)!==false}catch(e){}

  function ac(){
    if(!ctx){
      const C=window.AudioContext||window.webkitAudioContext;if(!C)return null;
      ctx=new C();master=ctx.createGain();master.gain.value=.55;
      const comp=ctx.createDynamicsCompressor();master.connect(comp);comp.connect(ctx.destination);
      noiseBuf=ctx.createBuffer(1,ctx.sampleRate*1.5,ctx.sampleRate);
      const d=noiseBuf.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
    }
    if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    return ctx;
  }
  // a böngésző csak felhasználói művelet után engedi a hangot
  const unlock=()=>{if(on)ac()};
  addEventListener('pointerdown',unlock,{passive:true});addEventListener('keydown',unlock);

  // egy hang: frekvencia, kezdés, hossz, hullámforma, hangerő, (csúszás célfrekvenciára)
  function tone(f,t,dur,type='triangle',vol=.3,glide){
    const c=ctx,o=c.createOscillator(),g=c.createGain();
    o.type=type;o.frequency.setValueAtTime(f,t);if(glide)o.frequency.exponentialRampToValueAtTime(glide,t+dur);
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.012);g.gain.exponentialRampToValueAtTime(.0008,t+dur);
    o.connect(g);g.connect(master);o.start(t);o.stop(t+dur+.05);
  }
  // kürtszerű hang: két enyhén elhangolt fűrész, aluláteresztő szűrővel
  function horn(f,t,dur,vol=.22){
    const c=ctx,g=c.createGain(),lp=c.createBiquadFilter();
    lp.type='lowpass';lp.frequency.setValueAtTime(900,t);lp.frequency.linearRampToValueAtTime(2200,t+.08);lp.Q.value=2;
    g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol,t+.05);g.gain.setValueAtTime(vol*.85,t+dur-.08);g.gain.exponentialRampToValueAtTime(.0008,t+dur+.12);
    for(const det of[-6,6]){const o=c.createOscillator();o.type='sawtooth';o.frequency.value=f;o.detune.value=det;o.connect(lp);o.start(t);o.stop(t+dur+.2)}
    lp.connect(g);g.connect(master);
  }
  // zaj (dob, csattanás, omlás)
  function noise(t,dur,vol=.4,freq=800,type='bandpass',q=1,sweep){
    const c=ctx,s=c.createBufferSource(),f=c.createBiquadFilter(),g=c.createGain();
    s.buffer=noiseBuf;f.type=type;f.frequency.setValueAtTime(freq,t);if(sweep)f.frequency.exponentialRampToValueAtTime(sweep,t+dur);f.Q.value=q;
    g.gain.setValueAtTime(vol,t);g.gain.exponentialRampToValueAtTime(.0008,t+dur);
    s.connect(f);f.connect(g);g.connect(master);s.start(t);s.stop(t+dur+.05);
  }
  function drum(t,vol=.5){tone(110,t,.28,'sine',vol,45);noise(t,.12,vol*.5,300,'lowpass',.7)}

  const N={C4:261.6,D4:293.7,E4:329.6,F4:349.2,G4:392,A4:440,Bb4:466.2,C5:523.3,D5:587.3,E5:659.3,G5:784,C6:1046.5,G3:196,C3:130.8,Eb4:311.1};

  const S={
    // valaki sorra kerül – rövid kürtjel (a saját körödnél erősebb)
    turn(mine){const t=ctx.currentTime;if(mine){horn(N.G4,t,.16);horn(N.C5,t+.18,.16);horn(N.G5,t+.36,.42,.26)}else{horn(N.C5,t,.14,.12);horn(N.G4,t+.16,.22,.1)}},
    // új kérdés – kis harangjáték
    question(){const t=ctx.currentTime;[N.E5,N.G5,N.C6].forEach((f,i)=>{tone(f,t+i*.07,.5,'sine',.16);tone(f*2.01,t+i*.07,.25,'sine',.04)})},
    // párbajkérdés az ostromban – két dobütés
    duel(){const t=ctx.currentTime;drum(t,.55);drum(t+.18,.45);noise(t+.36,.25,.18,4000,'highpass',.7)},
    // jó válasz
    right(){const t=ctx.currentTime;[N.C5,N.E5,N.G5,N.C6].forEach((f,i)=>tone(f,t+i*.075,.35,'triangle',.22))},
    // rossz válasz
    wrong(){const t=ctx.currentTime;tone(N.E4,t,.22,'sawtooth',.12,N.Eb4);tone(N.C4*.75,t+.2,.4,'sawtooth',.12,150)},
    // eredmény (nem te válaszoltál)
    reveal(){const t=ctx.currentTime;tone(N.G4,t,.25,'sine',.14);tone(N.C5,t+.1,.35,'sine',.14)},
    // szabad megye elfoglalása – pecsét / zászló
    claim(){const t=ctx.currentTime;tone(N.G3*2,t,.09,'square',.08,N.C5);noise(t,.07,.25,1800,'bandpass',2);tone(N.C5,t+.05,.25,'triangle',.14)},
    // ellenséges megye elfoglalása – kardcsörgés
    conquer(){const t=ctx.currentTime;noise(t,.35,.35,5200,'bandpass',8,2600);tone(2350,t,.3,'sine',.07);tone(3150,t+.01,.28,'sine',.05);drum(t+.05,.35)},
    // sikeres védekezés – pajzs
    defend(){const t=ctx.currentTime;noise(t,.12,.4,900,'lowpass',1);tone(N.C4,t+.02,.35,'square',.07);tone(N.G4,t+.08,.3,'triangle',.12)},
    // bástya leomlik – dübörgés
    tower(){const t=ctx.currentTime;noise(t,.9,.6,700,'lowpass',.8,120);drum(t,.6);drum(t+.22,.4)},
    // vár elesett – nagy omlás + mély kürt
    castle(){const t=ctx.currentTime;noise(t,1.4,.7,900,'lowpass',.8,80);drum(t,.7);drum(t+.2,.6);drum(t+.4,.5);horn(N.C3*2,t+.5,.8,.2);horn(N.G3,t+.5,.8,.14)},
    // várépítés – üllőütés
    build(){const t=ctx.currentTime;tone(1250,t,.4,'sine',.13);tone(1890,t,.25,'sine',.06);noise(t,.05,.3,2500,'bandpass',3)},
    // utolsó másodpercek
    tick(){const t=ctx.currentTime;tone(1500,t,.05,'square',.05)},
    // gombnyomás
    click(){const t=ctx.currentTime;tone(700,t,.05,'triangle',.06,500)},
    // győzelem – fanfár
    win(){const t=ctx.currentTime;[[N.C5,0,.18],[N.C5,.2,.12],[N.C5,.34,.12],[N.G5,.48,.32],[N.E5,.82,.18],[N.G5,1.02,.7]].forEach(([f,d,l])=>horn(f,t+d,l,.24));drum(t,.5);drum(t+.48,.5);drum(t+1.02,.6)},
    // játék vége (nem te nyertél)
    end(){const t=ctx.currentTime;[[N.C5,0,.3],[N.G4,.32,.3],[N.E4,.64,.3],[N.C4,.96,.8]].forEach(([f,d,l])=>horn(f,t+d,l,.18))}
  };

  window.SFX={
    play(name,arg){if(!on||!S[name])return;if(!ac()||ctx.state!=='running')return;try{S[name](arg)}catch(e){}},
    get on(){return on},
    toggle(){on=!on;try{localStorage.setItem('megyeharc-sound',JSON.stringify(on))}catch(e){}if(on){ac();S.click&&setTimeout(()=>SFX.play('click'),30)}return on}
  };
})();
