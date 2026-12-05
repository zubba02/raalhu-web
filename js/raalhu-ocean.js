/* Continuous water shader, with a curved Canvas2D fallback. Decorative only. */
(function(){
  let canvas=document.getElementById('oceanSurface');if(!canvas)return;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let gl=null,program=null,draw=null,viewport=null,raf=0,last=0,t=0,visible=true,dirty=true;
  const vertex=`attribute vec2 position;void main(){gl_Position=vec4(position,0.,1.);}`;
  const fragment=`
  precision highp float;
  uniform vec2 resolution;
  uniform float time;
  uniform vec3 skyLow,skyHigh,waterLow,waterHigh,lightColor;
  uniform vec2 sunPos,moonPos,camera;
  uniform float sunPower,moonPower,horizon;
  vec3 sunDirection(){return normalize(vec3(sunPos,1.));}
  vec3 moonDirection(){return normalize(vec3(moonPos,1.));}
  float wave(vec2 p,vec2 d,float f,float speed){return sin(dot(p,d)*f-time*speed);}
  float swell(vec2 p){
    return .18*wave(p,vec2(.16,.987),1.12,.84)+.10*wave(p,vec2(-.61,.792),1.68,1.01)+.055*wave(p,vec2(.87,.493),2.7,1.34)+.035*wave(p,vec2(-.9,.436),4.3,1.71);
  }
  vec2 slope(vec2 p,vec2 d,float f,float a,float speed){return d*(cos(dot(p,d)*f-time*speed)*a*f);}
  vec3 skyColor(vec3 r){
    float h=clamp(r.y,0.,1.);vec3 c=mix(skyLow,skyHigh,pow(h,.53));
    float sd=max(dot(r,sunDirection()),0.),md=max(dot(r,moonDirection()),0.);
    float solar=pow(sd,18.)*.20+smoothstep(.99945,.99982,sd)*.95;
    float lunar=pow(md,28.)*.11+smoothstep(.9994,.99984,md)*1.25;
    return c+lightColor*solar*sunPower+vec3(.72,.83,1.)*lunar*moonPower;
  }
  void main(){
    vec2 uv=gl_FragCoord.xy/resolution;float aspect=resolution.x/resolution.y;
    vec3 ray=normalize(vec3((uv.x-.5)*aspect+camera.x,(uv.y-horizon)*1.18+camera.y,1.));
    vec3 sky=skyColor(ray);
    if(ray.y>=0.){gl_FragColor=vec4(sky,1.);return;}
    float dist=1.8/max(-ray.y,.001);vec2 p=ray.xz*dist;
    for(int i=0;i<3;i++){dist=(1.8-swell(p))/max(-ray.y,.001);p=ray.xz*dist;}
    float fade=1.-smoothstep(15.,100.,dist), detail=1.-smoothstep(8.,42.,dist);
    vec2 n=vec2(0.);
    n+=slope(p,vec2(.16,.987),1.12,.18,.84);
    n+=slope(p,vec2(-.61,.792),1.68,.10,1.01);
    n+=slope(p,vec2(.87,.493),2.7,.055,1.34);
    n+=slope(p,vec2(-.9,.436),4.3,.035,1.71);
    n+=slope(p,vec2(.39,.921),7.8,.019,2.07)*fade;
    n+=slope(p,vec2(-.78,.626),11.9,.012,2.49)*detail;
    n+=slope(p,vec2(.96,.28),17.8,.007,3.17)*detail;
    n+=slope(p,vec2(-.25,.968),24.3,.0045,3.8)*detail;
    vec3 normal=normalize(vec3(-n.x,1.,-n.y));vec3 reflected=reflect(ray,normal);
    float fresnel=.025+.975*pow(1.-max(dot(normal,-ray),0.),5.);
    vec3 sun=sunDirection();
    float diffuse=max(dot(normal,normalize(vec3(.4,.8,.35))),0.);
    vec3 water=mix(waterLow,waterHigh,diffuse);
    water=mix(water,skyColor(reflected),fresnel*.90);
    float spec=pow(max(dot(reflected,sun),0.),54.);
    water+=lightColor*spec*.85*sunPower;
    float glints=pow(max(dot(reflected,sun),0.),125.);
    water+=lightColor*glints*.40*sunPower;
    float moonSpec=pow(max(dot(reflected,moonDirection()),0.),75.);
    water+=vec3(.64,.78,1.)*moonSpec*.78*moonPower;
    float foam=smoothstep(.285,.35,swell(p))*smoothstep(.1,.7,abs(sin(p.x*9.+p.y*6.-time)))*detail;
    water=mix(water,skyLow,foam*.12);
    float haze=smoothstep(26.,180.,dist);water=mix(water,skyColor(vec3(ray.x,0.,ray.z)),haze*.92);
    gl_FragColor=vec4(clamp(water,0.,1.),1.);
  }`;
  const moods=[
    {h:0,low:[.07,.12,.21],high:[.012,.03,.10],wl:[.012,.038,.085],wh:[.05,.15,.24],light:[.78,.88,1]},
    {h:5.5,low:[.75,.43,.27],high:[.15,.23,.40],wl:[.025,.075,.12],wh:[.06,.24,.30],light:[1,.67,.37]},
    {h:9,low:[.63,.81,.86],high:[.10,.36,.57],wl:[.015,.10,.16],wh:[.035,.34,.41],light:[1,.94,.79]},
    {h:15,low:[.63,.81,.86],high:[.10,.36,.57],wl:[.015,.10,.16],wh:[.035,.34,.41],light:[1,.94,.79]},
    {h:18,low:[.83,.38,.23],high:[.16,.19,.34],wl:[.023,.055,.12],wh:[.075,.20,.26],light:[1,.49,.24]},
    {h:20,low:[.07,.12,.21],high:[.012,.03,.10],wl:[.012,.038,.085],wh:[.05,.15,.24],light:[.78,.88,1]},
    {h:24,low:[.07,.12,.21],high:[.012,.03,.10],wl:[.012,.038,.085],wh:[.05,.15,.24],light:[.78,.88,1]}
  ];
  let mood,aim=[0,0],cam=[0,0];
  const clamp01=x=>Math.max(0,Math.min(1,x));
  const ease=x=>{x=clamp01(x);return x*x*(3-2*x);};
  // Stylised daily path in Maldives time, not astronomical ephemeris.
  function celestial(h,aspect,horizon){
    const progress=clamp01((h-6)/12), nightProgress=clamp01(((h+6)%24)/12);
    const arc=Math.sin(Math.PI*progress), nightArc=Math.sin(Math.PI*nightProgress);
    const solarUp=h>=6&&h<18, lunarUp=h>=18||h<6;
    const sunPower=solarUp?ease((h-6)/.35)*ease((18-h)/.35):0;
    const moonPower=lunarUp?1.18*ease(nightProgress*12/.8)*ease((1-nightProgress)*12/.8):0;
    return {sun:[(-.32+.64*progress)*aspect, .018+arc*(1-horizon)*.91],moon:[(-.32+.64*nightProgress)*aspect,.018+nightArc*(1-horizon)*.80],sunPower,moonPower};
  }
  function geometry(){const aspect=canvas.width/Math.max(1,canvas.height),horizon=aspect<.95?.65:aspect<1.4?.70:.74;return {aspect,horizon,...celestial(mood.hour,aspect,horizon)};}
  function atmosphere(){
    const d=new Date(Date.now()+5*3600000),h=d.getUTCHours()+d.getUTCMinutes()/60+d.getUTCSeconds()/3600;
    const i=moods.findIndex(m=>m.h>h),a=moods[i-1],b=moods[i],f=ease((h-a.h)/(b.h-a.h));
    mood={hour:h};for(const k of ['low','high','wl','wh','light'])mood[k]=a[k].map((v,j)=>v+(b[k][j]-v)*f);
    const hero=document.querySelector('.ocean-hero');hero.style.setProperty('--atmosphere',`rgb(${mood.low.map(v=>Math.round(v*255)).join(',')})`);
    hero.style.setProperty('--sky-top',`rgb(${mood.high.map(v=>Math.round(v*255)).join(',')})`);
    hero.style.setProperty('--water-base',`rgb(${mood.wl.map(v=>Math.round(v*255)).join(',')})`);
    const night= h<6 ? 1-ease((h-4.7)/1.3) : ease((h-18)/2);
    hero.style.setProperty('--night-amount',night.toFixed(3));
    hero.dataset.skyNight=night>.65?'true':'false';
  }
  atmosphere();
  const hero=canvas.closest('.ocean-hero');
  hero.addEventListener('pointermove',e=>{if(e.pointerType!=='mouse'||reduced.matches)return;const r=hero.getBoundingClientRect();aim=[((e.clientX-r.left)/r.width-.5)*.055,((e.clientY-r.top)/r.height-.5)*.025];});
  hero.addEventListener('pointerleave',()=>{aim=[0,0];});
  function fallback(){
    // A failed GL context cannot become a 2D context on the same canvas.
    if(gl){const replacement=canvas.cloneNode(false);canvas.replaceWith(replacement);canvas=replacement;gl=null;}
    const ctx=canvas.getContext('2d');if(!ctx)return false;
    // Per-pixel lighting on a continuous water surface, at a bounded fallback resolution.
    const buffer=document.createElement('canvas'),bc=buffer.getContext('2d');
    let image=null,fw=0,fh=0,lastDraw=-100;
    const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
    const mix=(a,b,k)=>a+(b-a)*k;
    const smooth=(a,b,x)=>{let k=clamp((x-a)/(b-a));return k*k*(3-2*k);};
    const waves=[[.16,.987,1.12,.18,.84],[-.61,.792,1.68,.10,1.01],[.87,.493,2.7,.055,1.34],[-.9,.436,4.3,.035,1.71],[.39,.921,7.8,.019,2.07],[-.78,.626,11.9,.012,2.49],[.96,.28,17.8,.007,3.17]];
    draw=()=>{
      const w=canvas.width,h=canvas.height,ratio=Math.min(1,(innerWidth<600?300:420)/Math.max(1,w),Math.sqrt(100000/Math.max(1,w*h))),W=Math.max(1,Math.round(w*ratio)),H=Math.max(1,Math.round(h*ratio));
      if(W!==fw||H!==fh){fw=W;fh=H;buffer.width=W;buffer.height=H;image=bc.createImageData(W,H);lastDraw=-100;}
      if(t-lastDraw<.12&&lastDraw>=0)return;lastDraw=t;
      const px=image.data,g=geometry(),aspect=g.aspect,horizon=1-g.horizon;
      const unit=p=>{const n=Math.hypot(p[0],p[1],1);return [p[0]/n,p[1]/n,1/n];};
      const sun=unit(g.sun),moon=unit(g.moon),dotLight=(x,y,z,v)=>Math.max(0,x*v[0]+y*v[1]+z*v[2]);
      const lunar=[.78,.88,1],sky=(x,y,z)=>{const k=Math.pow(clamp(y),.53),sd=dotLight(x,y,z,sun),md=dotLight(x,y,z,moon),a=(Math.pow(sd,18)*.20+smooth(.99945,.99982,sd)*.95)*g.sunPower,b=(Math.pow(md,35)*.055+smooth(.99962,.99988,md)*.75)*g.moonPower;return mood.low.map((v,i)=>mix(v,mood.high[i],k)+mood.light[i]*a+lunar[i]*b);};
      for(let j=0;j<H;j++){
        const y=(j+.5)/H, vertical=(horizon-y)*1.18+cam[1];
        for(let i=0;i<W;i++){
          const x=((i+.5)/W-.5)*aspect+cam[0], inv=1/Math.sqrt(x*x+vertical*vertical+1), rx=x*inv,ry=vertical*inv,rz=inv;
          let R,G,B;
          if(ry>=0){
            [R,G,B]=sky(rx,ry,rz);
          }else{
            const dist=1.8/Math.max(-ry,.001), wx=rx*dist,wz=rz*dist, fade=1-smooth(15,100,dist),detail=1-smooth(8,42,dist);
            let nx=0,nz=0;
            for(let k=0;k<waves.length;k++){const q=waves[k],a=Math.cos((wx*q[0]+wz*q[1])*q[2]-t*q[4])*q[3]*q[2]*(k<4?1:k===4?fade:detail);nx+=q[0]*a;nz+=q[1]*a;}
            const ni=1/Math.sqrt(1+nx*nx+nz*nz);nx=-nx*ni;nz=-nz*ni;const ny=ni;
            const dot=rx*nx+ry*ny+rz*nz, sx=rx-2*dot*nx,sy=ry-2*dot*ny,sz=rz-2*dot*nz;
            const fresnel=(.025+.975*Math.pow(1-clamp(-dot),5))*.9, diffuse=clamp(nx*.412+ny*.824+nz*.361);
            const reflected=sky(sx,sy,sz),sd=dotLight(sx,sy,sz,sun),md=dotLight(sx,sy,sz,moon);
            const spec=(Math.pow(sd,54)*.85+Math.pow(sd,125)*.40)*g.sunPower,moonSpec=(Math.pow(md,52)*.62+Math.pow(md,110)*.28)*g.moonPower;
            const haze=smooth(26,180,dist)*.92,edge=sky(rx,0,rz);
            [R,G,B]=mood.wl.map((v,i)=>mix(mix(mix(v,mood.wh[i],diffuse),reflected[i],fresnel)+mood.light[i]*spec+[.64,.78,1][i]*moonSpec,edge[i],haze));
          }
          const k=(j*W+i)*4;px[k]=clamp(R)*255;px[k+1]=clamp(G)*255;px[k+2]=clamp(B)*255;px[k+3]=255;
        }
      }
      bc.putImageData(image,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.drawImage(buffer,0,0,w,h);
    };viewport=()=>{lastDraw=-100;};return true;
  }
  function setup(){
    try{
      gl=canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});if(!gl)return fallback();
      function compile(type,source){const sh=gl.createShader(type);gl.shaderSource(sh,source);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh;}
      const vs=compile(gl.VERTEX_SHADER,vertex),fs=compile(gl.FRAGMENT_SHADER,fragment);
      program=gl.createProgram();gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);gl.deleteShader(vs);gl.deleteShader(fs);
      const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
      const pos=gl.getAttribLocation(program,'position');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
      const res=gl.getUniformLocation(program,'resolution'),clock=gl.getUniformLocation(program,'time');
      const loc=Object.fromEntries(['skyLow','skyHigh','waterLow','waterHigh','lightColor','sunPos','moonPos','camera','sunPower','moonPower','horizon'].map(k=>[k,gl.getUniformLocation(program,k)]));
      viewport=()=>gl.viewport(0,0,canvas.width,canvas.height);
      draw=()=>{gl.uniform2f(res,canvas.width,canvas.height);gl.uniform1f(clock,t); for(const [k,v] of Object.entries({skyLow:mood.low,skyHigh:mood.high,waterLow:mood.wl,waterHigh:mood.wh,lightColor:mood.light}))gl.uniform3fv(loc[k],v);const g=geometry();gl.uniform2fv(loc.sunPos,g.sun);gl.uniform2fv(loc.moonPos,g.moon);gl.uniform2fv(loc.camera,cam);gl.uniform1f(loc.sunPower,g.sunPower);gl.uniform1f(loc.moonPower,g.moonPower);gl.uniform1f(loc.horizon,g.horizon);gl.drawArrays(gl.TRIANGLES,0,6);};
      return true;
    }catch(e){console.warn('Ocean shader fallback:',e);return fallback();}
  }
  if(!setup())return;
  function resize(){const r=hero.getBoundingClientRect();if(!r.width||!r.height)return;const cap=innerWidth<600?900:1600;const scale=Math.min(devicePixelRatio||1,1.35,cap/Math.max(r.width,r.height));const w=Math.max(1,Math.round(r.width*scale)),h=Math.max(1,Math.round(r.height*scale));if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}viewport();draw();}
  function stop(){if(raf)cancelAnimationFrame(raf);raf=0;last=0;}
  function start(){if(!raf&&visible&&!document.hidden&&!reduced.matches){last=0;raf=requestAnimationFrame(frame);}}
  function frame(now){raf=0;if(!visible||document.hidden||reduced.matches){last=0;return;}if(!last||now-last>=32){t+=last?Math.min((now-last)/1000,.10):0;last=now;cam=cam.map((v,i)=>v+(aim[i]-v)*.12);draw();}raf=requestAnimationFrame(frame);}
  new ResizeObserver(resize).observe(canvas);
  if('IntersectionObserver'in window)new IntersectionObserver(([e])=>{visible=e.isIntersecting;if(visible){atmosphere();viewport();draw();start();}else stop();}).observe(canvas);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();else{atmosphere();viewport();draw();start();}});
  reduced.addEventListener?.('change',()=>{if(reduced.matches){stop();draw();}else start();});
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();stop();canvas.style.visibility='hidden';});
  canvas.addEventListener('webglcontextrestored',()=>{if(setup()){canvas.style.visibility='visible';resize();start();}});
  resize();start();
  setInterval(()=>{atmosphere();if(visible&&!document.hidden){viewport();draw();}},15000);
})();
