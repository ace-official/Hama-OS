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

  // ---- Kristal: havada dönen, ışığa göre renk değiştiren kristaller ----
  SCENES.push({
    id: 'kristal', n: 'Kristal', bg: '#141233',
    pal: { a: '#6A5CFF', deep: '#0B0B22', mid: '#2A1F5C', glow: '#00C2D1', warm: '#FF6FAE' },
    make(T, ctx) {
      const P = ctx.pal, scene = new T.Scene(), cam = new T.PerspectiveCamera(42, ctx.aspect, .1, 100);
      cam.position.set(0, 0, 13);
      const U = { uT: { value: 0 }, uDay: { value: ctx.day }, uDeep: { value: v3(T, P.deep) }, uMid: { value: v3(T, P.mid) }, uGlow: { value: v3(T, P.glow) }, uWarm: { value: v3(T, P.warm) }, uA: { value: v3(T, P.a) }, uP: { value: new T.Vector2() } };
      scene.add(bgQuad(T, `precision highp float;varying vec2 vUv;uniform float uT,uDay;uniform vec3 uDeep,uMid,uGlow,uWarm;uniform vec2 uP;${NOISE}
        void main(){vec2 p=vUv-.5;p.x*=1.7;
          vec3 c=mix(uDeep,uMid,smoothstep(-.1,1.1,vUv.y+.15*fbm3(vUv*2.+uT*.02)));
          float g=exp(-dot(p-vec2(.25+uP.x*.03,.1-uP.y*.03),p-vec2(.25+uP.x*.03,.1-uP.y*.03))*3.);
          float w=exp(-dot(p+vec2(.45,.25),p+vec2(.45,.25))*4.);
          c+=uGlow*g*.35+uWarm*w*.22;
          c=mix(c,c*1.6+vec3(.05),uDay*.35);
          c+=(h21(vUv*vec2(1733.,977.)+fract(uT))-.5)/255.;
          gl_FragColor=vec4(c,1.);}`, U));
      const mat = new T.ShaderMaterial({
        uniforms: U,
        vertexShader: `varying vec3 vV;varying vec3 vW;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);vV=mv.xyz;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*mv;}`,
        fragmentShader: `precision highp float;varying vec3 vV;varying vec3 vW;uniform float uT,uDay;uniform vec3 uDeep,uGlow,uWarm,uA;
          void main(){vec3 n=normalize(cross(dFdx(vV),dFdy(vV)));vec3 v=normalize(-vV);
            float f=pow(1.-abs(dot(n,v)),2.);
            vec3 ir=.5+.5*cos(6.2831*(vec3(0.,.33,.67)+f*1.1+n.x*.35+n.y*.22+dot(vV,vec3(.07,.11,.04))+uT*.025));
            ir=mix(ir,uA*1.2+.1,.3);
            float l=.55+.45*max(dot(n,normalize(vec3(.4,.8,.5))),0.);
            vec3 c=ir*l*(.75+.25*smoothstep(-3.,3.,vW.y))+uGlow*pow(f,2.)*.7+uWarm*pow(max(dot(reflect(-v,n),normalize(vec3(-.6,.3,.7))),0.),18.)*.9;
            c=mix(c,uDeep*2.,.12);
            gl_FragColor=vec4(c,1.);}`,
      });
      const R = rng(7), shapes = [], geos = [new T.OctahedronGeometry(1, 0), new T.IcosahedronGeometry(1, 0), new T.OctahedronGeometry(1, 0)];
      const spots = [[-4.6, 1.7, -1, 1.15], [3.9, 2.3, -2.5, .95], [5.2, -1.6, 0, 1.3], [-2.8, -2.4, 1, .8], [.6, .4, -4, 1.6], [-6.6, -.6, -5, 1.05], [7.6, .9, -6, 1], [-.9, 3.4, -6.5, .7], [1.9, -3.2, -3, .6]];
      for (const [x, y, z, s] of spots) {
        const g = geos[Math.floor(R() * 3)], m = new T.Mesh(g, mat);
        m.position.set(x, y, z); m.scale.set(s, s * (g.type === 'OctahedronGeometry' ? 1.6 : 1), s);
        m.rotation.set(R() * 3, R() * 3, R() * 3);
        m.userData = { y, ph: R() * 6.28, rs: (R() - .5) * .25, bob: .25 + R() * .3 };
        scene.add(m); shapes.push(m);
      }
      // Yükselen ışık tozları
      const N = 260, pos = new Float32Array(N * 3), seed = new Float32Array(N);
      for (let i = 0; i < N; i++) { pos[i * 3] = (R() - .5) * 26; pos[i * 3 + 1] = (R() - .5) * 14; pos[i * 3 + 2] = -8 + R() * 14; seed[i] = R(); }
      const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pos, 3)); pg.setAttribute('seed', new T.BufferAttribute(seed, 1));
      const pts = new T.Points(pg, new T.ShaderMaterial({
        uniforms: { uT: U.uT, uC: { value: v3(T, P.glow) }, uS: { value: ctx.ps } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `uniform float uT,uS;attribute float seed;varying float vA;void main(){vec3 p=position;p.y=mod(p.y+7.+uT*(.12+seed*.2),14.)-7.;p.x+=sin(uT*.3+seed*20.)*.3;
          vec4 mv=modelViewMatrix*vec4(p,1.);gl_PointSize=uS*(4.+seed*7.)/-mv.z*6.;vA=(.25+.75*seed)*smoothstep(7.,5.,abs(p.y))*(.6+.4*sin(uT*1.5+seed*40.));gl_Position=projectionMatrix*mv;}`,
        fragmentShader: DOTF,
      }));
      pts.frustumCulled = false; scene.add(pts);
      return {
        scene, cam,
        update(t, p) {
          U.uT.value = t; U.uP.value.set(p.x, p.y);
          for (const m of shapes) { const d = m.userData; m.rotation.y += d.rs * .016; m.rotation.x += d.rs * .008; m.position.y = d.y + Math.sin(t * .35 + d.ph) * d.bob; }
          cam.position.x = p.x * .9; cam.position.y = -p.y * .6; cam.lookAt(0, 0, -2);
        },
        dispose() { geos.forEach((g) => g.dispose()); mat.dispose(); pg.dispose(); pts.material.dispose(); },
      };
    },
  });

  // ---- Dalga: üzerinden süzülerek geçilen ışık ızgaralı tepeler ----
  SCENES.push({
    id: 'dalga', n: 'Dalga', bg: '#160F2E',
    pal: { a: '#8A5CFF', deep: '#07061A', sky: '#1A1240', haze: '#C2457E', line: '#4FD6FF', sun: '#FFB36B' },
    make(T, ctx) {
      const P = ctx.pal, scene = new T.Scene(), cam = new T.PerspectiveCamera(55, ctx.aspect, .1, 120);
      cam.position.set(0, 2.4, 9);
      const U = { uT: { value: 0 }, uDay: { value: ctx.day }, uDeep: { value: v3(T, P.deep) }, uSky: { value: v3(T, P.sky) }, uHaze: { value: v3(T, P.haze) }, uLine: { value: v3(T, P.line) }, uSun: { value: v3(T, P.sun) }, uP: { value: new T.Vector2() }, uHor: { value: .5 } };
      scene.add(bgQuad(T, `precision highp float;varying vec2 vUv;uniform float uT,uDay,uHor;uniform vec3 uDeep,uSky,uHaze,uSun;uniform vec2 uP;${NOISE}
        void main(){float y=vUv.y-uHor;
          vec3 c=mix(uHaze*.9,uSky,smoothstep(0.,.35,y));c=mix(c,uDeep,smoothstep(.3,.6,y));
          vec2 s=vec2((vUv.x-.5-uP.x*.02)*1.8,y-.1);float d=length(s);
          float disk=smoothstep(.115,.108,d);
          c=mix(c,uSun*.85+vec3(.08),disk*.92*(.75+.25*smoothstep(-.1,.1,s.y+.05)));c+=uSun*exp(-d*6.5)*.38;
          c+=vec3(.9,.92,1.)*stars(vUv*vec2(260.,146.),.012,uT)*smoothstep(.05,.35,y)*.9;
          c=mix(c,c*1.5+vec3(.06,.05,.08),uDay*.4);
          c+=(h21(vUv*vec2(1733.,977.)+fract(uT))-.5)/255.;
          gl_FragColor=vec4(c,1.);}`, U));
      const g = new T.PlaneGeometry(80, 60, 200, 150); g.rotateX(-Math.PI / 2); g.translate(0, 0, -22);
      const mat = new T.ShaderMaterial({
        uniforms: U, extensions: { derivatives: true },
        vertexShader: `uniform float uT;varying vec2 vG;varying float vH;varying float vD;${NOISE}
          void main(){vec3 p=position;vec2 q=vec2(p.x,p.z-uT*1.6);
            float val=smoothstep(1.2,9.,abs(p.x));float h=(fbm(q*.09)*4.6-1.2)*val+fbm3(q*.4)*.35*val;
            p.y=h;vG=q*.9;vH=h;vec4 mv=modelViewMatrix*vec4(p,1.);vD=-mv.z;gl_Position=projectionMatrix*mv;}`,
        fragmentShader: `precision highp float;varying vec2 vG;varying float vH;varying float vD;uniform vec3 uDeep,uHaze,uLine,uSky;uniform float uDay;
          void main(){vec2 w=fwidth(vG);vec2 g=abs(fract(vG-.5)-.5)/max(w,1e-4);float l=1.-min(min(g.x,g.y),1.);
            float fade=1.-smoothstep(10.,55.,vD);
            vec3 lc=mix(uLine,uHaze*1.3,smoothstep(.5,3.5,vH));
            vec3 c=uDeep*1.2+lc*l*(.35+.65*fade)+lc*.05*smoothstep(0.,3.,vH);
            c=mix(c,mix(uHaze*.9,uSky,.3),smoothstep(18.,58.,vD));
            gl_FragColor=vec4(c*(1.+uDay*.25),1.);}`,
      });
      const m = new T.Mesh(g, mat); m.frustumCulled = false; scene.add(m);
      const look = new T.Vector3(), hor = new T.Vector3();
      return {
        scene, cam,
        update(t, p) {
          U.uT.value = t; U.uP.value.set(p.x, p.y);
          cam.position.x = p.x * 1.2; cam.position.y = 2.4 - p.y * .5; look.set(p.x * .4, 1.3, -20); cam.lookAt(look);
          // Gök çizgisi ufukla hizalı olsun: uzak bir noktanın ekrandaki yüksekliği
          hor.set(0, 0, -78).project(cam); U.uHor.value = Math.min(.9, Math.max(.1, hor.y * .5 + .5));
        },
        dispose() { g.dispose(); mat.dispose(); },
      };
    },
  });

  // ---- Yörünge: halkalı gezegen, halkadaki taneler gerçek yörünge hızlarıyla döner ----
  SCENES.push({
    id: 'yorunge', n: 'Yörünge', bg: '#05060F',
    pal: { a: '#D98A4E', p1: '#E2B07A', p2: '#9C5B3B', p3: '#F3DEC0', air: '#7FB2FF', ring: '#E9D3B0' },
    make(T, ctx) {
      const P = ctx.pal, scene = new T.Scene(), cam = new T.PerspectiveCamera(38, ctx.aspect, .1, 400);
      const U = { uT: { value: 0 }, uP1: { value: v3(T, P.p1) }, uP2: { value: v3(T, P.p2) }, uP3: { value: v3(T, P.p3) }, uAir: { value: v3(T, P.air) }, uL: { value: new T.Vector3(-.75, .35, .55).normalize() } };
      scene.add(bgQuad(T, `precision highp float;varying vec2 vUv;uniform float uT;${NOISE}
        void main(){vec3 c=vec3(.006,.008,.02)+vec3(.03,.02,.06)*fbm3(vUv*3.+3.)*smoothstep(.9,.2,abs(vUv.y-.55-.2*vUv.x));gl_FragColor=vec4(c,1.);}`, {}));
      const R = rng(11);
      // Yıldızlar
      const SN = 1600, sp = new Float32Array(SN * 3), ss = new Float32Array(SN);
      for (let i = 0; i < SN; i++) { const u = R() * 2 - 1, a = R() * 6.283, r = 150; sp[i * 3] = r * Math.sqrt(1 - u * u) * Math.cos(a); sp[i * 3 + 1] = r * u; sp[i * 3 + 2] = r * Math.sqrt(1 - u * u) * Math.sin(a); ss[i] = R(); }
      const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(sp, 3)); sg.setAttribute('seed', new T.BufferAttribute(ss, 1));
      const stars = new T.Points(sg, new T.ShaderMaterial({
        uniforms: { uT: U.uT, uC: { value: new T.Vector3(.85, .9, 1) }, uS: { value: ctx.ps } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `uniform float uT,uS;attribute float seed;varying float vA;void main(){vec4 mv=modelViewMatrix*vec4(position,1.);gl_PointSize=uS*(1.+pow(seed,6.)*3.5);vA=(.25+.75*pow(seed,3.))*(.75+.25*sin(uT*(1.+seed*2.)+seed*80.));gl_Position=projectionMatrix*mv;}`,
        fragmentShader: DOTF,
      }));
      stars.frustumCulled = false; scene.add(stars);
      const world = new T.Group(); world.rotation.z = .38; world.rotation.x = .08; scene.add(world);
      // Gezegen
      const pg = new T.SphereGeometry(2.4, 128, 96);
      const pm = new T.ShaderMaterial({
        uniforms: U,
        vertexShader: `varying vec3 vN;varying vec3 vP;varying vec3 vV;void main(){vN=normalize(normalMatrix*normal);vP=position;vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
        fragmentShader: `precision highp float;varying vec3 vN;varying vec3 vP;varying vec3 vV;uniform float uT;uniform vec3 uP1,uP2,uP3,uAir,uL;${NOISE}
          void main(){vec3 n=normalize(vN);float lat=vP.y/2.4;float lon=atan(vP.z,vP.x);
            float w=fbm(vec2(lon*2.+uT*.01,lat*6.))*.35;float b=lat*7.+w*3.+fbm3(vec2(lon*6.-uT*.02,lat*30.))*.4;
            vec3 c=mix(uP1,uP2,.5+.5*sin(b*3.1));c=mix(c,uP3,smoothstep(.55,.95,.5+.5*sin(b*1.7+1.)));
            float st=exp(-pow((lat+.22)*14.,2.))*exp(-pow(mod(lon+uT*.004,6.283)-2.,2.)*2.);c=mix(c,uP2*1.2,st*.7);
            float d=dot(n,uL);float li=smoothstep(-.15,.6,d);
            float f=pow(1.-max(dot(n,normalize(vV)),0.),3.);
            vec3 col=c*li*1.15+uAir*f*smoothstep(-.3,.4,d)*.6;
            gl_FragColor=vec4(col,1.);}`,
      });
      const planet = new T.Mesh(pg, pm); world.add(planet);
      // Atmosfer
      const ag = new T.SphereGeometry(2.62, 64, 48);
      const am = new T.ShaderMaterial({
        uniforms: U, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.BackSide,
        vertexShader: `varying vec3 vN;varying vec3 vV;void main(){vN=normalize(normalMatrix*normal);vec4 mv=modelViewMatrix*vec4(position,1.);vV=-mv.xyz;gl_Position=projectionMatrix*mv;}`,
        fragmentShader: `precision highp float;varying vec3 vN;varying vec3 vV;uniform vec3 uAir,uL;void main(){float f=pow(max(dot(normalize(vN),normalize(-vV)),0.),3.5);float d=smoothstep(-.4,.5,dot(normalize(vN),uL));gl_FragColor=vec4(uAir*f*d*.9,1.);}`,
      });
      world.add(new T.Mesh(ag, am));
      // Halka: her tane kendi yarıçapına göre döner (iç taneler daha hızlı)
      const RN = 14000, rp = new Float32Array(RN * 3), rs = new Float32Array(RN);
      for (let i = 0; i < RN; i++) {
        let r = 3.3 + Math.pow(R(), .8) * 2.6; if (r > 4.55 && r < 4.72) r += .25; // Boşluk
        rp[i * 3] = r; rp[i * 3 + 1] = R() * 6.283; rp[i * 3 + 2] = (R() - .5) * .05; rs[i] = R();
      }
      const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.BufferAttribute(rp, 3)); rg.setAttribute('seed', new T.BufferAttribute(rs, 1));
      const rm = new T.ShaderMaterial({
        uniforms: { uT: U.uT, uC: { value: v3(T, P.ring) }, uS: { value: ctx.ps }, uL: U.uL }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
        vertexShader: `uniform float uT,uS;uniform vec3 uL;attribute float seed;varying float vA;void main(){float r=position.x;float a=position.y+uT*1.1/pow(r,1.5);
          vec3 p=vec3(cos(a)*r,position.z,sin(a)*r);vec4 mv=modelViewMatrix*vec4(p,1.);
          vec3 wp=(modelMatrix*vec4(p,1.)).xyz;vec3 wl=normalize(uL);float sh=1.;
          float t=dot(wp,wl);vec3 cl=wp-wl*t;if(t<0.&&length(cl)<2.4)sh=.12;
          gl_PointSize=uS*(1.2+seed*1.8)*18./-mv.z;vA=(.35+.65*seed)*sh*(.65+.35*sin(r*9.));gl_Position=projectionMatrix*mv;}`,
        fragmentShader: DOTF,
      });
      const ring = new T.Points(rg, rm); ring.frustumCulled = false; world.add(ring);
      // Halkanın yarı saydam gövdesi (taneler arasında boşluk kalmasın)
      const bg2 = new T.RingGeometry(3.25, 6, 192, 1); bg2.rotateX(-Math.PI / 2);
      const bm = new T.ShaderMaterial({
        uniforms: { uC: { value: v3(T, P.ring) }, uL: U.uL }, transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
        vertexShader: `varying vec3 vP;varying vec3 vW;void main(){vP=position;vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `precision highp float;varying vec3 vP;varying vec3 vW;uniform vec3 uC,uL;${NOISE}void main(){float r=length(vP.xz);
          float a=smoothstep(3.25,3.6,r)*smoothstep(6.,5.4,r)*(1.-smoothstep(.0,.08,.09-abs(r-4.68)))*(.45+.55*vn(vec2(r*14.,.5)));
          vec3 wl=normalize(uL);float t=dot(vW,wl);float sh=(t<0.&&length(vW-wl*t)<2.4)?.15:1.;
          gl_FragColor=vec4(uC*a*.16*sh,1.);}`,
      });
      world.add(new T.Mesh(bg2, bm));
      return {
        scene, cam,
        update(t, p) {
          U.uT.value = t; planet.rotation.y = t * .03;
          cam.position.set(1.2 + p.x * 1.4, 1.6 - p.y * 1, 15.5); cam.lookAt(1.6 + p.x * .3, .1, 0);
          stars.rotation.y = t * .002;
        },
        dispose() { [sg, pg, ag, rg, bg2].forEach((x) => x.dispose()); [stars.material, pm, am, rm, bm].forEach((x) => x.dispose()); },
      };
    },
  });

  // ---- Kutup: dağların ve gölün üstünde dalgalanan kuzey ışıkları ----
  SCENES.push({
    id: 'kutup', n: 'Kutup', bg: '#06101C',
    pal: { a: '#3FE0A0', sky: '#030812', low: '#123049', aur2: '#2FB4FF', aur3: '#B26BFF' },
    make(T, ctx) {
      const P = ctx.pal, scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      const U = { uT: { value: 0 }, uP: { value: new T.Vector2() }, uAsp: { value: ctx.aspect }, uA: { value: v3(T, P.a) }, uSky: { value: v3(T, P.sky) }, uLow: { value: v3(T, P.low) }, uA2: { value: v3(T, P.aur2) }, uA3: { value: v3(T, P.aur3) } };
      scene.add(bgQuad(T, `precision highp float;varying vec2 vUv;uniform float uT,uAsp;uniform vec2 uP;uniform vec3 uA,uSky,uLow,uA2,uA3;${NOISE}
        float ridge(float x,float o,float a,float s){return o+a*fbm3(vec2(x*s,o*9.))+a*.3*vn(vec2(x*s*6.,o));}
        vec3 sky(vec2 u){vec3 c=mix(uLow,uSky,smoothstep(.12,.8,u.y));
          c+=vec3(.9,.95,1.)*stars(u*vec2(170.*uAsp,170.),.03,uT)*smoothstep(.25,.6,u.y);
          float x=u.x*uAsp;
          for(int i=0;i<3;i++){float fi=float(i);
            float base=.44+fi*.07+.1*fbm3(vec2(x*.6+uT*.022+fi*3.1,fi*1.3+uT*.008));
            float d=u.y-base;float k=d>0.?exp(-d*(4.5+fi*2.5)):exp(-d*d*500.);
            float w=fbm3(vec2(x*1.4+fi,uT*.07+fi));
            float rays=pow(fbm3(vec2(x*26.+w*7.+fi*7.,uT*.28)),2.)*2.6;
            vec3 ac=mix(uA,i==0?uA2:uA3,smoothstep(.0,.3,d)+fi*.15);
            c+=ac*k*rays*(.95-fi*.28)*(.8+.2*sin(uT*.35+fi*2.));}
          return c;}
        vec3 land(vec2 u,vec3 c,float x){
          float r1=ridge(x+uP.x*.04,.27,.13,.75),r2=ridge(x+uP.x*.08+4.,.2,.07,1.5);
          vec3 far=mix(uLow,uSky,.35)*.75+uA*.04;
          if(u.y<r1)c=mix(far,far*.6,smoothstep(r1,r1-.12,u.y))+uA*exp(-(r1-u.y)*90.)*.12;
          if(u.y<r2)c=uSky*.5+uA*exp(-(r2-u.y)*120.)*.05;
          return c;}
        void main(){vec2 u=vUv;vec2 sp=u+vec2(uP.x*.01,-uP.y*.008);float lake=.165;vec3 c;float x=u.x*uAsp;
          if(u.y>lake){c=land(u,sky(sp),x);}
          else{float dy=lake-u.y;vec2 ru=vec2(sp.x+.003*sin(u.y*260.+uT*1.3)*smoothstep(0.,.12,dy),lake+dy*2.4);
            c=land(ru,sky(ru),ru.x*uAsp)*.5;c*=1.-smoothstep(0.,.17,dy)*.6;c+=uA*.015;}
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
