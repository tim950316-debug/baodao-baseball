/* 離線快取：網頁先抓最新的，網路不通才用存下來的；其他檔案檔名帶版本，存過就直接用。 */
const V='8e3b7c0213',SHELL='bd-shell-'+V,ASSET='bd-asset-6e20e273f3',CORE=["./", "fonts/fonts.css?v=243ee29d28", "cloud.js?v=897cd30c56", "game.js?v=544a094721", "web.js?v=970a168f9c", "manifest.webmanifest", "vendor/three/three.module.min.js", "vendor/three/loaders/GLTFLoader.js", "vendor/three/utils/SkeletonUtils.js", "vendor/three/utils/BufferGeometryUtils.js"];
self.addEventListener('install',e=>{e.waitUntil(caches.open(SHELL).then(c=>c.addAll(CORE.map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()))});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(L=>Promise.all(L.filter(k=>k.startsWith('bd-')&&k!==SHELL&&k!==ASSET).map(k=>caches.delete(k)))).then(()=>self.clients.claim()))});
const net=(r,ms)=>new Promise((res,rej)=>{const t=setTimeout(()=>rej(Error('timeout')),ms);fetch(r).then(x=>{clearTimeout(t);res(x)},x=>{clearTimeout(t);rej(x)})});
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||r.headers.has('range'))return;
 if(r.mode==='navigate'){e.respondWith((async()=>{const c=await caches.open(SHELL);try{const x=await net(r,6000);if(x.ok)return x;throw Error(x.status)}catch(err){return(await c.match('./'))||fetch(r)}})());return}
 e.respondWith((async()=>{const hit=(await(await caches.open(SHELL)).match(r))||(await(await caches.open(ASSET)).match(r));if(hit)return hit;const x=await fetch(r);
  if(x.ok&&x.type==='basic'&&/\/(au|models|fonts|vendor)\//.test(u.pathname)){const y=x.clone();e.waitUntil(caches.open(ASSET).then(c=>c.put(r,y)).catch(()=>{}))}return x})())});
