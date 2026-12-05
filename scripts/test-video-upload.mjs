// Contract test of the video-upload function with a fake Deno and a fake R2. Run: node --experimental-strip-types scripts/test-video-upload.mjs
const store=new Map();globalThis.Deno={env:{get:k=>({SUPABASE_URL:'https://x.supabase.co',SUPABASE_ANON_KEY:'a',R2_ACCOUNT_ID:'acct',R2_ACCESS_KEY_ID:'AK',R2_SECRET_ACCESS_KEY:'SK',R2_BUCKET:'bkt'})[k]},serve:h=>{globalThis.__h=h}}
const realFetch=fetch
globalThis.fetch=async(u,o={})=>{u=String(u)
 if(u.includes('/auth/v1/user'))return Response.json({email:'m@x.org'})
 if(u.includes('/functions/v1/is-manager'))return Response.json({is_manager:true})
 if(u.includes('r2.cloudflarestorage.com')){const k=new URL(u).pathname;const m=(o.method||'GET');
  if(!u.includes('X-Amz-Signature='))return new Response('nosig',{status:403})
  if(m==='HEAD'){const f=store.get(k);return f?{ok:true,headers:new Headers({'content-length':String(f.length),'content-type':'video/mp4'})}:{ok:false,headers:new Headers()}}
  if(m==='GET'){return new Response(store.get(k).slice(0,4096))}
  if(m==='DELETE'){store.delete(k);return new Response(null,{status:204})}}
 return realFetch(u,o)}
await import(new URL('../edge-functions/video-upload/index.ts', import.meta.url).href)
const call=(b)=>globalThis.__h(new Request('https://f/video-upload',{method:'POST',headers:{authorization:'Bearer t',origin:'https://guardioesdaterra.github.io'},body:JSON.stringify(b)})).then(async r=>[r.status,await r.json()])
console.log('mov',await call({method:'sign_upload',name:'a.mov',size:5,mime:'video/quicktime'}))
console.log('big',await call({method:'sign_upload',name:'a.mp4',size:200*1024*1024,mime:'video/mp4'}))
const [s,ok]=await call({method:'sign_upload',name:'a.mp4',size:100,mime:'video/mp4'});console.log('sign',s,Object.keys(ok),new URL(ok.upload_url).searchParams.get('X-Amz-SignedHeaders'))
const mp4=new Uint8Array(100);mp4.set([0,0,0,24,...'ftypisom'].map(x=>typeof x==='string'?x.charCodeAt(0):x),0)
store.set('/bkt/'+ok.key,mp4);console.log('verify good',await call({method:'verify',key:ok.key}))
const bad=new Uint8Array(100);bad.set([...'<html>not a video'].map(c=>c.charCodeAt(0)));store.set('/bkt/'+ok.key.replace('a','b'),bad)
const k2=ok.key;store.set('/bkt/'+k2,bad);console.log('verify bad',await call({method:'verify',key:k2}),'deleted:',!store.has('/bkt/'+k2))
console.log('badkey',await call({method:'read_url',key:'../etc/passwd'}))
console.log('read',(await call({method:'read_url',key:k2}))[0])
