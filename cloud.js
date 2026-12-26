/* 網頁版的雲端存檔：放在 Cloudflare，用一組「雲端代碼」認人。沒開就完全不連線。 */
(()=>{'use strict';
const API='https://baodao-saves.baodao-baseball.workers.dev',A='0123456789ABCDEFGHJKMNPQRSTVWXYZ',LK='bdWebKey',LS='bdWebSync';if(!API)return;
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}},set=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v);return true}catch(e){return false}};
const norm=s=>String(s||'').toUpperCase().replace(/[IL]/g,'1').replace(/O/g,'0').replace(/[^0-9A-Z]/g,''),good=s=>/^[0-9A-HJKMNP-TV-Z]{20}$/.test(s),show=k=>k.match(/.{5}/g).join('-'),mk=()=>[...crypto.getRandomValues(new Uint8Array(20))].map(b=>A[b&31]).join('');
const el=(t,p,...c)=>{const e=Object.assign(document.createElement(t),p||{});e.append(...c);return e},ft=t=>new Date(t).toLocaleString('zh-TW',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}),G=()=>window.BDGAME||{};
const MSG={slow:'存得太頻繁，請等一分鐘',key:'雲端代碼格式不對',none:'找不到這組雲端代碼',full:'雲端空間滿了',big:'存檔太大',many:'今天開太多次了，請明天再試',closed:'雲端名額暫時滿了',busy:'雲端忙線中，稍後會再試',conflict:'別台裝置有更新的進度'};
class CE extends Error{constructor(e,v){super(MSG[e]||'雲端連不上，稍後會再試');this.e=e;this.v=v}}
async function call(key,m,p,b){let r;const c=new AbortController(),t=setTimeout(()=>c.abort(),45000);
 try{r=await fetch(API+p,{method:m,headers:{Authorization:'Bearer '+key},body:b&&JSON.stringify(b),signal:c.signal,credentials:'omit',referrerPolicy:'no-referrer'});const j=await r.json();if(r.ok)return j;throw new CE(j&&j.e,j&&j.v)}
 catch(e){if(e instanceof CE)throw e;throw Object.assign(new CE('net'),{message:navigator.onLine===false?'沒有網路，連上後會再存':'雲端連不上，稍後會再試'})}finally{clearTimeout(t)}}
/* 哪些段落屬於哪一份存檔；段落先放著，等到寫摘要時一次送出，斷線也不會只存一半 */
const GRP={meta:/^c(\d+)$/,k_meta:/^k_[ab](\d+)$/,k1_meta:/^k1_[ab](\d+)$/,k2_meta:/^k2_[ab](\d+)$/,w_meta:/^w_[ab](\d+)$/,snaps:/^s_.+_(\d+)$/},NAME={meta:'經營模式：中職',w_meta:'世界模式',k_meta:'生涯模式',k1_meta:'生涯模式',k2_meta:'生涯模式'};
let sync={};try{sync=JSON.parse(get(LS)||'{}')||{}}catch(e){}const synced=(p,ts)=>{sync[p]=ts;set(LS,JSON.stringify(sync))};
const buf={},last={};let rt=0;const later=()=>{clearTimeout(rt);rt=setTimeout(()=>{const g=G();g.retry&&g.retry()},45000)};
function makeDb(key){const cut=p=>p.split('/').pop(),snap=v=>({exists:!!v,data:()=>v});
 return{doc:full=>{const p=cut(full);return{
  async get(){if(p in buf)return snap(buf[p]);const v=(await call(key,'GET','/v1/doc?p='+encodeURIComponent(p))).v;if(p in GRP)last[p]=v;else for(const g in GRP){const m=p.match(GRP[g]);if(m&&NAME[g]&&last[g]&&+m[1]===last[g].n-1&&v)synced(g,last[g].ts)}return snap(v)},
  async set(v){if(typeof v.d==='string'){buf[p]=v;return}const b={set:{[p]:v}},R=GRP[p];if(R)for(const k of Object.keys(buf))if(R.test(k)){b.set[k]=buf[k];delete buf[k]}if(NAME[p])b.base={[p]:+sync[p]||0};
   try{await call(key,'POST','/v1/batch',b);if(NAME[p]){synced(p,v.ts);last[p]=v}clearTimeout(rt)}catch(e){if(e.e==='conflict')ask(p,e.v);else if(['net','busy','slow',undefined].includes(e.e))later();throw e}},
  async delete(){delete buf[p];await call(key,'POST','/v1/batch',{del:[p]})}}}}}
