/* Hama OS'un ana ekranı: televizyon için; kumanda, oyun kolu, klavye, fare ve dokunmatikle kullanılır. Uygulamalar kabuğun
   pencereleridir ve tam ekran açılır. Kabukla bağlantısı yalnızca "S" nesnesidir (index.html, tvEnter).
   Ölçü birimi --u: ekranın genişliğinin 1/128'i ya da yüksekliğinin 1/80'i, hangisi küçükse. */
(function () {
  'use strict';
  const CSS = `
#tv{--u:min(calc(100vw/128),calc(100vh/72));--e:cubic-bezier(.16,1,.3,1);--sel:rgba(255,255,255,.16);--w:25;position:absolute;inset:0;z-index:8;display:none;overflow:hidden;color:#fff;background:var(--b0);font-size:calc(1.7*var(--u));line-height:1.35;user-select:none}
@media (orientation:portrait){#tv,#tvs,#tvc,#tvp{--u:min(calc(100vw/50),calc(100vh/92))!important}#tv{--w:0}}
body.tvos #tv{display:block}
#tv button,#tvs button{font:inherit;color:inherit;background:none;border:0;padding:0;text-align:left;cursor:pointer}
#tv svg,#tvs svg,#tvc svg{display:block;width:100%;height:100%}
#tvs *{border-radius:calc(.3*var(--u))}#tvs .pan,#tvs .dim{border-radius:0}
.htv-side{position:absolute;left:0;top:0;bottom:0;width:calc(var(--w)*var(--u));box-sizing:border-box;background:rgba(0,0,0,.2);padding:calc(3.2*var(--u)) calc(1.8*var(--u)) calc(2.2*var(--u));display:flex;flex-direction:column;z-index:2}
.htv-clk{font-weight:300;font-size:calc(3.9*var(--u));line-height:1.2;font-variant-numeric:tabular-nums;padding:0 calc(1.7*var(--u)) calc(2.6*var(--u));white-space:nowrap}
.htv-side nav{display:flex;flex-direction:column;gap:calc(.4*var(--u));flex:1}
#tv .htv-side nav button{display:flex;align-items:center;gap:calc(.9*var(--u));font-size:calc(1.95*var(--u));padding:calc(1.2*var(--u)) calc(1.7*var(--u));border-radius:calc(.3*var(--u));color:rgba(255,255,255,.72);transition:background-color .16s,color .16s;white-space:nowrap}
#tv .htv-side nav button.on{color:#fff;font-weight:500;background:rgba(255,255,255,.09)}#tv .htv-side nav button.f{color:#fff;background:var(--sel)}
#tv .htv-side nav .mn{margin-top:auto}.htv-side nav .mn span{flex:1}.htv-side nav i{width:calc(2*var(--u));height:calc(2*var(--u));flex:none}
.htv-main{position:absolute;left:calc(var(--w)*var(--u));right:0;top:0;bottom:calc(6*var(--u));overflow:hidden auto;scrollbar-width:none;touch-action:pan-y;overscroll-behavior:none}
.htv-rows{position:relative;padding:calc(3.4*var(--u)) calc(4*var(--u)) calc(2*var(--u)) calc(3.6*var(--u))}
.htv-lab{font-size:calc(2.2*var(--u));font-weight:500;padding:0 calc(1.4*var(--u));margin:0 0 calc(1.4*var(--u));white-space:nowrap}.htv-g+.htv-lab{margin-top:calc(2.6*var(--u))}
.htv-g{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:calc(1.2*var(--u))}
/* Seçimin zemini tektir ve kutudan kutuya kayar */
.htv-sel{position:absolute;left:0;top:0;border-radius:calc(.3*var(--u));background:var(--sel);opacity:0;transition:transform .2s var(--e),width .2s var(--e),height .2s var(--e),opacity .16s}
#tv.grid .htv-sel{opacity:1}
#tv .htv-t{position:relative;height:calc(17.4*var(--u));display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(1.5*var(--u));border-radius:calc(.3*var(--u));outline:none;transition:opacity .12s}
.htv-t .ic{position:relative;width:calc(8.6*var(--u));height:calc(8.6*var(--u));flex:none;transition:transform .2s var(--e)}
.htv-t.box .ic{width:calc(10*var(--u));height:calc(10*var(--u));border-radius:calc(.3*var(--u));overflow:hidden;background:rgba(255,255,255,.1) center/cover}.htv-t.box.vid .ic{width:calc(16.2*var(--u));height:calc(9.1*var(--u))}.htv-t.box:not(.vid):not(.cv) .ic{background:none;overflow:visible}
.htv-t .ic>svg,.htv-t .ic>img{position:absolute;inset:0;width:100%;height:100%}.htv-t.vid .ic>svg{inset:30%;width:40%;height:40%}
.htv-t.press .ic{transform:scale(.96)!important;transition-duration:.08s}
.htv-t .tn{font-size:calc(1.75*var(--u));line-height:1.3;max-width:92%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:rgba(255,255,255,.86);transition:color .16s}#tv.grid .htv-t.f .tn{color:#fff}
.htv-t .run{position:absolute;left:50%;bottom:calc(.9*var(--u));width:calc(2.4*var(--u));margin-left:calc(-1.2*var(--u));height:calc(.4*var(--u));border-radius:calc(.2*var(--u));background:#fff;opacity:0}.htv-t.open .run{opacity:.85}
.htv-t .pr{position:absolute;left:0;bottom:0;height:calc(.6*var(--u));width:100%;background:#fff;transform:scaleX(0);transform-origin:0 0}
.htv-foot{position:absolute;left:calc(var(--w)*var(--u));right:0;bottom:0;height:calc(6*var(--u));box-sizing:border-box;padding:0 calc(5.4*var(--u)) 0 calc(5*var(--u));display:flex;align-items:center;gap:calc(3*var(--u))}
/* Arka plan: koyu düz renk üstünde aynı tonda büyük bir şekil. Rengi ve simgesi seçili uygulamadan gelir ya da Ayarlar'dan sabitlenir */
.htv-bg{position:absolute;inset:0;z-index:0;pointer-events:none}.htv-bg i{position:absolute;inset:0;opacity:0;overflow:hidden;transition:opacity .45s linear}#tv .htv-bg i svg{position:absolute;right:calc(-13*var(--u));bottom:calc(-15*var(--u));width:calc(78*var(--u));height:calc(78*var(--u));color:#fff;opacity:.06}#tv .htv-bg>svg{position:absolute;inset:0;z-index:2;width:100%;height:100%}.htv-main,.htv-foot{z-index:1}
.htv-info{flex:1;min-width:0;font-size:calc(1.75*var(--u));color:rgba(255,255,255,.72);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.htv-hint{display:flex;gap:calc(2.4*var(--u));flex:none}
#tv .htv-hint button{display:flex;align-items:center;gap:calc(.8*var(--u));font-size:calc(1.6*var(--u));padding:calc(.4*var(--u)) 0;white-space:nowrap;color:#DDE3E6}
.htv-hint kbd{font:500 calc(1.35*var(--u))/1 inherit;font-family:inherit;min-width:calc(2.5*var(--u));height:calc(2.5*var(--u));display:grid;place-items:center;padding:0 calc(.6*var(--u));border-radius:calc(.3*var(--u));background:rgba(255,255,255,.17);color:#fff;border:0;box-shadow:none;box-sizing:border-box}
.htv-hint.dok{gap:calc(1.4*var(--u))}.htv-hint.dok kbd{display:none}#tv .htv-hint.dok button{background:rgba(255,255,255,.12);border-radius:calc(.3*var(--u));padding:calc(.9*var(--u)) calc(1.8*var(--u))}
/* Dik ekranda bölümler üste geçer */
@media (orientation:portrait){.htv-side{right:0;bottom:auto;width:auto;height:calc(15*var(--u));padding:calc(2*var(--u)) calc(1.6*var(--u)) 0}.htv-clk{font-size:calc(3*var(--u));padding-bottom:calc(1*var(--u))}.htv-side nav{flex-direction:row;flex:none;align-items:center}#tv .htv-side nav button{padding:calc(1*var(--u)) calc(1*var(--u));font-size:calc(1.75*var(--u))}#tv .htv-side nav .mn{margin:0 0 0 auto}.htv-side nav .mn span{display:none}.htv-main{top:calc(15*var(--u))}.htv-g{grid-template-columns:repeat(3,minmax(0,1fr))}.htv-rows{padding-left:calc(1.6*var(--u));padding-right:calc(1.6*var(--u))}.htv-foot{padding:0 calc(2.6*var(--u))}}
/* Yandan gelen hızlı menü */
#tvs{--u:min(calc(100vw/128),calc(100vh/80));--e:cubic-bezier(.16,1,.3,1);position:absolute;inset:0;z-index:5700;visibility:hidden;transition:visibility 0s .42s;color:#fff}
#tvs.on{visibility:visible;transition:none}
#tvs .dim{position:absolute;inset:0;background:rgba(5,8,12,.6);opacity:0;transition:opacity .25s}#tvs.on .dim{opacity:1}
#tvs .pan{position:absolute;top:0;bottom:0;right:0;width:min(calc(42*var(--u)),92vw);background:var(--b1);transform:translateX(102%);transition:transform .42s var(--e);padding:calc(3*var(--u)) calc(2.4*var(--u));overflow:hidden auto;scrollbar-width:none;box-sizing:border-box}
#tvs.on .pan{transform:none}
#tvs h2{font-weight:300;font-size:calc(3.2*var(--u));line-height:1.2;margin:0 calc(1.4*var(--u)) calc(1.4*var(--u))}
#tvs .r{display:grid;grid-template-columns:calc(2.5*var(--u)) minmax(0,1fr) auto;align-items:center;gap:0 calc(1.6*var(--u));padding:calc(1.05*var(--u)) calc(1.3*var(--u));font-size:calc(1.85*var(--u));line-height:1.3;width:100%;box-sizing:border-box}
#tvs .r.f{background:rgba(255,255,255,.15)}
#tvs .r>i{width:calc(2.7*var(--u));height:calc(2.7*var(--u))}
#tvs .r>span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tvs .r small{display:block;font-size:calc(1.5*var(--u));color:rgba(255,255,255,.7);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#tvs .r em{font-style:normal;color:rgba(255,255,255,.7);font-size:calc(1.6*var(--u));font-variant-numeric:tabular-nums}
#tvs .r.na{opacity:.45}
#tvs .s{border-radius:calc(.25*var(--u))}#tvs .s b{border-radius:0}#tvs .s{grid-column:2/4;height:calc(.8*var(--u));background:rgba(255,255,255,.18);margin-top:calc(.6*var(--u));overflow:hidden}
#tvs .s b{display:block;height:100%;background:var(--fill);transform-origin:0 0;transition:transform .12s}
#tvs .sep{height:1px;background:rgba(255,255,255,.13);margin:calc(.8*var(--u)) calc(1.4*var(--u))}
#tvs .sw{width:calc(4.4*var(--u));height:calc(2.4*var(--u));background:rgba(255,255,255,.26);position:relative;transition:background .15s;display:block}#tvs .sw,#tvs .sw::after{border-radius:calc(1.2*var(--u))}#tvs .sw::after{content:"";position:absolute;left:calc(.3*var(--u));top:calc(.3*var(--u));width:calc(1.8*var(--u));height:calc(1.8*var(--u));background:#fff;transition:transform .18s var(--e)}
#tvs .sw.on{background:var(--fill)}#tvs .sw.on::after{transform:translateX(calc(2*var(--u)))}
/* Uygulama ikonunun içinden açılır: ikon ortaya gider, arkasındaki yüzey ekranı kaplar, uygulama hazır olunca kalkar */
#tvc{position:absolute;inset:0;z-index:5600;visibility:hidden;overflow:hidden;contain:strict}
#tvc{background:#1C2125}.htv-cark{position:absolute;inset:0;margin:auto;width:17%;height:17%;box-sizing:border-box;border-radius:50%;border:.5vmin solid rgba(134,142,148,.3);border-top-color:#868E94;animation:htvc .8s linear infinite,htvb .15s .55s backwards}@keyframes htvc{to{rotate:360deg}}@keyframes htvb{from{opacity:0}}#tvc>div{position:absolute;left:0;top:0;transform-origin:0 0}
/* Oyun kolu imleci */
#tvp{--u:min(calc(100vw/128),calc(100vh/80));position:absolute;left:0;top:0;width:calc(3*var(--u));height:calc(3*var(--u));z-index:99996;pointer-events:none;display:none;will-change:transform}
#tvp svg{width:100%;height:100%;display:block;filter:drop-shadow(0 1px 2px rgba(0,0,0,.5))}
/* Köşeler hafif yumuşak: kutu ve düğmelerde 6-8 px. Yuvarlak simge düğmeleri de aynı köşeyi alır */
body.tvos{--r:4px;--r-s:3px;--r-m:4px;--r-x:3px;--barh:0px}
body.tvos .bar{transform:translateY(110%);visibility:hidden;transition:transform .45s cubic-bezier(.2,.85,.2,1),visibility 0s .45s}body.tvos.bar-top .bar{transform:translateY(-110%)}
body.tvos :is(.bb,.ped,.ppx,.mic,.dvx,.wgx,.atc-x,.atc-r button,.atc-acts i,.mcd button,.hv-chip .x,.hv-ib,.mz-fv,.secsh,.ckr-ic,.ico,.tx,.bsec,.ck-days button,.tv-days button,.tv-day .n){border-radius:3px!important}
/* Doğası gereği yuvarlak olanlar yuvarlak kalır: deklanşör, kayıt noktası, oynat düğmesi, telefon tuşları, kişi resimleri, satranç işaretleri */
body.tvos :is(#lock,#fam,#atn,#toast,.win) :is(.camshut,.camshut i,.camb,.camrec i,.pp,.ck-play,.ck-x,.ph-key,.ph-call,.ph-av,.avatar,.av,.atc-av,.sk-knob,.prdot,.ch-turn i,.ch-think,.badge),body.tvos :is(#lock,.win) .ch-sq:is(.dot,.cap)::after,body.tvos :is(#lock,.win) .mz-ar .cv,body.tvos #recInd i{border-radius:50%!important}
body.tvos :is(#lock,.win) .cam.recording .camshut i{border-radius:3px!important}
body.tvos :is(#lock,.win) :is(.kc,.kt-slot){border-radius:3px!important}
/* Anahtarlar yuvarlak; kaydırıcılar sade, köşesi hafif yumuşak */
body.tvos .sw,body.tvos .sw::after,body.tvos .sw::before{border-radius:99px!important}
body.tvos .win input[type=range]::-webkit-slider-thumb{width:8px;height:24px;border-radius:3px;box-shadow:0 1px 3px rgba(0,0,0,.35);background:#fff}body.tvos .win input[type=range]{border-radius:4px}
body.tvos .win .wt>svg{width:24px;height:24px;flex:none}
/* Pencere örtünün altında bir anda hazır olur: saydamlığı da ayrıca geçişe girince örtü kalkarken ana ekran bir an araya karışıyordu */body.tvgrow .win{opacity:0!important}:where(body.tvos) .win{transition:transform .28s cubic-bezier(.16,1,.3,1),visibility 0s}
#tvf{position:fixed;left:0;top:0;z-index:99995;pointer-events:none;display:none;border-radius:4px;background:rgba(255,255,255,.2);transition:opacity .6s,transform .26s cubic-bezier(.16,1,.3,1),width .26s cubic-bezier(.16,1,.3,1),height .26s cubic-bezier(.16,1,.3,1)}#tvf.acik{background:rgba(23,24,25,.13)}
body.noanim #tvf,#tvf.now{transition:none}#tvf.idle{opacity:0}
.htv-t video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
body.tvos .win .wt{height:48px;padding:0 0 0 14px;gap:10px;box-shadow:none}
body.tvos .win .wt button.mx,body.tvos .win .wt button.mn{display:none}
body.tvos .win .wt button.x{width:48px;height:48px}
.wt .tvb{display:none}
body.tvos .win .wt .tvb{display:flex;align-items:center;gap:9px;width:auto;height:48px;margin:0 6px 0 -14px;padding:0 16px 0 14px;font:inherit;font-size:14px;color:inherit;flex:none;order:-1}
body.tvos .win.wbrowser .wt{padding-left:0}body.tvos .win.wbrowser .wt .tvb{margin-left:0}
.wt .tvb svg{width:16px;height:16px}
body.tvos .win>.rz{display:none}
body.tvos .vplay{position:absolute;inset:0;padding:0}body.tvos .vplay video{width:100%;height:100%;max-width:none;max-height:none;object-fit:contain}
body.tvos .win:is(.wplayer,.wyt) .wt{position:absolute;left:0;right:0;top:0;z-index:3;opacity:0;pointer-events:none;transition:opacity .25s}body.tvos.tvmv .win:is(.wplayer,.wyt) .wt{opacity:1;pointer-events:auto}body.tvos .win.wyt.whata .wt{opacity:1;pointer-events:auto}body.tvos:not(.tvmv) .win.wplayer{cursor:none}
/* ---- Şerit düzeni (açık): arkada fotoğraf, ortada yayın karesi, altta boydan boya uygulama şeridi ---- */
.htv-ph,.htv-tv,.htv-st{display:none}
body.tvserit[data-theme=acik] :is(#tv,#tvc){--logo:#1B2226}
#tv.serit{--w:0;--sel:var(--ps);--sh:15.8;--en:15.4;color:var(--pi);background:#C9DBE6}
#tv.serit .htv-side,#tv.serit .htv-bg,#tv.serit .htv-lab{display:none}
#tv.serit .htv-ph{display:block;position:absolute;inset:0}.htv-ph i{position:absolute;inset:0;background:center/cover no-repeat;opacity:0;transition:opacity .9s linear}.htv-ph i.on{opacity:1}
#tv.serit .htv-main{left:0;right:calc(var(--en)*var(--u));top:auto;bottom:0;height:calc(var(--sh)*var(--u));overflow:auto hidden;touch-action:pan-x;background:var(--panb);transition:transform .36s cubic-bezier(.22,1,.36,1)}
#tv.serit .htv-rows{display:inline-block;vertical-align:top;padding:calc(1*var(--u)) calc(1.8*var(--u)) 0}
#tv.serit .htv-g{display:flex;gap:calc(.6*var(--u))}
#tv.serit .htv-t{width:calc(17*var(--u));height:calc(13.8*var(--u));padding:calc(.8*var(--u)) 0 0;box-sizing:border-box;justify-content:flex-start;flex:none;gap:calc(.7*var(--u))}#tv.serit .htv-t:not(.box) .ic{width:calc(15.4*var(--u));height:calc(8.7*var(--u));border-radius:calc(.3*var(--u));overflow:hidden}
/* Uygulamanın yüzü: kendi renginde geniş dikdörtgen, ortasında işareti */
.htv-yuz{position:absolute;inset:0;overflow:hidden}#tv .htv-yuz svg,#tvc .htv-yuz svg{position:absolute;left:50%;top:50%;width:auto;height:50%;aspect-ratio:1;transform:translate(-50%,-50%)}#tv .htv-yuz.dl svg,#tvc .htv-yuz.dl svg{height:122%}#tv .htv-yuz.rs svg,#tvc .htv-yuz.rs svg{height:104%}#tvc .htv-yuz{inset:22% 0;border-radius:calc(.3*var(--u))}
body.tvserit:not([data-theme=acik]) .htv-yuz::after{content:"";position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 0 0 1px rgba(255,255,255,.07)}#tv.serit .htv-t .ic .htv-yuz{border-radius:inherit}#tv.serit .htv-t.yok .ic{opacity:.42}
/* Taşınan ikon: hafifçe yukarı kalkar, iki yanında oklar durur; büyümez */
#tv.serit.tasi .htv-sel{opacity:0!important}#tv.serit .htv-t.tas{z-index:3;background:var(--sel);border-radius:calc(.3*var(--u))}#tv.serit .htv-t.tas .ic{transform:translateY(calc(-.45*var(--u)))}
#tv.serit .htv-t.tas::before,#tv.serit .htv-t.tas::after{content:"";position:absolute;top:calc(4.2*var(--u));width:calc(.55*var(--u));height:calc(1.2*var(--u));background:var(--pi);clip-path:polygon(100% 0,100% 100%,0 50%)}#tv.serit .htv-t.tas::before{left:calc(.12*var(--u))}#tv.serit .htv-t.tas::after{right:calc(.12*var(--u));clip-path:polygon(0 0,0 100%,100% 50%)}
#tv.serit .htv-t.tas.ilk::before,#tv.serit .htv-t.tas.son::after{opacity:.2}
#tv.serit .htv-t .tn,#tv.serit.grid .htv-t.f .tn{color:var(--pi)}
#tv.serit .htv-t .run{background:var(--pi);bottom:0;height:calc(.3*var(--u))}
#tv.serit .htv-foot{display:none}
/* Barın en sağı: hep duran "..." düğmesi, altında saat */
.htv-end{display:none}#tv.serit .htv-end{display:block;position:absolute;z-index:1;right:0;bottom:0;width:calc(var(--en)*var(--u));height:calc(var(--sh)*var(--u));background:var(--panb);transition:transform .36s cubic-bezier(.22,1,.36,1)}
.htv-end::before{content:"";position:absolute;left:0;top:calc(2.6*var(--u));bottom:calc(2.6*var(--u));width:1px;background:var(--pl)}
#tv .htv-dots{position:absolute;left:calc(1.2*var(--u));top:calc(1*var(--u));width:calc(13*var(--u));height:calc(13.8*var(--u));padding:calc(.8*var(--u)) 0 0;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;gap:calc(.7*var(--u));border-radius:calc(.3*var(--u));outline:none}#tv .htv-dots.f{background:var(--ps)}
.htv-dots b{width:calc(10.4*var(--u));height:calc(8.7*var(--u));border-radius:calc(.3*var(--u));background:var(--pl);display:flex;align-items:center;justify-content:center;gap:calc(.75*var(--u))}.htv-dots.f b{background:var(--pan)}.htv-dots b i{width:calc(.95*var(--u));height:calc(.95*var(--u));border-radius:50%;background:var(--pi)}
#tv.serit .htv-st{display:flex;align-items:center;gap:calc(.6*var(--u));font-size:calc(1.75*var(--u));line-height:1.3;font-variant-numeric:tabular-nums}.htv-st i{width:calc(1.7*var(--u));height:calc(1.7*var(--u))}
/* Uygulama açıkken aynı bar alttan çekilir; kapalıyken yalnızca küçük bir çentik durur */
#tv.serit.cek{z-index:5650;background:none;pointer-events:none}#tv.serit.cek :is(.htv-ph,.htv-tv){display:none}#tv.cek :is(.htv-main,.htv-end){pointer-events:auto}
#tv.serit:is(.cek,.tam):not(.acik) :is(.htv-main,.htv-end){transform:translateY(100%)}#tv.serit.tam :is(.htv-main,.htv-end){z-index:4}
#tvn{position:absolute;left:0;right:0;bottom:0;height:10px;z-index:5640;display:none;cursor:pointer;touch-action:none;background:var(--panb);transition:opacity .25s}#tvn::before{content:"";position:absolute;left:0;right:0;top:-10px;height:10px}#tvn::after{content:"";position:absolute;left:50%;top:3px;width:88px;height:3px;margin-left:-44px;border-radius:2px;background:#98A2A8}
body.tvcen #tvn{display:block}body:not(.tvcm) #tvn.vid{opacity:0;pointer-events:none}body.tvserit{--barh:0px}
/* Uygulama ekranın en altına kadar iner: saydam çizginin ve barın altında uygulamanın kendisi görünür. Hama uygulamalarında son 10 piksel boş bırakılır, yazı çizginin altında kalmaz */
body.tvserit .win.max:not(.wyt,.wplayer)>.wb:not(:has(webview)){border-bottom:10px solid transparent}
:is(#tvn,#osd)[popover]{margin:0;border:0;padding:0;overflow:visible}#tvn[popover]{inset:auto 0 0 0;width:auto;pointer-events:none}#osd[popover]{padding:0 max(32px,calc(50% - 300px))}
#tvd{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;border:0;padding:0;background:none;overflow:hidden;outline:none}#tvd::backdrop{background:none}#tv .htv-main{outline:none}
#tv.serit .htv-tv{--g:calc(2.6*var(--u));display:block;position:absolute;z-index:1;top:var(--g);height:calc(100% - var(--sh)*var(--u) - 2*var(--g));left:var(--g);width:calc(100% - 2*var(--g));overflow:hidden;outline:none;background:rgba(24,31,36,.72);color:#fff;border-radius:calc(.3*var(--u));transition:scale .26s cubic-bezier(.16,1,.3,1),width .42s cubic-bezier(.16,1,.3,1),height .42s cubic-bezier(.16,1,.3,1),top .42s cubic-bezier(.16,1,.3,1),left .42s cubic-bezier(.16,1,.3,1)}
#tv.serit .htv-tv.f{scale:1.01}#tv.serit .htv-sel{transition:opacity .1s}#tv.serit .htv-t .ic{transition:transform .26s var(--e)}
.htv-tv video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;opacity:0}.htv-tv.play video.on{opacity:1}
.htv-tv .ns{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:calc(.5*var(--u));text-align:center}.htv-tv.play .ns{display:none}
.htv-tv .ns b{font-weight:400;font-size:calc(1.9*var(--u));line-height:1.25;color:rgba(255,255,255,.55)}.htv-tv .ns small{font-size:calc(1.6*var(--u));color:rgba(255,255,255,.55);max-width:80%}#tv:not(.tam) .htv-tv .ns.bos small{display:none}
.htv-tv .ch{position:absolute;left:calc(2*var(--u));bottom:calc(2*var(--u));padding:calc(.8*var(--u)) calc(1.5*var(--u));border-radius:calc(.3*var(--u));background:rgba(24,25,26,.82);font-size:calc(2*var(--u));max-width:70%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;opacity:0;transition:opacity .25s}.htv-tv.name .ch{opacity:1}
#tv.serit.tam .htv-tv{top:0;left:0;width:100%;height:100%;border-radius:0;scale:1;z-index:3}
/* Hızlı menü: barın üstünde açılan yeni alan. Her küme bir satırdır */
/* Uygulama öndeyken bar ve menü birlikte gelir: ikisi de aynı süre ve eğriyle, menü barın üst kenarından çıkar (kayma: edge) */
#tv.serit.acik :is(.htv-main,.htv-end){transition-duration:.52s}
body.tvserit #tvs{color:var(--pi);bottom:var(--sb,0px);overflow:clip;transition:visibility 0s .36s}body.tvserit #tvs.on{transition:none}body.tvserit #tvs .dim{top:-50vh;background:rgba(20,21,22,.3);transition:opacity .36s cubic-bezier(.22,1,.36,1)}body.tvserit #tvs.on .dim{transition-duration:.52s}
body.tvserit #tvs .pan{top:auto;left:0;width:auto;max-height:100%;background:var(--panb);border-bottom:1px solid var(--pl);padding:calc(2*var(--u)) calc(2.6*var(--u)) calc(1.6*var(--u));transform:translateY(101%);transition:transform .36s cubic-bezier(.22,1,.36,1);will-change:transform}body.tvserit #tvs.on .pan{transform:none;transition-duration:.52s}
/* Menü açılınca arkadaki görüntü de panelle birlikte biraz yukarı itilir */
#tv.serit :is(.htv-ph,.htv-tv){translate:0 0;transition-property:scale,width,height,top,left,translate}#tv.serit .htv-ph{transition:translate .52s cubic-bezier(.22,1,.36,1);bottom:calc(-3*var(--u))}#tv.serit .htv-tv{transition-duration:.26s,.42s,.42s,.42s,.42s,.52s;transition-timing-function:cubic-bezier(.16,1,.3,1),cubic-bezier(.16,1,.3,1),cubic-bezier(.16,1,.3,1),cubic-bezier(.16,1,.3,1),cubic-bezier(.16,1,.3,1),cubic-bezier(.22,1,.36,1)}body.tvmen #tv.serit:not(.cek,.tam,.izle) :is(.htv-ph,.htv-tv){translate:0 calc(-3*var(--u))}
#tvs .g{display:flex;flex-wrap:wrap;gap:calc(.6*var(--u));margin-bottom:calc(.6*var(--u))}#tvs .g .r{flex:1 1 calc(16*var(--u));width:auto;min-height:calc(5.4*var(--u));gap:0 calc(1.2*var(--u));font-size:calc(1.75*var(--u))}#tvs .g .r.sl{grid-template-columns:calc(2.5*var(--u)) calc(11*var(--u)) minmax(0,1fr) calc(5*var(--u));min-height:calc(4.6*var(--u))}#tvs .g .sl .s{grid-column:3;grid-row:1;margin:0;height:calc(1*var(--u))}#tvs .g .sl em{grid-column:4;grid-row:1;text-align:right}
#tvs .g em:empty:not(.sw){display:none}#tvs .g .r:has(em:empty:not(.sw)){grid-template-columns:calc(2.5*var(--u)) minmax(0,1fr);padding-right:calc(.4*var(--u))}
body.tvserit #tvs .r.f{background:var(--ps)}body.tvserit #tvs :is(.r small,.r em){color:var(--p2)}body.tvserit #tvs .s{background:var(--pl)}body.tvserit #tvs .sw{background:var(--p3)}body.tvserit #tvs .sw.on{background:var(--fill)}
/* Ses, parlaklık, bildirimler: yine barın üstünde ince bir alan */
body.tvserit #osd{position:fixed;left:0;right:0;top:auto;bottom:var(--sb,0px);width:auto;height:54px;box-sizing:border-box;padding:0 max(32px,calc(50% - 300px));border-radius:0;box-shadow:none;background:var(--panb);color:var(--pi);border-bottom:1px solid var(--pl);z-index:6600;transform:none;opacity:1;clip-path:inset(100% 0 0 0);transition:clip-path .28s cubic-bezier(.16,1,.3,1),visibility 0s .28s}body.tvserit #osd.open{clip-path:inset(0);transition:clip-path .36s cubic-bezier(.16,1,.3,1)}body.tvserit #osd .track{height:10px;background:var(--pl)}body.tvserit #osd.txt{justify-content:center}body.tvserit #osd.txt #osdTxt{flex:none;font-size:17px;font-weight:500}body.tvmen #osd{display:none}
body.tvserit #toast{position:fixed;left:0;right:0;top:auto;bottom:var(--sb,0px);width:auto;box-sizing:border-box;padding:18px max(32px,calc(50% - 380px));border-radius:0;box-shadow:none;background:var(--panb);border-bottom:1px solid var(--pl);transform:none;opacity:1;clip-path:inset(100% 0 0 0);transition:clip-path .28s cubic-bezier(.16,1,.3,1),visibility 0s .28s}body.tvserit #toast.open{clip-path:inset(0);transition:clip-path .42s cubic-bezier(.16,1,.3,1)}
body.tvserit #toast:not(.dev){display:grid;grid-template-columns:minmax(0,1fr) auto;gap:2px 24px;align-items:center}body.tvserit #toast:not(.dev) .nt{font-size:18px;font-weight:500;margin:0}body.tvserit #toast:not(.dev) .nt svg{width:28px;height:28px}body.tvserit #toast:not(.dev) .nb{margin:0;grid-column:1}body.tvserit #toast:not(.dev) #tActs{grid-column:2;grid-row:1/3;margin:0}body.tvserit #tActs .sbtn{font-size:16px;padding:10px 20px}
body.tvmen #toast,body.tvserit #osd.open~#toast{clip-path:inset(100% 0 0 0)!important}
/* Sorular, şifreler ve hatalar: ortada kutu açılmaz, şerit yukarı doğru genişler (uygulamadayken ekranın altından gelir) */
body.tvserit{--pan:color-mix(in srgb,var(--btn) 4%,#1E1F20);--panb:color-mix(in srgb,var(--pan) 90%,transparent);--pi:#EFF0F1;--ps:color-mix(in srgb,var(--btn) 7%,#3A3C3E);--pl:color-mix(in srgb,var(--btn) 5%,#37393B);--p2:#B0B3B6;--p3:color-mix(in srgb,var(--btn) 10%,#54575A)}body.tvserit[data-theme=acik]{--pan:#F7F9FA;--pi:#1B2226;--ps:#DCE3E7;--pl:#DDE3E6;--p2:#56626A;--p3:#B9C3C9}
body.tvserit #modal{bottom:var(--sb,0px);padding:0;overflow:hidden;place-items:end stretch;background:rgba(20,21,22,.3);transition:opacity .2s,visibility 0s .2s,bottom .4s cubic-bezier(.16,1,.3,1)}body.tvserit #modal.show{transition:opacity .2s,bottom .4s cubic-bezier(.16,1,.3,1)}
/* Alarm ve biten süre: aynı şerit */
body.tvserit #ckRing{display:grid;grid-template-columns:auto minmax(0,1fr) auto;gap:2px 20px;align-items:center;left:0;right:0;top:auto;bottom:var(--sb,0px);width:auto;box-sizing:border-box;transform:none;text-align:left;border-radius:0;box-shadow:none;background:var(--panb);color:var(--pi);border-bottom:1px solid var(--pl);padding:22px max(32px,calc(50% - 380px));visibility:hidden;clip-path:inset(100% 0 0 0);transition:clip-path .28s cubic-bezier(.16,1,.3,1),visibility 0s .28s}body.tvserit #ckRing.show{visibility:visible;clip-path:inset(0);transition:clip-path .42s cubic-bezier(.16,1,.3,1)}
/* Kilitliyken üstten: alttaki saat ve tarih açıkta kalır */body.tvserit #lock.show~#ckRing{top:0;bottom:auto;border-bottom:0}body.tvserit #lock.show~#ckRing:not(.show){clip-path:inset(0 0 100% 0)}
body.tvserit #ckRing .ckr-ic{grid-row:1/3;width:44px;height:44px;margin:0;background:none;color:inherit}body.tvserit #ckRing .ckr-ic svg{width:38px;height:38px}body.tvserit #ckRing .ckr-t{font-size:28px;font-weight:400;letter-spacing:0;align-self:end}body.tvserit #ckRing .ckr-l{margin:0;font-size:16px;align-self:start}body.tvserit #ckRing .ckr-b{grid-column:3;grid-row:1/3}body.tvserit #ckRing .ckr-b .sbtn{flex:none;height:auto;font-size:16px;padding:10px 20px}
body.tvserit.osk #modal{bottom:max(var(--sb,0px),var(--oskh,0px))}
body.tvserit #modal .mbox{width:100%;max-width:none;max-height:100%;overflow:auto;box-sizing:border-box;background:var(--panb);border-radius:0;box-shadow:none;border-bottom:1px solid var(--pl);padding:26px max(32px,calc(50% - 380px)) 22px;gap:12px;transform:translateY(100%);transition:transform .28s cubic-bezier(.16,1,.3,1)}body.tvserit #modal.show .mbox{transform:none;transition-duration:.42s}
body.tvserit #modal .mbox b{font-size:20px}body.tvserit #modal .mbox p{font-size:16px}body.tvserit #modal .mbox .tin{font-size:17px;padding-top:11px;padding-bottom:11px}body.tvserit #modal .mbox .row .sbtn{font-size:16px;padding:10px 20px}
body.tvserit .hint{position:fixed;left:0;right:0;top:auto;bottom:var(--sb,0px);transform:none;height:0;padding:0 32px;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:0;background:var(--panb);color:var(--ink);font-size:17px;opacity:1;transition:height .36s cubic-bezier(.16,1,.3,1)}body.tvserit .hint.show{height:54px}
body.noanim :is(#modal .mbox,.hint,#osd,#toast,#ckRing){transition:none!important}
body.tvserit[data-theme=acik] #tvc{background:#F1F3F5}
/* Açık mod: uygulamalar da ana ekranın barı gibi temiz beyaz-gri; vurgu rengi yalnızca seçili ve basılacak yerlerde. Tarayıcı kendi renklerinde kalır */
body.tvos[data-theme=acik] :is(.win:not(.wbrowser),#modal,.hint,#osd,#toast,.pop,#ctx,#picker,#osk){--ink:#1B2226;--ink-2:#56626A;--ink-l:#1B2226;--ink2-l:#56626A;--panel:#EDF1F3;--panel-2:#DFE5E8;--panel-3:#F4F6F7;--sep:#D2DADE;--w-fg:#1B2226;--w-bg:#F1F4F5;--w-card:#fff;--w-line:#DCE2E5;--w-field:#E8EDEF;--w-bar:#F7F9FA;--w-side:#E6EBED;--w-ic:#3C474D;--soft:rgba(27,34,38,.07);--soft-h:rgba(27,34,38,.12)}
body.tvos[data-theme=acik] :is(.win:not(.wbrowser),#modal,#toast){color:var(--ink)}
/* Yarı saydam yüzeylerden sızan duvar kâğıdının rengi soldurulur: turkuaz bir manzarada bar yeşil görünmesin */
#tv.serit .htv-main,#tv.serit .htv-end,body.tvserit :is(#tvn,#tvs .pan,#toast.open,#osd.open,#modal .mbox,.hint.show,#ckRing.show){backdrop-filter:saturate(.25)}
/* Koyu mod: mor çalan eski griler yerine nötr gri, vurgu renginden çok az pay */
body.tvos[data-theme=koyu]:not(.hc) :is(.win:not(.wbrowser):not(.gizli),#modal,.hint,#osd,#toast,.pop,#ctx,#picker,#osk){--ink:#EFF0F1;--ink-2:#B0B3B6;--panel:color-mix(in srgb,var(--btn) 3%,#242425);--panel-2:color-mix(in srgb,var(--btn) 4%,#3A3A3B);--panel-3:color-mix(in srgb,var(--btn) 3%,#2D2D2E);--sep:#55585B;--w-fg:#EFF0F1;--w-bg:color-mix(in srgb,var(--btn) 3%,#212122);--w-side:color-mix(in srgb,var(--btn) 3%,#29292A);--w-card:color-mix(in srgb,var(--btn) 3%,#2E2E2F);--w-line:color-mix(in srgb,var(--btn) 4%,#404041);--w-field:color-mix(in srgb,var(--btn) 4%,#373738);--w-bar:color-mix(in srgb,var(--btn) 3%,#282829);--w-ic:#DADCDE}
@media (orientation:portrait){#tv.serit .htv-main{top:auto}#tv.serit .htv-tv{top:calc(8*var(--u));height:calc((100vw - 2*var(--g))*9/16)}}
/* ---- Televizyon düzeni (açık): yayın bütün ekranı kaplar; menü soldan, uygulamalar alttan, kanal bilgisi alttan gelir ---- */
.htv-yan,.htv-pnl,.htv-bil{display:none}
#tv.izle{--w:24.8;--sh:16.2;--pw:50;--ek:cubic-bezier(.22,1,.36,1)}
#tv.izle .htv-end{display:none}#tv.izle .htv-tv,#tv.izle.tam .htv-tv{top:0;left:0;width:100%;height:100%;border-radius:0;scale:1;z-index:1;background:none;transition:none;cursor:inherit}#tv.izle .htv-tv .ch,#tv.izle .htv-tv .ns.bos small{display:none}
#tv.izle .htv-tv .ns{left:var(--sl,0px);text-shadow:0 1px 2px rgba(0,0,0,.6),0 0 calc(.8*var(--u)) rgba(0,0,0,.5)}#tv.izle .htv-tv .ns b,#tv.izle .htv-tv .ns small{color:rgba(255,255,255,.86)}
#tv.izle .htv-main,#tv.izle.tam .htv-main{left:calc(var(--w)*var(--u));right:0;z-index:3;transform:translateY(101%);opacity:0;visibility:hidden;transition:transform .26s var(--ek),opacity 0s .26s,visibility 0s .26s}#tv.izle.s1 .htv-main{transform:none;opacity:1;visibility:visible;transition:transform .36s var(--ek) var(--d,0s),opacity 0s var(--d,0s),visibility 0s var(--d,0s)}
#tv.izle.cek .htv-main{box-shadow:inset 0 1px 0 color-mix(in srgb,var(--pi) 17%,transparent)}#tv.izle .htv-rows{padding:calc(1.2*var(--u)) calc(1.4*var(--u)) 0}
#tv.izle .htv-t.box .ic{width:calc(15.4*var(--u));height:calc(8.7*var(--u));border-radius:calc(.3*var(--u))}#tv.izle .htv-t.box:not(.vid) .ic{width:calc(8.7*var(--u))}#tv.izle .htv-t.box.vid .ic{background:var(--pl)}#tv.izle .htv-t.box .pr{height:calc(.35*var(--u))}
#tv.izle .htv-yan{display:flex;flex-direction:column;position:absolute;left:0;top:0;bottom:0;width:calc(var(--w)*var(--u));box-sizing:border-box;padding:calc(2.2*var(--u)) calc(1.4*var(--u)) calc(2.2*var(--u));z-index:5;background:var(--panb);box-shadow:inset -1px 0 0 var(--pl);transform:translateX(-101%);visibility:hidden;transition:transform .26s var(--ek),visibility 0s .26s}#tv.izle.m1 .htv-yan{transform:none;visibility:visible;transition:transform .36s var(--ek)}
#tv .htv-yan button{display:flex;align-items:center;gap:calc(1.8*var(--u));height:calc(5.6*var(--u));flex:none;padding:0 calc(1.6*var(--u));border-radius:calc(.3*var(--u));font-size:calc(1.9*var(--u));color:color-mix(in srgb,var(--pi) 84%,transparent);white-space:nowrap;outline:none}.htv-yan button i{width:calc(2.6*var(--u));height:calc(2.6*var(--u));flex:none}
#tv .htv-yan button.on{color:var(--pi);background:color-mix(in srgb,var(--ps) 62%,transparent)}#tv .htv-yan button.f{color:var(--pi);background:var(--ps)}
#tv .htv-yan .htv-saat{height:calc(6.6*var(--u));margin-bottom:calc(1.8*var(--u));gap:calc(.9*var(--u));color:var(--pi)}.htv-saat span{flex:1;font-size:calc(3.8*var(--u));font-weight:300;font-variant-numeric:tabular-nums}.htv-yan .htv-saat i{width:calc(1.8*var(--u));height:calc(1.8*var(--u));color:var(--p2)}
#tv .htv-yan button.son{margin-top:auto}
#tv.izle .htv-pnl{display:flex;flex-direction:column;position:absolute;left:calc(var(--w)*var(--u));top:0;bottom:0;width:calc(var(--pw)*var(--u));max-width:calc(100% - var(--w)*var(--u));z-index:4;background:var(--panb);box-shadow:inset -1px 0 0 var(--pl);color:var(--pi);opacity:0;visibility:hidden;transition:opacity .1s linear,visibility 0s .1s}#tv.izle.p1 .htv-pnl{opacity:1;visibility:visible;transition:opacity .16s linear var(--d,0s),visibility 0s var(--d,0s)}
/* Liste menünün altından geçmez: zemini yerinde belirir, yalnızca yazılar kayar */
#tv.izle .htv-pnl>*{transform:translateX(calc(-2.4*var(--u)));transition:transform 0s .1s}#tv.izle.p1 .htv-pnl>*{transform:none;transition:transform .36s var(--ek) var(--d,0s)}
.htv-pnl .bas{flex:none;height:calc(8.4*var(--u));box-sizing:border-box;padding:calc(1.8*var(--u)) calc(2.8*var(--u)) 0;display:flex;align-items:center;font-size:calc(2.5*var(--u))}.htv-pnl input{all:unset;flex:1;min-width:0;font-size:calc(2.5*var(--u));line-height:1.4;user-select:text;cursor:text}.htv-pnl input::placeholder{color:var(--p2)}
.htv-pnl .l{flex:1;min-height:0;overflow:hidden auto;scrollbar-width:none;overscroll-behavior:none}.htv-pnl .d{position:relative}
#tv .htv-pnl .r{position:absolute;left:calc(1.4*var(--u));right:calc(1.4*var(--u));box-sizing:border-box;display:flex;align-items:center;gap:calc(1.6*var(--u));padding:0 calc(1.4*var(--u));border-radius:calc(.3*var(--u));box-shadow:inset 0 1px 0 color-mix(in srgb,var(--pi) 17%,transparent);cursor:pointer}#tv .htv-pnl .r.f{background:var(--ps)}#tv .htv-pnl .r.f,#tv .htv-pnl .r.f+.r{box-shadow:none}
.htv-pnl .r>b{flex:none;min-width:calc(4.8*var(--u));font-weight:300;font-size:calc(2.5*var(--u));font-variant-numeric:tabular-nums;color:color-mix(in srgb,var(--pi) 80%,transparent)}.htv-pnl .r>i{flex:none;width:calc(2.6*var(--u));height:calc(2.6*var(--u));margin-right:calc(.4*var(--u))}
.htv-pnl .r>span{flex:1;min-width:0;font-size:calc(1.9*var(--u));line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.htv-pnl .r small{display:block;font-size:calc(1.55*var(--u));color:var(--p2);overflow:hidden;text-overflow:ellipsis}
.htv-pnl .r em{flex:none;font-style:normal;font-size:calc(1.6*var(--u));color:var(--filt,var(--fill))}
#tv .htv-pnl .y{flex:none;width:calc(4*var(--u));height:calc(4*var(--u));margin-right:calc(-.8*var(--u));padding:calc(.9*var(--u));box-sizing:border-box;border-radius:calc(.3*var(--u));color:var(--p2);opacity:0;outline:none}#tv .htv-pnl .r.f .y,#tv .htv-pnl .y.v{opacity:1}#tv .htv-pnl .y.v svg{fill:currentColor}#tv .htv-pnl .y.f{background:var(--p3);color:var(--pi)}
#tv.izle .htv-bil{display:flex;align-items:center;gap:calc(3.6*var(--u));position:absolute;left:0;right:0;bottom:0;height:calc(12*var(--u));box-sizing:border-box;padding:0 calc(4.8*var(--u));z-index:2;background:var(--panb);color:var(--pi);transform:translateY(101%);opacity:0;visibility:hidden;transition:transform .26s var(--ek),opacity 0s .26s,visibility 0s .26s}#tv.izle.b1 .htv-bil{transform:none;opacity:1;visibility:visible;transition:transform .36s var(--ek) var(--d,0s),opacity 0s var(--d,0s),visibility 0s var(--d,0s)}
.htv-bil b{font-weight:300;font-size:calc(6.2*var(--u));line-height:1;min-width:calc(9*var(--u));font-variant-numeric:tabular-nums}.htv-bil span{flex:1;min-width:0;font-size:calc(2.7*var(--u));line-height:1.3;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.htv-bil small{display:block;font-size:calc(1.7*var(--u));color:var(--p2);overflow:hidden;text-overflow:ellipsis}.htv-bil em{font-style:normal;font-weight:300;font-size:calc(3.9*var(--u));font-variant-numeric:tabular-nums}
/* Yayın oynarken arkası her karede değişir; soldurma o sırada kapalıdır, yoksa ekran kartı boşuna yorulur */
#tv.izle:not(.oyn) :is(.htv-yan,.htv-pnl,.htv-bil){backdrop-filter:saturate(.25)}#tv.izle.oyn .htv-main,body.tvoyn :is(#tvs .pan,#toast.open,#osd.open,#modal .mbox,.hint.show,#ckRing.show){backdrop-filter:none!important}
/* Yerine başka bir şey gelen parça kaymaz, yerinde hızla söner; yenisi --d kadar bekleyip gelir */
#tv.izle.gec:not(.s1) .htv-main,#tv.izle.gec:not(.b1) .htv-bil{transition:opacity .1s linear,transform 0s .1s,visibility 0s .1s}
#tv.izle.an :is(.htv-main,.htv-yan,.htv-pnl,.htv-pnl>*,.htv-bil){transition:none!important}
body.tvserit.tvizle #tvs{transition:visibility 0s .24s}body.tvserit.tvizle #tvs.on{transition:none}body.tvserit.tvizle #tvs .pan{transition:transform .24s cubic-bezier(.22,1,.36,1)}body.tvserit.tvizle #tvs.on .pan{transition:transform .4s cubic-bezier(.22,1,.36,1) var(--dm,0s)}body.tvserit.tvizle #tvs .dim{transition:opacity .24s linear}
body.tvserit.tvizle #osd{transition:clip-path .28s cubic-bezier(.16,1,.3,1),visibility 0s .28s,bottom .26s cubic-bezier(.22,1,.36,1)}body.tvserit.tvizle #osd.open{transition:clip-path .36s cubic-bezier(.16,1,.3,1),bottom .26s cubic-bezier(.22,1,.36,1)}
#tv.izle .htv-t.bosy{width:calc(100vw - (var(--w) + 2.8)*var(--u));height:calc(13.8*var(--u));padding:0;justify-content:center;pointer-events:none}#tv.izle .htv-t.bosy .ic{display:none}#tv.izle .htv-t.bosy .tn{max-width:none;font-size:calc(1.9*var(--u));color:var(--p2)}#tv.izle.bosl .htv-sel{opacity:0!important}
#tv .htv-t.vid .ic{position:relative}#tv .htv-t.vid .ic>i{position:absolute;inset:0;margin:auto;width:calc(3*var(--u));height:calc(3*var(--u));color:var(--p2)}#tv .htv-t.vid .ic video{position:relative}
body.tvserit.tvizle #tvs{bottom:0;left:var(--sl,0px)}body.tvserit.tvizle #modal{left:var(--sl,0px)}body.tvserit.tvizle :is(#osd,#toast,.hint,#ckRing){left:var(--sl,0px)}body.tvserit.tvizle #osd{padding:0 max(32px,calc((100vw - var(--sl,0px))/2 - 300px))}body.tvserit.tvizle #toast{padding:18px max(32px,calc((100vw - var(--sl,0px))/2 - 380px))}
@media (orientation:portrait){#tv.izle{--w:20;--pw:30}#tv.izle .htv-tv{top:0;height:100%}}
body.noanim #tv *,body.noanim #tvs,body.noanim #tvs *{transition:none!important}
`;
  const L = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  // Menü simgeleri: sistemin geri kalanıyla aynı yuvarlak takım. Burada yalnızca o takımda olmayanlar çizilir.
  const icons = (I) => ({
    ses: I.speaker, sus: L('<path d="M4 9.6h3L12 5.4v13.2L7 14.4H4a.8.8 0 0 1-.8-.8v-3.2a.8.8 0 0 1 .8-.8z" fill="currentColor"/><path d="m16.5 9.5 5 5m0-5-5 5"/>'),
    isik: I.sun, wifi: I.wifi, bt: I.bt, ay: I.dnd, pil: I.batt, ayar: I.settings, kisi: I.user, kilit: I.photos, uyku: I.moon, tekrar: I.reboot, kapat: I.power, carpi: I.close, cal: I.play, dur: I.pause, ileri: I.skip, zil: I.bell,
    kablo: L('<rect x="8.5" y="2.5" width="7" height="6" rx="1.6"/><rect x="2" y="15.5" width="7" height="6" rx="1.6"/><rect x="15" y="15.5" width="7" height="6" rx="1.6"/><path d="M12 8.5V12M5.5 15.5V14a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1.5"/>'),
    gece: L('<path d="M9.2 17.5h5.6M10.2 21h3.6M12 3a6.3 6.3 0 0 0-3.9 11.25c.7.6 1.1 1.4 1.1 2.25v1h5.6v-1c0-.85.4-1.65 1.1-2.25A6.3 6.3 0 0 0 12 3z"/>'),
    imlec: L('<path d="M5.6 4.3 18.9 9.6c.9.4.9 1.6 0 1.9l-5.2 1.9-1.9 5.2c-.3.9-1.6.9-1.9 0L4.3 5.6c-.3-.8.5-1.6 1.3-1.3z"/>'),
    // Televizyon düzeninin menüsü: ince çizgi takımı
    m: Object.fromEntries(Object.entries({ ara: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5.5 5.5"/>', tv: '<path d="M3 5h18v12H3zM8 20.5h8"/>', vid: '<path d="M4 5h16v14H4zM10 9l5 3-5 3z"/>', muz: '<path d="M9 18V5l11-2v13"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="17.5" cy="16" r="2.5"/>', uyg: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>', ayar: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', kapat: '<path d="M12 3v8M7 6a8 8 0 1 0 10 0"/>', uyku: '<path d="M19.5 14.5A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/>', tekrar: '<path d="M19.500 12a7.500 7.500 0 1 1-2.300-5.400M19.500 3.500v4h-4"/>', kilit: '<path d="M5.500 11h13v9h-13zM8.500 11V8a3.500 3.500 0 0 1 7 0v3"/>', foto: '<path d="M3.500 5h17v14h-17zM3.500 16l5-5 4 4 3-3 5 4.500"/>', kisi: '<circle cx="12" cy="8" r="3.500"/><path d="M5 20c.5-4 3-6 7-6s6.500 2 7 6"/>', web: '<circle cx="12" cy="12" r="8.500"/><path d="M3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17"/>', arti: '<path d="M12 5v14M5 12h14"/>', yildiz: '<path d="m12 3.800 2.500 5.200 5.700.8-4.100 4 1 5.700-5.100-2.700-5.100 2.700 1-5.700-4.100-4 5.700-.8z"/>' }).map(([k, d]) => [k, `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7">${d}</svg>`])),
    ev: L('<path d="M3.5 11.3 10.7 4.9a2 2 0 0 1 2.6 0l7.2 6.4M5.7 9.6V18a2 2 0 0 0 2 2h8.6a2 2 0 0 0 2-2V9.6"/>'),
  });

  // Arka plan çizimleri: Hama'nın dört renkli duvar kağıdındaki şekiller, çok büyütülmüş ve kenardan taşan hâlleriyle
  const DALGA = 'M9.25 117.56C17.25 98.34 25.25 79.12 35.50 61.00C42.83 48.03 51.31 35.63 63.50 26.25C75.32 17.15 90.61 10.89 104.69 13.00C114.90 14.53 124.47 20.48 132.50 27.56C145.17 38.73 154.02 52.72 162.50 66.94C171.38 81.82 179.84 96.94 188.50 111.75C195.13 123.10 201.88 134.26 211.56 144.06C218.60 151.19 227.20 157.60 236.56 158.50C245.19 159.33 254.46 155.48 261.75 150.00C270.21 143.64 275.98 135.07 281.75 126.50C277.59 126.87 273.44 127.25 269.25 127.44C258.43 127.93 247.40 127.20 237.00 124.50C223.59 121.02 211.23 114.26 198.88 107.50C210.37 110.41 221.87 113.33 233.56 115.06C245.34 116.81 257.31 117.36 269.25 117.50C281.52 117.64 293.76 117.35 306.00 117.06C297.21 132.54 288.42 148.01 275.00 160.00C266.61 167.49 256.42 173.62 245.50 175.00C232.17 176.68 217.76 171.29 207.00 162.75C198.17 155.74 191.79 146.62 185.50 137.50C179.75 129.17 174.06 120.83 168.38 112.50C158.65 108.82 148.93 105.14 138.94 102.38C124.77 98.46 110.06 96.38 95.25 96.25C85.11 96.16 74.92 96.99 65.19 99.38C50.58 102.95 37.01 110.04 23.44 117.12ZM31.00 106.38C38.10 91.76 45.20 77.15 53.75 63.25C59.73 53.52 66.43 44.14 76.12 37.50C83.95 32.14 93.73 28.56 102.62 30.00C110.00 31.20 116.78 35.84 122.56 41.12C131.89 49.64 138.65 59.82 145.06 70.25C150.57 79.21 155.82 88.35 161.06 97.50C151.71 93.25 142.36 89.01 132.62 85.75C122.79 82.46 112.55 80.18 102.12 79.69C89.05 79.07 75.67 81.27 63.69 86.25C51.89 91.16 41.45 98.77 31.00 106.38Z', HALKA = 'M465.9 189A129.9 129.9 0 0 0 336 59.1L336 79.2A109.8 109.8 0 0 1 445.8 189ZM206.1 189A129.9 129.9 0 0 0 336 318.9L336 298.8A109.8 109.8 0 0 1 226.2 189ZM336 65.5A123.5 123.5 0 0 0 212.5 189L219.7 189A116.3 116.3 0 0 1 336 72.7ZM336 312.5A123.5 123.5 0 0 0 459.5 189L452.3 189A116.3 116.3 0 0 1 336 305.3ZM436.8 189A100.8 100.8 0 0 0 336 88.2L336 108A81 81 0 0 1 417 189ZM235.2 189A100.8 100.8 0 0 0 336 289.8L336 270A81 81 0 0 1 255 189ZM336 92.8A96.2 96.2 0 0 0 239.8 189L247.1 189A88.9 88.9 0 0 1 336 100.1ZM336 285.2A96.2 96.2 0 0 0 432.2 189L424.9 189A88.9 88.9 0 0 1 336 277.9ZM382.44 232.31A63.5 63.5 0 0 0 336 125.5L336 145A44 44 0 0 1 368.18 219.01ZM289.56 145.69A63.5 63.5 0 0 0 336 252.5L336 233A44 44 0 0 1 303.82 158.99ZM336 131.5A57.5 57.5 0 0 0 293.95 149.79L299.43 154.9A50 50 0 0 1 336 139ZM336 246.5A57.5 57.5 0 0 0 378.05 228.21L372.57 223.1A50 50 0 0 1 336 239Z';
  const BG = {
    dalga: ['#0F2142', '#354464', '#13213A', `<g transform="translate(-14 -22) scale(.62)" fill="#152C55"><path fill-rule="evenodd" d="${DALGA}"/></g>`],
    halka: ['#0D2B20', '#344C43', '#122A21', `<g transform="translate(116 58) scale(.52) translate(-336 -189)" fill="#11362A"><path d="${HALKA}"/></g>`],
    tepe: ['#10252E', '#364850', '#14262D', '<path fill="#143039" d="M0 30C22 14 44 20 64 33s42 16 64-6v45H0z"/><path fill="#183B45" d="M0 50c18-12 36-9 54 0s46 14 74-10v32H0z"/><path fill="#1D4852" d="M0 66c20-9 40-6 60-1s44 4 68-11v18H0z"/>'],
  };

  // Ana ekranın duvar kağıtları (Unsplash, assets/duvar): sistemle gelir, internet gerekmez. Yanlarındaki renk fotoğrafın ortalamasıdır, resim çizilene kadar o görünür
  const DUVAR = ['#A2AFC8', '#BCC4CC', '#BBB9B4', '#6B8F87', '#DBD0B7', '#8C977F', '#6E8D6B', '#7C7D69', '#5B6B71', '#618B92'];

  window.HamaTV = function (S) {
    const { st, APPS, I } = S, IC = icons(I), t = S.t, esc = S.esc, MU = S.music;
    const $ = (s, r = root) => r.querySelector(s), en = () => S.lang() === 'en';
    if (!document.getElementById('hamatv-css')) { const s = document.createElement('style'); s.id = 'hamatv-css'; s.textContent = CSS; document.head.appendChild(s); }
    const mk = (id, h) => { const e = document.createElement('div'); e.id = id; e.innerHTML = h; S.desk.appendChild(e); return e; };
    const card = document.getElementById('toast'), onCard = () => S.scope() === card;
    const ring = document.createElement('div'); ring.id = 'tvf'; document.body.appendChild(ring);
    const root = mk('tv', `<div class="htv-bg" aria-hidden="true"></div><div class="htv-ph" aria-hidden="true"><i></i><i></i></div><button class="htv-tv notr" tabindex="-1"><video playsinline></video><video playsinline></video><span class="ns"><b></b><small></small></span><span class="ch"></span></button><div class="htv-side"><div class="htv-clk notr"></div><nav role="tablist"></nav></div><div class="htv-main"><div class="htv-rows"></div></div><div class="htv-foot"><div class="htv-info notr" aria-live="polite"></div><div class="htv-hint"></div></div><div class="htv-end"><button class="htv-dots" tabindex="-1"><b><i></i><i></i><i></i></b><span class="htv-st notr"><i class="n"></i><span></span><i class="b"></i></span></button></div><div class="htv-bil notr" aria-live="polite"></div><div class="htv-pnl"><div class="bas"></div><div class="l"><div class="d" role="listbox"></div></div></div><div class="htv-yan"></div>`), dots = root.querySelector('.htv-dots');
    // Ana ekran düzeni: televizyon (varsayılan), şerit ya da menü. Televizyon düzeni şeridin kutularını, geçişlerini ve barını kullanır
    if (st.tvHome === 'serit' && !st.tvY) st.tvHome = 'tv'; st.tvY = 1;
    const lv = () => st.tvHome !== 'menu', izl = () => lv() && st.tvHome !== 'serit';
    // Renk, üstünde durulan uygulamadan gelir: kendi renginin çok koyu hâli. Gri ve siyah markalarda nötr kalır.
    const shade = (hex) => {
      const m = /^#([\da-f]{6})$/i.exec(hex || ''); if (!m) return null; const [r, g, b] = [16, 8, 0].map((s) => ((parseInt(m[1], 16) >> s) & 255) / 255);
      const mx = Math.max(r, g, b), d = mx - Math.min(r, g, b), H = !d ? 215 : 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4), s = d < .1 ? 14 : H > 28 && H < 62 && d > .4 ? 88 : 34 + 24 * Math.min(1, d); // koyu sarı doygun kalmazsa çamur rengine döner
      const dim = H > 40 && H < 190 ? 11.5 : 15.5, c = (l, q) => `hsl(${H.toFixed(0)} ${(s * q).toFixed(0)}% ${l}%)`; return [c(dim, 1), c(dim + 13, .6), c(dim - .5, .6)];
    };
    const appBg = () => !lv() && !BG[st.tvBg];
    let bgNow = BG.dalga, bgK = '', bgT = 0, bgL = 0;
    const bgOf = () => (lv() ? ['#C9DBE6', st.theme === 'koyu' ? '#1E1F20' : '#F7F9FA', '#F7F9FA'] : appBg() ? bgNow : BG[st.tvBg]);
    function bgVars(b) { document.body.style.setProperty('--b0', b[0]); document.body.style.setProperty('--b1', b[2]); }
    function bgDraw(first) {
      const b = bgOf(), ap = appBg(); bgVars(b); bgK = ''; if (lv()) return;
      $('.htv-bg').innerHTML = `<i></i><i></i>${ap ? '' : `<svg viewBox="0 0 128 72" preserveAspectRatio="xMidYMid slice">${b[3]}</svg>`}`; if (ap && !first) bgTint(true);
    }
    // Renk ve uygulamanın büyük simgesi iki katman arasında solarak değişir. Hızlı gezerken her durakta değil, durunca değişir.
    function bgTint(now) {
      if (!appBg()) return; const a = rows.length ? it() : null, g = !a ? '' : a.k === 'app' ? a.id : a.k === 'mus' ? 'music' : 'player', b = shade(S.color(g)) || BG.dalga; clearTimeout(bgT); if (g === bgK) return;
      const go = () => { bgNow = b; bgK = g; const [x, y] = root.querySelectorAll('.htv-bg i'), n = bgL ? x : y, o = bgL ? y : x; if (!n) return; bgL = 1 - bgL; n.style.transition = 'none'; n.style.opacity = 0; n.style.backgroundColor = b[0]; n.innerHTML = g ? S.glyph(g) : ''; o.style.zIndex = 0; n.style.zIndex = 1; void n.offsetWidth; n.style.transition = now ? 'none' : ''; n.style.opacity = 1; document.body.style.setProperty('--b1', b[2]); };
      if (now) go(); else bgT = setTimeout(go, 110);
    }
    bgDraw(true);
    const side = mk('tvs', '<div class="dim"></div><div class="pan" role="dialog"></div>'), cov = mk('tvc', '<div></div>'), notch = mk('tvn', ''), ptr = mk('tvp', '<svg viewBox="0 0 24 24"><path d="M3 2v18l5-4.5 3.5 7 3.5-1.8-3.5-6.7H18.5z" fill="#fff" stroke="#14181B" stroke-width="1.6" stroke-linejoin="miter"/></svg>');
    const noanim = () => document.body.classList.contains('noanim') || matchMedia('(prefers-reduced-motion:reduce)').matches;

    const EASE = 'cubic-bezier(.16,1,.3,1)', TV = { on: false }; // hızlı gelir, yavaşlayarak durur
    // zone: ok tuşları bölümlerde ('nav') mi uygulamalarda ('grid') mı; nf: bölüm listesinde seçili satır (sonuncusu Hızlı menü)
    let SEC = [], sec = 0, row = 0, idx = [], zone = 'grid', nf = 0, kind = 'tus', menu = false, dock = false, mf = 0, rows = [], busy = 0, covId = null, navT = 0;

    /* ---------- İçerik ---------- */
    const hash = (s) => { let h = 7; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
    const mm = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const games = () => { try { return JSON.parse(localStorage.getItem('hama:oyunlar') || '{}') || {}; } catch { return {}; } };
    const DIF = { kolay: 'Kolay', orta: 'Orta', zor: 'Zor' };
    function gameSub(id) {
      const g = games(), best = (v) => (v ? `${t('En iyi süren')} ${mm(v)}` : '');
      if (id === 'sudoku') { const s = g.sudoku; if (s && Array.isArray(s.cur) && !s.done) { const n = s.cur.filter((x) => !x).length; if (n) return `${t(DIF[s.diff] || 'Orta')} · ${en() ? `${n} cell${n > 1 ? 's' : ''} left` : `${n} kare kaldı`}`; } return best(g['sudokuBest_' + (g.sudokuDiff || 'orta')]); }
      if (id === 'solitaire') return best(g['kartBest' + (g.kartDraw === 3 ? 3 : 1)]);
      if (id === 'mines') { const l = g.mayinLv || 'kolay', b = best(g['mayinBest_' + l]); return t(DIF[l]) + (b ? ' · ' + b : ''); }
      return g.chessMode === 'two' ? t('İki kişi') : `${t('Bilgisayara karşı')} · ${t(DIF[g.chessLevel || 'orta'])}`;
    }
    const CAT = new Map(); for (const a of S.STORE) CAT.set(a.id, a); for (const a of S.NATIVE) CAT.set(a.id, a);
    const SUB = { browser: 'İnternette gez', files: 'Belgelerin ve klasörlerin', music: 'Şarkıların ve listelerin', calc: 'Hızlı hesap', notes: 'Aklındakileri yaz', writer: 'Yazı ve rapor', lcalc: 'Hesap tabloları', impress: 'Slayt hazırla', settings: 'Ekran, ses, ağ ve hesap', printers: 'Yazıcı ekle ve yönet', camera: 'Fotoğraf ve video çek', hone: 'Telefonunu bağla', security: 'Virüs taraması', sysmon: 'İşlemci, bellek ve ağ', terminal: 'Komut satırı', install: 'Hama OS\'u diske kur' };
    function appSub(id) {
      const w = S.wins()[id]; if (w && !w._bg) return t('Arka planda açık');
      if (S.GAMES.includes(id)) return gameSub(id) || t(CAT.get(id) ? CAT.get(id).d : '');
      if (id === 'saatler') { const a = S.clock.data().alarms.filter((x) => x.on).map((x) => [S.clock.nextAt(x, Date.now()), x]).sort((x, y) => x[0] - y[0])[0]; return a ? `${t('Alarm')} ${String(a[1].h).padStart(2, '0')}:${String(a[1].m).padStart(2, '0')}` : t('Alarmınız yok, herkes sizi kıskanıyor olmalı.'); }
      if (id === 'takvim') { try { const n = S.cal.today().length; return n ? (en() ? `${n} event${n > 1 ? 's' : ''} today` : `Bugün ${n} etkinlik`) : t('Bugün etkinlik yok'); } catch { return ''; } }
      const c = CAT.get(id); return t(SUB[id] || (c && c.d) || '');
    }
    const appArt = (id) => S.icon(id);
    // Şerit düzeninde uygulamanın yüzü: resimdeki daire/kare zeminle aynı renkte olduğu için yalnızca işaret görünür
    const RS = { chess: '#6B4E37', sudoku: '#3272C4', mines: '#868E9B', solitaire: '#23804F', hava: '#0F2A5C', gear: '#2E3138', fotografine: '#0A0A0A', skizze: '#C2417A', maksimumi: '#2563C9', schnell: '#E8572A' }, DL = { videolar: '#3A3F4B', player: '#3A3F4B', nota: '#D9467A', klasor: '#E3A33A', viewer: '#EB7637', editor: '#7A5CC4', pdf: '#C9372C', report: '#1F8A8A' };
    const face = (id, art) => {
      const h = art || appArt(id), im = (/assets\/apps\/(\w+)\.svg/.exec(h) || [])[1], c = RS[im] || DL[im] || S.color(im || id), bg = /^#[\da-f]{6}$/i.test(c) ? c : '#3A3F4B', n = parseInt(bg.slice(1), 16), Y = .299 * (n >> 16) + .587 * ((n >> 8) & 255) + .114 * (n & 255);
      return `<span class="htv-yuz${RS[im] ? ' rs' : im ? ' dl' : ''}" style="background:${bg};color:${Y > 186 ? '#14181B' : '#fff'}">${im ? h : S.glyph(id) || h}</span>`;
    };
    const appTile = (id) => ({ k: 'app', id, n: t(APPS[id].n), art: () => appArt(id), s: () => (S.isInstalled(id) || !APPS[id].store ? appSub(id) : t(CAT.get(id) ? CAT.get(id).d : '')) });
    const need = (id) => !!APPS[id] && !!APPS[id].store && !S.isInstalled(id);

    let albums = [], lists = [], libN = -1;
    function indexMusic() {
      const A = new Map(); for (const x of MU.list()) { if (!x.al) continue; const k = x.al + '\u0001' + (x.aa || x.p.replace(/\/[^/]+$/, '')); let a = A.get(k); if (!a) A.set(k, a = { n: x.al, L: [], c: '', as: new Set(), aa: x.aa }); a.L.push(x); if (!a.c && x.c) a.c = x.c; if (x.a) a.as.add(x.a); }
      albums = [...A.values()].sort((a, b) => a.n.localeCompare(b.n, S.lang())); for (const a of albums) a.L.sort((x, y) => x.d - y.d || x.n - y.n || x.t.localeCompare(y.t));
      const D = MU.data(), lib = MU.lib(), ok = (p) => p.filter((x) => lib.has(x));
      lists = []; const f = ok(D.fav); if (f.length) lists.push({ n: t('Beğenilenler'), p: f, fav: 1 }); for (const p of D.pl) { const q = ok(p.p); if (q.length) lists.push({ n: p.n, p: q }); }
      if (MU.list().length) lists.push({ n: t('Bütün şarkılar'), p: MU.list().map((x) => x.p), all: 1 });
    }
    const songs = (n) => (en() ? `${n} song${n === 1 ? '' : 's'}` : `${n} şarkı`);
    const url = (p) => 'file://' + p.split('/').map(encodeURIComponent).join('/');
    function musicTile(o, id) {
      const p = o.L ? o.L.map((x) => x.p) : o.p, by = o.L ? o.aa || (o.as.size > 1 ? t('Çeşitli sanatçılar') : [...o.as][0] || '') : '';
      const mine = () => st_play.id === id && !!MU.cur();
      return { k: 'mus', id, n: o.n, img: o.c ? url(o.c) : '', box: o.c || !lv() ? 1 : 0, art: () => (lv() ? `<span class="htv-yuz" style="background:#3A3F4B;color:#fff">${S.glyph('music')}</span>` : appArt('nota')), label: !o.c && !o.fav && o.L ? o.n : '', p,
        s: () => (mine() ? `${t(MU.playing() ? 'Çalıyor' : 'Duraklatıldı')} · ${MU.cur().t}` : [by, songs(p.length)].filter(Boolean).join(' · ')), mine };
    }
    // Televizyon düzeni: her şarkı bir kutu, en yeni önde. Kitaplık çok büyükse ilk 200'ü, sonrası Müzik uygulamasında
    let sark = []; function songTiles() {
      sark = MU.list().slice().sort((a, b) => (b.add || 0) - (a.add || 0) || a.p.localeCompare(b.p)); const P = sark.map((x) => x.p);
      return sark.slice(0, 200).map((x, i) => ({ k: 'mus', id: 's:' + x.p, n: x.t, img: x.c ? url(x.c) : '', box: x.c ? 1 : 0, p: P, at: i, art: () => `<span class="htv-yuz" style="background:#3A3F4B;color:#fff">${S.glyph('music')}</span>`, s: () => x.a || '', mine: () => (MU.cur() || {}).p === x.p }));
    }
    const yokT = (n) => [{ k: 'yok', id: 'yok', n: t(n), art: () => '', s: () => '' }], tumu = (id) => ({ ...appTile(id), n: t('Tümü') });
    const st_play = { id: null };
    // Videolar klasörü: kutuda videonun kendi karesi görünür
    let vids = [], vidDir = '', lastVid = '', vidOk = false;
    async function scanVid() {
      const o = await S.videos().catch(() => null), ilk = !vidOk; vidOk = true; if (!o) return ilk && TV.on && izl() ? refresh() : undefined;
      // Alt klasörlere de bakılır (iki kat, en çok 60 klasör)
      const F = [], bakD = [[o.dir, o.items, 0]]; for (let q = 0; q < bakD.length && q < 60; q++) { const [d, I_, k] = bakD[q], T = I_ || (await S.dizin(d).catch(() => [])); for (const x of T) { if (x.name[0] === '.') continue; if (x.dir) { if (k < 2) bakD.push([d + '/' + x.name, null, k + 1]); } else if (/\.(webm|mp4|mkv|ogv|mov|m4v|avi)$/i.test(x.name)) F.push({ n: x.name.replace(/\.[^.]+$/, ''), p: d + '/' + x.name, m: x.mtime }); } }
      const L = F.sort((a, b) => b.m - a.m).slice(0, 60);
      const pl = o.items.find((x) => !x.dir && /\.m3u8?$/i.test(x.name)); if (pl && !chs.L.length) { const p = o.dir + '/' + pl.name, q = m3u(await S.readText(p).catch(() => ''), p); if (q.length) chSet(q, p); }
      const ch = L.map((x) => x.p).join() !== vids.map((x) => x.p).join(); vids = L; vidDir = o.dir; if ((ch || ilk) && TV.on && !S.front() && SEC[sec][0] === 'İzle' && !menu) refresh();
    }
    const vidTile = (v) => ({ k: 'vid', id: 'v:' + v.p, p: v.p, n: v.n, box: 1, vid: url(v.p), art: () => appArt('player'), s: () => new Date(v.m).toLocaleDateString(S.loc(), { day: 'numeric', month: 'long', year: 'numeric' }) });
    // Kullanıcının taşıyarak verdiği sıra (st.tvOrd). Sonradan yüklenen uygulama sona, mağazanın önüne gelir
    function sira(D) { const O = st.tvOrd; if (!Array.isArray(O)) return D; const R = O.filter((x) => D.includes(x)), Y = D.filter((x) => !O.includes(x)); R.splice(R[R.length - 1] === 'store' ? R.length - 1 : R.length, 0, ...Y); return R; }
    function build() {
      const all = S.layout().flatMap((x) => (typeof x === 'string' ? [x] : x.a)).filter((id) => APPS[id] && S.avail(id));
      const G = [...S.GAMES].sort((a, b) => S.isInstalled(b) - S.isInstalled(a)); // yüklü olanlar önde; sıra kullandıkça değişmez
      const med = ['w_youtube', 'w_twitch', 'w_tiktok', 'w_soundcloud'].filter((x) => APPS[x]).sort((a, b) => S.isInstalled(b) - S.isInstalled(a));
      const apps = all.filter((x) => !S.GAMES.includes(x) && !med.includes(x));
      if (libN !== MU.list().length || S.musicDirty()) { libN = MU.list().length; indexMusic(); }
      const mus = libN ? [[t('Albümler'), albums.map((a) => musicTile(a, 'al:' + a.n))], [t('Listeler'), lists.map((a) => musicTile(a, 'pl:' + a.n))]]
        : [[t('Müzik'), [{ k: 'app', id: 'music', n: t('Müzik'), art: () => appArt('klasor'), s: () => (MU.ready() ? t('Henüz şarkı yok. Müzik klasörüne koyunca burada görünür.') : t('Müziklerin taranıyor…')) }]]];
      const shop = [...S.NATIVE.filter((a) => !a.gear && !S.GAMES.includes(a.id)).map((a) => a.id)], web = S.STORE.map((a) => a.id), day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
      const feat = web.filter((x) => !S.isInstalled(x)).sort((a, b) => hash(a + day) - hash(b + day)).slice(0, 8);
      // Şerit: hepsi tek sırada; önce yayınlar, sonra uygulamalar ve oyunlar, en sonda mağaza
      if (lv()) SEC = [['Şerit', [['', sira([...med, ...apps.filter((x) => x !== 'store'), ...G.filter((x) => S.isInstalled(x)), ...apps.filter((x) => x === 'store')]).map(appTile)]]]];
      if (izl()) SEC.push(['İzle', [['', vids.length ? [...vids.map(vidTile), ...(vids.length >= 60 && APPS.files ? [tumu('files')] : [])] : yokT(vidOk ? 'Hiçbir video yok..' : 'Biraz Bekle..')]]], ['Müzik', [['', MU.list().length ? [...songTiles(), ...(MU.list().length > 200 && S.avail('music') ? [tumu('music')] : [])] : yokT(MU.ready() ? 'Hiçbir müzik yok..' : 'Biraz Bekle..')]]]);
      else if (!lv()) SEC = [
        ['İzle', [[t('Yayınlar'), med.map(appTile)], [t('Videoların'), vids.length ? vids.map(vidTile) : [{ k: 'app', id: 'files', n: t('Videolar'), art: () => appArt('videolar'), s: () => t('Videolar klasörüne koyduğun videolar burada görünür.') }]]]],
        ['Oyunlar', [[t('Oyunlar'), G.map(appTile)]]],
        ['Uygulamalar', [[t('Uygulamalar'), apps.map(appTile)]]],
        ['Müzik', mus],
        ['Mağaza', [[t('Bugün öne çıkanlar'), feat.map(appTile)], [t('Hama uygulamaları'), shop.map(appTile)], ...['İletişim', 'Sosyal', 'Eğlence', 'Üretkenlik', 'Öğrenme'].map((c) => [t(c), S.STORE.filter((a) => a.c === c).map((a) => appTile(a.id))])]],
      ].map(([n, r]) => [n, r.filter((x) => x[1].length)]);
      idx = SEC.map((s, i) => s[1].map((r, j) => Math.min(r[1].length - 1, (idx[i] && idx[i][j]) || 0)));
      row = Math.min(row, SEC[sec][1].length - 1);
    }
    const it = () => SEC[sec][1][row][1][idx[sec][row]];

    /* ---------- Çizim ---------- */
    const U = () => parseFloat(getComputedStyle(root).fontSize) / 1.7;
    const main = $('.htv-main'), por = () => innerHeight > innerWidth, cols = () => (lv() ? 1e6 : por() ? 3 : 5), menuAt = () => SEC.length;
    let sig = ''; const sigOf = () => sec + S.lang() + lv() + SEC[sec][1].map(([l, L_]) => l + L_.map((a) => a.k + a.id + a.n + (a.img || '')).join()).join('|');
    /* Kaydırma: tarayıcının yumuşak kaydırması her tuşta baştan ve yavaş başlıyordu; tuş basılı tutulunca önce sürünüp sonra fırlıyordu.
       Burada her karede kalan yolun bir kısmı gidilir: hemen hızlanır, yaklaşınca yavaşlar, hedef değişince kesilmez. Seçim de aynı hızla gider. */
    const mot = { f: 0, t: 0, p: 0, to: null, s: null, sTo: null, y: 0 };
    const selAt = () => { const q = $('.htv-sel'); if (q) q.style.transform = `translate(${mot.s}px,${mot.y}px)`; };
    function motStop() { mot.to = main._to = null; }
    function motRun(n) {
      const dt = Math.max(4, Math.min(50, n - mot.t)), q = 1 - Math.exp(-dt / 80), ax = lv() ? 'scrollLeft' : 'scrollTop'; mot.t = n; mot.f = 0; let on = false;
      if (mot.to != null) { mot.p += (mot.to - mot.p) * q; if (Math.abs(mot.to - mot.p) < .5) { main[ax] = mot.to; motStop(); } else { main[ax] = mot.p; on = true; } }
      if (mot.sTo != null) { mot.s += (mot.sTo - mot.s) * (1 - Math.exp(-dt / 55)); if (Math.abs(mot.sTo - mot.s) < .5) { mot.s = mot.sTo; mot.sTo = null; } else on = true; selAt(); }
      if (on) mot.f = requestAnimationFrame(motRun);
    }
    const motGo = () => { if (!mot.f) { mot.t = performance.now(); mot.f = requestAnimationFrame(motRun); } };
    function roll(X, now) { const ax = lv() ? 'scrollLeft' : 'scrollTop'; if (now || noanim()) { motStop(); main[ax] = X; return; } if (mot.to == null) mot.p = main[ax]; mot.to = main._to = X; motGo(); }
    // Videonun karesi yalnızca kutusu görünürken yüklenir; görünmeyen kutu bellek ve işlemci harcamaz
    const gorO = new IntersectionObserver((L) => { for (const x of L) { const v = x.target.querySelector('video'); if (!v) continue; if (x.isIntersecting) { if (!v.getAttribute('src')) v.src = v.dataset.src; } else if (v.getAttribute('src')) { v.removeAttribute('src'); v.load(); } } }, { root: main, rootMargin: '0px 300px' });
    function draw(turn) {
      root.classList.toggle('bosl', it().k === 'yok');
      const k = sigOf(), R = $('.htv-rows');
      if (k === sig && !turn) { rows.forEach((R, r) => { R.items = SEC[sec][1][r][1]; }); lay(true); marks(); return; } // içerik aynıysa ekran yeniden kurulmaz, kutular yeni listeye bağlanır
      sig = k; gorO.disconnect(); R.innerHTML = '<div class="htv-sel"></div>'; rows = SEC[sec][1].map(([l, items], r) => {
        const e = document.createElement('div'), G = document.createElement('div'); e.className = 'htv-lab notr'; e.textContent = l; G.className = 'htv-g'; R.append(e, G);
        const els = items.map((a, n) => { const b = document.createElement('button'); b.className = 'htv-t' + (a.k === 'yok' ? ' bosy' : '') + (a.box ? ' box' : '') + (a.vid ? ' vid' : a.img ? ' cv' : ''); b.tabIndex = -1; b.dataset.r = r; b.dataset.n = n; b.setAttribute('aria-label', a.n); b.innerHTML = `<span class="ic"></span><span class="tn notr">${esc(a.n)}</span><span class="run"></span>`; const s = b.firstChild; if (a.img) s.style.backgroundImage = `url("${a.img.replace(/"/g, '%22')}")`; else s.innerHTML = a.vid ? `<i>${IC.m.vid}</i><video muted preload="metadata" data-src="${esc(a.vid)}#t=12"></video>` : lv() && a.k === 'app' ? face(a.id, a.art()) : a.art(); s.insertAdjacentHTML('beforeend', '<span class="pr"></span>'); G.append(b); if (a.vid) gorO.observe(b); return b; });
        return { lab: e, els, items };
      });
      if (turn) { motStop(); main.scrollTop = main.scrollLeft = 0; } lay(true); marks();
      // Bölüm değişince içerik yerinde belirir; hiçbir şey ekranı boydan boya geçmez
      if (turn && !noanim() && (!izl() || (root.classList.contains('s1') && !root.classList.contains('an')))) { R.getAnimations().forEach((a) => a.cancel()); R.animate([{ opacity: 0, transform: `translateY(${1.4 * U()}px)` }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.16,1,.3,1)' }); }
    }
    function lay(now, still, glide) {
      root.classList.toggle('grid', zone === 'grid');
      rows.forEach((R, r) => R.els.forEach((e, n) => { const f = r === row && n === idx[sec][r]; e.classList.toggle('f', f); e.setAttribute('aria-selected', f && zone === 'grid'); }));
      const e = elOf(), q = $('.htv-sel'); if (!e || !q) return; const R = $('.htv-rows').getBoundingClientRect(), k = R.width / $('.htv-rows').offsetWidth || 1, b = e.getBoundingClientRect(), x = (b.left - R.left) / k, y = (b.top - R.top) / k, h = e.offsetHeight;
      if (now) q.style.transition = 'none'; q.style.width = e.offsetWidth + 'px'; q.style.height = h + 'px'; mot.y = y; if (!lv() || now || noanim() || mot.s == null || !q.style.transform) { mot.s = x; mot.sTo = null; selAt(); } else { mot.sTo = x; motGo(); } if (now) { void q.offsetWidth; q.style.transition = ''; }
      if (lv()) { $('.htv-tv').classList.toggle('f', zone === 'tv'); dots.classList.toggle('f', zone === 'dots'); if (!still) { const m = 14 * U(), a = main._to == null ? main.scrollLeft : main._to, X = Math.max(0, Math.min(main.scrollWidth - main.clientWidth, x - m < a ? x - m : x + e.offsetWidth + m > a + main.clientWidth ? x + e.offsetWidth + m - main.clientWidth : a)); if (Math.abs(X - a) > 1) { roll(X, now && !glide); } } }
      else if (!still) { // satır ekrana sığsın; bölümün ilk satırında başlığı da görünsün
        const u = U(), top = y - (idx[sec][row] < cols() ? 7 : 2) * u, bot = y + h + 2 * u, v = main.clientHeight; let t0 = main._to == null ? main.scrollTop : main._to; const t1 = Math.max(0, top < t0 ? top : bot > t0 + v ? bot - v : t0);
        if (Math.abs(t1 - t0) > 1) roll(t1, now && !glide);
      }
      navDraw(); info();
    }
    function navDraw() { $('.htv-side nav').querySelectorAll('button').forEach((b, k) => { const m = k === menuAt(); b.classList.toggle('on', !m && k === sec); b.classList.toggle('f', zone === 'nav' && k === nf); if (!m) b.setAttribute('aria-selected', k === sec); }); }
    function info() {
      bgTint();
      const a = it(), s = zone === 'tv' ? chInfo() : zone === 'nav' ? '' : a._s || (need(a.id) && a.k === 'app' ? [a.s(), t('Yüklemek için seç')].filter(Boolean).join(' · ') : a.s()), e = $('.htv-info'); if (e.textContent !== s) e.textContent = s; if (lv() && elOf()) { const q = elOf().querySelector('.tn'), n = a._s || a.n; if (q.textContent !== n) q.textContent = n; } hints();
    }
    function marks() { const w = S.wins(); rows.forEach((R) => R.els.forEach((e, n) => { const a = R.items[n]; e.classList.toggle('open', a.k === 'app' && !!w[a.id] && !w[a.id]._bg); e.classList.toggle('yok', a.k === 'app' && need(a.id)); })); prog(); cen(); }
    function prog() { const T = MU.time(); rows.forEach((R) => R.els.forEach((e, n) => { const a = R.items[n]; if (a.k === 'mus') e.querySelector('.pr').style.transform = `scaleX(${a.mine() && T.d ? Math.max(.02, T.t / T.d) : 0})`; })); }
    function tabs() {
      const n = $('.htv-side nav'), k = SEC.map(([l]) => l).join() + S.lang(); if (n._l === k) return navDraw(); n._l = k; n.innerHTML = '';
      SEC.forEach(([l], i) => { const b = document.createElement('button'); b.tabIndex = -1; b.className = 'notr'; b.textContent = t(l); b.setAttribute('role', 'tab'); b.onclick = () => { nf = i; if (i !== sec) go(i); }; n.append(b); });
      const b = document.createElement('button'); b.tabIndex = -1; b.className = 'mn notr'; b.innerHTML = `<span>${esc(t('Hızlı menü'))}</span><i class="n"></i><i class="b"></i>`; b.onclick = () => side_(true); n.append(b); root._k = ''; stat(); navDraw();
    }
    function stat() {
      const d = new Date(), c = d.toLocaleTimeString(S.loc(), { hour: '2-digit', minute: '2-digit', hour12: !!st.h12 }), k = [c, st.online, st.eth && st.eth.connected, st.bat, st.charging].join(), n = $('.htv-side .n'), b = $('.htv-side .b');
      if (root._k === k || !n) return; root._k = k; $('.htv-clk').textContent = c; n.innerHTML = st.eth && st.eth.connected ? IC.kablo : IC.wifi; n.style.opacity = st.online ? 1 : .35; b.style.display = st.bat == null ? 'none' : ''; b.innerHTML = IC.pil(st.bat, st.charging);
      for (const q of [$('.htv-st'), $('.htv-saat')]) if (q) { q.querySelector('span').textContent = c; for (const [s, o] of [['.n', n], ['.b', b]]) { const e = q.querySelector(s); e.innerHTML = o.innerHTML; e.style.cssText = o.style.cssText; } } const sa = $('.htv-bil em'); if (sa) sa.textContent = c;
    }
    const PRI = () => { const a = it(); return a.k === 'mus' ? (a.mine() && MU.playing() ? 'Duraklat' : 'Çal') : a.k === 'vid' ? 'Oynat' : need(a.id) ? 'Yükle' : 'Aç'; };
    function hints() {
      const pad = kind === 'kol', nv = zone === 'nav', tv = zone === 'tv', a = it(), run = !nv && !tv && a.k === 'app' && S.wins()[a.id] && !S.wins()[a.id]._bg;
      const H = [[pad ? 'A' : 'Enter', tv ? (chs.L.length ? 'Tam ekran' : 'Kanal ekle') : nv ? 'Aç' : PRI(), () => key('ok')], ...(run ? [[pad ? 'X' : 'Del', 'Kapat', kill]] : []), [pad ? '≡' : 'M', 'Hızlı menü', () => side_(true)]];
      const h = $('.htv-hint'), k = kind + H.map((x) => x[0] + x[1]).join() + S.lang(); if (h._k === k) return; h._k = k; h.classList.toggle('dok', kind === 'dok'); h.innerHTML = '';
      H.forEach(([c, n, f]) => { const b = document.createElement('button'); b.tabIndex = -1; b.innerHTML = `<kbd class="notr">${c}</kbd><span class="notr">${esc(t(n))}</span>`; b.onclick = (e) => { e.stopPropagation(); f(); }; h.append(b); });
    }
    const setKind = (k) => { if (kind === k) return; kind = k; if (k !== 'kol') ptr.style.display = 'none'; if (TV.on && SEC.length) hints(); };

    /* ---------- Gezinme ---------- */
    let muT = 0; function go(k) { if (k < 0 || k >= SEC.length || k === sec) return; sec = nf = k; row = 0; if (SEC[k][0] === 'Müzik' && (!MU.ready() || (izl() && Date.now() - muT > 20000))) { muT = Date.now(); MU.scan(); } draw(true); if (SEC[k][0] === 'İzle') scanVid(); }
    function bump(x, y) { if (!noanim()) $('.htv-sel').animate([{ translate: '0 0' }, { translate: `${x * .5}vmin ${y * .5}vmin` }, { translate: '0 0' }], { duration: 160, easing: 'ease-out' }); }
    function toNav() { zone = 'nav'; nf = sec; lay(false, true); }
    function toGrid(glide) { zone = 'grid'; lay(true, false, glide); }
    function toTv() { zone = 'tv'; lay(false, true); if (cur) name_(); }
    function mvNav(d) { const n = nf + d; if (n < 0 || n > menuAt()) return; nf = n; if (n < menuAt() && n !== sec) go(n); else navDraw(); }
    function mv(dx, dy) {
      if (lv()) {
        if (full && !dock) { if (dy) chan(-dy); else S.volStep(dx * 5); return; }
        if (zone === 'dots') { if (dy < 0) { if (dock) side_(true); else toTv(); } else if (dx) { idx[sec][row] = dx < 0 ? rows[row].items.length - 1 : 0; toGrid(true); } return; }
        if (zone === 'tv') { if (dy > 0) toGrid(); else if (dx) chan(dx); return; }
        const n = idx[sec][row] + dx; if (dy < 0) return dock ? bump(0, -1) : toTv(); if (dy > 0) return bump(0, 1); if (n < 0 || n >= rows[row].items.length) { if (rep) return; zone = 'dots'; return lay(false, true); } idx[sec][row] = n; return lay();
      }
      const P = por(); if (zone === 'nav') { const d = P ? dx : dy; if (d) mvNav(d); else if ((P ? dy : dx) > 0 && nf < menuAt()) toGrid(); return; }
      const C = cols(), n = idx[sec][row], L_ = rows[row].items.length;
      if (dx) { if (dx < 0 && n % C === 0) { if (P) bump(-1, 0); else toNav(); return; } if (dx > 0 && (n % C === C - 1 || n === L_ - 1)) return bump(1, 0); idx[sec][row] = n + dx; }
      else { const c = n % C, l = Math.floor(n / C), last = Math.floor((L_ - 1) / C);
        if (dy > 0) { if (l < last) idx[sec][row] = Math.min(L_ - 1, n + C); else if (row < rows.length - 1) { row++; idx[sec][row] = Math.min(c, rows[row].items.length - 1); } else return bump(0, 1); }
        else if (l) idx[sec][row] = n - C; else if (row) { row--; const M = rows[row].items.length; idx[sec][row] = Math.min(M - 1, Math.floor((M - 1) / C) * C + c); } else if (P) return toNav(); else return bump(0, -1); }
      lay();
    }
    /* ---------- İkonların yerini değiştirme ----------
       Tamam basılı tutulunca ikon kalkar: sağ-sol götürür, Tamam bırakır, Geri eski yerine koyar. Fare ve parmakla basılı tutup sürüklenir. */
    let mov = null, okT = 0, movT = 0, rep = false;
    const canMov = () => lv() && !sec && zone === 'grid' && !menu && !busy && !mov && !!it() && it().k === 'app' && rows[row].items.length > 1;
    const boyu = (e) => { let x = 0; for (; e && e !== main; e = e.offsetParent) x += e.offsetLeft; return x; };
    const uc = () => { const e = mov.e, n = idx[sec][row]; e.classList.toggle('ilk', !n); e.classList.toggle('son', n === rows[row].items.length - 1); };
    const movKeep = () => { clearTimeout(movT); movT = setTimeout(() => drop(true), 20000); };
    function lift_(ptr_) { if (!canMov()) return false; const e = elOf(); mov = { e, from: idx[sec][row], ptr: ptr_ || null }; root.classList.add('tasi'); e.classList.add('tas'); uc(); movKeep(); return true; }
    function yerles(j, still) {
      const A = rows[row], i = idx[sec][row]; if (i === j || j < 0 || j >= A.els.length) return; const E = A.els.slice(Math.min(i, j), Math.max(i, j) + 1), X0 = E.map((e) => e.getBoundingClientRect().left), e = A.els[i];
      e.parentElement.insertBefore(e, j > i ? A.els[j].nextSibling : A.els[j]); A.els.splice(j, 0, A.els.splice(i, 1)[0]); A.items.splice(j, 0, A.items.splice(i, 1)[0]); A.els.forEach((x, n) => { x.dataset.n = n; }); idx[sec][row] = j;
      for (const x of E) if (x._yer) { x._yer.cancel(); x._yer = null; } if (still) idx[sec][row] = j; lay(false, still); if (noanim()) return;
      E.forEach((x, n) => { if (mov && mov.ptr && x === e) return; const d = X0[n] - x.getBoundingClientRect().left; if (Math.abs(d) > 1) { const a = x._yer = x.animate([{ transform: `translateX(${d}px)` }, { transform: 'none' }], { duration: 320, easing: EASE }); a.finished.then(() => { if (x._yer === a) x._yer = null; }, () => {}); } });
    }
    function drop(ok) {
      if (!mov) return; const m = mov, e = m.e, x0 = e.getBoundingClientRect().left; clearTimeout(movT); if (!ok) yerles(m.from); mov = null; const ch_ = idx[sec][row] !== m.from; e.style.transform = '';
      root.classList.remove('tasi'); e.classList.remove('tas', 'ilk', 'son'); lay(true, true); lay(false); sig = sigOf(); if (ok && ch_) { st.tvOrd = rows[row].items.map((a) => a.id); S.save(); }
      if (m.ptr && !noanim()) { const d = x0 - e.getBoundingClientRect().left; if (Math.abs(d) > 1) e.animate([{ transform: `translateX(${d}px)`, zIndex: 3 }, { transform: 'none', zIndex: 3 }], { duration: 320, easing: EASE }); }
    }
    // Tamam: kısa basış bırakınca açar, yarım saniye tutmak taşımaya başlar
    function okDown() { clearTimeout(okT); okT = 0; const F = zone === 'kan' && yn === 'tv' && !menu && !kan.y && izl() && !full && kan.L.length > 0; if (!F && !canMov()) return key('ok'); okT = setTimeout(() => { okT = 0; if (F) fav(kan.i); else lift_(); }, 500); }
    function okUp() { if (!okT) return; clearTimeout(okT); okT = 0; key('ok'); }
    /* Basılı tutulan ok tuşu: tekrarı aygıta bırakmak yerine sabit aralıkla kendimiz yürütürüz. Tuşun bırakıldığı kaçarsa kendiliğinden durur */
    let hk = null, hT = 0, hAt = 0, hRep = 0;
    function holdOff(k) { if (k && k !== hk) return; hk = null; clearTimeout(hT); }
    function holdOn(k) {
      holdOff(); hk = k; hAt = hRep = performance.now();
      hT = setTimeout(function f() { const n = performance.now(); if (!hk || !TV.on || S.locked() || S.blocked() || (S.front() && !menu && !dock) || (n - hAt > 1200 && n - hRep > 500)) return holdOff(); rep = true; try { key(hk); } finally { rep = false; } if (hk) hT = setTimeout(f, mov ? 170 : lv() && zone === 'grid' && !menu ? 85 : 120); }, 330);
    }
    const elOf = () => rows[row] && rows[row].els[idx[sec][row]];
    async function open() {
      if (busy || !TV.on) return; const a = it(), e = elOf(); e.classList.add('press'); setTimeout(() => e.classList.remove('press'), 130);
      if (a.k === 'yok') return; if (a.k === 'mus') { if (a.mine()) MU.toggle(); else if (a.at != null) MU.play(a.p, a.at); else { st_play.id = a.id; MU.play(a.p, 0, MU.data().shuf && !a.id.startsWith('al:')); } return; }
      if (a.k === 'vid') { lastVid = a.id; MU.pause(); return S.play(a.p); }
      if (!need(a.id)) { if (dock && S.front() === a.id) return dock_(false); return S.open(a.id); }
      if (a._s) return; a._s = t('Yükleniyor…'); info(); const p = e.querySelector('.pr').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 700, fill: 'forwards', easing: 'ease-in-out' });
      const [ok] = await Promise.all([S.install(a.id), p.finished.catch(() => {})]); p.cancel(); a._s = ok ? t('Yüklendi') : ''; if (it() === a) info(); if (ok) setTimeout(() => { a._s = ''; if (TV.on && it() === a) info(); }, 2500);
    }
    /* ---------- Yayın karesi ----------
       Kanallar bir M3U listesinden gelir (adresle eklenir ya da Videolar klasörüne konan .m3u dosyasından okunur).
       Yayın yalnızca ana ekran görünürken açıktır; uygulama açılınca ya da ekran kilitlenince durur. */
    const box = $('.htv-tv'), iki = [...box.querySelectorAll('video')]; let vid = iki[0], full = false, cur = '', bad = 0, nameT = 0, hls = null;
    const chs = (() => { try { const o = JSON.parse(localStorage.getItem('hama:kanallar')); if (o && Array.isArray(o.L)) return o; } catch { /* bozuk kayıt */ } return { L: [], i: 0, src: '' }; })();
    const chSave = () => { try { localStorage.setItem('hama:kanallar', JSON.stringify(chs)); } catch { /* yer yok */ } };
    const ch = () => chs.L[chs.i] || null, chInfo = () => (ch() ? `${ch().n} · ${chs.i + 1}/${chs.L.length}` : t('Kanal listesi eklemek için seç'));
    function m3u(s, src) {
      s = String(s || '').replace(/^\uFEFF/, ''); if (/#EXT-X-(STREAM-INF|TARGETDURATION)/.test(s)) return /^https?:/.test(src) ? [{ n: new URL(src).hostname, u: src }] : [];
      // Aynı kanal listede birkaç adresle geçebilir: tek kanal olur, biri açılmazsa sıradaki adres denenir (a). r, g, o: yayının istediği Referer, tarayıcı kimliği, Origin
      const L = [], M = new Map(); let n = '', o = {}, say = 0; for (const x of s.split(/\r?\n/)) { const l = x.trim(); let m;
        if (/^#EXTINF/i.test(l)) { n = l.replace(/^#EXTINF:[^,"]*(?:"[^"]*"[^,"]*)*,?/i, '').trim(); o = {}; } else if ((m = /^#EXTVLCOPT:http-(referrer|user-agent|origin)=(.+)$/i.exec(l))) o[{ r: 'r', u: 'g', o: 'o' }[m[1][0].toLowerCase()]] = m[2].trim();
        else if (/^https?:\/\//i.test(l)) {
          const [u, ek] = l.split('|'); for (const e of (ek || '').split('&')) { m = /^(referer|user-agent|origin)=(.+)$/i.exec(e); if (m) try { o[{ r: 'r', u: 'g', o: 'o' }[m[1][0].toLowerCase()]] = decodeURIComponent(m[2]); } catch { /* bozuk ek */ } }
          let h = ''; try { h = new URL(u).hostname; } catch { n = ''; o = {}; continue; }
          const geo = /\[geo-blocked\]/i.test(n), ad = (n.replace(/\s*(\[[^\]]*\]|\(\d+[pi]\))/g, '').trim() || h).slice(0, 80), k = ad.toLowerCase().replace(/\s+(f?hd|sd)$/, ''), a = { u, ...o, ...(geo ? { z: 1 } : {}) }; let c = M.get(k);
          if (!c) { c = { n: ad, a: [] }; M.set(k, c); L.push(c); } c.a.push(a); n = ''; o = {}; if (++say >= 1500) break; } }
      for (const c of L) c.a.sort((p, q) => (p.z || 0) - (q.z || 0)); return L;
    }
    // olu: bu oturumda açılmayan kanallar (10 dk atlanır). ara: açılmayan kanalda aynı yöne en çok kaç kanal daha denenecek
    const olu = new Map(), oldu = (c) => Date.now() - (olu.get(c) || -1e9) < 6e5; let ara = null, si = 0;
    function chSet(L, src) { chs.L = L; chs.i = 0; chs.src = src; chs.v = 2; chs.t = Date.now(); chSave(); stop(); bad = 0; olu.clear(); ara = { d: 1, n: 12 }; if (izl()) { if (!S.front() && L.length) setFull(true); pnl(true); } sync(); info(); }
    // Yayın adresleri sık değişir: internetten eklenen liste günde bir yenilenir, izlenen kanal yerinde kalır
    let yen = 0; async function chYen() { if (yen || !/^https?:/.test(chs.src) || (chs.v === 2 && Date.now() - (chs.t || 0) < 864e5) || !S.online()) return; yen = 1; const src = chs.src, r = await S.m3u(src).catch(() => null), L = r ? m3u(r, src) : []; setTimeout(() => { yen = 0; }, 6e5); if (!L.length || chs.src !== src) return; const c = ch(), i = c ? L.findIndex((x) => x.n === c.n) : 0; chs.L = L; chs.i = Math.max(0, i); chs.v = 2; chs.t = Date.now(); chSave(); olu.clear(); if (!box.classList.contains('play')) { stop(); bad = 0; } sync(); info(); }
    TV.chans = () => ({ n: chs.L.length, src: chs.src }); TV.chClear = () => chSet([], '');
    TV.chAdd = () => S.form('TV kanalları', [{ k: 'u', label: 'Kanal listesinin adresi (M3U)', val: /^http/.test(chs.src) ? chs.src : 'https://', max: 1000 }], 'Ekle', async (v) => {
      const u = v.u.trim(); if (!/^https?:\/\/[^/]+\../i.test(u)) return { msg: 'Adres http:// ya da https:// ile başlamalı.' };
      const r = await S.m3u(u).catch(() => null); if (!r) return { msg: 'Liste indirilemedi. Adresi ve interneti kontrol et.' }; const L = m3u(r, u); if (!L.length) return { msg: 'Bu adreste kanal listesi yok.' }; chSet(L, u); return { ok: true };
    });
    const label = (h, s) => { const n = box.querySelector('.ns'); n.children[0].textContent = h; n.children[1].textContent = s; n.classList.toggle('bos', !ch()); };
    // Kanal değişirken eski yayın, yenisinin ilk görüntüsü gelene kadar oynar (es). oynar: seçili kanalın kendisi oynuyor
    let es = null, oynar = false, oyC = null, tunA = {};
    const bosalt = (v, h) => { if (h) h.destroy(); if (h || v.getAttribute('src')) { v.removeAttribute('src'); v.load(); } }, ses = () => { const m = MU.playing(); if (es) es.v.muted = m; vid.muted = m || !!es; };
    function stop() { clearTimeout(bekT); clearTimeout(bekN); si = 0; if (!cur && !es) return; cur = ''; oynar = false; S.tvHead(null); if (es) { bosalt(es.v, es.h); es = null; } bosalt(vid, hls); hls = null; box.classList.remove('play', 'name'); oyn(); }
    // Seçili kanalı bırakır: oynuyorsa es olur, daha açılmamışsa kapanır
    function birak() {
      clearTimeout(bekT); clearTimeout(bekN); si = 0; if (oynar && !es) { es = { v: vid, h: hls, c: oyC, cur, a: tunA }; vid = iki[vid === iki[0] ? 1 : 0]; } else bosalt(vid, hls);
      hls = null; cur = ''; oynar = false; if (!es) { box.classList.remove('play'); oyn(); }
    }
    // Yeni kanal açılmadı ya da vazgeçildi: eskisi zaten oynuyor, onda kalınır
    function geri() {
      const E = es; clearTimeout(bekT); clearTimeout(bekN); bosalt(vid, hls); es = null; vid = E.v; hls = E.h; cur = E.cur; tunA = E.a; oynar = true; oyC = E.c; si = 0; bad = 0; kotu = ara = null;
      const i = chs.L.findIndex((x) => x === E.c || x.n === E.c.n); if (i >= 0) chs.i = i; S.tvHead({ r: tunA.r, g: tunA.g, o: tunA.o }); if (hls && E.dur) hls.startLoad(); ses(); chSave(); sync(); if (izl()) pnl(true); info();
    }
    // kotu: açılmadığı görülen kanal; arkada yeniden denenirken de "Sinyal Yok" yazar, açılırsa silinir
    let bekT = 0, bekN = 0, kotu = null; const adr = (c) => c.a || [{ u: c.u }];
    // Açılmadı: önce kanalın öteki adresi, sonra (kanal değiştirilirken) aynı yöndeki sıradaki kanal
    const fail = () => {
      if (!cur) return; clearTimeout(bekT); if (hls) { hls.destroy(); hls = null; } oynar = false; if (!es) box.classList.remove('play'); const c = ch(); if (!c) return stop();
      if (S.online() && si < adr(c).length - 1) { si++; return tune(adr(c)[si]); }
      if (S.online()) { olu.set(c, Date.now()); if (ara && ara.n-- > 0 && adim(ara.d)) return; } if (es) { const no = chs.i + 1; geri(); return acilmadi(c, no); } ara = null; bad = Date.now(); kotu = c; chSave(); sync();
    };
    // Sıradaki kanala geçer; bu oturumda açılmadığı görülenler atlanır
    function adim(d) { const n = chs.L.length; let i = chs.i; for (let k = 1; k < n; k++) { i = (i + d + n) % n; if (!oldu(chs.L[i])) { if (es && chs.L[i] === es.c) continue; chs.i = i; birak(); bad = 0; sync(); name_(); info(); return true; } } return false; }
    // .mp4 / .webm gibi düz dosyalar doğrudan, canlı yayın (HLS) hls.js ile açılır
    async function tune(a) {
      const u = a.u, c0 = cur; tunA = a; if (hls) { hls.destroy(); hls = null; } clearTimeout(bekT); bekT = setTimeout(() => { if (cur === c0 && !oynar) fail(); }, 15000);
      clearTimeout(bekN); if (es) bekN = setTimeout(() => { if (es && full && izl()) bil_(); }, 1200);
      // İstek başlıkları tektir: yeni kanalınki farklıysa eskisi yenisini beklerken elindeki görüntüyle oynar
      if (es && es.h && !es.dur && ['r', 'g', 'o'].some((k) => (a[k] || '') !== (es.a[k] || ''))) { es.dur = 1; es.h.stopLoad(); }
      ses(); await S.tvHead({ r: a.r, g: a.g, o: a.o }); if (cur !== c0) return; if (/\.(mp4|webm|mkv|ogv)(\?|$)/i.test(u)) { vid.src = u; vid.play().catch(() => {}); return; }
      const H = await S.hls().catch(() => null); if (cur !== c0) return; if (!H || !H.isSupported()) return fail();
      const h = hls = new H({ maxBufferLength: 20, backBufferLength: 10, capLevelToPlayerSize: true, manifestLoadingTimeOut: 7000, manifestLoadingMaxRetry: 0, levelLoadingTimeOut: 7000, levelLoadingMaxRetry: 1, fragLoadingMaxRetry: 3 }); let fix = 0;
      h.on(H.Events.ERROR, (_e, d) => { if (d.fatal && es && h === es.h) es.dur = 1; if (!d.fatal || h !== hls) return; if (d.type === H.ErrorTypes.MEDIA_ERROR && fix++ < 2) h.recoverMediaError(); else fail(); });
      h.on(H.Events.MANIFEST_PARSED, () => vid.play().catch(() => {})); h.loadSource(u); h.attachMedia(vid);
    }
    // Kanal gelene kadar "Biraz Bekle..", hiçbir adresi açılmazsa ya da kanal yoksa "Sinyal Yok"
    const ns_ = () => { const c = ch(); label(t(c && kotu !== c ? 'Biraz Bekle..' : 'Sinyal Yok'), !c ? t('Kanal listesi eklemek için seç') : kotu === c ? (en() ? `${c.n} isn't on right now` : `${c.n} şu an açılmıyor`) : c.n); };
    function sync() {
      const c = ch(), want = lv() && TV.on && c && !S.front() && !S.locked() && !S.asleep() && !document.hidden && !busy ? adr(c)[0].u : ''; ns_();
      if (!want) return stop(); chYen(); if (cur === want && !(bad && Date.now() - bad > 20000)) return; birak(); cur = want; bad = 0; tune(adr(c)[0]);
    }
    for (const v of iki) {
      v.addEventListener('playing', () => {
        if (v !== vid || !cur) return; bad = 0; kotu = null; clearTimeout(bekT); clearTimeout(bekN); oynar = true; oyC = ch(); iki.forEach((x) => x.classList.toggle('on', x === v)); box.classList.add('play');
        if (es) { const E = es; es = null; bosalt(E.v, E.h); ses(); if (bilN) name_(); } oyn(); izlendi(); olu.delete(ch()); if (ara) { ara = null; chSave(); }
      });
      v.addEventListener('error', () => { if (v === vid && cur && !hls && v.getAttribute('src')) fail(); });
    }
    function acilmadi(c, no) { if (izl()) { if (full) bil_(no, false, 'Şu an açılmıyor'); return; } box.querySelector('.ch').textContent = en() ? `${c.n} isn't on right now` : `${c.n} şu an açılmıyor`; box.classList.add('name'); clearTimeout(nameT); nameT = setTimeout(() => box.classList.remove('name'), 4500); }
    function name_() { const c = ch(); if (!c) return; if (izl()) { if (full) bil_(); return; } box.querySelector('.ch').textContent = `${chs.i + 1}  ${c.n}`; box.classList.add('name'); clearTimeout(nameT); nameT = setTimeout(() => box.classList.remove('name'), 3000); }
    function chan(d, git) {
      const n = chs.L.length; if (n < 2) return; let i = git == null ? chs.i : git; if (git == null) for (let k = 0; k < n; k++) { i = (i + d + n) % n; if (!oldu(chs.L[i])) break; }
      if (MU.playing()) MU.toggle(); clearTimeout(chan.t); chs.i = i; bad = 0; kotu = null; if (es && ch() === es.c) geri(); else { birak(); ara = git == null ? { d, n: 12 } : null; chan.t = setTimeout(() => { chSave(); sync(); }, 250); } ns_(); if (izl()) { if (!S.front() && !dock) setFull(true); pnl(true); } name_(); info();
    }
    // Sayı tuşları: kanal numarası yazılır, bir saniye beklenince geçilir
    let say = '', sayT = 0; const chOn = () => TV.on && !menu && !dock && !S.front() && !S.blocked() && !S.locked() && chs.L.length > 0;
    function rakam(k) { if (!chOn()) return; if (say.length >= 4) return; if (!say && k === '0') return sonK(); say += k; if (izl()) { setFull(true); bil_(+say, true); } box.querySelector('.ch').textContent = say; box.classList.add('name'); clearTimeout(nameT); clearTimeout(sayT); sayT = setTimeout(() => { const i = +say - 1; say = ''; if (i < chs.L.length) { olu.delete(chs.L[i]); if (i !== chs.i) chan(0, i); else name_(); } else name_(); }, 1100); }
    function setFull(v) { if (full !== v) topla(() => full_(v)); }
    function full_(v) { full = v; root.classList.toggle('tam', v); if (izl()) { araOff(); clearTimeout(bilT); bilA = false; if (!v) uyan(); yer(); } if (v) name_(); else if (dock) dock_(false, true); edge(); cen(); }
    const boxOk = (add) => { if (full && add && !chs.L.length) TV.chAdd(); else setFull(!full); }; // kanal yokken: önce tam ekran, orada Tamam ya da yazı liste ekler
    box.addEventListener('click', (e) => { if (busy) return; if (izl()) { if (menu || dock) return side_(false); return full ? ac() : setFull(true); } if (menu || dock) return side_(false); zone = 'tv'; lay(true, true); boxOk(!!e.target.closest('small')); });

    /* ---------- Duvar kağıdı ----------
       Aynı fotoğraf pencerelerin altındaki masaüstü katmanında da (.wall) hazır durur: uygulama kapanırken ana ekran
       geç çizilirse arkada eski duvar kağıdı değil bu görünür. */
    let phNow = 0; const wall = S.desk.querySelector('.wall'); TV.walls = DUVAR.length; TV.wallNow = () => (st.tvWp >= 1 && st.tvWp <= DUVAR.length ? st.tvWp | 0 : 4);
    async function photo() {
      const k = TV.wallNow(); if (!lv()) { phNow = 0; root.style.removeProperty('--b0'); wall.style.background = bgOf()[0]; return; } if (phNow === k) return; phNow = k;
      const src = `assets/duvar/${k}.webp`, im = new Image(); im.src = src; try { await im.decode(); } catch { /* yine de denenir */ } if (phNow !== k) return;
      const [a, b] = root.querySelectorAll('.htv-ph i'), n = a.classList.contains('on') ? b : a, o = n === a ? b : a; n.style.backgroundImage = `url("${src}")`; n.style.zIndex = 1; o.style.zIndex = 0; n.classList.add('on');
      wall.style.background = `url("${src}") center/cover no-repeat ${DUVAR[k - 1]}`; document.body.style.backgroundColor = DUVAR[k - 1]; root.style.setProperty('--b0', DUVAR[k - 1]); // düz renk #tv kuralından gelir: bar uygulamanın üstünde açılınca (.cek) zemin kalkar, uygulama görünür
      setTimeout(() => { if (phNow === k) { o.classList.remove('on'); o.style.backgroundImage = ''; } }, 1000);
    }
    TV.photo = (k) => { st.tvWp = k; S.save(); photo(); };
    // Barın üstünde açılan her şey (soru, hata, ses, bildirim, hızlı menü) --sb yüksekliğinden başlar: bar görünürken barın boyu, değilken 0
    // Değer body'ye değil yalnızca kullanan beş öğeye yazılır, yoksa her açılıp kapanmada bütün sayfanın stili yeniden hesaplanıyor
    const sbE = ['#modal', '#hint', '#osd', '#toast', '#ckRing'].map((q) => document.querySelector(q)).concat(side).filter(Boolean);
    let sbH = -1, slH = -1; const edge = () => { if (izl()) return kenar(); const h = lv() && TV.on && !S.locked() && (dock || (!S.front() && !full)) && !document.querySelector('#welcome.show') ? main.offsetHeight : 0, d = h - sbH; if (!d) return; sbH = h; for (const e of sbE) e.style.setProperty('--sb', h + 'px');
      if (lv() && !noanim()) side.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: d > 0 ? 520 : 360, easing: 'cubic-bezier(.22,1,.36,1)' }); };
    // Site tam ekrandayken üstünde yalnızca "popover" katmanı görünür
    const lift = (e, v) => { if (!e) return; try { if (v && document.fullscreenElement) { if (!e.matches(':popover-open')) { e.popover = 'manual'; e.showPopover(); } } else if (e.hasAttribute('popover')) { if (e.matches(':popover-open')) e.hidePopover(); e.removeAttribute('popover'); } } catch { /* katman kapanmış */ } };
    { const mo = new MutationObserver((L) => { for (const x of L) if (/\b(show|open)\b/.test(x.target.className)) { edge(); if (x.target.id === 'osd') { lift(x.target, true); if (lv()) S.mute(); } else if (x.target.id === 'modal' || x.target.id === 'ckRing') fullOut(); } else if (x.target.id === 'osd') lift(x.target, false); }); for (const q of ['#modal', '#hint', '#osd', '#toast', '#ckRing']) { const e = document.querySelector(q); if (e) mo.observe(e, { attributes: true, attributeFilter: ['class'] }); } }
    // Çentik: uygulama ya da tam ekran yayın öndeyken altta durur; videoda yalnızca fare oynayınca görünür
    function cen() { const f = S.front(), on = lv() && TV.on && !dock && !busy && !S.locked() && (!!f || (full && !izl())), w = f && S.wins()[f]; notch.classList.toggle('vid', full || !!document.fullscreenElement || f === 'player' || !!(w && w.matches('.wyt'))); document.body.classList.toggle('tvcen', on); lift(notch, on); }
    let cmT = 0; const cenShow = () => { document.body.classList.add('tvcm'); clearTimeout(cmT); cmT = setTimeout(() => document.body.classList.remove('tvcm'), 3000); }; addEventListener('pointermove', cenShow, { passive: true }); addEventListener('keydown', cenShow, { capture: true, passive: true });
    document.addEventListener('fullscreenchange', () => { lift(notch, false); cen(); cenShow(); });
    // Site tam ekrandayken dışındaki hiçbir şeye tıklanamaz; bar ve menü o sırada bir <dialog> içinde durur
    const dlg = document.createElement('dialog'); dlg.id = 'tvd'; S.desk.appendChild(dlg); dlg.addEventListener('cancel', (e) => e.preventDefault());
    dlg.tabIndex = -1; addEventListener('pointerdown', (e) => { if (dock && !menu && !(e.target.closest && e.target.closest('.htv-main,.htv-end,.htv-yan,.htv-pnl,#tvs,#modal,#osk'))) side_(false); }, true);
    let dockT = 0;
    function dock_(v, now, q) {
      if (izl() && v && !S.front()) return ac(); if (dock === v) return; drop(true); dock = v; qo = !!(v && q); clearTimeout(dockT); const f = S.front(); if (izl() && v) secOf(f);
      if (v) { ptrOff(); const T = f && tileOf(f); if (T) { row = T.r; idx[sec][row] = T.n; } zone = 'grid'; root.classList.toggle('cek', !!f); if (izl()) { root.classList.add('an'); root.classList.remove('m1', 's1', 'p1', 'b1'); } if (document.fullscreenElement) { dlg.append(root, side); dlg.showModal(); dlg.focus(); } marks(); lay(true); const B = [main, $('.htv-end')]; for (const e of B) e.style.transition = 'none'; void main.offsetWidth; for (const e of B) e.style.transition = ''; root.classList.remove('an'); root.classList.add('acik'); yer(); const a = document.activeElement; if (a && a.tagName === 'WEBVIEW') a.blur(); }
      else { araOff(); root.classList.remove('acik'); yer(); const end = () => { root.classList.remove('cek'); if (dlg.open) { dlg.close(); S.desk.append(root, side); if (S.front() === f && f && !now) S.focusInto(f); } }; if (now || noanim()) end(); else dockT = setTimeout(end, 400); if (full && !f && !izl()) zone = 'tv'; else zone = 'grid'; lay(true, true); if (f && !now) S.focusInto(f); }
      edge(); cen();
    }
    { let y0 = null; notch.addEventListener('pointerdown', (e) => { y0 = e.clientY; notch.setPointerCapture(e.pointerId); }); notch.addEventListener('pointermove', (e) => { if (y0 !== null && y0 - e.clientY > 24) { y0 = null; dock_(true); } }); notch.addEventListener('pointerup', () => { if (y0 !== null) { y0 = null; dock_(true); } }); }
    // Ayarlar'dan düzen değişince ana ekran yeniden kurulur
    function mode() { const v = lv(); root.classList.toggle('serit', v); document.body.classList.toggle('tvserit', v); const z = izl(); if (root.classList.contains('izle') !== z) { setFull(false); root.classList.remove('m1', 's1', 'p1', 'b1'); for (const e of [...sbE, box]) e.style.removeProperty('--sl'); sbH = slH = -1; } root.classList.toggle('izle', z); document.body.classList.toggle('tvizle', z); photo(); if (!v) { setFull(false); stop(); } edge(); cen(); }
    TV.layout = () => { drop(true); mode(); idx = []; sec = nf = row = 0; zone = 'grid'; sig = ''; build(); bgDraw(); tabs(); draw(true); sync(); basla(); };
    function kill() { const a = it(); if (a.k === 'app' && S.wins()[a.id]) S.close(a.id); }

    /* ---------- Televizyon düzeni ----------
       Yayın bütün ekranı kaplar (full = izleniyor, üstünde menü yok). Sol tuş menüyü açar; bölümler ya alttan uygulama şeridi (S)
       ya da menünün yanından bir liste (P) getirir. Uygulama öndeyken aynı menü ve şerit uygulamanın üstüne gelir (dock).
       qo: uygulamanın üstüne yalnızca hızlı menü geldi, sol menü ve şerit gelmedi. */
    const NAV = ['ara', 'tv', 'vid', 'muz', 'uyg', 'ayar', 'kapat'], SER = ['uyg', 'vid', 'muz'], PAN = ['tv', 'ara', 'kapat'], NAD = { ara: 'Ara', tv: 'TV', vid: 'Videolar', muz: 'Müzik', uyg: 'Uygulamalar', ayar: 'Ayarlar', kapat: 'Kapat' };
    const yan = $('.htv-yan'), pan = $('.htv-pnl'), bas = pan.querySelector('.bas'), lst = pan.querySelector('.l'), dol = lst.firstChild, bil = $('.htv-bil');
    let yn = 'uyg', son = 'uyg', ni = 4, qo = false, bakT = 0, bilT = 0, bilA = false, gizT = 0; const kan = { L: [], i: 0, y: false, q: '' };
    const oyn = () => { const p = box.classList.contains('play'); root.classList.toggle('oyn', p); document.body.classList.toggle('tvoyn', p && izl()); if (p) uyan(); };
    TV.izleniyor = () => izl() && full && !!cur && box.classList.contains('play') && !S.front();
    const aninda = (f) => { root.classList.add('an'); f(); void root.offsetWidth; root.classList.remove('an'); };
    // Neyin görüneceği tek yerden: menü (m1), şerit (s1), liste (p1), kanal bilgisi (b1)
    let bos = 0, topN = 0, bek = false;
    const topla = (f) => { topN++; try { return f(); } finally { if (!--topN && bek) { bek = false; yer(); } } }; // art arda değişiklikler tek geçiş olur
    function yer(evde) {
      if (!izl()) return; if (topN) { bek = true; return; } const f = !evde && S.front(), o = f ? dock && !qo : !full, s = o && !menu && SER.includes(yn), p = o && !menu && PAN.includes(yn);
      const Y = [['m1', o], ['s1', s], ['p1', p], ['b1', full && !f && bilA && !menu]].map(([c, v]) => [c, !!v, root.classList.contains(c)]), gir_ = Y.some(([c, v, e]) => c !== 'm1' && v && !e) || (menu && !yer.m), cik = Y.some(([c, v, e]) => c !== 'm1' && !v && e), an = root.classList.contains('an'), n = performance.now();
      // Aynı yerde biri çıkarken öteki girmez: giren, çıkanın bitmesini bekler
      if (an) bos = 0; else { if (yer.m && !menu) bos = Math.max(bos, n + 190); if (cik) bos = Math.max(bos, n + (gir_ ? 90 : 210)); } const d = an ? 0 : Math.max(0, bos - n, p && !root.classList.contains('p1') && !root.classList.contains('m1') ? 190 : 0) / 1000;
      if (gir_ || cik) { root.classList.toggle('gec', gir_ && cik); if (gir_) { root.style.setProperty('--d', d.toFixed(3) + 's'); side.style.setProperty('--dm', d.toFixed(3) + 's'); } } yer.m = menu;
      for (const [c, v] of Y) root.classList.toggle(c, v);
      yan.querySelectorAll('button').forEach((b, n) => { b.classList.toggle('f', zone === 'nav' && !menu && n - 1 === ni); b.classList.toggle('on', n ? NAV[n - 1] === yn && zone !== 'nav' && !menu : menu); }); kenar(); cen();
    }
    // Soru, bildirim, ses çubuğu: şeridin ya da kanal bilgisinin üstünde (--sb), menünün sağında (--sl) açılır
    function kenar() {
      const v = TV.on && !S.locked() && !document.querySelector('#welcome.show'), c = root.classList, h = !v ? 0 : c.contains('s1') && (!S.front() || dock) ? main.offsetHeight : c.contains('b1') ? bil.offsetHeight : 0, w = v && c.contains('m1') && (!S.front() || dock) ? yan.offsetWidth + (c.contains('p1') ? pan.offsetWidth : 0) : 0;
      if (h !== sbH) { sbH = h; for (const e of sbE) e.style.setProperty('--sb', h + 'px'); } if (w !== slH) { slH = w; for (const e of [...sbE, box]) e.style.setProperty('--sl', w + 'px'); }
    }
    function yanCiz() {
      yan.innerHTML = `<button class="htv-saat notr" tabindex="-1" aria-label="${esc(t('Hızlı menü'))}"><span></span><i class="n"></i><i class="b"></i></button>` + NAV.map((k) => `<button class="notr${k === 'kapat' ? ' son' : ''}" tabindex="-1" data-k="${k}"><i>${IC.m[k]}</i>${esc(k === 'kapat' && en() ? 'Power' : t(NAD[k]))}</button>`).join(''); root._k = '';
      yan.querySelectorAll('button').forEach((b, n) => { b.onclick = () => { if (busy) return; if (menu) side_(false, true); ni = n - 1; gir(); }; });
    }
    // Yayın sürerken menü bir süre kullanılmazsa kendiliğinden çekilir
    function uyan() { clearTimeout(gizT); if (izl() && !full) gizT = setTimeout(() => { if (TV.on && !full && !menu && !dock && !busy && !mov && !S.front() && !S.blocked() && !S.locked() && !S.osk.on() && !araAc() && box.classList.contains('play')) setFull(true); else uyan(); }, 25000); }
    const secOf = (id) => { const p = SER.indexOf(yn), had = p === sec && tileOf(id); if (!had) { sec = row = 0; draw(true); } yn = son = SER[sec]; ni = NAV.indexOf(yn); zone = 'grid'; };
    // Bölümü gösterir: şeritse kutuları, listeyse satırları hazırlar. Odak menüde kalır
    function bak(k) { clearTimeout(bakT); if (yn === 'ara' && k !== 'ara') araOff(); yn = k; const n = SER.indexOf(k); if (n >= 0 && n !== sec) { build(); go(n); } if (PAN.includes(k)) pnl(); yer(); }
    function ac(k) { topla(() => { setFull(false); zone = 'nav'; yn = k || son; ni = NAV.indexOf(yn); bak(yn); lay(true, true); uyan(); yer(); if (k) gir(); }); }
    function gir() {
      const k = NAV[ni]; if (!k) return side_(true); if (k === 'ayar') { zone = 'nav'; bak(''); return S.open('settings'); }
      bak(k); if (SER.includes(k)) { son = k; zone = it().k === 'yok' ? 'nav' : 'grid'; lay(true, true); } else { zone = 'kan'; if (k === 'ara') { const i = bas.querySelector('input'); i.focus(); i.select(); setTimeout(kbd, 60); } } yer(); pnl(true);
    }
    function geriNav() { araOff(); kan.y = false; zone = 'nav'; ni = Math.max(0, NAV.indexOf(yn)); lay(true, true); pnl(true); yer(); }
    function izKey(k) {
      uyan(); const f = S.front(); if (k === 'menu') return side_(true); if (f && !dock) { if (k === 'home') TV.home(); return; }
      if (k === 'home') { if (f) return TV.home(); return full ? ac() : setFull(true); }
      if (full && !f) { if (!chs.L.length || k === 'left' || k === 'back') return rep ? undefined : ac(); if (k === 'up' || k === 'down') return chan(k === 'up' ? 1 : -1); if (k === 'ok' && bilA) return ac('tv'); if (k === 'ok' || k === 'right') bil_(); return; }
      if (zone === 'nav') {
        if (k === 'up' || k === 'down') { const n = ni + (k === 'up' ? -1 : 1); if (n < -1 || n >= NAV.length) return; ni = n; const s = NAV[n], g = SER.includes(s) || s === 'tv' ? s : ''; clearTimeout(bakT); if (g !== yn) bakT = setTimeout(() => { if (zone === 'nav' && !full) bak(g); }, 130); return yer(); }
        if (k === 'ok' || k === 'right') { if (!rep) gir(); } else if (k === 'back' || (k === 'left' && !rep)) { if (dock) dock_(false); else if (k === 'back' || chs.L.length) setFull(true); } return;
      }
      if (zone === 'kan') {
        const n = kan.L.length, r = kan.L[kan.i];
        if (k === 'up' || k === 'down') { kan.y = false; if (yn === 'ara' && k === 'up' && !kan.i) { const i = bas.querySelector('input'); i.focus(); return; } if (n) kan.i = rep ? Math.max(0, Math.min(n - 1, kan.i + (k === 'up' ? -1 : 1))) : (kan.i + (k === 'up' ? -1 : 1) + n) % n; return pnl(true, true); }
        if (k === 'right') { if (r && r.fav != null) { kan.y = true; pnl(true); } return; } if (k === 'left' && kan.y) { kan.y = false; return pnl(true); } if (k === 'left' || k === 'back') return rep ? undefined : geriNav();
        if (k === 'ok') { if (!r) { if (yn === 'ara') kbd(true); return; } if (kan.y) fav(kan.i); else r.go(); } return;
      }
      if (k === 'left') { if (idx[sec][row]) { idx[sec][row]--; lay(); } else if (!rep) geriNav(); } else if (k === 'right') { if (idx[sec][row] < rows[row].items.length - 1) { idx[sec][row]++; lay(); } else if (!rep) bump(1, 0); }
      else if (k === 'lb' || k === 'rb') { idx[sec][row] = Math.max(0, Math.min(rows[row].items.length - 1, idx[sec][row] + (k === 'lb' ? -6 : 6))); lay(); } else if (k === 'ok') open(); else if (k === 'kill') kill(); else if (k === 'back') geriNav(); else if (k === 'up' && !rep) geriNav();
    }
    /* Kanal bilgisi: numara, ad, saat; birkaç saniye durur. yazi: numara yazılıyor */
    let bilN = false; // alttaki bilgide "Biraz Bekle.." yazıyor
    function bil_(no, yazi, not) {
      const i = (no || chs.i + 1) - 1, c = chs.L[i], m = MU.playing() && MU.cur(); if (!c && !yazi) return; bilN = !yazi && !not && !!es && !oynar && !!cur; const N = not ? t(not) : bilN ? t('Biraz Bekle..') : ''; bil.innerHTML = `<b>${i + 1}</b><span>${N ? `<small>${esc(N)}</small>` : m ? `<small>${esc(`${t('Müzik çalıyor')} · ${m.t}`)}</small>` : ''}${c ? esc(c.n) : ''}</span><em></em>`; root._k = ''; stat(); bilA = true; yer(); clearTimeout(bilT); bilT = setTimeout(function f() { if (es && bilN) { bilT = setTimeout(f, 1000); return; } bilA = bilN = false; yer(); }, 4500);
    }
    // Son kanal: en az birkaç saniye izlenen bir önceki kanal ("0" tuşu)
    let izT = 0; const izlendi = () => { clearTimeout(izT); izT = setTimeout(() => { const c = ch(); if (!c || !oynar || chs.b === c.n) return; chs.o = chs.b; chs.b = c.n; chSave(); }, 4000); };
    function sonK() { const c = ch(), n = c && chs.b && chs.b !== c.n ? chs.b : chs.o, i = chs.L.findIndex((x) => x.n === n); if (i >= 0 && i !== chs.i) chan(0, i); }
    const favs = () => (Array.isArray(chs.f) ? chs.f : []);
    function fav(n) { const r = kan.L[n]; if (!r || r.fav == null) return; const F = favs(); chs.f = r.fav ? F.filter((x) => x !== r.n) : [...F, r.n]; chSave(); const y = kan.y; kan.L = satir(); kan.i = Math.max(0, kan.L.findIndex((x) => x.c === r.c)); kan.y = y; pnl(true, true); }
    // Listenin satırları
    function satir() {
      if (yn === 'tv') { if (!chs.L.length) return [{ ic: 'arti', n: t('Kanal listesi ekle'), go: () => TV.chAdd() }]; const F = favs(), R = chs.L.map((c, i) => ({ c, no: i + 1, n: c.n, fav: F.includes(c.n), get em() { return i === chs.i ? t('İzleniyor') : ''; }, go: () => izleK(i) })); return F.length ? [...F.map((n) => R.find((x) => x.n === n)).filter(Boolean), ...R.filter((x) => !x.fav)] : R; }
      if (yn === 'kapat') return [['kapat', 'Bilgisayarı kapat', () => S.power('poweroff')], ['tekrar', 'Yeniden başlat', () => S.power('reboot')], ['uyku', 'Uyku', () => S.power('suspend')], [st.lockPw ? 'kilit' : 'foto', st.lockPw ? 'Kilitle' : 'Ekran koruyucu', () => S.power('lock')], ...(S.users() > 1 ? [['kisi', 'Kullanıcı değiştir', () => S.switchUser()]] : [])].map(([ic, n, go]) => ({ ic, n: t(n), go }));
      if (yn === 'ara') {
        const fo = (x) => String(x).toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i'), q = fo(kan.q.trim()); if (!q) return []; const hit = (x) => { const y = fo(x); return y.startsWith(q) ? 2 : y.includes(' ' + q) || (q.length > 1 && y.includes(q)) ? 1 : 0; };
        const en_ = (L, ad, n) => L.map((x) => [hit(ad(x)), x]).filter((x) => x[0]).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]), ids = [...new Set([...S.layout().flatMap((x) => (typeof x === 'string' ? [x] : x.a)), ...CAT.keys()])].filter((id) => APPS[id] && S.avail(id));
        return [...en_(ids, (id) => t(APPS[id].n), 6).map((id) => ({ ic: 'uyg', n: t(APPS[id].n), s: need(id) ? t('Yüklemek için seç') : t('Uygulama'), async go() { if (!need(id)) return dock && S.front() === id ? dock_(false) : S.open(id); this.s = t('Yükleniyor…'); pnl(true); if (await S.install(id)) S.open(id); } })),
          ...en_(chs.L.map((c, i) => ({ c, i })), (x) => x.c.n, 8).map(({ c, i }) => ({ no: i + 1, n: c.n, s: t('Kanal'), go: () => izleK(i) })),
          ...en_(vids, (v) => v.n, 5).map((v) => ({ ic: 'vid', n: v.n, s: t('Video'), go() { MU.pause(); S.play(v.p); } })),
          ...en_(MU.list(), (x) => `${x.t} ${x.a || ''}`, 5).map((x) => ({ ic: 'muz', n: x.t, s: [t('Şarkı'), x.a].filter(Boolean).join(' · '), go: () => MU.play([x.p], 0) })),
          { ic: 'web', n: en() ? `Search the web for “${kan.q.trim()}”` : `“${kan.q.trim()}” için web'de ara`, go: () => S.web(kan.q.trim()) }];
      }
      return [];
    }
    function izleK(i) { olu.delete(chs.L[i]); if (dock) dock_(false, true); if (i !== chs.i) chan(0, i); setFull(true); if (S.front()) TV.home(); }
    /* Liste: yalnızca görünen satırlar çizilir (1500 kanallı listede de hafif kalsın). kal: seçim yerinde kalır, kay: seçili satıra kayar */
    const RH = () => Math.round((yn === 'tv' && chs.L.length ? 7.2 : 6.4) * U()); let kayF = 0, kayT = 0;
    function pnl(kal, kay) {
      if (!izl() || !PAN.includes(yn)) return; const k = yn, B = k === 'ara' ? 'ara' : k + S.lang(), h = RH(); if (bas._k !== B) { bas._k = B; bas.className = 'bas' + (k === 'ara' ? '' : ' notr'); if (k === 'ara') { bas.innerHTML = `<input type="text" spellcheck="false" autocomplete="off" placeholder="${esc(t('Ara'))}">`; const i = bas.firstChild; i.oninput = () => { kan.q = i.value; kan.L = satir(); kan.i = 0; lst.scrollTop = 0; pnl(true); }; i.onfocus = () => { if (zone !== 'kan') { zone = 'kan'; yer(); } }; i.onkeydown = (e) => { if (e.key === 'Enter') { S.osk.hide(); const r = kan.L[kan.i]; if (r) r.go(); } }; } else bas.textContent = k === 'tv' ? t('Kanallar') : en() ? 'Power' : t('Kapat'); }
      if (!kal || kan.k !== k) { kan.k = k; kan.y = false; if (k === 'ara') { kan.q = bas.firstChild.value = ''; } kan.L = satir(); kan.i = k === 'tv' ? Math.max(0, kan.L.findIndex((x) => x.no === chs.i + 1)) : 0; dol._h = ''; lst.scrollTop = Math.max(0, kan.i * h - (lst.clientHeight - h) / 2); } else if (k === 'tv' && (kan.v !== chs.L || kan.fv !== chs.f)) { const c = kan.L[kan.i]; kan.L = satir(); kan.i = Math.max(0, kan.L.findIndex((x) => c && x.n === c.n)); }
      kan.v = chs.L; kan.fv = chs.f; dol.style.height = kan.L.length * h + 'px'; if (kay) { const t0 = kayF ? kayT : lst.scrollTop, y = kan.i * h, m = h; kayT = Math.max(0, Math.min(kan.L.length * h - lst.clientHeight, y - m < t0 ? y - m : y + h + m > t0 + lst.clientHeight ? y + h + m - lst.clientHeight : t0)); if (noanim()) lst.scrollTop = kayT; else if (!kayF && Math.abs(kayT - lst.scrollTop) > .5) { let l = performance.now(), p = lst.scrollTop; kayF = requestAnimationFrame(function g(n) { p += (kayT - p) * (1 - Math.exp(-Math.min(50, Math.max(4, n - l)) / 70)); l = n; if (Math.abs(kayT - p) < .6) { lst.scrollTop = kayT; kayF = 0; } else { lst.scrollTop = p; kayF = requestAnimationFrame(g); } }); } }
      ciz();
    }
    function ciz() {
      const h = RH(), a = Math.max(0, Math.floor(lst.scrollTop / h) - 2), z = Math.min(kan.L.length, a + Math.ceil((lst.clientHeight || innerHeight) / h) + 5), F = zone === 'kan'; let H = '';
      for (let i = a; i < z; i++) { const r = kan.L[i], s = F && i === kan.i; H += `<div class="r notr${s ? ' f' : ''}" role="option" aria-selected="${s}" data-i="${i}" style="top:${i * h}px;height:${h}px">${r.no ? `<b>${r.no}</b>` : `<i>${IC.m[r.ic]}</i>`}<span>${esc(r.n)}${r.s ? `<small>${esc(r.s)}</small>` : ''}</span>${r.em ? `<em>${esc(r.em)}</em>` : ''}${r.fav == null ? '' : `<button class="y${r.fav ? ' v' : ''}${s && kan.y ? ' f' : ''}" tabindex="-1" aria-label="${esc(t('Favori'))}">${IC.m.yildiz}</button>`}</div>`; }
      if (dol._h !== H) { dol._h = H; dol.innerHTML = H; }
    }
    lst.addEventListener('scroll', () => ciz(), { passive: true });
    lst.addEventListener('pointerdown', () => { if (kayF) { cancelAnimationFrame(kayF); kayF = 0; } }, { passive: true });
    pan.addEventListener('click', (e) => { const r = e.target.closest('.r'); if (!r || busy) return; const i = +r.dataset.i; if (!kan.L[i]) return; zone = 'kan'; kan.i = i; kan.y = false; yer(); if (e.target.closest('.y')) return fav(i); pnl(true); kan.L[i].go(); });
    // Fare neyin üstündeyse o seçilir
    function uzeri(e) {
      const b = e.closest('.htv-yan button'), r = e.closest('.htv-pnl .r'); if (b) { const n = [...yan.children].indexOf(b) - 1; if (!araAc() && (zone !== 'nav' || n !== ni)) { zone = 'nav'; ni = n; lay(true, true); pnl(true); yer(); } return true; }
      if (r) { const i = +r.dataset.i; if (zone !== 'kan' || i !== kan.i || kan.y) { zone = 'kan'; kan.i = i; kan.y = false; pnl(true); yer(); } return true; } return !!e.closest('.htv-pnl');
    }
    // Arama kutusunda yazarken harfler kutuya gider; yukarı-aşağı sonuçlarda gezer
    const araAc = () => { const a = document.activeElement; return !!a && a.tagName === 'INPUT' && bas.contains(a); };
    function araOff() { if (araAc()) { document.activeElement.blur(); S.osk.hide(); ringTo(null); } }
    function yaz(e) {
      if (!izl() || !araAc()) return false; const i = document.activeElement, d = DIR[e.key]; uyan(); if (S.osk.on()) return true;
      if (d === 'up' || d === 'down' || e.key === 'Enter') { eat(e); setKind('tus'); if (d) { if (kan.L.length && !(d === 'up' && !kan.i)) { kan.i = Math.max(0, Math.min(kan.L.length - 1, kan.i + (d === 'up' ? -1 : 1))); pnl(true, true); } } else if (kan.L[kan.i]) kan.L[kan.i].go(); else kbd(true); return true; }
      if (e.key === 'Escape' || (d === 'left' && !i.selectionStart && !i.selectionEnd)) { eat(e); geriNav(); return true; } return true;
    }
    // Açılışta: kanal varsa yayın, yoksa menü ve uygulamalar
    function basla() { if (!izl()) return; yanCiz(); stat(); zone = 'grid'; yn = son = 'uyg'; ni = 4; aninda(() => { if (chs.L.length && !S.front()) setFull(true); yer(); }); }
    TV.ana = () => (izl() ? key('home') : side_(false));

    /* ---------- Uygulamaya geçiş ve ana ekrana dönüş ---------- */
    const inner = cov.firstChild, geo = () => { const w = cov.clientWidth, h = cov.clientHeight, M = Math.round(Math.min(w, h) * .3); return { x: (w - M) / 2, y: (h - M) / 2, M, w, h }; };
    function tileOf(id) { for (const [r, R] of rows.entries()) for (const [n, a] of R.items.entries()) if ((a.k === 'app' && a.id === id) || (id === 'player' && a.id === lastVid)) return { r, n, e: R.els[n], a }; return null; }
    function rectOf(id) { const f = geo(), T = tileOf(id), b = T && T.e.getBoundingClientRect(), i = b && T.e.querySelector('.ic').getBoundingClientRect(), v = main.getBoundingClientRect(); return b && b.width && b.bottom > v.top + 20 && b.top < v.bottom - 20 ? { left: b.left, top: b.top, width: b.width, height: b.height, i } : { left: f.w / 2 - 90, top: f.h / 2 - 90, width: 180, height: 180, i: { left: f.w / 2 - 50, top: f.h / 2 - 50, width: 100, height: 100 } }; }
    function frames(b) { const f = geo(), i = b.i, k = Math.min(i.width, i.height) / f.M; return [{ transform: `translate(${i.left + (i.width - f.M * k) / 2}px,${i.top + (i.height - f.M * k) / 2}px) scale(${k})` }, { transform: `translate(${f.x}px,${f.y}px)` }]; }
    function clips(b) { const f = geo(); return [{ clipPath: `inset(${b.top}px ${f.w - b.left - b.width}px ${f.h - b.top - b.height}px ${b.left}px round 4px)`, backgroundColor: bgOf()[1] }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', backgroundColor: lv() && st.theme !== 'koyu' ? '#F1F3F5' : '#1C2125' }]; }
    // Örtü kalkınca içi boşaltılır: görünmeyen çark dönmeye devam edip ekranı saniyede 60 kez boşuna çizdiriyordu
    function covOff() { cov.style.visibility = 'hidden'; inner.innerHTML = ''; }
    function fill(id) { const f = geo(); inner.innerHTML = lv() ? '<i class="htv-cark"></i>' : appArt(id); inner.style.width = inner.style.height = f.M + 'px'; cov.style.visibility = 'visible'; cov.style.opacity = 1; cov.getAnimations().forEach((a) => a.cancel()); }
    
    function flat() { const f = geo(); inner.getAnimations().forEach((a) => a.cancel()); inner.style.transform = `translate(${f.x}px,${f.y}px) scale(1)`; cov.style.backgroundColor = st.theme !== 'koyu' ? '#F1F3F5' : '#1C2125'; }
    // Kutu büyür ve ekranı örter; pencere hazır olunca örtü kalkar
    TV.cover = (id) => {
      if (!TV.on || S.front() === id || covId === id) return; drop(true); holdOff(); fullOut(); const cl_ = () => { setFull(false); if (dock) dock_(false, true); side_(false); }; if (izl()) { if (menu || dock) aninda(cl_); } else cl_(); use(id); if (izl() && !noanim()) setTimeout(() => { aninda(() => setFull(false)); stop(); }, 90); else { setFull(false); stop(); } if (noanim()) return; S.osk.hide(); ringTo(null); covId = id; busy = 1; const b = rectOf(id); fill(id); document.body.classList.add('tvgrow'); const o = { duration: 440, easing: EASE, fill: 'both' };
      // Şerit düzeninde kutu büyümez: düz zemin gelir, açılış uzarsa ortada çark döner
      if (lv()) flat(); else inner.animate(frames(b), o); const a = lv() ? cov.animate([{ opacity: 0, transform: 'translateY(7%)' }, { opacity: 1, offset: .3 }, { opacity: 1, transform: 'none' }], { duration: 200, easing: EASE, fill: 'both' }) : cov.animate(clips(b), o);
      const w = () => S.wins()[id], rdy = new Promise((r) => { const t0 = performance.now(); (function f() { const e = w(); if (!e) { if (performance.now() - t0 > 900) return r(); return setTimeout(f, 40); } const wv = e.querySelector('webview[data-src]'); if (wv && !wv.getAttribute('src')) { wv.addEventListener('dom-ready', () => setTimeout(r, 60), { once: true }); return setTimeout(r, 1800); } Promise.race([e._ready || 0, new Promise((x) => setTimeout(x, 900))]).catch(() => {}).then(() => requestAnimationFrame(() => requestAnimationFrame(r))); })(); });
      const grown = a.finished.catch(() => {}).then(() => document.body.classList.remove('tvgrow'));
      Promise.all([grown, rdy]).then(() => { if (covId !== id) return; const e = w(); busy = 0; okYine(); if (!e || e.classList.contains('min')) { covId = null; return shrink(id); } const g = cov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'both' }); g.finished.catch(() => {}).then(() => { if (covId === id) { covId = null; covOff(); } }); edge(); cen(); });
    };
    function shrink(id, done) {
      if (lv()) { busy = 1; cov.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'both' }).finished.catch(() => {}).then(() => { busy = 0; if (covId === null) { covOff(); cov.getAnimations().forEach((a) => a.cancel()); } done && done(); }); return; }
      const b = rectOf(id), o = { duration: 380, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'both' }; busy = 1; inner.getAnimations().forEach((a) => a.cancel()); inner.animate(frames(b).reverse(), o);
      cov.animate(clips(b).reverse(), o).finished.catch(() => {}).then(() => { busy = 0; if (covId === null) { covOff(); cov.getAnimations().forEach((a) => a.cancel()); } done && done(); });
    }
    function leaveApp(id, hide, shut) {
      S.osk.hide(); ringTo(null); ptrOff(); const back = () => { hide(); refresh(); if (izl() && !full) { secOf(id); uyan(); } yer(); edge(); okYine(); sync(); };
      const w = id && S.win(id) || shut, H = !!(w && w.isConnected); if (noanim() || !H) { back(); return; }
      covId = null; document.body.classList.remove('tvgrow'); cov.getAnimations().forEach((a) => a.cancel()); covOff(); busy = 1; refresh(); if (izl() && !full) { secOf(id); uyan(); } if (izl()) aninda(() => yer(true)); if (!full || !izl()) { const T = tileOf(id); if (T && T.a.k === 'app') { row = T.r; idx[sec][row] = T.n; zone = 'grid'; lay(true); } } awake(); if (!(+w.style.zIndex > 9)) w.style.zIndex = 9000;
      // Uygulama küçülüp ana ekrandaki kendi yerine girer. Yol boyunca donuktur; yalnızca yerine varırken kaybolur.
      const f = geo(), b = rectOf(id), k = Math.max(b.height / f.h, b.width / f.w), cx = (f.w - b.width / k) / 2, cy = (f.h - b.height / k) / 2, T = `translate(${b.left - cx * k}px,${b.top - cy * k}px) scale(${k})`, at = (q) => `translate(${(b.left - cx * k) * q}px,${(b.top - cy * k) * q}px) scale(${1 + (k - 1) * q})`, cl = (q) => `inset(${cy * q}px ${cx * q}px round ${4 * q / (1 + (k - 1) * q)}px)`;
      w.style.transformOrigin = '0 0'; const a = lv() ? w.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(5%)' }], { duration: 170, easing: 'ease-out', fill: 'both' }) : w.animate([{ transform: 'none', clipPath: cl(0), opacity: 1 }, { transform: at(.8), clipPath: cl(.8), opacity: 1, offset: .55 }, { transform: T, clipPath: cl(1), opacity: 0 }], { duration: 320, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'both' });
      a.finished.catch(() => {}).then(() => { busy = 0; hide(); marks(); info(); yer(); edge(); okYine(); if (lv()) sync(); requestAnimationFrame(() => { a.cancel(); w.style.transformOrigin = ''; }); });
    }
    // Pencere arka planda açık kalır; kutusunun köşesindeki beyaz üçgen bunu gösterir
    // Site tam ekrandaysa önce o kapanır, yoksa ana ekran onun arkasında kalır
    function fullOut() { const v = document.fullscreenElement; if (!v) return; try { if (v.tagName === 'WEBVIEW') v.executeJavaScript('document.fullscreenElement&&document.exitFullscreen()').catch(() => {}); } catch { /* sayfa kapandı */ } document.exitFullscreen().catch(() => {}); }
    TV.home = () => { if (izl() && dock) dock_(false, true); side_(false); fullOut(); const id = S.front(); if (!id || busy) return; if (id === 'player') return S.close(id); leaveApp(id, () => S.hideAll()); };
    TV.closing = (id, end, el) => leaveApp(id, end, el);
    TV.changed = () => { if (TV.on) { marks(); info(); } };
    // Uygulama açılıp kapanınca oku bir site çizmiş olabilir: gizliyse yeniden gizlenir
    const okYine = () => { for (const ms of [120, 600, 1600]) setTimeout(() => { if (hidC) S.curAgain(); }, ms); };
    function use(id) { if (!APPS[id] || !S.avail(id)) return; st.tvUse = { ...(st.tvUse || {}), [id]: Date.now() }; S.save(); }
    // Dönünce "son kullanılanlar" yeniden sıralanır; seçili uygulama seçili kalır
    function refresh() { if (mov) return; const a = SEC.length ? it() : null, id = a && a.k === 'app' && !(izl() && sec && zone !== 'grid') ? a.id : null; build(); if (!id && izl() && zone !== 'grid') { row = 0; idx[sec][0] = 0; } if (id) { let f = null; SEC[sec][1].some((R, r) => { const n = R[1].findIndex((x) => x.k === 'app' && x.id === id); if (n >= 0) f = [r, n]; return n >= 0; }); if (f) { row = f[0]; idx[sec][row] = f[1]; } } tabs(); draw(); }

    /* ---------- Hızlı menü ---------- */
    let mrows = [];
    function menuRows() {
      const f = S.front(), c = MU.cur(), wn = st.cap && !st.cap.wifi, bn = st.cap && !st.cap.bt, net = st.eth && st.eth.connected ? t('Kablolu') : st.wifi ? st.ssid || t('Bağlı değil') : t('Kapalı');
      return [
        ...(f ? [['ev', 'Ana ekran', { go: () => TV.home() }], ['carpi', 'Uygulamayı kapat', { go: () => { side_(false); S.close(f); } }], ...(hasRc() ? [['imlec', 'İmleç', { go: ptrOn }]] : []), 0] : []),
        ...(c ? [[MU.playing() ? 'dur' : 'cal', c.t, { raw: 1, sub: c.a, keep: 1, go: () => MU.toggle(), adj: (d) => (d > 0 ? MU.next() : MU.prev()) }], 0] : []),
        [st.vol ? 'ses' : 'sus', 'Ses', { v: () => st.vol, set: (v) => S.vol(v), min: 0, na: st.cap && st.cap.audio === false }], ...(st.cap && st.cap.bri === false ? [] : [['isik', 'Parlaklık', { v: () => st.bri, set: (v) => S.bri(v), min: 10 }]]), 0,
        ['wifi', 'Wi-Fi', { sub: net, on: () => st.wifi, keep: 1, na: wn, go: () => S.toggle('wifi') }], ['bt', 'Bluetooth', { on: () => st.bt, keep: 1, na: bn, go: () => S.toggle('bt') }], ['ay', 'Rahatsız etme', { on: () => st.dnd, keep: 1, go: () => S.toggle('dnd') }], ['gece', 'Gece ışığı', { on: () => st.night, keep: 1, go: () => S.toggle('night') }],
        ...(st.notes.length ? [0, ...st.notes.slice(0, 2).map((n) => ['zil', n.m, { raw: 1, sub: `${t(APPS[n.app] ? APPS[n.app].n : '')} · ${n.t}`, go: () => { side_(false); if (APPS[n.app] && n.app !== 'battery') S.open(n.app); } }])] : []), 0,
        ['ayar', 'Ayarlar', { go: () => { side_(false); S.open('settings'); } }], ['kilit', st.lockPw ? 'Kilitle' : 'Ekran koruyucu', { go: () => S.power('lock') }], ...(S.users() > 1 ? [['kisi', 'Kullanıcı değiştir', { go: () => { side_(false); S.switchUser(); } }]] : []), ['uyku', 'Uyku', { go: () => S.power('suspend') }], ['tekrar', 'Yeniden başlat', { go: () => S.power('reboot') }], ['kapat', 'Bilgisayarı kapat', { go: () => S.power('poweroff') }],
      ];
    }
    function menuDraw() {
      const P = side.querySelector('.pan'), all = menuRows(); mrows = all.filter(Boolean); mf = Math.min(mf, mrows.length - 1); let n = 0;
      const cell = (m) => { const [ic, l, o] = m, k = n++, v = o.v && o.v(); return `<button tabindex="-1" class="r notr${o.v ? ' sl' : ''}${k === mf ? ' f' : ''}${o.na ? ' na' : ''}" data-k="${k}"><i>${IC[ic]}</i><span>${esc(o.raw ? l : t(l))}${o.sub ? `<small>${esc(o.sub)}</small>` : ''}</span>${o.v ? `<em>${en() ? v + '%' : '%' + v}</em><span class="s"><b style="transform:scaleX(${v / 100})"></b></span>` : o.on ? `<em class="sw${o.on() ? ' on' : ''}"></em>` : '<em></em>'}</button>`; };
      const G = [[]]; for (const m of all) { if (!m || (m[2].v && lv())) G.push([]); if (m) G[G.length - 1].push(m); }
      const h = lv() ? G.filter((g) => g.length).map((g) => `<div class="g">${g.map(cell).join('')}</div>`).join('') : `<h2 class="notr">${esc(t('Hızlı menü'))}</h2>` + all.map((m) => (m ? cell(m) : '<div class="sep"></div>')).join('');
      if (P._h !== h) { const y = P.scrollTop; P._h = h; P.innerHTML = h; P.scrollTop = y; if (inT) rowsIn(); }
      const F = P.querySelector('.f'); if (F && kind !== 'fare' && kind !== 'dok') { if (mf === 0) P.scrollTop = 0; else F.scrollIntoView({ block: 'nearest' }); }
    }
    // Açılırken satırlar panelin biraz gerisinden gelir, sırayla yerine oturur. İçerik o sırada yenilenirse kaldığı yerden sürer
    let inT = 0;
    function rowsIn() {
      const now = performance.now(), past = now - inT, u = parseFloat(getComputedStyle(side.querySelector('.pan')).fontSize) || 16; if (past > 700) { inT = 0; return; }
      side.querySelectorAll('.pan .g').forEach((g, i) => { const a = g.animate([{ opacity: 0, transform: `translateY(${(1.6 + i * .9) * u}px)` }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 40 + i * 35, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }); a.currentTime = past; });
    }
    // keep: menü kapanır ama çekilmiş bar yerinde kalır
    function side_(v, keep) {
      drop(true);
      if (!v && dock && !keep && (!izl() || qo || !menu)) dock_(false); if (menu === v || (v && (!TV.on || busy))) return; if (v && izl()) { araOff(); if (S.front() && !dock) dock_(true, false, true); } else if (v && lv()) { if (S.front() || full) dock_(true); zone = 'dots'; lay(false, true); edge(); }
      menu = v; document.body.classList.toggle('tvmen', v && lv()); if (v) ptrOff(); clearInterval(navT); if (v && lv()) { mf = 0; menuDraw(); inT = noanim() || izl() ? 0 : performance.now(); if (inT) rowsIn(); } else inT = 0; yer(); if (izl() && !v) uyan(); side.classList.toggle('on', v);
      if (v) { mf = 0; side.querySelector('.pan').scrollTop = 0; S.pull(); menuDraw(); navT = setInterval(menuDraw, 700); const a = document.activeElement; if (a && a.tagName === 'WEBVIEW') a.blur(); }
      else { const f = S.front(); if (f && !dock) S.focusInto(f); if (card._grab) setTimeout(cardRing, 60); }
    }
    TV.menu = side_; TV.isMenu = () => menu || dock;
    // Şeritte menü satır satırdır: yukarı-aşağı satır, sağ-sol yandaki düğme. Son satırdan aşağı inince bara dönülür
    function mvMenu(d) {
      const E = [...side.querySelectorAll('.r')], e = E[mf], g = e && e.parentElement; if (!e) return; if (d === 'left' || d === 'right') { if (mrows[mf][2].set || mrows[mf][2].adj) return adj(d === 'left' ? -1 : 1); const n = E[mf + (d === 'left' ? -1 : 1)]; if (n && n.parentElement === g) { mf = E.indexOf(n); menuDraw(); } return; }
      const G = d === 'up' ? g.previousElementSibling : g.nextElementSibling; if (!G) { if (d === 'down' && !izl()) side_(false, true); return; } const b = e.getBoundingClientRect(), x = e.matches('.sl') ? 0 : b.left + b.width / 2, m = (q) => { const c = q.getBoundingClientRect(); return Math.abs(c.left + c.width / 2 - x); }; mf = E.indexOf([...G.children].reduce((p, q) => (m(q) < m(p) ? q : p))); menuDraw();
    }
    function act(k) { const o = mrows[k][2]; if (o.na || !o.go) return; if (!o.keep) { side_(false); if (izl() && dock) dock_(false); } o.go(); if (menu) setTimeout(menuDraw, 30); }
    function adj(d) { const o = mrows[mf][2]; if (o.na) return; if (o.set) { o.set(Math.max(o.min, Math.min(100, o.v() + d * 5))); menuDraw(); } else if (o.adj) o.adj(d); else if (o.on && (d > 0) !== !!o.on()) act(mf); }
    const slide = (e, r) => { const o = mrows[+r.dataset.k][2], s = r.querySelector('.s'); if (!s || !o.set || o.na) return false; const b = s.getBoundingClientRect(); o.set(Math.max(o.min, Math.min(100, Math.round((e.clientX - b.left) / b.width * 100)))); r.querySelector('em').textContent = en() ? o.v() + '%' : '%' + o.v(); s.firstChild.style.transform = `scaleX(${o.v() / 100})`; return true; };
    let drag = null;
    side.addEventListener('pointerdown', (e) => { const r = e.target.closest('.r'); if (!r) return; mf = +r.dataset.k; side.querySelectorAll('.r').forEach((x) => x.classList.toggle('f', x === r)); if (e.target.closest('.s') || e.offsetY > r.clientHeight * .5) { if (slide(e, r)) { drag = r; clearInterval(navT); } } });
    addEventListener('pointermove', (e) => { if (drag) slide(e, drag); }); addEventListener('pointerup', () => { if (drag) { drag = null; if (menu) { clearInterval(navT); navT = setInterval(menuDraw, 700); } } });
    side.addEventListener('click', (e) => { if (e.target.closest('.dim')) return side_(false); const r = e.target.closest('.r'); if (r && !mrows[+r.dataset.k][2].set) act(+r.dataset.k); });

    /* ---------- Giriş, çıkış ---------- */
    TV.enter = () => {
      if (TV.on) return; TV.on = true;
      mode(); idx = []; sec = nf = 0; row = 0; zone = 'grid'; sig = ''; build(); S.hideAll(); document.body.classList.add('tvos'); tabs(); stat(); draw(true); scanVid(); basla();
      if (!noanim()) for (const q of ['.htv-side', '.htv-foot']) $(q).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300, fill: 'backwards' });
      sync(); edge(); tick = setInterval(() => { stat(); sync(); photo(); edge(); cen(); }, 2000); offMu = MU.on((k) => { if (!TV.on) return; if (k !== 'time') ses(); if (k === 'time') return void (!S.front() && prog()); if (SEC[sec][0] === 'Müzik' && (MU.list().length !== libN || (k === 'lib' && izl()))) return refresh(); prog(); if (!S.front()) info(); }); padOn();
    };
    let tick = 0, offMu = null;
    // Ekran koruyucudan dönüş: ana ekran hafifçe yerine oturur
    TV.wake = () => { if (TV.on && !lv() && !S.front() && !noanim()) root.animate([{ transform: 'scale(1.035)' }, { transform: 'none' }], { duration: 420, easing: EASE }); };
    // Ayarlar > Özelleştirme: arka plan seçimi
    TV.bgs = [['uyg', 'Uygulamaya göre'], ['dalga', 'Dalga'], ['tepe', 'Tepeler'], ['halka', 'Halkalar']]; TV.bg = () => bgDraw(); TV.bgNow = () => (BG[st.tvBg] ? st.tvBg : 'uyg');
    TV.bgArt = (k) => (k === 'uyg' ? `<svg viewBox="0 0 128 72" aria-hidden="true">${['files', 'browser', 'calc', 'music'].map((id, n) => `<g transform="translate(${n * 32})" color="#fff"><rect width="32.5" height="72" fill="${shade(S.color(id))[0]}"/><g transform="translate(6 26) scale(.84)" opacity=".5">${S.glyph(id).replace('<svg ', '<svg width="24" height="24" ')}</g></g>`).join('')}</svg>` : `<svg viewBox="0 0 128 72" aria-hidden="true"><rect width="128" height="72" fill="${BG[k][0]}"/>${BG[k][3]}</svg>`);
    TV.relang = () => { if (!TV.on) return; drop(true); libN = -1; yanCiz(); pnl(true); build(); tabs(); draw(); $('.htv-hint')._k = ''; hints(); if (menu) menuDraw(); };

    /* ---------- Klavye, fare, dokunma ---------- */
    function key(k) {
      awake();
      if ((k === 'lb' || k === 'rb') && lv() && !mov && (full || zone === 'tv' || (izl() && zone === 'kan' && yn === 'tv')) && chOn()) return chan(k === 'lb' ? 1 : -1);
      if (mov) { if (k === 'left' || k === 'right') { if (mov.ptr) return; movKeep(); yerles(idx[sec][row] + (k === 'left' ? -1 : 1)); return uc(); } if (k === 'back') return drop(false); drop(true); if (k !== 'menu' && k !== 'home') return; }
      if (menu && lv() && DIR['Arrow' + k[0].toUpperCase() + k.slice(1)]) return mvMenu(k);
      if (menu) { if (k === 'up' || k === 'down') { mf = Math.max(0, Math.min(mrows.length - 1, mf + (k === 'up' ? -1 : 1))); menuDraw(); } else if (k === 'left' || k === 'right') adj(k === 'left' ? -1 : 1); else if (k === 'ok') act(mf); else if (k === 'back' || k === 'menu') side_(false); else if (k === 'home') { side_(false); TV.home(); } return; }
      if (busy) return; if (izl()) return izKey(k); if (dock && k === 'back') return dock_(false); if (k === 'menu') return side_(true); if (S.front() && !dock) { if (k === 'home') TV.home(); return; }
      if (full && !dock && (k === 'back' || k === 'home')) return setFull(false);
      if (dock && k === 'home') { dock_(false, true); setFull(false); return TV.home(); }
      if (lv() && zone === 'grid' && (k === 'lb' || k === 'rb')) { idx[sec][row] = Math.max(0, Math.min(rows[row].items.length - 1, idx[sec][row] + (k === 'lb' ? -7 : 7))); return lay(); }
      ({ left: () => mv(-1, 0), right: () => mv(1, 0), up: () => mv(0, -1), down: () => mv(0, 1), ok: () => (zone === 'dots' ? side_(true) : zone === 'tv' ? boxOk(true) : zone === 'grid' ? open() : nf === menuAt() ? side_(true) : toGrid()), back: () => { if (zone === 'tv' || zone === 'dots') toGrid(); else if (lv()) { idx[sec][row] = 0; lay(); } else if (zone === 'grid') toNav(); }, lb: () => go(sec - 1), rb: () => go(sec + 1), kill: () => zone === 'grid' && kill() }[k] || (() => {}))();
    }
    const KM = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'ok', ' ': 'ok', Escape: 'back', Backspace: 'back', Delete: 'kill', ContextMenu: 'menu', m: 'menu', M: 'menu', q: 'lb', Q: 'lb', e: 'rb', E: 'rb', PageUp: 'lb', PageDown: 'rb' };
    const DIR = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

    /* ---------- Uygulamaların içinde gezinme ----------
       Kumandada ve oyun kolunda imleç yok: ok tuşları beyaz çerçeveyi en yakın düğmeye götürür, Tamam gerçek bir tıklama yapar.
       Klavyesi olan bilgisayarda ok tuşu önce uygulamanındır; uygulama kullanmazsa çerçeve gezer. */
    const SEL = 'button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=option],[role=menuitem],[tabindex="0"],.frow,.sd-c,.oy-mn-c,.ch-sq,.kc,.kt-slot,.ok';
    let tgt = null, tr = null, tz = null, typed = false, synth = {}, fT = 0;
    const hasKb = () => typed || st.bat != null, typing = () => S.typing();
    // Çerçeve bir süre yerinden oynamazsa yavaşça kaybolur; tuşa basılınca animasyonsuz geri gelir
    let idleT = 0; function awake() {
      if (ring.classList.contains('idle')) { ring.classList.add('now'); ring.classList.remove('idle'); requestAnimationFrame(() => requestAnimationFrame(() => ring.classList.remove('now'))); }
      clearTimeout(idleT); idleT = setTimeout(() => { ring.classList.add('idle'); }, 4000);
    }
    function tone() { let c = null; for (let q = tgt.parentElement; q; q = q.parentElement) { const t = getComputedStyle(q).backgroundColor, m = t.match(/[\d.]+/g); if (m && /^color\(/.test(t)) for (let i = 0; i < 3; i++) m[i] *= 255; if (m && /^okl|^la?[bc]h?\(/.test(t)) m[0] = m[1] = m[2] = m[0] * (/^okl/.test(t) ? 255 : 2.55); if (m && (m[3] === undefined || +m[3] > .5)) { c = m; break; } } ring.classList.toggle('acik', !!c && .3 * c[0] + .59 * c[1] + .11 * c[2] > 140); }
    const okEl = (e) => { if (!e.isConnected || e.disabled || e.closest('[inert]')) return false; const b = e.getBoundingClientRect(); return b.width > 5 && b.height > 5 && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !(e.matches('[tabindex]:not(button,a,input,select,textarea,.frow,.sd-c)') && b.width * b.height > innerWidth * innerHeight * .4); };
    const cands = () => { const z = S.scope(); return z ? [...z.querySelectorAll(z.id === 'osk' ? '.ok' : SEL)].filter(okEl) : []; };
    function ringTo(e) { if (e && e !== tgt) awake(); if (card.contains(e)) cardSel(e); document.body.classList.toggle('tvn', !!e); tgt = e; tz = S.scope(); if (!e) { ring.style.display = 'none'; clearInterval(fT); fT = 0; return; } reveal(e); tone(); place_(); if (!fT) fT = setInterval(track, 160); }
    // Yalnızca kaydırılabilen kutular kayar; scrollIntoView gizli taşan sayfayı da kaydırıyordu
    function reveal(e) { for (let q = e.parentElement; q && q !== document.body; q = q.parentElement) { const c = getComputedStyle(q), b = e.getBoundingClientRect(), a = q.getBoundingClientRect(); if (/auto|scroll/.test(c.overflowY) && q.scrollHeight > q.clientHeight) q.scrollTop += b.top < a.top + 12 ? b.top - a.top - 12 : b.bottom > a.bottom - 12 ? b.bottom - a.bottom + 12 : 0; if (/auto|scroll/.test(c.overflowX) && q.scrollWidth > q.clientWidth) q.scrollLeft += b.left < a.left + 8 ? b.left - a.left - 8 : b.right > a.right - 8 ? b.right - a.right + 8 : 0; } }
    // Pencere (iletişim kutusu, hızlı menü) kapanınca seçim eski yerine döner
    const mem = new WeakMap();
    function back_(L, z) { const b = z.id !== 'modal' && z.id !== 'osk' && mem.get(z); if (!b || !tz || tz.id !== 'modal') return first(L, z); const x = b.left + b.width / 2, y = b.top + b.height / 2; return L.reduce((m, e) => (far(e, x, y) < far(m, x, y) ? e : m)); }
    function place_() {
      const b = tgt.getBoundingClientRect(), w = b.width, h = b.height, x = b.left, y = b.top, was = ring.style.display === 'block'; tr = b; mem.set(tz, b); if (!was) { ring.style.transition = 'none'; ring.style.display = 'block'; }
      ring.style.borderRadius = getComputedStyle(tgt).borderRadius === '0px' ? '4px' : getComputedStyle(tgt).borderRadius; ring.style.width = w + 'px'; ring.style.height = h + 'px'; ring.style.transform = `translate(${x}px,${y}px)`; if (!was) { void ring.offsetWidth; ring.style.transition = ''; }
    }
    // Ekran yenilenince (Ayarlar gibi) çerçeve aynı yerdeki yeni düğmeye geçer
    function track() {
      const z = S.scope(); if (!z || !tgt) return ringTo(null); if (z !== tz) { if (menu && !S.blocked()) return ringTo(null); const L = cands(); return ringTo(L.length ? back_(L, z) : null); }
      if (!okEl(tgt)) { const L = cands(), x = tr.left + tr.width / 2, y = tr.top + tr.height / 2; L.sort((a, b) => far(a, x, y) - far(b, x, y)); return ringTo(L[0] || null); }
      const b = tgt.getBoundingClientRect(); if (['left', 'top', 'width', 'height'].some((k) => Math.abs(b[k] - tr[k]) > .6)) place_();
    }
    const far = (e, x, y) => { const b = e.getBoundingClientRect(); return Math.hypot(b.left + b.width / 2 - x, b.top + b.height / 2 - y); };
    function first(L, z) { const a = document.activeElement; if (z.id === 'osk') return L.find((e) => e.dataset.k === 'g') || L[Math.floor(L.length / 2)]; if (L.includes(a)) return a; const M = L.filter((e) => !e.closest('.wt')); return (M.length ? M : L).reduce((m, e) => { const p = e.getBoundingClientRect(), q = m.getBoundingClientRect(); return p.top < q.top - 8 || (Math.abs(p.top - q.top) <= 8 && p.left < q.left) ? e : m; }); }
    function nav(d) {
      awake(); if (onCard() && (d === 'up' || d === 'down')) { cardOff(); return true; }
      const L = cands(); if (!L.length) { ringTo(null); return false; } if (typing() && S.scope().id !== 'osk') { const a = document.activeElement; if (L.includes(a)) { tgt = a; tz = S.scope(); } a.blur(); }
      if (!tgt || tz !== S.scope() || !okEl(tgt)) { ringTo(back_(L, S.scope())); return true; }
      if ((d === 'left' || d === 'right') && tgt.matches('select,input[type=range]')) { step(tgt, d === 'right' ? 1 : -1); return true; }
      const c = tgt.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2, h = d === 'left' || d === 'right', sg = d === 'right' || d === 'down' ? 1 : -1; let best = null, bs = 1e9;
      const sp = tgt.closest('.split'), inSide = !!tgt.closest('.side'); // yukarı/aşağı yan menü ile içerik arasında atlamaz
      for (const e of L) { if (e === tgt || e.contains(tgt)) continue; const b = e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, m = h ? (x - cx) * sg : (y - cy) * sg; if (m < 3 && !tgt.contains(e)) continue; if (m < 0) continue; if (!h && sp && sp.contains(e) && !!e.closest('.side') !== inSide) continue; const out = h && sp && !sp.contains(e) ? 6000 : 0;
        const gap = Math.max(0, h ? (sg > 0 ? b.left - c.right : c.left - b.right) : (sg > 0 ? b.top - c.bottom : c.top - b.bottom)), side = Math.max(0, h ? Math.max(b.top - c.bottom, c.top - b.bottom) : Math.max(b.left - c.right, c.left - b.right)), off = h ? Math.abs(y - cy) : Math.abs(x - cx), v = gap + side * 3 + off * .35 + m * .15 + (h && side > 0 ? 220 : 0) + out; if (v < bs) { bs = v; best = e; } }
      if (best && h && sp && !inSide && best.closest('.side')) best = L.find((e) => e.matches('.side .on') && sp.contains(e)) || best; // menüye dönünce açık olan bölüm
      if (best) { ringTo(best); return true; }
      if (!h) { let q = tgt.parentElement; while (q && !(q.scrollHeight > q.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(q).overflowY))) q = q.parentElement; if (q) q.scrollBy({ top: sg * 160 }); else if (d === 'down' && S.site()) { ringTo(null); toSite('show'); } } return true;
    }
    function step(e, n) { if (e.tagName === 'SELECT') { const i = Math.max(0, Math.min(e.options.length - 1, e.selectedIndex + n)); if (i === e.selectedIndex) return; e.selectedIndex = i; } else { const lo = +e.min || 0, hi = e.max === '' ? 100 : +e.max; e.value = Math.max(lo, Math.min(hi, +e.value + n * Math.max(+e.step || 1, (hi - lo) / 20))); } for (const k of ['input', 'change']) e.dispatchEvent(new Event(k, { bubbles: true })); }
    addEventListener('keydown', (e) => { if (e.key === 'Tab' && tgt) ringTo(null); }, true);
    function press() {
      awake();
      if (onCard() && !card.contains(tgt)) { cardRing(); return true; } if (onCard() && Date.now() - card._at < 500) return true; // tam o an basılan Tamam yanlışlıkla kartı açmasın
      if (!tgt || !okEl(tgt)) return false; const z = S.scope(); if (z && z.id === 'osk') { const k = tgt.dataset.k; if (k === '~bs' || k === '~en') synth[k === '~bs' ? 'Backspace' : 'Enter'] = Date.now(); S.osk.press(k); return true; }
      if (tgt.tagName === 'SELECT') { step(tgt, tgt.selectedIndex === tgt.options.length - 1 ? -tgt.selectedIndex : 1); return true; }
      const e = tgt, b = e.getBoundingClientRect(); padAt = Date.now(); /* içeride fare tıklaması olarak gider: gerçek fare sanılıp ok geri gelmesin */ S.tap(e, b.left + b.width / 2, b.top + (e.matches('.kc') ? Math.min(b.height / 2, 9) : b.height / 2), e.matches('.frow') ? 2 : 1); if (S.isText(e)) setTimeout(kbd, 60); return true;
    }
    // Çerçeve henüz çıkmadıysa Tamam, odaktaki düğmeye basar
    function tapF() { const a = document.activeElement, z = S.scope(); if (!a || !z || !z.contains(a) || typing() || !a.matches('button,a[href],[role=button]') || !okEl(a)) return false; ringTo(a); return press(); }
    // Kutu açılınca Tamam'ın basacağı düğme baştan işaretlidir
    TV.odak = (e) => { if (TV.on && kind !== 'fare' && kind !== 'dok' && okEl(e)) ringTo(e); };
    { const M = document.getElementById('modal'); let was = false; new MutationObserver(() => { const v = M.classList.contains('show'); if (v === was) return; was = v; if (v) setTimeout(() => { const a = document.activeElement; if (TV.on && was && !fT && kind !== 'fare' && kind !== 'dok' && a && a.tagName === 'BUTTON' && M.contains(a) && okEl(a)) ringTo(a); }, 60); }).observe(M, { attributes: true, attributeFilter: ['class'] }); }
    // Bildirim kartı gelince düğmesi seçilir. Yazı yazılırken ya da kumandasız uygulama kullanılırken araya girmez
    function cardOff() { if (!card._grab) return; card._grab = false; cardSel(null); if (tz === card) ringTo(null); const f = S.front(); if (f && !menu && !dock && !S.blocked()) S.focusInto(f); }
    // Seçili düğme dolu renkte, diğeri sade; kart bırakılınca eski haline döner
    function cardSel(e) { const B = [...card.querySelectorAll('#tActs button')]; B.forEach((b, i) => b.classList.toggle('ghost', e ? b !== e : B.length < 2 || i !== B.length - 1)); }
    // Menü açıkken gelen kart, menü kapanınca seçilir
    function cardRing() { if (!onCard() || card.contains(tgt)) return; const B = [...card.querySelectorAll('#tActs button')].filter(okEl), b = B[B.length - 1]; if (!b) return cardOff(); const a = document.activeElement; if (a && a !== document.body) a.blur(); card._at = Date.now(); ringTo(b); }
    { let was = false; new MutationObserver(() => { const v = card.classList.contains('open'); if (!v) { was = false; return cardOff(); } if (was && card._grab) return; if (was) return; was = true;
      if (!TV.on || !document.querySelector('#tActs button') || S.locked() || pm || S.osk.on() || typing() || kind === 'fare' || kind === 'dok' || (S.front() && !hasRc())) return; card._grab = true; card._at = Date.now();
      setTimeout(cardRing, 40); }).observe(card, { attributes: true, attributeFilter: ['class'] }); }
    // Yazı alanı: klavye yoksa (ya da elde oyun kolu varsa) ekran klavyesi gelir
    function kbd(v) { if (typing() && !S.osk.on() && (v === true || kind === 'kol' || !hasKb())) { S.osk.show(document.activeElement); setTimeout(() => { if (S.osk.on()) ringTo(first(cands(), S.scope())); }, 300); } }
    /* Siteler: çerçeve sayfanın içinde gezer (runtime/webview-preload.js). Yukarı çıkınca pencerenin düğmelerine, aşağı inince siteye geçilir. */
    let siteAt = 0, backT = 0;
    function toSite(k) { const v = S.site(); if (!v) return false; siteAt = Date.now(); try { if (document.activeElement !== v) v.focus(); v.send('hama:nav', k); return true; } catch { return false; } }
    TV.site = (v, m, a) => {
      if (m === 'key') { cenShow(); siteAt = Date.now(); S.awake(); curHid(true); setKind('tus'); ringTo(null); if (!hid) { ptr.style.display = 'none'; } }
      else if (m === 'text') { if (kind === 'kol' || hasRc() || !hasKb()) try { v.send('hama:kbask'); } catch { /* sayfa kapandı */ } }
      else if (m === 'dock') { if (lv() && !dock && !busy && S.site() === v) dock_(true); }
      else if (m === 'mouse') { cenShow(); if (Date.now() - padAt > 400) showBar(); }
      else if (m === 'vol') S.volStep(+a > 0 ? 5 : -5);
      else if (m === 'done') clearTimeout(backT);
      else if (m === 'back') { clearTimeout(backT); if (S.site() === v) siteOut(); }
      else if (m === 'out' && S.site() === v && !v.matches(':fullscreen')) { v.blur(); const L = cands(), y = v.getBoundingClientRect().top; L.sort((p, q) => Math.abs(p.getBoundingClientRect().bottom - y) - Math.abs(q.getBoundingClientRect().bottom - y) || p.getBoundingClientRect().left - q.getBoundingClientRect().left); if (L[0]) ringTo(L[0]); }
    };
    // Tuşlarla gezilirken yeni sayfa açılınca çerçeve kendiliğinden gelir
    TV.siteReady = (v) => { if (kind === 'tus' || kind === 'kol') setTimeout(() => { if (S.site() === v && !fT && !typing() && !menu && !dock && ptr.style.display !== 'block') try { v.send('hama:nav', 'show'); } catch { /* sayfa hazır değil */ } }, 700); };
    function siteOut() { const f = S.front(); if (f && !S.siteBack(f)) TV.home(); }
    function goBack() {
      if (mov && !S.blocked()) return drop(false); if (S.osk.on()) return S.osk.hide(); if ((menu || dock) && !S.blocked()) return izl() && !menu ? key('back') : side_(false); if (busy) return; if (onCard()) return S.mute(); if (S.blocked()) return S.pad({ t: 'key', k: 'Escape' }); const f = S.front(); if (!f) return key('back');
      if (typing()) return document.activeElement.blur(); if (!fT && toSite('back')) { clearTimeout(backT); backT = setTimeout(siteOut, 400); return; } if (S.siteBack(f)) return; if (S.escHome(f)) S.pad({ t: 'key', k: 'Escape' }); else TV.home();
    }
    // Video: Tamam durdurur/oynatır, sağ-sol 10 saniye sarar, yukarı-aşağı sestir
    let mvT = 0; const showBar = () => { document.body.classList.add('tvmv'); clearTimeout(mvT); mvT = setTimeout(() => document.body.classList.remove('tvmv'), 2600); };
    addEventListener('pointermove', () => { if (TV.on && S.front() === 'player') showBar(); });
    function vkey(k) { const v = S.front() === 'player' && !S.blocked() && !menu && S.wins().player.querySelector('video'); if (!v) return false; if (k === 'ok') { v.paused ? v.play().catch(() => {}) : v.pause(); } else if (k === 'left' || k === 'right') v.currentTime = Math.max(0, Math.min((v.duration || 1e9) - .5, v.currentTime + (k === 'left' ? -10 : 10))); else if (k === 'up' || k === 'down') S.volStep(k === 'up' ? 5 : -5); else return false; showBar(); return true; }
    // Kumandanın kendi tuşları (Geri, Ana ekran, Menü, Tamam)
    TV.remote = (k, tut) => { if (!TV.on) return; if (k === 'okup') return okUp(); rc = true; curHid(true); if (S.asleep()) return; S.awake(); if (S.wake()) return; if (pm && k === 'back') ptrOff(); else if (pm && k === 'ok') ptrTap(); else if (k === 'back') goBack(); else if (S.locked()) { if (k === 'ok') lockOk(); } else if (/^(ch|n\d)/.test(k)) { if (k[0] === 'n') rakam(k[1]); else if (chOn()) chan(k === 'chup' ? 1 : -1); } else if (k === 'home') { if (S.osk.on()) S.osk.hide(); key('home'); } else if (k === 'tvmenu') { if (onCard()) cardOff(); if (!S.blocked()) side_(!menu); } else if (k === 'ok') { if (!S.osk.on() && !S.blocked() && (menu || dock || !S.front())) { if (tut) okDown(); else key('ok'); } else if (!vkey('ok') && !press() && !toSite('ok') && !tapF()) S.pad({ t: 'key', k: 'Enter' }); } };
    function lockOk() { if (S.osk.on() || (tgt && okEl(tgt) && !typing())) return press(); if (!typing()) S.pad({ t: 'key', k: 'Enter' }); setTimeout(kbd, 220); }
    const eat = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    addEventListener('keydown', (e) => {
      if (!TV.on) return; const now = Date.now(); if (synth[e.key] && now - synth[e.key] < 700) { synth[e.key] = 0; return; }
      if (e.isTrusted && e.key.length === 1 && e.key !== ' ' && !S.osk.recent()) { typed = true; if (S.osk.on()) S.osk.hide(); }
      if (e.ctrlKey || e.metaKey || e.altKey) return; const d = DIR[e.key]; if (d || (/^(Enter|Escape|Backspace|GoBack|BrowserBack)$/.test(e.key) && !typing())) curHid(true);
      if (S.osk.on()) { if (d) { eat(e); nav(d); } else if (e.key === 'Enter' && tgt) { eat(e); if (!e.repeat) press(); } else if (e.key === 'Escape') { eat(e); S.osk.hide(); } return; }
      if (S.locked()) { if (d && !hasKb()) { eat(e); if (typing()) kbd(); else if (!nav(d)) setTimeout(kbd, 220); } else if (e.key === 'Enter' && !hasKb()) { if (!typing()) setTimeout(kbd, 220); else { eat(e); kbd(); } } return; }
      const f = S.front(), over = S.blocked();
      if (over && onCard() && (e.key === 'Escape' || e.key === 'Backspace')) { eat(e); S.mute(); return; }
      if (pm && !menu && !dock) { if (d) { eat(e); ptrGo(d, true); return; } if (e.key === 'Enter') { eat(e); if (!e.repeat) ptrTap(); return; } if (e.key === 'Escape' || e.key === 'Backspace') { eat(e); ptrOff(); return; } }
      if (!over && !menu && !dock && !f && yaz(e)) return;
      if (!over && (full || zone === 'tv' || (izl() && zone === 'kan' && yn === 'tv')) && !e.repeat && /^\d$/.test(e.key) && chOn()) { eat(e); return rakam(e.key); }
      if (!over && (menu || dock || !f)) { const k = KM[e.key]; if (!k) return; eat(e); if (e.repeat) hRep = performance.now(); if (e.repeat && /ok|menu|kill|back/.test(k)) return; setKind('tus'); if (k === 'ok') return okDown(); if (!DIR[e.key]) return key(k);
        if (e.repeat) { if (hk !== k) holdOn(k); return; } okT = clearTimeout(okT) || 0; key(k); holdOn(k); return; }
      // Uygulamada ya da bir pencerede
      const T = e.target, txt = typing();
      if (d || e.key === 'Enter' || e.key === ' ') { const q = d || 'ok'; if (f === 'player' && !(q === 'ok' && e.repeat) && vkey(q)) return eat(e); }
      // Site öndeyken odak kabukta kaldıysa tuş siteye gider
      if ((d || e.key === 'Enter') && !fT && !txt && !over && S.site() && toSite(d || 'ok')) { eat(e); setKind('tus'); return; }
      if (d) { if (txt && !(T.tagName === 'INPUT' && /up|down/.test(d))) return; if (!hasKb() || (tgt && fT)) { if (tgt && T.matches && T.matches('.osk')) return; eat(e); setKind('tus'); nav(d); } return; }
      if (e.key === 'Enter' && tgt && fT && !txt) { eat(e); if (!e.repeat) press(); return; }
      if (e.key === 'Enter' && txt && !hasKb() && T.tagName === 'INPUT') { eat(e); kbd(); return; }
      // Esc ana ekrana döner; uygulama Esc'i kendisi kullandıysa karışılmaz
      if (e.key === 'Escape' && f && !over && !e.repeat) setTimeout(() => { if (!e.defaultPrevented && !e.cancelBubble && TV.on && S.front() === f && S.escHome(f) && !(T.closest && T.closest('input,textarea,select,[contenteditable]'))) TV.home(); });
    }, true);
    addEventListener('keydown', (e) => { const d = DIR[e.key]; if (!TV.on || !d || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || S.locked() || (!S.blocked() && (menu || dock || !S.front()))) return; if (typing() && !(e.target.tagName === 'INPUT' && /up|down/.test(d))) return; if (e.target.matches && e.target.matches('select,input[type=range]') && !fT) return; e.preventDefault(); nav(d); });
    addEventListener('pointerdown', (e) => { if (e.isTrusted && kind !== 'kol' && Date.now() - S.tapped() > 400) ringTo(null); }, true);
    /* Touchpad, iki parmak: yayında yukarı-aşağı kanal (her kaydırışta bir), yana menü; menü açıkken yana kaydırınca kapanır.
       Fare tekerleği de aynı işi yapar, yönü ters olduğu için ayrılır. */
    const jst = { t: 0, x: 0, y: 0, ok: false }; let farX = -1, farY = -1, tekT = 0;
    function jest(e) {
      const n = performance.now(); if (n - jst.t > 200) { jst.x = jst.y = 0; jst.ok = false; } jst.t = n; if (jst.ok || busy) return; jst.x += e.deltaX; jst.y += e.deltaY; const X = Math.abs(jst.x), Y = Math.abs(jst.y);
      if (X > 60 && X > Y * 1.5) { jst.ok = true; if (full) ac(); else setFull(true); } else if (full && Y > 80 && Y > X * 1.5) { jst.ok = true; chan((Math.abs(e.deltaY) >= 50 && !e.deltaX ? -1 : 1) * Math.sign(jst.y)); }
    }
    // Kaydırınca imlecin altına gelen seçilir
    const altta = () => { if (performance.now() - tekT > 400 || farX < 0 || menu || busy || mov || !izl()) return; const e = document.elementFromPoint(farX, farY); if (!e || !root.contains(e)) return; const b = e.closest('.htv-t'); if (b) { if (zone !== 'grid' || b !== elOf()) pick(b, true); } else uzeri(e); };
    let altF = 0; const altG = () => { if (!altF) altF = requestAnimationFrame(() => { altF = 0; altta(); }); }; main.addEventListener('scroll', altG, { passive: true }); lst.addEventListener('scroll', altG, { passive: true });
    root.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; farX = e.clientX; farY = e.clientY; clearTimeout(kenT); if (izl() && full && !busy && !menu && farX <= 2) kenT = setTimeout(() => { if (full && !busy && !menu && !S.front()) ac(); }, 160); }, { passive: true }); let kenT = 0; // imleç sol kenara dayanınca menü gelir
    // Listede sağ tık (iki parmakla dokunma): favori
    root.addEventListener('contextmenu', (e) => { if (!izl()) return; e.preventDefault(); const q = e.target.closest('.htv-pnl .r'); if (q && !busy) { zone = 'kan'; kan.i = +q.dataset.i; kan.y = false; fav(kan.i); } });
    notch.addEventListener('wheel', () => { if (!dock) dock_(true); }, { passive: true });
    // Hızlı menüde imlecin altındaki satır seçilir; ses ve parlaklıkta kaydırmak değeri değiştirir
    side.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || drag || (!e.movementX && !e.movementY)) return; const q = e.target.closest('.r'); if (!q || +q.dataset.k === mf) return; mf = +q.dataset.k; side.querySelectorAll('.r').forEach((x) => x.classList.toggle('f', x === q)); });
    let kayS = 0; side.addEventListener('wheel', (e) => { const q = e.target.closest('.r'), o = q && mrows[+q.dataset.k][2]; if (!o || !o.set || o.na) return; mf = +q.dataset.k; if (Math.abs(e.deltaY) >= 50) kayS = -Math.sign(e.deltaY) * 40; else kayS += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? -e.deltaX : e.deltaY; if (Math.abs(kayS) >= 24) { adj(Math.sign(kayS)); kayS = 0; } }, { passive: true });
    root.addEventListener('wheel', (e) => { setKind('fare'); uyan(); tekT = performance.now(); if (izl() && !menu && !e.target.closest('.htv-main,.htv-pnl') && !S.front()) return jest(e); if (izl() && (menu || !root.classList.contains('s1') || e.target.closest('.htv-pnl'))) return; if (lv() && Math.abs(e.deltaY) > Math.abs(e.deltaX) && !mov) { if (Math.abs(e.deltaY) < 50) { motStop(); main.scrollLeft += e.deltaY; } else roll(Math.max(0, Math.min(main.scrollWidth - main.clientWidth, (mot.to == null ? main.scrollLeft : mot.to) + e.deltaY * 1.6))); } }, { passive: true });
    const pick = (b, still) => { zone = 'grid'; row = +b.dataset.r; idx[sec][row] = +b.dataset.n; nf = sec; lay(false, still); };
    // Fare neyin üstündeyse o seçilir; dokununca doğrudan açılır. Dik kaydırma tarayıcının kendisinindir.
    root.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || busy || mov || (!e.movementX && !e.movementY)) return; setKind('fare'); uyan(); const b = e.target.closest('.htv-t'); if (menu) return; if (izl() && uzeri(e.target)) return; if (b && (zone !== 'grid' || b !== elOf())) pick(b, true); else if (zone !== 'dots' && e.target.closest('.htv-dots')) { zone = 'dots'; lay(false, true); } });
    dots.addEventListener('click', () => { if (busy) return; if (menu) side_(false, true); else side_(true); });
    // Basılı tutup sürükleme: ikon parmağın altında kalır, komşuları yer açar, kenara yaklaşınca bar kayar
    let lp = null, noClk = 0; const lpOff = () => { if (lp) clearTimeout(lp.T); lp = null; };
    function follow() {
      const m = mov && mov.ptr; if (!m) return; const v = main.getBoundingClientRect(), A = rows[row], w = mov.e.offsetWidth, z = 7 * U(), s0 = main.scrollLeft; const d = m.x < v.left + z ? m.x - v.left - z : m.x > v.right - z ? m.x - v.right + z : 0; if (d) main.scrollLeft = s0 + Math.max(-1, Math.min(1, d / z)) * 14;
      const c = m.x - v.left + main.scrollLeft - m.off, a0 = boyu(A.els[0]), pc = boyu(A.els[1]) - a0 || w, j = Math.max(0, Math.min(A.els.length - 1, Math.round((c - a0) / pc))); if (j !== idx[sec][row]) { yerles(j, true); uc(); } mov.e.style.transform = `translateX(${c - boyu(mov.e)}px)`; requestAnimationFrame(follow);
    }
    root.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch') motStop(); const b = e.target.closest('.htv-t'); lpOff(); if (mov) { drop(true); noClk = Date.now(); return; } if (!b || e.button || !lv() || menu || busy) return;
      lp = { x: e.clientX, y: e.clientY, T: setTimeout(() => { if (!lp || !b.isConnected) return; pick(b, true); const m = { x: lp.x, off: lp.x - b.getBoundingClientRect().left }; motStop(); if (!lift_(m)) return; noClk = Date.now(); try { root.setPointerCapture(e.pointerId); } catch { /* parmak kalkmış */ } follow(); }, 500) }; });
    root.addEventListener('pointermove', (e) => { if (mov && mov.ptr) { mov.ptr.x = e.clientX; movKeep(); } else if (lp) { if (Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 9) lpOff(); } });
    for (const n of ['pointerup', 'pointercancel']) addEventListener(n, () => { lpOff(); if (mov && mov.ptr) { noClk = Date.now(); drop(true); } }, true);
    root.addEventListener('touchmove', (e) => { if (mov && mov.ptr && e.cancelable) e.preventDefault(); }, { passive: false }); root.addEventListener('contextmenu', (e) => { if (lv() && e.target.closest('.htv-t')) e.preventDefault(); });
    let P0 = 0; root.addEventListener('pointerdown', (e) => { const T = e.pointerType === 'touch'; setKind(T ? 'dok' : 'fare'); P0 = T && e.clientX > innerWidth - 24 ? e.clientX : 0; });
    root.addEventListener('pointerup', (e) => { if (P0 && P0 - e.clientX > 26) side_(true); P0 = 0; });
    root.addEventListener('click', (e) => { if (Date.now() - noClk < 350) return; const b = e.target.closest('.htv-t'); if (!b || busy || (menu && !lv())) return; if (menu) side_(false, true); pick(b, true); open(); });
    addEventListener('resize', () => { if (TV.on && rows.length) lay(true); if (izl()) { pnl(true); kenar(); } });

    /* ---------- Oyun kolu ----------
       Ana ekranda yön tuşları gezer. Uygulamada yön tuşları çerçeveyi, sol çubuk imleci götürür; A tıklar, X sağ tıklar, sağ çubuk kaydırır,
       B geri gider, Menü hızlı menüyü, Hama tuşu (Xbox/PS) ana ekranı açar. */
    let raf = 0, ps = {}, pt = {}, px = 0, py = 0, lt = 0, down = false, wheelT = 0;
    /* İmleç: kumanda ya da oyun kolu varken gizlidir. Fareye ya da touchpad'e dokununca gelir, bırakınca gider.
       Kumandadan da açılabilir (Hızlı menü > İmleç): yön tuşları götürür, Tamam tıklar, Geri kapatır. */
    let rc = false, dev = false, curT = 0, hidC = false, pm = false, pmT = 0, pmF = 0, pmL = 0, pmS = 0; const held = {};
    const hasRc = () => rc || dev || pads().length > 0;
    function curHid(v) { clearTimeout(curT); if (v === hidC) return; hidC = v; S.cursor(!v); }
    TV.mouse = () => { cenShow(); const w = S.wins()[S.front()]; if (w && (w.matches('.wyt') || S.front() === 'player')) showBar(); if (!hasRc()) { curHid(false); curT = setTimeout(() => curHid(true), 8000); return; } if (pm) ptrOff(); ptr.style.display = 'none'; curHid(false); curT = setTimeout(() => curHid(true), 4000); };
    TV.tus = () => curHid(true);
    TV.hasRemote = (v) => { dev = v; if (!v) rc = false; curHid(v); };
    addEventListener('gamepaddisconnected', () => { if (!hasRc()) curHid(false); });
    // Aygıt okunamıyorsa kabuğun kendi fare olayları yeter; oyun kolunun ürettikleri sayılmaz
    // Pencere kapanınca ya da altındaki öğe değişince Chromium fare oynamış gibi tek bir olay üretir; ok ancak ekrandaki yeri art arda iki kez değişirse gelir
    let mX = -1, mY = -1, mT = 0;
    addEventListener('pointermove', (e) => { if (!e.isTrusted || e.pointerType !== 'mouse' || Date.now() - padAt < 400 || (e.screenX === mX && e.screenY === mY)) return; mX = e.screenX; mY = e.screenY; const n = Date.now(), iki = n - mT < 500; mT = n; if (iki) TV.mouse(); }, true);
    // Parmakla dokunuldu ya da fare hiç oynatılmadan tıklandı: siteler yeniden girdi alır, bu ilk dokunuş da siteye iletilir
    addEventListener('pointerdown', (e) => { if (!e.isTrusted || !hidC || (e.pointerType !== 'touch' && (e.pointerType !== 'mouse' || e.button || Date.now() - padAt < 400))) return; const x = e.clientX, y = e.clientY, on = e.target; curHid(false); if (on && on.querySelector && on.querySelector('webview')) { pad({ t: 'down', x, y }); pad({ t: 'up', x, y }); } curT = setTimeout(() => curHid(true), e.pointerType === 'touch' ? 60000 : 8000); }, true);
    let padAt = 0; const pad = (o) => { padAt = Date.now(); S.pad(o); };
    const blurSite = () => { const a = document.activeElement; if (a && a.tagName === 'WEBVIEW') a.blur(); };
    const ptrIdle = (ms) => { clearTimeout(pmT); pmT = setTimeout(ptrOff, ms); };
    function ptrOn() { if (busy || (!S.front() && !S.blocked())) return; S.osk.hide(); pm = true; ringTo(null); px = innerWidth / 2; py = innerHeight / 2; hid = true; place(); ptr.style.display = 'block'; curHid(true); setTimeout(blurSite, 60); ptrIdle(20000); }
    function ptrOff() { clearTimeout(pmT); cancelAnimationFrame(pmF); pmF = 0; for (const k in held) delete held[k]; ptr.style.display = 'none'; const f = pm && !menu && S.front(); pm = false; if (f && !typing() && !S.osk.on()) S.focusInto(f); }
    // Basılı tuttukça hızlanır; ekranın üst ya da alt kenarında sayfayı kaydırır
    function ptrGo(d, v) { if (!v) { delete held[d]; return; } ptrIdle(20000); if (held[d]) return; held[d] = 1; if (!pmF) { pmL = pmS = performance.now(); pmF = requestAnimationFrame(ptrRun); } }
    const edgeRoll = (dy, now) => { if (((dy < 0 && py <= 2) || (dy > 0 && py >= innerHeight - 3)) && now - wheelT > 30) { wheelT = now; pad({ t: 'wheel', x: px, y: dy < 0 ? innerHeight * .3 : innerHeight * .7, dx: 0, dy: -Math.sign(dy) * 40 }); } };
    function ptrRun(now) {
      const dx = (held.right ? 1 : 0) - (held.left ? 1 : 0), dy = (held.down ? 1 : 0) - (held.up ? 1 : 0); pmF = 0; if (!pm || (!dx && !dy)) return;
      const dt = Math.min(50, now - pmL), v = innerHeight * (.00025 + .00085 * Math.min(1, (now - pmS) / 900)) * dt; pmL = now;
      edgeRoll(dy, now);
      px = Math.max(1, Math.min(innerWidth - 2, px + dx * v)); py = Math.max(1, Math.min(innerHeight - 2, py + dy * v)); place(); pad({ t: 'move', x: px, y: py }); pmF = requestAnimationFrame(ptrRun);
    }
    // Yazı alanına tıklanınca imlecin işi biter, ekran klavyesi gelir
    function ptrTap() { ptrIdle(20000); pad({ t: 'down', x: px, y: py }); pad({ t: 'up', x: px, y: py }); tapped(); }
    function tapped() {
      setTimeout(() => { if (typing()) { if (pm) ptrOff(); kbd(true); return; } const a = document.activeElement; if (a && a.tagName === 'WEBVIEW') try { a.send('hama:kbask'); } catch { /* sayfa hazır değil */ } }, 90);
      setTimeout(() => { if (!pm) return; if (S.osk.on()) ptrOff(); else blurSite(); }, 380);
    }
    addEventListener('keyup', (e) => { const d = DIR[e.key]; if (d) { ptrGo(d, false); holdOff(d); } else if (e.key === 'Enter' || e.key === ' ') okUp(); }, true);
    addEventListener('blur', () => { for (const k in held) delete held[k]; holdOff(); clearTimeout(okT); okT = 0; });
    const pads = () => [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter((g) => g && g.connected);
    function padOn() { if (!raf && pads().length) { lt = performance.now(); raf = requestAnimationFrame(poll); } }
    addEventListener('gamepadconnected', () => { if (TV.on) { padOn(); curHid(true); } });
    const dz = (v) => (Math.abs(v || 0) < .18 ? 0 : (v - Math.sign(v) * .18) / .82);
    function poll(now) {
      raf = 0; const G = pads(); if (!TV.on || !G.length) { ps = {}; return; } raf = requestAnimationFrame(poll); const dt = Math.min(50, now - lt); lt = now;
      const b = (n) => G.some((g) => g.buttons[n] && g.buttons[n].pressed), ax = (n) => G.reduce((m, g) => (Math.abs(g.axes[n] || 0) > Math.abs(m) ? g.axes[n] : m), 0), app = S.blocked() || S.osk.on() || (!menu && !dock && !!S.front()), sx = dz(ax(0)), sy = dz(ax(1)), dirs = !app, lx = sx || (pm && app ? .75 * (b(15) - b(14)) : 0), ly = sy || (pm && app ? .75 * (b(13) - b(12)) : 0);
      const s = { ok: b(0), back: b(1), kill: b(2), y: b(3), lb: b(4), rb: b(5), menu: b(9) || b(8), home: b(16), up: b(12) || (dirs && ly < -.45), down: b(13) || (dirs && ly > .45), left: b(14) || (dirs && lx < -.45), right: b(15) || (dirs && lx > .45) };
      const any = Object.values(s).some(Boolean) || lx || ly || dz(ax(2)) || dz(ax(3)); if (any) { const z = S.asleep(); S.awake(); setKind('kol'); curHid(true); if (pm) ptrIdle(20000); else if (lx || ly || b(0)) stickT = now; if (S.locked() && (z || (Object.keys(s).some((k) => s[k] && !ps[k]) && S.wake()))) { ps = s; return; } }
      for (const k in s) { const edge = s[k] && !ps[k], arrow = /up|down|left|right/.test(k), rp = s[k] && ps[k] && arrow && now > pt[k]; if (edge) pt[k] = now + 330; else if (rp) pt[k] = now + (app || !lv() || menu || zone !== 'grid' ? 120 : mov ? 170 : 85);
        if (!app) { if (k === 'ok') { if (edge) okDown(); else if (!s.ok && ps.ok) okUp(); } else if (edge || rp) { rep = rp; try { key(k); } finally { rep = false; } } }
        else if (k === 'ok') { if (edge && !pm && vkey('ok')) { /* video */ } else if (edge) { if (fT && ptr.style.display !== 'block') { if (S.locked()) lockOk(); else press(); } else if (ptr.style.display !== 'block' && (toSite('ok') || tapF())) { /* site ya da odaktaki düğme */ } else { down = true; pad({ t: 'down', x: px, y: py }); } } else if (!s.ok && ps.ok && down) { down = false; pad({ t: 'up', x: px, y: py }); tapped(); } }
        else if (edge && k === 'kill') { if (S.osk.on()) { synth.Backspace = Date.now(); S.osk.press('~bs'); } else { const q = fT && tr ? [tr.left + tr.width / 2, tr.top + tr.height / 2] : [px, py]; pad({ t: 'down', x: q[0], y: q[1], b: 'right' }); pad({ t: 'up', x: q[0], y: q[1], b: 'right' }); } }
        else if (edge && k === 'back') { if (pm) ptrOff(); else goBack(); }
        else if (edge && (k === 'menu' || k === 'home') && (!S.blocked() || onCard())) { if (onCard()) cardOff(); if (k === 'menu') side_(true); else { if (S.osk.on()) S.osk.hide(); TV.home(); } }
        else if (pm && arrow) { /* imleci aşağıda götürür */ }
        else if ((edge || rp) && arrow) { if (vkey(k)) { ps[k] = s[k]; continue; } ptr.style.display = 'none'; hid = true; if (!fT && toSite(k)) { /* çerçeve sitede */ } else if (S.locked() && !tgt && !typing()) lockOk(); else nav(k); }
        ps[k] = s[k]; }
      if (app && !busy) {
        // Sol çubuk oynayınca imleç gelir, yön tuşlarına basınca çerçeveye dönülür
        if (lx || ly) { if (ptr.style.display !== 'block') { ptr.style.display = 'block'; if (fT && tr) { px = tr.left + tr.width / 2; py = tr.top + tr.height / 2; } else if (!hid) { px = innerWidth / 2; py = innerHeight / 2; } ringTo(null); lt = now; }
          const v = innerHeight * .00095 * dt, q = (n) => n * Math.abs(n); px = Math.max(1, Math.min(innerWidth - 2, px + q(lx) * v)); py = Math.max(1, Math.min(innerHeight - 2, py + q(ly) * v)); place(); if (pm) edgeRoll(ly, now); pad({ t: 'move', x: px, y: py, d: down }); }
        const wx = dz(ax(2)), wy = dz(ax(3)); if ((wx || wy) && now - wheelT > 30) { wheelT = now; const q = ptr.style.display === 'block' ? [px, py] : [innerWidth / 2, innerHeight / 2]; pad({ t: 'wheel', x: q[0], y: q[1], dx: -wx * 46, dy: -wy * 46 }); }
        // Çubukla gelen imleç bırakınca gider, yeri unutulmaz
        if (!pm && !down && ptr.style.display === 'block' && now - stickT > 4000) { ptr.style.display = 'none'; hid = true; }
      } else if (ptr.style.display === 'block') ptrOff();
    }
    let hid = false, stickT = 0;
    const place = () => { ptr.style.transform = `translate(${px}px,${py}px)`; };
    return TV;
  };
})();
