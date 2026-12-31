// CLSC⁺ Hub: keeps one complete copy of the page on the phone, so it opens at once with a slow or no network.
// A release needs only index.html (2 build numbers) + version.txt. A new picture or font: add it to ASSETS too.
var PRE='clsc-hub-';
var ASSETS=['hub-logo.png'].concat([300,400,600,700].reduce(function(a,w){return a.concat('fonts/sarabun-thai-'+w+'.woff2','fonts/sarabun-latin-'+w+'.woff2')},[]));
ASSETS=ASSETS.concat(['base','seven','fw-gold','fw-green','fw-orange','fw-white'].map(function(n){return'ny/'+n+'.webp'}),[300,400,500,600].map(function(w){return'fonts/hanken-'+w+'.woff2'}),[400,500,600].map(function(w){return'fonts/anuphan-'+w+'.woff2'}));
var pulling=null;

function get(url,ms){
  var ac=new AbortController(),t=setTimeout(function(){ac.abort()},ms||30000);
  return fetch(url,{cache:'no-store',signal:ac.signal}).then(function(r){if(!r.ok)throw new Error(url+' '+r.status);return r.blob().then(function(b){clearTimeout(t);return b})});
}
async function names(){return(await caches.keys()).filter(function(k){return k.indexOf(PRE)===0}).reverse()}

// Fetch a whole version, check it, and only then let it take the old one's place.
function pull(want){
  if(pulling)return pulling;
  pulling=(async function(){
    var html=await(await get('index.html?u='+Date.now())).text(),m=/CLSC_BUILD_ID=(\d+)/.exec(html);
    if(!m||html.indexOf('</html>')<0||(want&&m[1]!==want))throw new Error('page not complete or not the new one yet');
    var name=PRE+m[1],before=await names(),c=await caches.open(name);
    try{
      await Promise.all(ASSETS.map(async function(f){var b=await get(f+'?u='+m[1]);await c.put(f,new Response(b,{headers:{'Content-Type':b.type}}))}));
      await c.put('index.html',new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8'}}));
    }catch(e){if(before.indexOf(name)<0)await caches.delete(name);throw e}
    await Promise.all((await names()).filter(function(k){return k!==name}).map(function(k){return caches.delete(k)}));
    return m[1];
  })();
  pulling.then(function(){pulling=null},function(){pulling=null});
  return pulling;
}
async function kept(path){
  var k=await names();
  for(var i=0;i<k.length;i++){var r=await(await caches.open(k[i])).match(path);if(r)return r}
  return null;
}

self.addEventListener('install',function(e){self.skipWaiting();e.waitUntil(pull())});
self.addEventListener('activate',function(e){e.waitUntil(self.clients.claim())});
self.addEventListener('message',function(e){
  if(!e.data||e.data.t!=='pull')return;
  var to=e.source;
  e.waitUntil(pull(e.data.want).then(function(b){to&&to.postMessage({t:'ready',b:b})},function(){}));
});
self.addEventListener('fetch',function(e){
  var q=e.request,u=new URL(q.url),base=new URL(self.registration.scope);
  if(q.method!=='GET'||u.origin!==base.origin||u.pathname.indexOf(base.pathname)!==0)return;
  var path=u.pathname.slice(base.pathname.length);
  if(q.mode==='navigate'&&(path===''||path==='index.html'))path='index.html';
  else if(ASSETS.indexOf(path)<0)return;
  e.respondWith(kept(path).catch(function(){return null}).then(function(r){return r||fetch(q)}));
});
