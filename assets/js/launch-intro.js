/* SEEMAX Management Suite — dependency-free splash component.
 * Generated artwork is supplied separately through options.logo.
 * Copyright remains with the project owner. */
(function (global) {
  'use strict';
  const clamp = (x, a=0, b=1) => Math.min(b, Math.max(a, x));
  const smooth = (a,b,t) => {const x=clamp((t-a)/(b-a));return x*x*(3-2*x);};
  const easeOut = t => 1-Math.pow(1-clamp(t),3);
  const rnd = n => {const v=Math.sin(n*127.1+311.7)*43758.5453; return v-Math.floor(v);};

  const assetUrl = new URL("../brand/seemax-emblem.webp", document.currentScript.src);

  class SeemaxSplash {
    constructor(options={}) {
      this.options=Object.assign({
        container: document.body,
        logo: assetUrl.href,
        background: '#06111f',
        accent: '#4bc2cb',
        accentRGB: '75,194,203',
        duration: 3600,
        autoStart: true,
        autoRemove: true,
        honorReducedMotion: true,
        onComplete: null,
        credit: ''
      },options);
      this.duration=Math.max(500,Math.min(4000,this.options.duration));
      this.reduced=this.options.honorReducedMotion && matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.time=0; this.raf=0; this.finished=false; this.destroyed=false; this.startStamp=0;
      this.root=document.createElement('section');
      this.root.className='sms-splash';
      this.root.setAttribute('role','status');
      this.root.setAttribute('aria-label','Apertura di SEEMAX Management Suite');
      this.root.style.setProperty('--sms-bg',this.options.background);
      this.root.style.setProperty('--sms-accent',this.options.accent);
      this.root.innerHTML='<canvas class="sms-splash__canvas" aria-hidden="true"></canvas><div class="sms-splash__brand"><div class="sms-splash__symbol"><img alt="" decoding="async"></div><h1 class="sms-splash__name">SEEMAX</h1><p class="sms-splash__descriptor">MANAGEMENT SUITE</p><div class="sms-splash__rule" aria-hidden="true"></div></div><p class="sms-splash__credit"></p>';
      this.canvas=this.root.querySelector('canvas');this.ctx=this.canvas.getContext('2d',{alpha:false});
      if (!this.ctx) throw new Error('Canvas 2D non disponibile');
      this.brand=this.root.querySelector('.sms-splash__brand');
      this.symbol=this.root.querySelector('.sms-splash__symbol');
      this.logo=this.root.querySelector('img');
      this.name=this.root.querySelector('.sms-splash__name');
      this.descriptor=this.root.querySelector('.sms-splash__descriptor');
      this.rule=this.root.querySelector('.sms-splash__rule');
      this.credit=this.root.querySelector('.sms-splash__credit');
      this.credit.textContent=this.options.credit;
      this.options.container.appendChild(this.root);
      this.resize=this.resize.bind(this);
      this.resizeObserver=new ResizeObserver(this.resize);this.resizeObserver.observe(this.root);
      this.resize();
      this.ready=new Promise(resolve=>{
        let resolved=false;
        const done=()=>{
          if(this.destroyed){if(!resolved){resolved=true;resolve(this);}return;}
          this.logo.classList.toggle('sms-splash__missing',!this.logo.naturalWidth);
          this.sampleLogo();
          if(resolved){if(!this.finished)this.renderAt(this.time);return;}
          resolved=true;clearTimeout(this.assetTimeout);
          if(!this.finished)this.renderAt(0);resolve(this);
          if(this.options.autoStart && !this.finished)this.play();
        };
        this.logo.addEventListener('load',done,{once:true});
        this.logo.addEventListener('error',done,{once:true});
        this.logo.src=this.options.logo;
        if(this.logo.complete && this.logo.naturalWidth)done();
        if(!resolved)this.assetTimeout=setTimeout(done,1500);
      });
    }
    resize(){
      if(this.finished || this.destroyed)return;
      const r=this.root.getBoundingClientRect();this.width=Math.max(1,r.width);this.height=Math.max(1,r.height);
      this.dpr=Math.min(global.devicePixelRatio||1,2);
      this.canvas.width=Math.round(this.width*this.dpr);this.canvas.height=Math.round(this.height*this.dpr);
      this.canvas.style.width=this.width+'px';this.canvas.style.height=this.height+'px';
      this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
      if(this.brand)this.renderAt(this.time);
    }
    sampleLogo(){
      this.pixels=[]; if(!this.logo.naturalWidth)return;
      try {
        const side=44, off=document.createElement('canvas');off.width=side;off.height=side;
        const g=off.getContext('2d',{willReadFrequently:true});
        const ratio=Math.min(side/this.logo.naturalWidth,side/this.logo.naturalHeight);
        const iw=this.logo.naturalWidth*ratio,ih=this.logo.naturalHeight*ratio;
        g.drawImage(this.logo,(side-iw)/2,(side-ih)/2,iw,ih);
        const data=g.getImageData(0,0,side,side).data;
        for(let y=0;y<side;y++)for(let x=0;x<side;x++){
          const i=(y*side+x)*4;
          if(data[i+3]>100 && Math.max(data[i],data[i+1],data[i+2])>30){
            this.pixels.push({x:(x+.5)/side-.5,y:(y+.5)/side-.5,r:data[i],g:data[i+1],b:data[i+2],a:data[i+3]/255,n:y*side+x});
          }
        }
      }catch(e){this.pixels=[];}
    }
    renderAt(milliseconds){
      if(this.destroyed)return;
      this.time=clamp(milliseconds,0,this.duration);const t=this.time/1000;
      const w=this.width,h=this.height,ctx=this.ctx,rgb=this.options.accentRGB;
      const scale=Math.min(w/1440,h/900); const unit=Math.max(.56,Math.min(1.3,scale));
      const fade=this.reduced?1:1-smooth((this.duration-430)/1000,this.duration/1000,t);
      this.root.style.opacity=String(fade);this.root.hidden=false;
      ctx.fillStyle=this.options.background;ctx.fillRect(0,0,w,h);
      const glow=ctx.createRadialGradient(w/2,h*.46,0,w/2,h*.46,Math.max(w,h)*.6);
      glow.addColorStop(0,'rgba('+rgb+',0.10)');glow.addColorStop(.52,'rgba('+rgb+',0.018)');glow.addColorStop(1,'rgba('+rgb+',0)');
      ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      const rootBox=this.root.getBoundingClientRect();
      const logoBox=this.symbol.getBoundingClientRect();
      const cx=logoBox.left-rootBox.left+logoBox.width/2,cy=logoBox.top-rootBox.top+logoBox.height/2;
      const ls=logoBox.width;
      const reveal=this.reduced?1:smooth(1.08,1.88,t);
      const letters=this.reduced?1:smooth(1.55,2.2,t);
      const subtitle=this.reduced?1:smooth(1.95,2.5,t);
      this.logo.style.opacity=String(reveal);
      this.logo.style.transform='scale('+(0.95+0.05*reveal)+')';
      this.name.style.opacity=String(letters);this.name.style.transform='translateY('+((1-letters)*12)+'px)';
      this.descriptor.style.opacity=String(subtitle);this.descriptor.style.transform='translateY('+((1-subtitle)*8)+'px)';
      this.rule.style.opacity=String(subtitle*.8);this.rule.style.transform='scaleX('+subtitle+')';
      this.credit.style.opacity=String(subtitle*.35);
      if(this.reduced)return;
      const grid=Math.max(24,36*unit), gridAlpha=.2*smooth(0,.5,t)*(1-smooth(1.65,2.5,t))+.04;
      ctx.fillStyle='rgba('+rgb+','+gridAlpha+')';
      for(let y=(h%grid)/2;y<h;y+=grid)for(let x=(w%grid)/2;x<w;x+=grid){
        const dx=(x-w/2)/(w*.65),dy=(y-h*.47)/(h*.65),d=dx*dx+dy*dy;
        if(d>1)continue;
        ctx.globalAlpha=Math.max(0,1-d);ctx.fillRect(x,y,1,1);
      }
      ctx.globalAlpha=1;
      const pulse=smooth(.08,.38,t)*(1-smooth(.6,1.85,t));
      if(pulse>0){
        const ringRadius=(75+160*easeOut((t-.05)/1.6))*unit;
        ctx.strokeStyle='rgba('+rgb+','+(pulse*.26)+')';ctx.lineWidth=1;
        ctx.beginPath();ctx.arc(cx,cy,ringRadius,0,Math.PI*2);ctx.stroke();
        ctx.strokeStyle='rgba('+rgb+','+(pulse*.08)+')';ctx.beginPath();ctx.arc(cx,cy,ringRadius+13*unit,0,Math.PI*2);ctx.stroke();
      }
      const pixelsAlpha=smooth(.05,.4,t)*(1-smooth(1.23,1.82,t));
      if(pixelsAlpha>0 && this.pixels && this.pixels.length){
        for(const p of this.pixels){
          const n=p.n,delay=rnd(n)*.32;
          const progress=easeOut((t-.15-delay)/.86);
          const angle=rnd(n+3)*Math.PI*2,spread=(35+rnd(n+9)*125)*(1-progress)*unit;
          const px=cx+p.x*ls+Math.cos(angle)*spread,py=cy+p.y*ls+Math.sin(angle)*spread;
          const a=pixelsAlpha*p.a*clamp((t-delay)/.35);
          const size=Math.max(1.2,ls/44*.7)*(0.65+progress*.35);
          ctx.fillStyle='rgba('+p.r+','+p.g+','+p.b+','+a+')';ctx.fillRect(px-size/2,py-size/2,size,size);
        }
      }
      const sweep=smooth(.25,.55,t)*(1-smooth(1.2,1.65,t));
      if(sweep>0){
        const yy=cy-ls*.8+smooth(.25,1.55,t)*ls*1.6;
        const scan=ctx.createLinearGradient(cx-ls*.9,yy,cx+ls*.9,yy);scan.addColorStop(0,'rgba('+rgb+',0)');scan.addColorStop(.5,'rgba('+rgb+','+(sweep*.35)+')');scan.addColorStop(1,'rgba('+rgb+',0)');
        ctx.fillStyle=scan;ctx.fillRect(cx-ls*.9,yy,ls*1.8,1);
      }
    }
    play(){
      if(this.destroyed)return this;
      cancelAnimationFrame(this.raf);this.finished=false;this.root.hidden=false;this.time=0;this.resize();
      this.startStamp=performance.now();
      const playDuration=this.reduced?600:this.duration;
      const step=now=>{
        const elapsed=now-this.startStamp;this.renderAt(this.reduced?2200:elapsed);
        if(elapsed<playDuration)this.raf=requestAnimationFrame(step);else this.finish();
      };
      this.raf=requestAnimationFrame(step);return this;
    }
    finish(){
      if(this.finished)return;this.finished=true;cancelAnimationFrame(this.raf);
      if(this.options.autoRemove)this.root.hidden=true;
      this.root.dispatchEvent(new CustomEvent('sms:splash-finished',{bubbles:true}));
      if(typeof this.options.onComplete==='function')this.options.onComplete(this);
    }
    destroy(){this.destroyed=true;this.finished=true;cancelAnimationFrame(this.raf);clearTimeout(this.assetTimeout);this.resizeObserver.disconnect();this.root.remove();}
  }

  // sessionStorage segue la finestra della Suite, anche durante un ricaricamento.
  // Registriamo l'apertura prima dei controlli, anche quando portano alla manutenzione.
  function isNewOpening() {
    const key = "seemax.suite.open:" + new URL("../../", assetUrl).pathname;
    const nav = performance.getEntriesByType?.("navigation")[0];
    const restored = document.wasDiscarded || nav?.type === "reload" || nav?.type === "back_forward"
      || (!nav && [1, 2].includes(performance.navigation?.type));
    try {
      const alreadyOpen = sessionStorage.getItem(key) === "1";
      sessionStorage.setItem(key, "1");
      return !restored && !alreadyOpen;
    } catch (_) {
      // Con memoria di sessione indisponibile, i ritorni da una pagina della Suite sono riprese.
      const suiteUrl = new URL("../../", assetUrl);
      return !restored && !document.referrer.startsWith(suiteUrl.href);
    }
  }

  let eligible = isNewOpening();
  let active = null;

  function playOnce(openingCheck) {
    if (active) return active;
    if (!eligible) return;
    eligible = false;
    if (document.hidden || document.body.classList.contains("checking-maintenance")
        || global.SeemaxMaintenance?.blocking()) return;

    active = new Promise(resolve => {
      const dialog = document.createElement("dialog");
      dialog.className = "suite-launch-intro";
      dialog.setAttribute("aria-label", "Apertura di Seemax Management Suite");
      let splash;
      let ended = false;
      let timeout;

      function stopWatchingInput() {
        document.removeEventListener("pointerdown", finish, true);
        document.removeEventListener("keydown", finish, true);
      }
      function finish() {
        if (ended) return;
        ended = true;
        clearTimeout(timeout);
        stopWatchingInput();
        document.removeEventListener("visibilitychange", onVisibility);
        global.removeEventListener("pagehide", finish);
        dialog.removeEventListener("cancel", onCancel);
        splash?.destroy();
        if (dialog.open) dialog.close();
        dialog.remove();
        resolve();
      }
      function onVisibility() {
        if (document.hidden) finish();
      }
      function onCancel(event) {
        event.preventDefault();
        finish();
      }
      function show(available) {
        if (ended) return;
        stopWatchingInput();
        if (!available || document.hidden || global.SeemaxMaintenance?.blocking()) {
          finish();
          return;
        }
        try {
          timeout = setTimeout(finish, 5500);
          document.body.appendChild(dialog);
          dialog.addEventListener("cancel", onCancel);
          dialog.showModal();
          splash = new SeemaxSplash({ container: dialog, onComplete: finish });
          splash.ready.catch(finish);
        } catch (_) {
          finish();
        }
      }

      document.addEventListener("visibilitychange", onVisibility);
      global.addEventListener("pagehide", finish);
      if (openingCheck) {
        // La cache è subito utilizzabile. Una risposta lenta non deve interrompere il lavoro già iniziato.
        document.addEventListener("pointerdown", finish, { capture: true, passive: true });
        document.addEventListener("keydown", finish, true);
        openingCheck.then(show, finish);
      } else {
        show(true);
      }
    });
    return active;
  }

  global.SeemaxLaunchIntro = { playOnce };
})(window);