window.BDCLOUD={open:async()=>{const k=get(LK);if(!k||!good(k))return null;return{db:makeDb(k),user:{id:async()=>'me'}}}};
/* ---- 畫面 ---- */
function card(title,sub){const box=el('div',{className:'ov webbak'}),c=el('div',{className:'ocard'});if(title)c.append(el('h2',{textContent:title}));if(sub)c.append(el('p',{className:'sub',textContent:sub}));box.append(c);document.body.append(box);return{c,shut:()=>box.remove()}}
const btn=(t,f,cls)=>{const b=el('button',{type:'button',className:cls||'btn',textContent:t});b.onclick=()=>f(b);return b};
/* 兩台裝置都有新進度：讓玩家決定，不自動蓋掉 */
const Q=[];let open=null;const asked={};
function ask(p,v){if(!v||asked[p]===v.ts)return;asked[p]=v.ts;Q.push([p,v]);next()}
function next(){if(open||!Q.length)return;const[p,v]=Q.shift(),W=card('雲端有別的進度',`${NAME[p]}在另一台裝置存過，和這台的不一樣。要用哪一份？`),info=[v.team||v.name,v.year&&v.year+' 年',v.rec].filter(Boolean).join('・');open=W;const done=()=>{W.shut();open=null;setTimeout(next,300)};
 const L=btn('☁️ 用雲端的'+(info?`（${info}）`:''),()=>setTimeout(done,0),'go');L.dataset.act=p==='meta'?'cloudLoad':p==='w_meta'?'wCloudLoad':'crCloud';if(p[0]==='k')L.dataset.i=p[1]==='_'?0:p[1];
 W.c.append(el('p',{className:'tip',textContent:'雲端那份存於 '+ft(v.ts)}),L,btn('📱 用這台的，蓋過雲端',()=>{synced(p,v.ts);delete asked[p];done();const g=G();g.retry&&g.retry()}),btn('先不要動',done))}
const askBox=el('div');
function panel(){const key=get(LK),W=card('☁️ 雲端存檔'),msg=el('p',{className:'tip'}),say=(t,bad)=>{msg.className=bad?'err':'ok';msg.textContent=t};
 if(!key){const inp=el('input',{className:'webkey',placeholder:'XXXXX-XXXXX-XXXXX-XXXXX',autocapitalize:'characters',autocomplete:'off',spellcheck:false,maxLength:40});inp.setAttribute('aria-label','雲端代碼');
  const turn=(k,b,f)=>{b.disabled=true;say('連線中…');f(k).then(()=>{if(!set(LK,k)||get(LK)!==k)throw Error('這個瀏覽器不能存資料（可能是無痕模式）');set(LS,null);return k}).then(()=>location.reload(),e=>{b.disabled=false;say(e.message,true)})};
  W.c.append(el('p',{className:'sub',textContent:'開啟後會自動把進度存到雲端。換手機、清掉瀏覽資料，輸入同一組代碼就能接著玩。不用註冊。'}),btn('開啟雲端存檔',b=>turn(mk(),b,async k=>{await call(k,'POST','/v1/new');set('bdWebNew','1')}),'go'),el('p',{className:'tip',textContent:'已經有代碼：'}),inp,btn('用這組代碼連線',b=>{const k=norm(inp.value);if(!good(k)){say('代碼是 20 個字，請再檢查一次',true);return}turn(k,b,x=>call(x,'GET','/v1/info'))}),msg)}
 else{const code=el('p',{className:'webcode',textContent:show(key)}),st=G().state&&G().state();W.c.append(el('p',{className:'sub',textContent:st==='ok'?'已開啟，會自動存。':st==='err'?'已開啟，但現在連不上，稍後會再試。':'已開啟，連線中…'}),el('p',{className:'tip',textContent:'你的雲端代碼：'}),code,
  btn('複製代碼',()=>navigator.clipboard.writeText(show(key)).then(()=>say('已複製，請貼到備忘錄存好'),()=>say('請長按上面的代碼複製',true)),'go'),el('p',{className:'tip',textContent:'這組代碼就像密碼：有代碼的人都能看到和蓋掉你的存檔，弄丟了也沒辦法找回。請自己存一份，不要貼到公開的地方。'}),msg);
  const off=btn('這台裝置停用雲端',()=>{if(off._y){set(LK,null);set(LS,null);location.reload();return}off._y=1;off.textContent='確定停用？代碼要先存好';say('雲端和這台的存檔都會留著。')});
  const del=btn('刪除雲端上的所有存檔',b=>{if(!del._y){del._y=1;del.textContent='確定刪除？沒辦法復原';say('只會刪雲端的，這台裝置的存檔還在。',true);return}b.disabled=true;call(key,'DELETE','/v1/all').then(()=>{set(LK,null);set(LS,null);location.reload()},e=>{b.disabled=false;say(e.message,true)})});W.c.append(off,del)}
 W.c.append(btn('關閉',W.shut))}
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('#wbCloud'))panel()});
addEventListener('DOMContentLoaded',()=>{const b=document.getElementById('wbCloud');if(b){b.hidden=false;b.textContent=get(LK)?'☁️ 雲端存檔：已開啟':'☁️ 開啟雲端存檔'}if(get('bdWebNew')&&get(LK)){set('bdWebNew',null);panel()}});
/* 回到畫面時看一下別台裝置有沒有存過；斷線過就重連 */
let hid=0;const back=async()=>{const g=G(),k=get(LK);if(!k||!g.state)return;if(g.state()==='err'){g.init();return}const p=g.path&&g.path();if(!p||g.live())return;try{const v=(await call(k,'GET','/v1/doc?p='+p)).v;if(v&&!v.del&&v.ts!==(+sync[p]||0))ask(p,v)}catch(e){}};
document.addEventListener('visibilitychange',()=>{if(document.hidden)hid=Date.now();else if(hid&&Date.now()-hid>60000)back()});addEventListener('online',()=>{const g=G();if(g.state&&g.state()==='err')g.init();else if(g.retry)g.retry()});
})();
