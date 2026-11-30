import JSZip from 'jszip';
import type { BundleFileEntry } from '../types';

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export async function fetchBundleManifest(): Promise<BundleFileEntry[]> {
  const res = await fetch('./github-bundle.json');
  if (!res.ok) {
    throw new Error('GitHub project bundle manifest is not available.');
  }
  return (await res.json()) as BundleFileEntry[];
}

export async function downloadGitHubZip(): Promise<number> {
  const entries = await fetchBundleManifest();
  const zip = new JSZip();
  for (const entry of entries) {
    zip.file(entry.path, base64ToUint8Array(entry.contentBase64));
  }
  const blob = await zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
  triggerBlobDownload(blob, 'SeniorConnect-2.0-github.zip');
  return entries.length;
}

async function fetchEmbeddedModel(lang: 'asl' | 'fsl') {
  const [modelJsonRes, weightsRes, labelsRes] = await Promise.all([
    fetch(`./models/${lang}/model.json`),
    fetch(`./models/${lang}/weights.bin`),
    fetch(`./models/${lang}/labels.json`),
  ]);
  if (!modelJsonRes.ok || !weightsRes.ok || !labelsRes.ok) {
    throw new Error(`Could not package ${lang.toUpperCase()} model files.`);
  }
  const modelJson = await modelJsonRes.json();
  const weightsB64 = arrayBufferToBase64(await weightsRes.arrayBuffer());
  const labels = await labelsRes.json();
  return { modelJson, weightsB64, labels };
}

