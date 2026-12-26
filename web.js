/* 網頁版專用：離線快取、保護存檔、下載和備份。不影響遊戲本身，這裡出錯遊戲也照常能玩。 */
(()=>{'use strict';
const get=k=>{try{return localStorage.getItem(k)}catch(e){return null}},set=(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}};
const IOS=/iPhone|iPad|iPod/.test(navigator.userAgent)||(/Macintosh/.test(navigator.userAgent)&&navigator.maxTouchPoints>1),HOME=()=>matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
/* 離線快取 */
if('serviceWorker'in navigator&&isSecureContext)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
/* 請瀏覽器不要自動清掉存檔（不支援就算了） */
let asked=false;addEventListener('pointerup',()=>{if(asked)return;asked=true;try{navigator.storage&&navigator.storage.persist&&navigator.storage.persist().catch(()=>{})}catch(e){}},{passive:true});
/* 存成檔案：iPhone 用分享選單的「儲存到檔案」，其他直接下載 */
async function saveFile(name,text,type){const f=new File([text],name,{type:type||'text/plain'});
 if(IOS&&navigator.canShare&&navigator.canShare({files:[f]})){try{await navigator.share({files:[f]});set('bdWebBak',String(Date.now()));return}catch(e){if(e&&e.name==='AbortError')throw Object.assign(Error('declined'),{code:'declined'})}}
 const u=URL.createObjectURL(f),a=document.createElement('a');a.href=u;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);set('bdWebBak',String(Date.now()))}
window.BDSAVE={save:o=>saveFile(o.filename,o.data)};
/* ---- 全部備份：中職、世界、生涯三個位置和設定一次存成一個檔案 ---- */
const TAG='baodao-all-1',OKKEY=/^(baodao-(franchise|world|career)-v1(-[a-z0-9]+)?|bd[A-Z0-9][A-Za-z0-9_-]{0,40})$/,SKIP=/^bdWeb/;
const wdb=(mode,fn)=>new Promise((ok,no)=>{let q;try{q=indexedDB.open('baodaoWorld',1)}catch(e){no(e);return}q.onupgradeneeded=()=>q.result.createObjectStore('s');q.onerror=()=>no(q.error);q.onsuccess=()=>{const db=q.result,t=db.transaction('s',mode),r=fn(t.objectStore('s'));t.oncomplete=()=>{db.close();ok(r&&r.result)};t.onerror=t.onabort=()=>{db.close();no(t.error)}}});
async function pack(){const ls={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(OKKEY.test(k)&&!SKIP.test(k))ls[k]=localStorage.getItem(k)}let w=null;try{w=await wdb('readonly',s=>s.get('w'))||null}catch(e){}return{tag:TAG,at:Date.now(),ls,w:typeof w==='string'?w:null}}
const names=o=>{const L=[],k=o.ls;if(k['baodao-franchise-v1'])L.push('經營模式：中職');if(o.w||k['baodao-world-v1'])L.push('世界模式');const c=Object.keys(k).filter(x=>x.startsWith('baodao-career-v1')).length;if(c)L.push(`生涯模式 ${c} 個`);return L};
function check(t){let o;try{o=JSON.parse(t)}catch(e){throw Error('檔案不完整，或不是全部備份的檔案。')}
 if(!o||o.tag!==TAG||!o.ls||typeof o.ls!=='object')throw Error('這不是「全部備份」的檔案。單一存檔請按「匯入存檔」。');
 const ls={};for(const[k,v]of Object.entries(o.ls))if(OKKEY.test(k)&&!SKIP.test(k)&&typeof v==='string')ls[k]=v;return{ls,w:typeof o.w==='string'?o.w:null,at:+o.at||0}}
async function restore(o){const old=await pack(),put=async x=>{for(const k of Object.keys((await pack()).ls))localStorage.removeItem(k);for(const[k,v]of Object.entries(x.ls))localStorage.setItem(k,v);await wdb('readwrite',s=>x.w?s.put(x.w,'w'):s.delete('w'))};
 try{await put(o)}catch(e){try{await put(old)}catch(e2){}throw Error('存不進去，原本的進度已經放回去。')}}
const el=(t,p,...c)=>{const e=Object.assign(document.createElement(t),p||{});e.append(...c);return e};
async function panel(){const cur=await pack(),L=names(cur),box=el('div',{className:'ov webbak'}),card=el('div',{className:'ocard'}),msg=el('p',{className:'tip'}),shut=()=>box.remove(),say=(t,bad)=>{msg.className=bad?'err':'ok';msg.textContent=t};
 const dl=el('button',{className:'go',type:'button',textContent:'⬇️ 存成一個備份檔',disabled:!L.length}),d=new Date(),nm=`寶島職棒備份${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}.txt`;
 const text=JSON.stringify(cur);dl.onclick=()=>saveFile(nm,text).then(()=>say('備份好了'),e=>say(e&&e.code==='declined'?'已取消':'這裡沒辦法存檔案，請換瀏覽器試試',true));
 const inp=el('input',{type:'file',accept:'.txt,.json,text/plain'}),pick=el('label',{className:'btn webpick'},'📂 用備份檔還原',inp),yes=el('button',{className:'go',type:'button',hidden:true});let got=null;
 inp.onchange=async()=>{const f=inp.files[0];inp.value='';if(!f)return;yes.hidden=true;try{got=check(await f.text());const n=names(got);say(`這份備份有：${n.join('、')||'只有設定'}（${new Date(got.at).toLocaleString('zh-TW')}）。還原後會取代這台裝置現在的所有進度。`);yes.textContent='確定還原';yes.hidden=false}catch(e){got=null;say(e.message,true)}};
 yes.onclick=async()=>{yes.disabled=true;say('還原中…');await new Promise(r=>setTimeout(r,900));try{await restore(got);location.reload()}catch(e){yes.disabled=false;say(e.message,true)}};
 const x=el('button',{className:'btn',type:'button',textContent:'關閉',onclick:shut});
 card.append(el('h2',{textContent:'全部備份'}),el('p',{className:'sub',textContent:L.length?`目前有：${L.join('、')}`:'這台裝置還沒有存檔'}),dl,pick,msg,yes,x);box.append(card);document.body.append(box)}
document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('#wbAll'))panel()});
/* 提醒：存檔只在這台裝置 */
const DAY=864e5;function tip(){if(get('bdWebKey'))return;const now=Date.now();if(now-(+get('bdWebTip')||0)<7*DAY||now-(+get('bdWebBak')||0)<14*DAY)return;const home=document.getElementById('home');if(!home||home.hidden)return;
 const x=el('button',{type:'button',textContent:'知道了'}),d=el('div',{className:'webtip'},el('p',{},el('b',{textContent:'存檔只存在這台裝置的瀏覽器裡'}),el('br'),IOS&&!HOME()?'Safari 可能會清掉超過 7 天沒開的網頁資料。建議按「分享 → 加入主畫面」再從主畫面開啟，再按「開啟雲端存檔」或定期「全部備份」。':'清除瀏覽資料或換裝置就會不見，建議開啟雲端存檔，或定期按「全部備份」。'),x);x.onclick=()=>{set('bdWebTip',String(Date.now()));d.remove()};
 home.querySelector('.ocard').append(d)}
tip();
})();
