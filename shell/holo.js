/* Hologram: canlı 3D duvar kağıdı sahneleri.
   Hem kabuk (masaüstü arka planı) hem Hologram uygulaması (önizleme) bu dosyayı kullanır.
   Her sahne kendi içinde üretilir (dışarıdan resim/model yok); çizim için shell/lib/three-bundle.js (HAMA3D).
   Motor ekran kartını az yorsun diye: düşük çözünürlük, kare sınırı, durdurulunca hiç çizim yok. */
(function () {
  'use strict';
  if (window.HamaHolo) return;

  // ---- GLSL yardımcıları (gürültü) ----
  const NOISE = `
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+1.),f.x),f.y);}
float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
float fbm3(vec2 p){float v=0.,a=.5;for(int i=0;i<3;i++){v+=a*vn(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return v;}
float stars(vec2 g,float dens,float t){vec2 id=floor(g),f=fract(g)-.5;float sr=h21(id);vec2 o=vec2(h21(id+3.1),h21(id+7.7))-.5;
  float d=length(f-o*.6);return step(1.-dens,sr)*smoothstep(.14,.0,d)*(.65+.35*sin(t*(1.+sr*2.)+sr*70.))*(.4+.6*fract(sr*37.));}
`;
  // Ekranı kaplayan arka plan dörtgeni (kameradan bağımsız)
  const QUADV = `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,.9999,1.);}`;

  // ---- Renk yardımcıları ----
  const hex2rgb = (h) => { const n = parseInt(String(h).slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
  function rgb2hsl([r, g, b]) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
    if (mx !== mn) {
      const d = mx - mn; s = l > .5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h /= 6;
    }
    return [h, s, l];
  }
  function hsl2rgb([h, s, l]) {
    if (!s) return [l, l, l];
    const f = (p, q, t) => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)];
  }
  // Sahnenin renk takımı vurgu rengine kaydırılır: her rengin açıklığı ve doygunluğu kalır,
  // tonu vurgu tonuna taşınır (takımdaki renkler arasındaki ton farkı yarıya iner, uyum bozulmaz)
  function palette(def, acc) {
    const out = {};
    if (!acc) { for (const k in def) out[k] = hex2rgb(def[k]); return out; }
    const ah = rgb2hsl(hex2rgb(acc))[0], mh = rgb2hsl(hex2rgb(def[Object.keys(def)[0]]))[0];
    for (const k in def) {
      const [h, s, l] = rgb2hsl(hex2rgb(def[k]));
      let dh = h - mh; if (dh > .5) dh -= 1; if (dh < -.5) dh += 1;
      const nh = (ah + dh * .5 + 1) % 1, gr = Math.max(0, 1 - Math.abs(nh - .3) / .2); // yeşil-sarı tonlar göze daha parlak gelir
      out[k] = hsl2rgb([nh, Math.min(Math.max(s, .35), .8), l * (1 - .3 * gr)]);
    }
    return out;
  }
  // Gün ışığı: 0 gece, 1 gündüz (06-08 doğar, 18-20 batar)
  function daylight(d = new Date()) {
    const h = d.getHours() + d.getMinutes() / 60, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    return sm(6, 8, h) * (1 - sm(18, 20, h));
  }
  // Tekrarlanabilir rastgele sayı (sahne her açılışta aynı görünsün)
  function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  const v3 = (T, c) => new T.Vector3(c[0], c[1], c[2]);
  function bgQuad(T, frag, uniforms) {
    const m = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ vertexShader: QUADV, fragmentShader: frag, uniforms, depthWrite: false, depthTest: false }));
    m.frustumCulled = false; m.renderOrder = -10; return m;
  }
  // Yumuşak, yuvarlak ışık noktaları
  const DOTF = `uniform vec3 uC;varying float vA;void main(){vec2 d=gl_PointCoord-.5;float r=dot(d,d)*4.;if(r>1.)discard;gl_FragColor=vec4(uC*vA*(1.-r)*(1.-r),1.);}`;

  /* =========================== Sahneler =========================== */
  const SCENES = [];
  // Yumuşak hale (kristallerin arkasındaki ışık, flu ışık lekeleri)
  const HALOF = `uniform vec3 uC;uniform float uA;varying vec2 vUv;void main(){float d=length(vUv-.5)*2.;float a=exp(-d*d*3.5)*(1.-smoothstep(.85,1.,d));gl_FragColor=vec4(uC*a*uA,1.);}`;
  const HALOV = `varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
  // Flu ışık lekesi: kenarı hafif parlak disk (objektifte odak dışı ışık gibi)
  const BOKF = `uniform vec3 uC;varying float vA;void main(){vec2 d=gl_PointCoord-.5;float r=length(d)*2.;if(r>1.)discard;float a=smoothstep(1.,.86,r)*(.55+.45*smoothstep(.5,.95,r));gl_FragColor=vec4(uC*a*vA,1.);}`;

  // ---- Kristal: cam gibi, içi ışıklı kuvars kristalleri ----
  SCENES.push({
    id: 'kristal', n: 'Kristal', bg: '#120F2E',
    pal: { a: '#7B6CFF', deep: '#090818', mid: '#1E1A4A', glow: '#59E0F0', warm: '#FF7FB8' },
    make(T, ctx) {
      const P = ctx.pal, scene = new T.Scene(), cam = new T.PerspectiveCamera(36, ctx.aspect, .1, 100);
      cam.position.set(0, 0, 13.5);
      const U = { uT: { value: 0 }, uDay: { value: ctx.day }, uDeep: { value: v3(T, P.deep) }, uMid: { value: v3(T, P.mid) }, uGlow: { value: v3(T, P.glow) }, uWarm: { value: v3(T, P.warm) }, uA: { value: v3(T, P.a) }, uP: { value: new T.Vector2() } };
      scene.add(bgQuad(T, `precision highp float;varying vec2 vUv;uniform float uT,uDay;uniform vec3 uDeep,uMid,uGlow,uWarm,uA;uniform vec2 uP;${NOISE}
        void main(){vec2 p=vUv-.5;p.x*=1.7;
          vec3 c=mix(uDeep,uMid,smoothstep(-.2,1.,vUv.y+.12*fbm3(vUv*1.6+uT*.015)));
          vec2 g1=p-vec2(.38+uP.x*.02,.12-uP.y*.02),g2=p+vec2(.5,.3);
          c+=uA*exp(-dot(g1,g1)*2.6)*.2+uWarm*exp(-dot(g2,g2)*3.)*.1+uGlow*exp(-dot(p,p)*1.2)*.03;
          c=mix(c,c*1.45+vec3(.04),uDay*.35);
          c*=1.-.35*dot(p*.8,p*.8);
          c+=(h21(vUv*vec2(1733.,977.)+fract(uT))-.5)/255.;
          gl_FragColor=vec4(c,1.);}`, U));
      // Kuvars biçimi: altıgen gövde, iki ucu sivri
      const quartz = (h, r, tip) => { const pts = [new T.Vector2(0, -h / 2 - tip * .6), new T.Vector2(r * .92, -h / 2), new T.Vector2(r, h * .1), new T.Vector2(r * .96, h / 2), new T.Vector2(0, h / 2 + tip)]; return new T.LatheGeometry(pts, 6); };
      const geos = [quartz(2.2, .5, 1.1), quartz(1.4, .55, .9), quartz(3, .42, 1.2)];
      const mat = new T.ShaderMaterial({
        uniforms: U,
        vertexShader: `varying vec3 vV;varying vec3 vL;void main(){vL=position;vec4 mv=modelViewMatrix*vec4(position,1.);vV=mv.xyz;gl_Position=projectionMatrix*mv;}`,
        fragmentShader: `precision highp float;varying vec3 vV;varying vec3 vL;uniform float uT,uDay;uniform vec3 uDeep,uMid,uGlow,uWarm,uA;
          vec3 env(vec3 r){vec3 c=mix(uDeep*1.4,uMid*2.2,smoothstep(-.6,.9,r.y));
            c+=uA*1.6*smoothstep(.75,.98,dot(r,normalize(vec3(.6,.5,.6))));
            c+=uWarm*1.2*smoothstep(.85,.99,dot(r,normalize(vec3(-.7,.15,.7))));
            c+=vec3(1.)*smoothstep(.965,.99,dot(r,normalize(vec3(.2,.9,.4))));return c;}
          void main(){vec3 n=normalize(cross(dFdx(vV),dFdy(vV)));vec3 v=normalize(-vV);float nv=abs(dot(n,v));
            float f=pow(1.-nv,2.5);vec3 r=reflect(-v,n);
            float core=exp(-dot(vL.xz,vL.xz)*3.)*(.6+.4*smoothstep(-2.,2.,vL.y));
            vec3 body=mix(uA*.55,uGlow*.8,smoothstep(-1.5,1.8,vL.y))*(.55+1.1*core)+uDeep*.4;
            vec3 ir=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+f*1.4+vL.y*.12+uT*.02));
            vec3 c=body*(.45+.55*nv)+env(r)*(.18+.9*f)+ir*f*.35;
            float fog=smoothstep(10.,26.,-vV.z);c=mix(c,mix(uDeep,uMid,.5)*1.1,fog*.75);
            gl_FragColor=vec4(c*(1.+uDay*.15),1.);}`,
      });
      const R = rng(19), shapes = [], halos = [];
      const halo = new T.PlaneGeometry(1, 1);
      // [x, y, z, ölçek, biçim, eğim]
      const spots = [[2.6, -.2, 0, 1.25, 2, .35], [4.2, .9, -1.5, .9, 0, -.4], [1.2, 1.4, -2.2, .75, 1, .8], [3.4, -2.1, 1.2, .6, 1, -.9],
        [-4.8, 1.6, -3, .7, 0, .5], [-3.2, -2.2, -1, .55, 2, -.3], [-7.5, -.4, -7, .9, 2, .2], [7.8, 2.6, -8, .8, 0, -.6], [-1.2, 3.2, -9, .7, 1, .4], [.2, -3.6, -6, .6, 0, 1.1]];
      for (const [x, y, z, s, gi, tilt] of spots) {
        const m = new T.Mesh(geos[gi], mat);
        m.position.set(x, y, z); m.scale.setScalar(s); m.rotation.set(R() * .6, R() * 6, tilt);
        m.userData = { y, ph: R() * 6.28, rs: (R() - .5) * .18 + .05, bob: .15 + R() * .25 };
        scene.add(m); shapes.push(m);
        const hm = new T.Mesh(halo, new T.ShaderMaterial({ uniforms: { uC: { value: v3(T, R() > .5 ? P.a : P.glow) }, uA: { value: .22 * Math.min(1, s) } }, vertexShader: HALOV, fragmentShader: HALOF, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
        hm.position.set(x, y, z - 1.2); hm.scale.setScalar(s * 5); scene.add(hm); halos.push(hm);
      }
      // Yükselen ışık tozları ve flu ışık lekeleri
      const N = 220, pos = new Float32Array(N * 3), seed = new Float32Array(N);
      for (let i = 0; i < N; i++) { pos[i * 3] = (R() - .5) * 30; pos[i * 3 + 1] = (R() - .5) * 16; pos[i * 3 + 2] = -10 + R() * 16; seed[i] = R(); }
      const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pos, 3)); pg.setAttribute('seed', new T.BufferAttribute(seed, 1));
      const pts = new T.Points(pg, new T.ShaderMaterial({
        uniforms: { uT: U.uT, uC: { value: v3(T, P.glow) }, uS: { value: ctx.ps } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `uniform float uT,uS;attribute float seed;varying float vA;void main(){vec3 p=position;p.y=mod(p.y+8.+uT*(.08+seed*.15),16.)-8.;p.x+=sin(uT*.25+seed*20.)*.3;
          vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=uS*(3.+seed*5.)/-mv.z*7.;vA=(.2+.8*seed)*smoothstep(8.,6.,abs(p.y))*(.6+.4*sin(uT*1.3+seed*40.));gl_Position=projectionMatrix*mv;}`,
        fragmentShader: DOTF,
      }));
      pts.frustumCulled = false; scene.add(pts);
      const BN = 26, bp = new Float32Array(BN * 3), bs = new Float32Array(BN);
      for (let i = 0; i < BN; i++) { bp[i * 3] = (R() - .5) * 20; bp[i * 3 + 1] = (R() - .5) * 11; bp[i * 3 + 2] = R() > .5 ? 9 + R() * 3 : -14 - R() * 6; bs[i] = R(); }
      const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.BufferAttribute(bp, 3)); bg.setAttribute('seed', new T.BufferAttribute(bs, 1));
      const bok = new T.Points(bg, new T.ShaderMaterial({
        uniforms: { uT: U.uT, uC: { value: v3(T, P.a) }, uS: { value: ctx.ps } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `uniform float uT,uS;attribute float seed;varying float vA;void main(){vec3 p=position;p.x+=sin(uT*.05+seed*9.)*.8;vec4 mv=modelViewMatrix*vec4(p,1.);
          gl_PointSize=uS*(30.+seed*60.)*(p.z>0.?1.4:.6);vA=(p.z>0.?.035:.06)*(.6+.4*sin(uT*.2+seed*30.));gl_Position=projectionMatrix*mv;}`,
        fragmentShader: BOKF,
      }));
      bok.frustumCulled = false; scene.add(bok);
      return {
        scene, cam,
        update(t, p) {
          U.uT.value = t; U.uP.value.set(p.x, p.y);
          for (const m of shapes) { const d = m.userData; m.rotation.y = d.ph + t * d.rs; m.position.y = d.y + Math.sin(t * .3 + d.ph) * d.bob; }
          halos.forEach((h, i) => { h.position.y = shapes[i].position.y; h.lookAt(cam.position); });
          cam.position.x = p.x * 1.1; cam.position.y = -p.y * .7; cam.lookAt(.8, 0, -2);
        },
        dispose() { geos.forEach((g) => g.dispose()); mat.dispose(); halo.dispose(); halos.forEach((h) => h.material.dispose()); pg.dispose(); pts.material.dispose(); bg.dispose(); bok.material.dispose(); },
      };
    },
  });

  // ---- Dalga: ışıkla renk değiştiren, ipek gibi akan yüzey ----
  SCENES.push({
    id: 'dalga', n: 'Dalga', bg: '#120C2C',
    pal: { a: '#6E56F0', deep: '#07051A', mid: '#2A1D6E', glow: '#53D8F5', warm: '#FF79B0' },
    make(T, ctx) {
      const P = ctx.pal, scene = new T.Scene(), cam = new T.PerspectiveCamera(40, ctx.aspect, .1, 100);
      const U = { uT: { value: 0 }, uDay: { value: ctx.day }, uDeep: { value: v3(T, P.deep) }, uMid: { value: v3(T, P.mid) }, uGlow: { value: v3(T, P.glow) }, uWarm: { value: v3(T, P.warm) }, uA: { value: v3(T, P.a) } };
      scene.add(bgQuad(T, `precision highp float;varying vec2 vUv;uniform float uT,uDay;uniform vec3 uDeep,uMid,uA;${NOISE}
        void main(){vec3 c=mix(uDeep,uMid*.8,smoothstep(1.1,.2,vUv.y));c+=uA*.15*exp(-pow((vUv.y-.75)*3.,2.));
          c=mix(c,c*1.4+vec3(.03),uDay*.3);c+=(h21(vUv*vec2(1733.,977.)+fract(uT))-.5)/255.;gl_FragColor=vec4(c,1.);}`, U));
      const g = new T.PlaneGeometry(34, 22, 280, 180);
      const HF = `float hgt(vec2 q,float t){float a=sin(q.x*.32+t*.22+1.6*sin(q.y*.21+t*.13));
          float b=sin(q.y*.55-t*.18+q.x*.12+1.2*sin(q.x*.17-t*.1));
          float c=sin((q.x+q.y)*.85+t*.35)*.18;return a*1.15+b*.6+c;}`;
      const mat = new T.ShaderMaterial({
        uniforms: U,
        vertexShader: `uniform float uT;varying vec3 vN;varying vec3 vV;varying vec2 vQ;${HF}
          void main(){vec2 q=position.xy;float e=.08;float h=hgt(q,uT);
            vec3 dx=vec3(e,0.,hgt(q+vec2(e,0.),uT)-h),dy=vec3(0.,e,hgt(q+vec2(0.,e),uT)-h);
            vec3 n=normalize(cross(dx,dy));vec3 p=vec3(q,h);vQ=q;
            vN=normalize(normalMatrix*n);vec4 mv=modelViewMatrix*vec4(p,1.);vV=mv.xyz;gl_Position=projectionMatrix*mv;}`,
        fragmentShader: `precision highp float;varying vec3 vN;varying vec3 vV;varying vec2 vQ;uniform float uT,uDay;uniform vec3 uDeep,uMid,uGlow,uWarm,uA;
          void main(){vec3 n=normalize(vN);vec3 v=normalize(-vV);if(dot(n,v)<0.)n=-n;float nv=max(dot(n,v),0.);
            float f=pow(1.-nv,3.);
            vec3 L1=normalize(vec3(-.4,.8,.5)),L2=normalize(vec3(.7,.2,.4));
            float d1=max(dot(n,L1),0.),d2=max(dot(n,L2),0.);
            vec3 h1=normalize(L1+v),h2=normalize(L2+v);
            float s1=pow(max(dot(n,h1),0.),60.),s2=pow(max(dot(n,h2),0.),24.);
            vec3 base=mix(uDeep*.8,uMid*1.25,d1*d1)+uA*.28*d2*d2;
            vec3 ir=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+nv*1.3+vQ.x*.03+uT*.015));
            ir=mix(ir,mix(uGlow,uWarm,.5+.5*sin(vQ.y*.2+uT*.1)),.45);
            vec3 c=base+ir*(.04+.3*f)+vec3(.9,.95,1.)*s1*.32+uGlow*s2*.18;c=c/(1.+.3*max(c.r,max(c.g,c.b)));
            float fog=smoothstep(8.,24.,-vV.z);c=mix(c,uMid*.75+uA*.12,fog*.9);
            gl_FragColor=vec4(c*(1.+uDay*.15),1.);}`,
        side: T.DoubleSide,
      });
      const m = new T.Mesh(g, mat); m.rotation.x = -Math.PI / 2.35; m.position.set(0, -2.2, -4); m.frustumCulled = false; scene.add(m);
      return {
        scene, cam,
        update(t, p) { U.uT.value = t; cam.position.set(p.x * .8, 1.6 - p.y * .4, 9); cam.lookAt(p.x * .2, -.6, -4); },
        dispose() { g.dispose(); mat.dispose(); },
      };
    },
  });

  // ---- Yörünge: halkalı gezegen, ince bantlı halka, küçük uydu ----
  SCENES.push({
    id: 'yorunge', n: 'Yörünge', bg: '#05060F',
    pal: { a: '#D98A4E', p1: '#DDA56E', p2: '#8E4E2F', p3: '#F2DDBE', air: '#8DB8FF', ring: '#E6CFA6', neb: '#5B3FA8' },
    make(T, ctx) {
      const P = ctx.pal, scene = new T.Scene(), cam = new T.PerspectiveCamera(36, ctx.aspect, .1, 400);
      const world = new T.Group(); world.rotation.set(.1, 0, .36); world.updateMatrixWorld();
      const Lw = new T.Vector3(-.8, .3, .52).normalize();
      const Lg = Lw.clone().applyQuaternion(world.quaternion.clone().invert());
      const U = { uT: { value: 0 }, uP1: { value: v3(T, P.p1) }, uP2: { value: v3(T, P.p2) }, uP3: { value: v3(T, P.p3) }, uAir: { value: v3(T, P.air) }, uRing: { value: v3(T, P.ring) }, uNeb: { value: v3(T, P.neb) }, uL: { value: Lg }, uCam: { value: new T.Vector3() }, uP: { value: new T.Vector2() } };
      scene.add(bgQuad(T, `precision highp float;varying vec2 vUv;uniform float uT;uniform vec3 uNeb,uAir;uniform vec2 uP;${NOISE}
        void main(){vec2 u=vUv+uP*.004;vec3 c=vec3(.005,.007,.016);
          float n=fbm(u*vec2(2.2,1.4)+vec2(3.,uT*.004));float band=exp(-pow((u.y-.62+.25*(u.x-.5))*3.2,2.));
          c+=uNeb*pow(n,2.2)*band*.55+uAir*pow(fbm3(u*5.+7.),3.)*band*.12;
          c+=vec3(1.,.85,.7)*exp(-length((u-vec2(-.05,.75))*vec2(1.7,1.))*3.)*.18;
          c+=(h21(u*vec2(1733.,977.)+fract(uT))-.5)/255.;gl_FragColor=vec4(c,1.);}`, U));
      const R = rng(11);
      const SN = 2200, sp = new Float32Array(SN * 3), ss = new Float32Array(SN);
      for (let i = 0; i < SN; i++) { const u = R() * 2 - 1, a = R() * 6.283, r = 150; sp[i * 3] = r * Math.sqrt(1 - u * u) * Math.cos(a); sp[i * 3 + 1] = r * u; sp[i * 3 + 2] = r * Math.sqrt(1 - u * u) * Math.sin(a); ss[i] = R(); }
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('seed', new T.BufferAttribute(ss, 1));
      const stars = new T.Points(sg, new T.ShaderMaterial({
        uniforms: { uT: U.uT, uC: { value: new T.Vector3(.9, .93, 1) }, uS: { value: ctx.ps } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `uniform float uT,uS;attribute float seed;varying float vA;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=uS*(1.+pow(seed,8.)*4.);vA=(.15+.85*pow(seed,4.))*(.8+.2*sin(uT*(1.+seed*2.)+seed*80.));gl_Position=projectionMatrix*mv;}`,
        fragmentShader: DOTF,
      }));
      stars.frustumCulled = false; scene.add(stars); scene.add(world);
      const RIN = 3.15, ROUT = 6.1, PR = 2.4;
      // Gezegen: bantlar ve fırtınalar gölgelendiricide döner; halkanın gölgesi düşer
      const pg = new T.SphereGeometry(PR, 128, 96);
      const pm = new T.ShaderMaterial({
        uniforms: U,
        vertexShader: `varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `precision highp float;varying vec3 vP;uniform float uT;uniform vec3 uP1,uP2,uP3,uAir,uL,uCam;${NOISE}
          float ringA(float r){return smoothstep(${RIN.toFixed(2)},${(RIN + .4).toFixed(2)},r)*smoothstep(${ROUT.toFixed(2)},${(ROUT - .6).toFixed(2)},r)*(1.-.85*exp(-pow((r-4.72)*14.,2.)))*(.5+.5*vn(vec2(r*18.,.5)));}
          void main(){vec3 n=normalize(vP);float lat=n.y;float lon=atan(n.z,n.x)+uT*.025;
            float w=fbm(vec2(lon*2.,lat*5.))*.5;float b=lat*8.+w*2.6+fbm3(vec2(lon*7.,lat*34.))*.35;
            vec3 c=mix(uP1,uP2,.5+.5*sin(b*2.7));c=mix(c,uP3,smoothstep(.45,.95,.5+.5*sin(b*1.5+1.2)));
            float st=exp(-pow((lat+.25)*12.,2.))*exp(-pow(mod(lon,6.283)-2.2,2.)*3.);c=mix(c,uP2*1.15+.05,st*.8);
            c*=.9+.2*vn(vec2(lon*40.,lat*90.));
            vec3 v=normalize(uCam-vP);float d=dot(n,uL);float li=smoothstep(-.12,.5,d)*(.55+.45*max(dot(n,v),0.));
            float sh=1.;if(abs(uL.y)>.01){float t=-vP.y/uL.y;if(t>0.){vec3 q=vP+uL*t;sh=1.-ringA(length(q.xz))*.75;}}
            float rim=pow(1.-max(dot(n,v),0.),3.);
            vec3 col=c*li*sh*1.2+uAir*rim*smoothstep(-.3,.4,d)*.55;
            gl_FragColor=vec4(col,1.);}`,
      });
      const planet = new T.Mesh(pg, pm); world.add(planet);
      const ag = new T.SphereGeometry(PR * 1.08, 64, 48);
      const am = new T.ShaderMaterial({
        uniforms: U, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
        vertexShader: `varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `precision highp float;varying vec3 vP;uniform vec3 uAir,uL,uCam;void main(){vec3 n=normalize(vP);vec3 v=normalize(uCam-vP);float f=pow(max(dot(-n,v),0.),4.);float d=smoothstep(-.35,.5,dot(n,uL));gl_FragColor=vec4(uAir*f*d*.8,1.);}`,
      });
      world.add(new T.Mesh(ag, am));
      // Halka: ince bantlar, Cassini boşluğu, gezegenin gölgesi; ışık alan ve almayan yüz farklı
      const rg = new T.RingGeometry(RIN, ROUT, 256, 1); rg.rotateX(-Math.PI / 2);
      const rm = new T.ShaderMaterial({
        uniforms: U, transparent: true, depthWrite: false, side: T.DoubleSide,
        vertexShader: `varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `precision highp float;varying vec3 vP;uniform vec3 uRing,uL,uCam;${NOISE}
          void main(){float r=length(vP.xz);
            float a=smoothstep(${RIN.toFixed(2)},${(RIN + .4).toFixed(2)},r)*smoothstep(${ROUT.toFixed(2)},${(ROUT - .6).toFixed(2)},r)*(1.-.92*exp(-pow((r-4.72)*14.,2.)));
            float bands=.45+.55*vn(vec2(r*18.,.5))*(.6+.4*vn(vec2(r*55.,2.)));a*=bands;
            float t=dot(vP,uL);vec3 cl=vP-uL*t;float sh=(t<0.&&length(cl)<${PR.toFixed(2)})?.1:1.;
            float lit=(sign(uL.y)==sign(uCam.y))?1.:.45;
            vec3 c=uRing*(.55+.45*vn(vec2(r*7.,9.)))*sh*lit*1.1;
            gl_FragColor=vec4(c,a*.85);}`,
      });
      const ring = new T.Mesh(rg, rm); ring.renderOrder = 2; world.add(ring);
      // Halkada parıldayan seyrek taneler
      const RN = 2600, rp = new Float32Array(RN * 3), rs = new Float32Array(RN);
      for (let i = 0; i < RN; i++) { let r = RIN + .3 + R() * (ROUT - RIN - .5); if (Math.abs(r - 4.72) < .12) r += .3; rp[i * 3] = r; rp[i * 3 + 1] = R() * 6.283; rp[i * 3 + 2] = (R() - .5) * .04; rs[i] = R(); }
      const rpg = new T.BufferGeometry(); rpg.setAttribute('position', new T.BufferAttribute(rp, 3)); rpg.setAttribute('seed', new T.BufferAttribute(rs, 1));
      const rpm = new T.ShaderMaterial({
        uniforms: { uT: U.uT, uC: { value: v3(T, P.ring) }, uS: { value: ctx.ps }, uL: U.uL }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `uniform float uT,uS;uniform vec3 uL;attribute float seed;varying float vA;void main(){float r=position.x;float a=position.y+uT*.9/pow(r,1.5);
          vec3 p=vec3(cos(a)*r,position.z,sin(a)*r);vec4 mv=modelViewMatrix*vec4(p,1.);
          float t=dot(p,uL);float sh=(t<0.&&length(p-uL*t)<2.4)?.05:1.;
          gl_PointSize=uS*(1.+seed*1.4)*14./-mv.z;vA=pow(seed,3.)*.7*sh;gl_Position=projectionMatrix*mv;}`,
        fragmentShader: DOTF,
      });
      const rpts = new T.Points(rpg, rpm); rpts.frustumCulled = false; rpts.renderOrder = 3; world.add(rpts);
      // Uydu
      const mg = new T.SphereGeometry(.26, 48, 32);
      const mm = new T.ShaderMaterial({
        uniforms: U,
        vertexShader: `varying vec3 vP;varying vec3 vW;void main(){vP=position;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `precision highp float;varying vec3 vP;uniform vec3 uL;${NOISE}void main(){vec3 n=normalize(vP);float d=smoothstep(-.05,.6,dot(n,uL));
          float k=.55+.45*fbm3(n.xy*6.+n.z*3.);gl_FragColor=vec4(vec3(.78,.76,.74)*k*d,1.);}`,
      });
      const moon = new T.Mesh(mg, mm); world.add(moon);
      const cl = new T.Vector3();
      return {
        scene, cam,
        update(t, p) {
          U.uT.value = t; U.uP.value.set(p.x, p.y);
          const ma = 2.4 + t * .04; moon.position.set(Math.cos(ma) * 8.4, Math.sin(ma) * .5, Math.sin(ma) * 8.4);
          cam.position.set(1.2 + p.x * 1.4, 1.6 - p.y * 1, 15.5); cam.lookAt(-1.2 + p.x * .3, .4, 0);
          cl.copy(cam.position); world.worldToLocal(cl); U.uCam.value.copy(cl);
          stars.rotation.y = t * .0015;
        },
        dispose() { [sg, pg, ag, rg, rpg, mg].forEach((x) => x.dispose()); [stars.material, pm, am, rm, rpm, mm].forEach((x) => x.dispose()); },
      };
    },
  });

  // ---- Kutup: sivri dağlar, çam siluetleri ve gölün üstünde kuzey ışıkları ----
  SCENES.push({
    id: 'kutup', n: 'Kutup', bg: '#06101C',
    pal: { a: '#45E6A4', sky: '#02060F', low: '#0E2740', aur2: '#33B9FF', aur3: '#C46BFF' },
    make(T, ctx) {
      const P = ctx.pal, scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const U = { uT: { value: 0 }, uP: { value: new T.Vector2() }, uAsp: { value: ctx.aspect }, uA: { value: v3(T, P.a) }, uSky: { value: v3(T, P.sky) }, uLow: { value: v3(T, P.low) }, uA2: { value: v3(T, P.aur2) }, uA3: { value: v3(T, P.aur3) } };
      scene.add(bgQuad(T, `precision highp float;varying vec2 vUv;uniform float uT,uAsp;uniform vec2 uP;uniform vec3 uA,uSky,uLow,uA2,uA3;${NOISE}
        float rdg(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*(1.-abs(2.*vn(p)-1.));p*=2.1;a*=.5;}return v;}
        vec3 aur(vec2 u,float x){vec3 c=vec3(0.);
          for(int i=0;i<3;i++){float fi=float(i);
            float warp=fbm3(vec2(x*.8+uT*.02+fi*2.3,fi+uT*.01));
            float base=.43+fi*.06+.13*(warp-.5)*2.+.04*sin(x*1.3+uT*.05+fi);
            float d=u.y-base;float k=d>0.?exp(-d*(3.6+fi*1.8)):exp(-d*d*700.);
            float xr=x+warp*.9;
            float rays=pow(fbm3(vec2(xr*24.+fi*7.,uT*.22)),1.6)*1.9+.15;
            vec3 ac=mix(uA,i==0?uA2:uA3,smoothstep(.02,.28,d));ac=mix(ac,uA3,smoothstep(.2,.45,d)*.6);
            c+=ac*k*rays*(.85-fi*.22)*(.8+.2*sin(uT*.3+fi*2.));}
          return c;}
        vec3 sky(vec2 u){vec3 c=mix(uLow*1.1,uSky,smoothstep(.1,.85,u.y));
          float mw=exp(-pow((u.y-.78+(u.x-.5)*.35)*5.,2.))*fbm3(u*vec2(6.,9.));c+=vec3(.06,.07,.1)*mw;
          vec2 sg=u*vec2(190.*uAsp,190.);c+=vec3(.92,.95,1.)*stars(sg,.03,uT)*smoothstep(.3,.65,u.y);
          c+=vec3(1.)*stars(u*vec2(60.*uAsp,60.),.025,uT*.7)*smoothstep(.35,.7,u.y)*1.4;
          return c+aur(u,u.x*uAsp);}
        // Dağlar: sivri sırtlar; tepeleri gökteki ışığı alır
        vec4 land(vec2 u,float x,vec3 glow){vec4 o=vec4(0.);
          float r1=rdg(vec2(x*.5+uP.x*.03,1.)),r2=rdg(vec2(x*1.+uP.x*.06+5.,3.));float h1=.2+.44*pow(r1,1.6);float h2=.17+.2*pow(r2,1.5);
          float tree=.165+.012*vn(vec2(x*3.,7.));float cx=x*34.+uP.x*3.;float id=floor(cx);float fx=fract(cx)-.5;float th=.02+.035*h21(vec2(id,2.));
          float tw=(1.-(u.y-tree)/th)*.42;float jag=.06*step(.5,fract((u.y-tree)/th*5.));
          if(u.y<tree+th&&abs(fx)<tw-jag&&u.y>tree)o=vec4(uSky*.25,1.);
          if(u.y<h2&&o.a<1.)o=vec4(mix(uLow*.45,uSky*.6,smoothstep(h2,h2-.1,u.y))+glow*exp(-(h2-u.y)*70.)*.25,1.);
          if(u.y<h1&&o.a<1.)o=vec4(mix(uLow*.85+glow*.08,uLow*.5,smoothstep(h1,h1-.14,u.y))+glow*exp(-(h1-u.y)*45.)*.45,1.);
          if(u.y<tree&&o.a<1.)o=vec4(uSky*.25,1.);
          return o;}
        void main(){vec2 u=vUv;vec2 sp=u+vec2(uP.x*.008,-uP.y*.006);float lake=.14;float x=u.x*uAsp;vec3 c;
          vec3 glow=uA*.9+uA2*.3;
          if(u.y>lake){c=sky(sp);vec4 l=land(u,x,glow);c=mix(c,l.rgb,l.a);}
          else{float dy=lake-u.y;float rip=.006*sin(u.y*300.+uT*1.4+sin(x*40.)*2.)*smoothstep(0.,.1,dy);
            vec2 ru=vec2(sp.x+rip,lake+dy*2.3);vec3 rc=sky(ru);vec4 l=land(vec2(u.x+rip,ru.y),x,glow);rc=mix(rc,l.rgb,l.a);
            c=rc*(.42-.18*smoothstep(0.,.14,dy))+uA*.012;c+=uA*.06*pow(max(0.,sin(u.y*600.+x*30.+uT)),12.)*smoothstep(.14,0.,dy);}
          c+=(h21(u*vec2(1733.,977.)+fract(uT))-.5)/255.;
          gl_FragColor=vec4(c,1.);}`, U));
      return {
        scene, cam,
        update(t, p) { U.uT.value = t; U.uP.value.set(p.x, p.y); },
        resize(a) { U.uAsp.value = a; },
        dispose() { },
      };
    },
  });

  /* =========================== Motor =========================== */
  // canvas: çizilecek tuval. o: { scene, acc (vurgu rengi ya da null), motion (fareyle derinlik), speed, q (çözünürlük çarpanı), fps }
  function engine(canvas, o) {
    const X = window.HAMA3D; if (!X || !X.THREE) throw new Error('three');
    const T = X.THREE;
    o = { scene: 'kristal', acc: null, motion: true, speed: 1, q: .75, fps: 30, ...o };
    let r = null, cur = null, def = null, t = 30 + (Date.now() / 1000) % 600, playing = false, raf = 0, last = 0, lastDraw = 0, lost = false;
    const ptr = { x: 0, y: 0 }, aim = { x: 0, y: 0 };
    function mkRenderer() {
      r = new T.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'low-power' });
      r.outputColorSpace = T.LinearSRGBColorSpace; r.setClearColor(0x000000, 1);
    }
    function size() {
      const w = canvas.clientWidth || canvas.width || 1, h = canvas.clientHeight || canvas.height || 1;
      r.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5) * o.q); r.setSize(w, h, false);
      if (cur) {
        if (cur.cam.isPerspectiveCamera) { cur.cam.aspect = w / h; cur.cam.updateProjectionMatrix(); }
        if (cur.resize) cur.resize(w / h, w, h);
      }
    }
    function build() {
      if (cur) { try { cur.dispose(); } catch { /* */ } cur = null; }
      def = SCENES.find((s) => s.id === o.scene) || SCENES[0];
      const w = canvas.clientWidth || 16, h = canvas.clientHeight || 9;
      const day = daylight();
      cur = def.make(T, { pal: palette(def.pal, o.acc), day, aspect: w / h, ps: Math.min(window.devicePixelRatio || 1, 1.5) * o.q });
      cur._day = day;
      size();
    }
    function draw() {
      if (!cur || lost) return;
      ptr.x += (aim.x - ptr.x) * .04; ptr.y += (aim.y - ptr.y) * .04;
      cur.update(t, ptr); r.render(cur.scene, cur.cam);
    }
    function loop(now) {
      raf = 0; if (!playing) return;
      raf = requestAnimationFrame(loop);
      if (now - lastDraw < 1000 / o.fps - 3) return;
      const dt = Math.min(.1, (now - (last || now)) / 1000); last = now; lastDraw = now;
      t += dt * o.speed; draw();
    }
    mkRenderer(); build();
    const ro = new ResizeObserver(() => { size(); if (!playing) draw(); }); ro.observe(canvas);
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
    canvas.addEventListener('webglcontextrestored', () => { lost = false; build(); draw(); });
    let dayT = setInterval(() => { if (cur && Math.abs(daylight() - (cur._day || 0)) > .05) { build(); if (!playing) draw(); } }, 10 * 60000);
    return {
      get scene() { return o.scene; },
      set(p) {
        const re = ('scene' in p && p.scene !== o.scene) || ('acc' in p && p.acc !== o.acc);
        const rs = 'q' in p && p.q !== o.q;
        Object.assign(o, p);
        if (!o.motion) { aim.x = 0; aim.y = 0; }
        if (re) build(); else if (rs) { size(); }
        if (!playing) draw();
      },
      pointer(x, y) { if (!o.motion) return; aim.x = Math.max(-1, Math.min(1, x * 2 - 1)); aim.y = Math.max(-1, Math.min(1, y * 2 - 1)); },
      play() { if (playing) return; playing = true; last = 0; lastDraw = 0; raf = requestAnimationFrame(loop); },
      pause() { playing = false; if (raf) cancelAnimationFrame(raf); raf = 0; },
      get playing() { return playing; },
      frame() { draw(); },
      // Durgun kare (kilit ekranı, küçük resim)
      still(type = 'image/jpeg', q = .86) { draw(); try { return canvas.toDataURL(type, q); } catch { return null; } },
      dispose() {
        this.pause(); ro.disconnect(); clearInterval(dayT); dayT = null;
        if (cur) { try { cur.dispose(); } catch { /* */ } cur = null; }
        try { r.dispose(); r.forceContextLoss(); } catch { /* */ }
      },
    };
  }

  window.HamaHolo = { SCENES: SCENES.map(({ id, n, bg }) => ({ id, n, bg })), engine, daylight };
})();