export function buildStandaloneHtmlString(embedded: {
  ASL: { modelJson: unknown; weightsB64: string; labels: unknown };
  FSL: { modelJson: unknown; weightsB64: string; labels: unknown };
}): string {
  const embeddedModelsJson = JSON.stringify(embedded).replace(/<\//g, '<\\/');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="theme-color" content="#125B4F">
<title>SeniorConnect 2.0 — Standalone (ASL + FSL Trained Models)</title>
<script src="https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.22.0/dist/tf.min.js"><\/script>
<style>
:root{--g:#125b4f;--g2:#1d7667;--mint:#edf4f0;--bg:#f6f9f7;--ink:#142621;--muted:#556b64;--line:#d7e4dd;--red:#b91c1c}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:18px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
button,input,select,textarea{font:inherit}
button{cursor:pointer}
header{background:var(--g);color:#fff;padding:14px clamp(14px,4vw,42px);display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;position:sticky;top:0;z-index:10}
.brand{font-weight:800;font-size:1.25rem}
main{max-width:1180px;margin:auto;padding:24px clamp(12px,3vw,32px) 60px}
.btn{border:0;border-radius:12px;padding:12px 16px;font-weight:700;background:var(--g);color:#fff;min-height:44px}
.btn.secondary{background:var(--mint);color:var(--g);border:1px solid #c7d9d0}
.btn.danger{background:var(--red)}
.btn.small{font-size:.88rem;padding:8px 12px}
.btn:disabled{opacity:.5}
.panel,.hero{border:1px solid var(--line);border-radius:18px;background:#fff;padding:22px;margin-top:18px}
.hero{background:linear-gradient(125deg,#e8f4ee,#fffaf0);display:flex;justify-content:space-between;align-items:center;gap:18px;flex-wrap:wrap}
.sos{background:var(--red);color:#fff;padding:14px 18px;border-radius:14px;font-weight:800;text-decoration:none;display:inline-block}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:16px}
.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.field{display:flex;flex-direction:column;gap:4px;margin:8px 0}
input,select,textarea{width:100%;padding:11px 12px;border:1px solid #c7d9d0;border-radius:11px;background:#fff;color:var(--ink)}
.videoWrap{position:relative;background:#0d1b17;border-radius:16px;overflow:hidden;aspect-ratio:4/3;display:grid;place-items:center}
.videoWrap video,.videoWrap canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}
.videoWrap canvas{pointer-events:none}
.placeholder{color:#dcece5;text-align:center;padding:24px;z-index:1}
.status{padding:10px 12px;border-radius:10px;background:#f0f4f1;font-size:.88rem;color:var(--muted);margin-top:10px}
.status.ok{background:#e3f4e9;color:#17623d}
.status.warn{background:#fff3dc;color:#76501b}
.result{font-size:1.6rem;font-weight:800;color:var(--g);min-height:40px}
.transcript{min-height:96px;background:#f6faf7;border:1px solid var(--line);border-radius:12px;padding:12px}
.contact{display:flex;gap:10px;align-items:center;border-bottom:1px solid var(--line);padding:12px 0;flex-wrap:wrap}
.info{flex:1;min-width:140px}
.item{display:flex;align-items:center;gap:10px;padding:10px;border:1px solid var(--line);border-radius:12px;background:#f8fbf8;margin-bottom:8px}
.item.done b{text-decoration:line-through;color:#7d8c86}
.signGrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:8px;margin-top:12px}
.signCard{border:1px solid var(--line);border-radius:12px;padding:10px;background:#fafdfb;text-align:left}
.signCard:hover{background:var(--mint)}
.contrast{--bg:#0d1513;--ink:#f8fafc;--muted:#cbd5e1;--line:#2a3f38;--mint:#1e2e29}
.contrast .panel,.contrast input,.contrast textarea,.contrast select,.contrast .item,.contrast .transcript,.contrast .signCard{background:#15211d;color:#f8fafc}
.contrast .hero{background:#1b2c26}
.hidden{display:none!important}
@media(max-width:820px){.grid2{grid-template-columns:1fr}}
</style>
</head>
<body>
<header>
  <div class="brand">SeniorConnect 2.0</div>
  <div class="row">
    <button class="btn secondary small" id="permBtn">Allow Camera &amp; Mic</button>
    <button class="btn secondary small" id="contrastBtn">High Contrast</button>
    <button class="btn secondary small" id="textBtn">A+ Text</button>
  </div>
</header>
<main>
  <section class="hero">
    <div>
      <h1 style="margin:0 0 8px">Hello! Your connected care companion</h1>
      <p style="margin:0;color:var(--muted)">Includes one-tap family calls, voice grocery assistant, and built-in trained ASL &amp; FSL TensorFlow.js sign-language models.</p>
    </div>
    <a class="sos" id="sos" href="tel:">Emergency Call</a>
  </section>

  <section class="grid2">
    <div class="panel">
      <h2 style="margin-top:0">Family Contacts</h2>
      <div id="contactList"></div>
      <div class="field"><label>Name</label><input id="cName" placeholder="Maria Santos"></div>
      <div class="field"><label>Relationship</label><input id="cRole" placeholder="Daughter"></div>
      <div class="field"><label>Phone</label><input id="cPhone" type="tel" placeholder="+639171234567"></div>
      <button class="btn" id="addContact">Add Contact</button>
    </div>

    <div class="panel">
      <h2 style="margin-top:0">Voice Assistant</h2>
      <div class="row">
        <button class="btn" id="listen">Start Listening</button>
        <button class="btn secondary" id="stopListen">Stop</button>
      </div>
      <div class="status" id="voiceStatus">Click Start Listening to allow microphone access.</div>
      <div class="field"><label>Recognized Words</label><textarea id="voiceText" rows="3" placeholder="Speak grocery items..."></textarea></div>
      <button class="btn secondary" id="voiceAdd">Add to Grocery List</button>
    </div>
  </section>

  <section class="panel">
    <h2 style="margin-top:0">Shopping Checklist</h2>
    <div class="row" style="margin-bottom:12px">
      <input id="gName" placeholder="Item name" style="flex:2">
      <input id="gQty" type="number" min="0.1" step="0.1" value="1" style="flex:1">
      <input id="gPrice" type="number" min="0" step="0.01" value="0" style="flex:1">
      <button class="btn" id="gAdd">Add</button>
    </div>
    <div id="gList"></div>
    <p id="gTotal" style="font-weight:700"></p>
  </section>

  <section class="panel">
    <h2 style="margin-top:0">Trained ASL &amp; FSL Sign-Language Camera</h2>
    <div class="grid2">
      <div>
        <div class="videoWrap">
          <video id="video" autoplay playsinline muted></video>
          <canvas id="canvas"></canvas>
          <div class="placeholder" id="placeholder">Camera preview — click Start Camera to allow webcam access.</div>
        </div>
        <div class="row" style="margin-top:10px">
          <button class="btn" id="startCam">Start Camera</button>
          <button class="btn secondary" id="stopCam">Stop Camera</button>
        </div>
        <div class="status" id="camStatus">Camera is off.</div>
      </div>
      <div>
        <div class="field">
          <label>Select Trained Sign Language Model</label>
          <select id="lang">
            <option value="FSL">Filipino Sign Language (FSL)</option>
            <option value="ASL">American Sign Language (ASL)</option>
          </select>
        </div>
        <div class="status ok" id="modelStatus">Loading embedded trained model...</div>
        <h3 style="margin-bottom:6px">Detected Sign</h3>
        <div class="result" id="result">Waiting for hand...</div>
        <div class="transcript" id="transcript">Recognized signs appear here.</div>
        <div class="row" style="margin-top:10px">
          <button class="btn secondary" id="speakSign">Speak Text</button>
          <button class="btn secondary" id="clearSign">Clear</button>
        </div>
      </div>
    </div>
    <div id="signGuide" class="signGrid"></div>
  </section>
</main>
<script id="embedded-sign-models" type="application/json">${embeddedModelsJson}<\/script>
<script type="module">
const $=id=>document.getElementById(id);
const get=(k,d)=>{try{return JSON.parse(localStorage.getItem('sc_'+k))??d}catch{return d}};
const put=(k,v)=>localStorage.setItem('sc_'+k,JSON.stringify(v));
let contacts=get('contacts',[{name:'Maria Santos',role:'Daughter',phone:'+639171234567'}]);
let items=get('items',[{id:1,name:'Rice',qty:2,price:58,done:false},{id:2,name:'Milk',qty:1,price:95,done:false}]);
const renderContacts=()=>{const el=$('contactList');el.innerHTML='';contacts.forEach((c,i)=>{const d=document.createElement('div');d.className='contact';d.innerHTML='<div class="info"><b></b><br><small></small></div><a class="btn small">Call</a><a class="btn secondary small">Text</a><button class="btn danger small">×</button>';d.querySelector('b').textContent=c.name;d.querySelector('small').textContent=c.role+' · '+c.phone;const clean=c.phone.replace(/[^\\d+]/g,'');d.querySelectorAll('a')[0].href='tel:'+clean;d.querySelectorAll('a')[1].href='sms:'+clean;d.querySelector('button').onclick=()=>{contacts.splice(i,1);put('contacts',contacts);renderContacts()};el.append(d)})};
$('addContact').onclick=()=>{if(!$('cName').value.trim()||!$('cPhone').value.trim())return;contacts.push({name:$('cName').value.trim(),role:$('cRole').value.trim()||'Family',phone:$('cPhone').value.trim()});put('contacts',contacts);$('cName').value='';$('cRole').value='';$('cPhone').value='';renderContacts()};
const renderItems=()=>{const el=$('gList');el.innerHTML='';let sum=0;items.forEach((g,i)=>{sum+=g.qty*g.price;const d=document.createElement('div');d.className='item'+(g.done?' done':'');const cb=document.createElement('input');cb.type='checkbox';cb.checked=g.done;cb.style.width='22px';cb.onchange=()=>{g.done=cb.checked;put('items',items);renderItems()};const b=document.createElement('b');b.style.flex='1';b.textContent=g.name+' (x'+g.qty+') — ₱'+(g.qty*g.price).toFixed(2);const del=document.createElement('button');del.className='btn danger small';del.textContent='×';del.onclick=()=>{items.splice(i,1);put('items',items);renderItems()};d.append(cb,b,del);el.append(d)});$('gTotal').textContent='Estimated Total: ₱'+sum.toFixed(2)};
$('gAdd').onclick=()=>{if(!$('gName').value.trim())return;items.push({id:Date.now(),name:$('gName').value.trim(),qty:Number($('gQty').value||1),price:Number($('gPrice').value||0),done:false});put('items',items);$('gName').value='';renderItems()};
renderContacts();renderItems();
$('contrastBtn').onclick=()=>document.body.classList.toggle('contrast');
$('textBtn').onclick=()=>{document.body.style.fontSize=document.body.style.fontSize?'':'21px'};
$('permBtn').onclick=async()=>{try{const s=await navigator.mediaDevices.getUserMedia({video:true,audio:true});s.getTracks().forEach(t=>t.stop());$('camStatus').textContent='Camera and microphone allowed.';$('camStatus').className='status ok';$('voiceStatus').textContent='Microphone allowed.';$('voiceStatus').className='status ok'}catch(e){$('camStatus').textContent='Permission error: '+e.message;$('camStatus').className='status warn'}};
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let rec=null;
$('listen').onclick=async()=>{try{const s=await navigator.mediaDevices.getUserMedia({audio:true});s.getTracks().forEach(t=>t.stop());if(!SR){$('voiceStatus').textContent='Microphone allowed, but speech-to-text needs Chrome, Edge, or Safari.';return}rec=new SR();rec.lang='en-PH';rec.continuous=true;rec.interimResults=true;rec.onresult=e=>{let txt='';for(let i=e.resultIndex;i<e.results.length;i++)txt+=e.results[i][0].transcript+' ';$('voiceText').value=txt.trim()};rec.start();$('voiceStatus').textContent='Listening...';$('voiceStatus').className='status ok'}catch(e){$('voiceStatus').textContent='Microphone error: '+e.message;$('voiceStatus').className='status warn'}};
$('stopListen').onclick=()=>rec?.stop();
$('voiceAdd').onclick=()=>{if(!$('voiceText').value.trim())return;items.push({id:Date.now(),name:$('voiceText').value.trim(),qty:1,price:0,done:false});put('items',items);$('voiceText').value='';renderItems()};

const embedded=JSON.parse($('embedded-sign-models').textContent);
let currentModel=null,currentLabels=[],tracker=null,stream=null,raf=0,lastLabel='',stable=0,lastAppend=0;
const b64ToBuf=b=>{const bin=atob(b);const arr=new Uint8Array(bin.length);for(let i=0;i<bin.length;i++)arr[i]=bin.charCodeAt(i);return arr.buffer};
async function ensureTf(){
  if(window.tf)return window.tf;
  const mod=await import('https://esm.sh/@tensorflow/tfjs@4.22.0');
  window.tf=mod;
  return mod;
}
async function loadEmbedded(lang){
  try{
    const tf=await ensureTf();
    if(currentModel){currentModel.dispose();currentModel=null}
    const bundle=embedded[lang];
    const wBuf=b64ToBuf(bundle.weightsB64);
    currentModel=await tf.loadLayersModel(tf.io.fromMemory({
      modelTopology:bundle.modelJson.modelTopology,
      weightSpecs:bundle.modelJson.weightsManifest[0].weights,
      weightData:wBuf
    }));
    currentLabels=bundle.labels.labels;
    $('modelStatus').textContent='Trained '+lang+' model active ('+currentLabels.length+' signs).';
    $('modelStatus').className='status ok';
    const guide=$('signGuide');guide.innerHTML='';
    (bundle.labels.signs||[]).forEach(s=>{const card=document.createElement('div');card.className='signCard';card.innerHTML='<b></b><br><small style="color:var(--muted)"></small>';card.querySelector('b').textContent=s.label;card.querySelector('small').textContent=s.description;guide.append(card)});
  }catch(e){
    $('modelStatus').textContent='Model load error: '+e.message;
    $('modelStatus').className='status warn';
  }
}
loadEmbedded('FSL');
$('lang').onchange=e=>loadEmbedded(e.target.value);
const norm=(pts,aspect)=>{const w=pts[0];const c=pts.map(p=>[(p.x-w.x)*aspect,p.y-w.y,(p.z||0)-(w.z||0)]);const m=c[9];const s=Math.max(Math.hypot(m[0],m[1],m[2]),1e-4);return c.flatMap(([x,y,z])=>[x/s,y/s,z/s])};
const draw=(ctx,pts,W,H)=>{ctx.strokeStyle='#34d399';ctx.fillStyle='#fbbf24';ctx.lineWidth=3;[[0,1],[1,2],[2,3],[3,4],[0,5],[5,6],[6,7],[7,8],[5,9],[9,10],[10,11],[11,12],[9,13],[13,14],[14,15],[15,16],[13,17],[17,18],[18,19],[19,20],[0,17]].forEach(([a,b])=>{ctx.beginPath();ctx.moveTo(pts[a].x*W,pts[a].y*H);ctx.lineTo(pts[b].x*W,pts[b].y*H);ctx.stroke()});pts.forEach(p=>{ctx.beginPath();ctx.arc(p.x*W,p.y*H,4,0,7);ctx.fill()})};
$('startCam').onclick=async()=>{try{if(!tracker){const v=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14');const f=await v.FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');tracker=await v.HandLandmarker.createFromOptions(f,{baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'GPU'},runningMode:'VIDEO',numHands:2})}stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'},audio:false});$('video').srcObject=stream;await $('video').play();$('placeholder').classList.add('hidden');$('camStatus').textContent='Camera active. Show your hand clearly.';$('camStatus').className='status ok';const loop=async()=>{if(!stream)return;const v=$('video'),c=$('canvas'),ctx=c.getContext('2d');if(v.readyState>=2){c.width=v.videoWidth;c.height=v.videoHeight;ctx.clearRect(0,0,c.width,c.height);const r=tracker.detectForVideo(v,performance.now());const h=r.landmarks||[];h.forEach(pt=>draw(ctx,pt,c.width,c.height));if(h[0]&&currentModel&&window.tf){const t=window.tf.tensor2d([norm(h[0],c.width/Math.max(1,c.height))]);const p=currentModel.predict(t);const d=await p.data();t.dispose();p.dispose();let mx=-1,ix=0;d.forEach((val,idx)=>{if(val>mx){mx=val;ix=idx}});const lbl=currentLabels[ix]||'Sign';$('result').textContent=lbl+' · '+Math.round(mx*100)+'%';if(mx>.72&&lbl===lastLabel)stable++;else{lastLabel=lbl;stable=1}if(stable>=5&&Date.now()-lastAppend>1700){const old=$('transcript').textContent==='Recognized signs appear here.'?'':$('transcript').textContent;$('transcript').textContent=old?(old+' · '+lbl):lbl;lastAppend=Date.now()}}}raf=requestAnimationFrame(loop)};loop()}catch(e){$('camStatus').textContent='Camera error: '+e.message;$('camStatus').className='status warn'}};
$('stopCam').onclick=()=>{cancelAnimationFrame(raf);stream?.getTracks().forEach(t=>t.stop());stream=null;$('video').srcObject=null;$('placeholder').classList.remove('hidden');$('camStatus').textContent='Camera is off.';$('camStatus').className='status'};
$('speakSign').onclick=()=>{'speechSynthesis'in window&&window.speechSynthesis.speak(new SpeechSynthesisUtterance($('transcript').textContent))};
$('clearSign').onclick=()=>{$('transcript').textContent='Recognized signs appear here.';$('result').textContent='Waiting for hand...'};
<\/script>
</body>
</html>`;
}

export async function downloadStandaloneHtml(): Promise<void> {
  const [asl, fsl] = await Promise.all([
    fetchEmbeddedModel('asl'),
    fetchEmbeddedModel('fsl'),
  ]);
  const html = buildStandaloneHtmlString({ ASL: asl, FSL: fsl });
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  triggerBlobDownload(blob, 'SeniorConnect-2.0.html');
}
