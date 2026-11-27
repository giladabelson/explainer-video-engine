// profiling: node eng/prof.js <name> <t0> <n> [flags...]
const http=require('http'),fs=require('fs'),path=require('path');const {chromium}=require('playwright-core');
const ROOT=path.resolve(__dirname,'..');const [name,t0s,ns,...fl]=process.argv.slice(2);const t0=+t0s,N=+ns;
const MIME={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf'};
const srv=http.createServer((q,r)=>{const u=decodeURIComponent(q.url.split('?')[0]);const f=path.join(ROOT,u==='/'?'/eng/page.html':u);fs.readFile(f,(e,d)=>{if(e){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':MIME[path.extname(f)]||'application/octet-stream','cache-control':'no-store'});r.end(d)})});
srv.listen(0,'127.0.0.1',async()=>{const port=srv.address().port;
const base=['--hide-scrollbars','--mute-audio','--force-color-profile=srgb','--font-render-hinting=none'];
const br=await chromium.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:[...base,...fl]});
const ctx=await br.newContext({viewport:{width:1920,height:1080},deviceScaleFactor:1});const page=await ctx.newPage();
await page.goto(`http://127.0.0.1:${port}/eng/page.html?v=${name}&aa=${process.env.AA||1}`);await page.waitForFunction(()=>window.__ready||window.__err,null,{timeout:120000});
const cdp=await ctx.newCDPSession(page);
console.log('gl:',await page.evaluate(()=>{const c=document.createElement('canvas').getContext('webgl2');const e=c.getExtension('WEBGL_debug_renderer_info');return c.getParameter(e.UNMASKED_RENDERER_WEBGL)}));
if(process.env.HIDE){await page.evaluate(h=>{window.__scene.traverse(o=>{if(h.includes('sprite')&&o.isSprite&&o.scale.x>10)o.visible=false;if(h.includes('points')&&o.isPoints)o.visible=false;if(h.includes('lines')&&(o.isLine2||o.isLineSegments2))o.visible=false;if(h.includes('mesh')&&o.isMesh&&!o.isLine2)o.visible=false});},process.env.HIDE);}
const T={js:0,shot:0,write:0};
for(let i=0;i<N;i++){const t=t0+i/30;let a=Date.now();
 const x=await page.evaluate(async t=>{const a=performance.now();await window.renderAt(t);const b=performance.now();window.__gl.readPixels(0,0,1,1,6408,5121,new Uint8Array(4));return [b-a,performance.now()-b]},t);T.js+=x[0];T.fin=(T.fin||0)+x[1];
 a=Date.now();const r=await cdp.send('Page.captureScreenshot',{format:'jpeg',quality:92,fromSurface:true,optimizeForSpeed:true});T.shot+=Date.now()-a;}
console.log(name,'per frame ms: renderAt',(T.js/N).toFixed(0),'glfinish',(T.fin/N).toFixed(0),'shot',(T.shot/N).toFixed(0));
await br.close();srv.close();});
