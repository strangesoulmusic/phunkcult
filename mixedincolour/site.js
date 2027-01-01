
(async function(){
'use strict';
const content=await window.MIC.load();
const copy=content.copy, msg=(k)=>copy[k]??window.MIC_DEFAULTS.copy[k]??'';
window.MIC.applyCopy(document,copy);

// A single left-edge availability tab, shared across the site.
document.querySelectorAll('[data-availability]').forEach(indicator=>{
 const state=content.availability;
 const label=state==='hidden'?'':msg('availability_'+state);
 indicator.dataset.state=state;
 indicator.querySelector('.availability-label').textContent=label;
 indicator.title=label;
 indicator.hidden=!label.trim();
});

// The FAQ is stored with the existing editable content, not embedded in a template.
const faqSection=document.getElementById('rates-faq'),faqRows=document.getElementById('faq-rows'),faqTitle=document.getElementById('faq-title');
if(faqSection&&faqRows&&faqTitle){
 const title=msg('faq_heading');
 faqTitle.textContent=title.endsWith('.')?title.slice(0,-1):title;
 if(title.endsWith('.')){const dot=document.createElement('span');dot.className='faq-dot';dot.textContent='.';faqTitle.append(dot)}
 const questions=content.faq.filter(item=>item.q.trim()&&item.a.trim());
 questions.forEach((item,i)=>{
  const detail=document.createElement('details'),question=document.createElement('summary'),answer=document.createElement('p');
  question.textContent=item.q;answer.className='faq-answer';answer.textContent=item.a;
  detail.open=i===0;detail.append(question,answer);faqRows.append(detail);
 });
 faqSection.hidden=questions.length===0;
}
const radioLink=document.querySelector('.phunk-radio-link');
if(radioLink){try{const url=new URL(msg('navigation_radio_url'));if(url.protocol==='https:')radioLink.href=url.href}catch{}}

const template=document.getElementById('comparison-template'), deck=document.querySelector('.audition-deck'), tabs=document.querySelector('.audition-tabs');
const examples={};
for(const [i,e] of content.examples.entries()){
 const id='mix-'+i; examples[id]={title:e.title,before:window.MIC.audioURL(e.before),after:window.MIC.audioURL(e.after)};
 const panel=document.createElement('div');panel.className='audition-panel';panel.id='deck-'+id;panel.hidden=i!==0;
 panel.append(template.content.cloneNode(true));panel.querySelector('.audition-player').dataset.example=id;
 window.MIC.applyCopy(panel,copy);deck.append(panel);
 const tab=document.createElement('button');tab.type='button';tab.dataset.selectExample=id;tab.setAttribute('aria-controls',panel.id);tab.setAttribute('aria-pressed',String(i===0));tab.textContent=e.title;tabs.append(tab);
}
if(!content.examples.length){deck.textContent=msg('audio_no_examples');deck.style.padding='25px';tabs.hidden=true}
const config={contactEmail:content.contactEmail,previewMode:false,examples};
document.querySelector('meta[name="description"]').content=msg('site_description');
const preview=config.previewMode===true;
const states=new Map(),nodes=[...document.querySelectorAll('.audition-player[data-example]')],choices=[...document.querySelectorAll('[data-select-example]')];
const dialog=document.getElementById('audio-dialog');
const V=['before','after'],N=150;
let ctx=null,playback=null,selected=nodes[0]?.dataset.example||'',editorId=null,playToken=0,raf=0;
const getContext=()=>{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)throw Error('Web Audio is unavailable');return ctx||(ctx=new AC())};
function formatTime(t){if(!Number.isFinite(t))return '0:00';t=Math.max(0,t);return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')}
function ready(st,v){return !!st.buffers[v]}
function duration(st){const lengths=V.map(v=>st.buffers[v]?.duration).filter(Number.isFinite);return lengths.length?Math.min(...lengths):0}
function position(st){return playback?.st===st?Math.max(0,Math.min(duration(st),playback.offset+ctx.currentTime-playback.start)):Math.min(st.position,duration(st)||st.position)}
function paired(st){return ready(st,'before')&&ready(st,'after')}
function gainFor(st,v){if(!st.match||!paired(st)||!st.rms.before||!st.rms.after)return 1;return Math.min(st.rms.before,st.rms.after)/st.rms[v]}
function update(st,full=true){
 const node=st.node,playing=playback?.st===st,d=duration(st),p=position(st);
 node.querySelector('.play').classList.toggle('playing',playing);
 node.querySelector('.play').setAttribute('aria-label',playing?'Pause comparison':'Play comparison');
 node.querySelector('.time').textContent=formatTime(p);
 node.querySelector('.duration').textContent=formatTime(d);
 const wave=node.querySelector('.waveform'),progress=d?Math.min(1,p/d):0;
 wave.setAttribute('aria-valuenow',Math.round(progress*100));
 wave.setAttribute('aria-valuetext',formatTime(p)+' of '+formatTime(d));
 for(let i=0;i<N;i++)wave.children[i].classList.toggle('passed',progress>i/N);
 if(!full)return;
 node.style.setProperty('--wave-color',st.version==='before'?'var(--orange)':'var(--teal)');
 const env=st.env[st.version];
 for(let i=0;i<N;i++)wave.children[i].style.setProperty('--h',(env?3+Math.sqrt(env[i]||0)*66:2)+'px');
 const empty=node.querySelector('.wave-empty');
 empty.hidden=!!env;empty.disabled=!preview||st.loading[st.version];
 empty.textContent=st.loading[st.version]?msg('audio_loading'):st.error[st.version]?msg('audio_fail'):preview?'Add preview audio':msg('audio_soon');
 node.querySelectorAll('[data-version]').forEach(b=>{const active=b.dataset.version===st.version;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
 const match=node.querySelector('.level-match');match.disabled=!paired(st)||!st.rms.before||!st.rms.after;match.hidden=match.disabled;
 match.setAttribute('aria-pressed',String(st.match));match.querySelector('.match-state').textContent=st.match?msg('audio_on'):msg('audio_off');
 const message=st.message||(V.some(v=>st.loading[v])?msg('audio_loading'):paired(st)?'':(ready(st,'before')||ready(st,'after'))?msg('audio_other'):'');
 node.querySelector('.audio-status').textContent=message;
 node.querySelector('.load').hidden=!preview||!V.some(v=>st.urls[v]);
 node.querySelector('.load').textContent=V.some(v=>st.urls[v])?'Change preview audio':'Load preview audio';
 node.querySelector('.track-status').hidden=preview;
 node.querySelector('.track-status').textContent=paired(st)?msg('audio_pair'):V.some(v=>st.loading[v])?msg('audio_loading'):msg('audio_soon');
 node.querySelector('.play').disabled=!preview&&!ready(st,st.version);
}
function stop(reset=false){
 ++playToken;
 if(!playback)return;
 const current=playback,st=current.st;
 st.position=reset?0:position(st);
 playback=null;
 for(const v of V){const source=current.sources[v],gain=current.gains[v];if(source){try{source.stop()}catch{};source.disconnect()}if(gain)gain.disconnect()}
 cancelAnimationFrame(raf);update(st);
}
function updateGains(st){
 if(playback?.st!==st)return;
 const t=ctx.currentTime;
 for(const v of V){const g=playback.gains[v];if(!g)continue;
  g.gain.cancelScheduledValues(t);
  g.gain.setTargetAtTime(v===st.version?gainFor(st,v):0,t,.004);
 }
}
function tick(){
 if(!playback)return;
 const st=playback.st;
 if(position(st)>=duration(st)-.012){stop(true);return}
 update(st,false);raf=requestAnimationFrame(tick);
}
async function start(st,at=null){
 if(!ready(st,st.version)){
  if(preview&&!st.loading[st.version])showEditor(st.id);
  else {st.message=st.loading[st.version]?msg('audio_loading'):msg('audio_no_version');update(st)}
  return;
 }
 if(playback)stop();
 const token=++playToken;
 try{
  const ac=getContext();await ac.resume();if(token!==playToken)return;
  const d=duration(st),offset=Math.max(0,Math.min(at??st.position,Math.max(0,d-.03)));
  if(d<=0)return;
  const startAt=ac.currentTime+.025,sources={},gains={};
  for(const v of V){if(!ready(st,v))continue;
   const source=ac.createBufferSource(),gain=ac.createGain();
   source.buffer=st.buffers[v];gain.gain.value=v===st.version?gainFor(st,v):0;
   source.connect(gain);gain.connect(ac.destination);sources[v]=source;gains[v]=gain;
   source.start(startAt,offset,Math.max(.001,d-offset));
  }
  st.position=offset;st.message='';
  playback={st,offset,start:startAt,sources,gains};
  update(st);raf=requestAnimationFrame(tick);
 }catch(err){st.message=msg('audio_unavailable');update(st)}
}
function togglePlay(st){if(playback?.st===st)stop();else start(st)}
function chooseVersion(st,v){
 if(v===st.version)return;
 if(!ready(st,v)&&playback?.st===st){stop();st.message=msg('audio_other')}
 st.version=v;
 if(playback?.st===st){
  if(playback.sources[v])updateGains(st);
  else {const p=position(st);stop();start(st,p)}
 }
 update(st)
}
function seek(st,p){
 const d=duration(st);if(!d)return;
 p=Math.max(0,Math.min(p,Math.max(0,d-.02)));
 if(playback?.st===st){stop();st.position=p;start(st,p)}else{st.position=p;update(st)}
}
async function loadVersion(st,v,fileOrURL){
 const token=++st.loadToken[v];st.loading[v]=true;st.error[v]=false;st.buffers[v]=null;st.env[v]=null;st.rms[v]=null;st.message='';update(st);
 try{
  const ac=getContext();
  const bytes=fileOrURL instanceof File?await fileOrURL.arrayBuffer():await fetch(fileOrURL).then(r=>{if(!r.ok)throw Error('Audio unavailable');return r.arrayBuffer()});
  const buffer=await ac.decodeAudioData(bytes);
  if(token!==st.loadToken[v])return;
  const env=new Float32Array(N),channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  let sum=0,count=0;
  for(let i=0;i<N;i++){
   const a=Math.floor(i*buffer.length/N),b=Math.floor((i+1)*buffer.length/N),stride=Math.max(1,Math.floor((b-a)/2000));
   for(const c of channels){for(let j=a;j<b;j+=stride){const x=c[j];env[i]=Math.max(env[i],Math.abs(x));sum+=x*x;count++}}
  }
  const max=Math.max(.001,...env);
  st.env[v]=Array.from(env,x=>x/max);st.rms[v]=Math.sqrt(sum/Math.max(1,count));
  st.buffers[v]=buffer;st.error[v]=false;
  if(playback?.st===st){stop()}
  st.position=Math.min(st.position,duration(st)||0);
 }catch(err){if(token===st.loadToken[v]){st.error[v]=true;st.message=msg('audio_fail')}}
 finally{if(token===st.loadToken[v]){st.loading[v]=false;update(st)}}
}
function showEditor(id){
 if(!preview)return;
 editorId=id;const st=states.get(id);
 document.getElementById('audio-dialog-title').textContent='Load '+st.title.toLowerCase();
 document.getElementById('before-file').value='';document.getElementById('after-file').value='';
 dialog.showModal();
}
for(const node of nodes){
 const id=node.dataset.example,e=config.examples?.[id]||{};
 const st={id,node,title:e.title||'Mix comparison',version:'after',position:0,match:true,urls:{before:e.before||null,after:e.after||null},buffers:{},env:{},rms:{},loading:{},error:{},loadToken:{before:0,after:0},message:''};
 states.set(id,st);node.querySelector('.track strong').textContent=st.title;
 for(let i=0;i<N;i++){const bar=document.createElement('i');node.querySelector('.waveform').append(bar)}
 node.querySelector('.play').onclick=()=>togglePlay(st);
 node.querySelector('.load').onclick=()=>showEditor(id);
 node.querySelector('.wave-empty').onclick=()=>showEditor(id);
 node.querySelectorAll('[data-version]').forEach(b=>b.onclick=()=>chooseVersion(st,b.dataset.version));
 node.querySelector('.level-match').onclick=()=>{if(paired(st)){st.match=!st.match;updateGains(st);update(st)}};
 const wave=node.querySelector('.waveform');
 wave.onclick=e=>{const r=wave.getBoundingClientRect();seek(st,Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*duration(st))};
 wave.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();seek(st,position(st)+(e.key==='ArrowRight'?5:-5))}};
 update(st);
}
function select(id){
 if(!states.has(id))return;
 if(selected!==id){stop();selected=id}
 for(const b of choices){const active=b.dataset.selectExample===id;b.setAttribute('aria-pressed',String(active));document.getElementById(b.getAttribute('aria-controls')).hidden=!active}
 const st=states.get(id);
 for(const v of V)if(st.urls[v]&&!st.buffers[v]&&!st.loading[v]&&!st.error[v])loadVersion(st,v,st.urls[v]);
 update(st);
}
for(const b of choices)b.onclick=()=>select(b.dataset.selectExample);
if(dialog){
 document.getElementById('audio-cancel').onclick=()=>dialog.close();
 document.getElementById('audio-use').onclick=()=>{
  const st=states.get(editorId);if(!st)return;
  if(playback?.st===st)stop();
  for(const v of V){const file=document.getElementById(v+'-file').files[0];if(!file)continue;st.urls[v]=file;loadVersion(st,v,file)}
  st.position=0;dialog.close();update(st)
 };
}
function route(){
 let name=location.hash.slice(1)||(preview?'examples':'home');
 if(name==='about')name='home';
 if(!['home','examples','rates','contact'].includes(name))name='home';
 if(name!=='examples')stop();
 document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===name));
 document.querySelectorAll('[data-nav]').forEach(a=>a.dataset.nav===name?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 document.title=name==='home'?msg('site_title'):(document.querySelector('[data-nav='+name+']')?.textContent||name)+' — '+msg('site_title');
 if(name==='examples')select(selected);
 const scrollArea=document.querySelector('.site-scroll');
 if(scrollArea)scrollArea.scrollTo({top:0,left:0,behavior:'instant'});
 else window.scrollTo({top:0,behavior:'instant'});
}
window.addEventListener('hashchange',route);route();
window.addEventListener('keydown',e=>{
 if(!document.getElementById('examples').classList.contains('active')||dialog.open||e.ctrlKey||e.metaKey||e.altKey||e.repeat)return;
 if(e.target?.closest?.('input,textarea,select,button,a,[contenteditable=true]'))return;
 const st=states.get(selected);if(!st)return;
 const key=e.key.toLowerCase();
 if(key===' '){e.preventDefault();togglePlay(st)}
 if(key==='a'){e.preventDefault();chooseVersion(st,'before')}
 if(key==='b'){e.preventDefault();chooseVersion(st,'after')}
});
document.querySelectorAll('.year').forEach(el=>el.textContent=String(new Date().getFullYear()));

/* Email-only contact form. The dedicated Edge Function validates the anti-spam token
   and sends to John's fixed address using the existing PHUNK CULT email service. */
const form=document.getElementById('enquiry');
const email=(config.contactEmail||'').trim();
const emailLink=document.getElementById('direct-email');
if(emailLink){if(email){emailLink.hidden=false;emailLink.textContent=email;emailLink.href='mailto:'+email}else emailLink.hidden=true}
if(form){
 const help=document.getElementById('form-help'),button=form.querySelector('.submit'),status=document.getElementById('contact-status'),security=document.getElementById('contact-security');
 const isPreview=new URLSearchParams(location.search).get('preview')==='1';
 const settings=window.MIC.settings;
 let loadingScript=null,widget=null,token='',inFlight=false;
 function show(key,state=''){status.textContent=key?msg(key):'';status.dataset.state=state}
 function clearToken(){token=''}
 function resetSecurity(){clearToken();if(widget!==null&&window.turnstile){try{window.turnstile.reset(widget)}catch{}}}
 function renderSecurity(){
  if(widget!==null||!window.turnstile||location.hash!=='#contact')return;
  try{
   widget=window.turnstile.render(security,{
    sitekey:"0x4AAAAAAGjg8KGAXzoDBj4l",action:'mixedincolour',theme:'dark',
    size:form.getBoundingClientRect().width>=300?'flexible':'compact',
    appearance:'interaction-only',
    callback:value=>{token=value;if(status.dataset.state==='security')show('')},
    'expired-callback':()=>{clearToken();resetSecurity()},
    'timeout-callback':()=>{clearToken();if(status.dataset.state!=='success')show('contact_security_error','security')},
    'error-callback':()=>{clearToken();if(status.dataset.state!=='success')show('contact_security_error','security')}
   });
  }catch{show('contact_security_error','security')}
 }
 function startSecurity(){
  if(isPreview||location.hash!=='#contact')return;
  if(window.turnstile){renderSecurity();return}
  if(loadingScript)return;
  const script=document.createElement('script');
  script.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
  script.async=true;loadingScript=script;
  script.onload=()=>{loadingScript=null;renderSecurity()};
  script.onerror=()=>{loadingScript=null;script.remove();show('contact_security_error','security')};
  document.head.append(script);
 }
 if(isPreview){button.disabled=true;help.textContent=msg('contact_preview_help')}
 else{button.disabled=false;window.addEventListener('hashchange',startSecurity);startSecurity()}
 form.addEventListener('input',()=>{if(status.dataset.state==='success')show('')});
 form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(isPreview||inFlight||!form.reportValidity())return;
  const d=new FormData(form),clean=k=>String(d.get(k)||'').trim();
  const name=clean('name'),email=clean('email'),notes=clean('notes'),project=clean('project');
  if(!name||!email||!notes||!project){show('contact_invalid','error');return}
  if(!settings){show('contact_failed','error');return}
  if(!token){startSecurity();show('contact_security','security');return}
  const message=['Project: '+project,'Number of tracks: '+(clean('tracks')||'Not specified'),
   'Music / reference link: '+(clean('link')||'To be shared'),'','Project notes:',notes].join('\n');
  const body={name,email,message,token,_honey:clean('_honey')};
  if(message.length>5000){show('contact_invalid','error');return}
  inFlight=true;button.disabled=true;button.textContent=msg('contact_sending');show('contact_sending','sending');
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),25000);
  try{
   const response=await fetch(settings.url+'/functions/v1/send-mixedincolour-contact',{
    method:'POST',headers:{'Content-Type':'application/json',apikey:settings.key},
    body:JSON.stringify(body),signal:controller.signal
   });
   let result;try{result=await response.json()}catch{result={}}
   if(response.ok&&result.success===true){form.reset();show('contact_sent','success')}
   else if(response.status===429)show('contact_rate','error');
   else if(response.status===400||response.status===413)show('contact_invalid','error');
   else if(response.status===403)show('contact_security_error','security');
   else show('contact_failed','error');
  }catch{show('contact_uncertain','error')}
  finally{
   clearTimeout(timer);resetSecurity();inFlight=false;button.disabled=false;button.textContent=msg('contact_send');
  }
 });
}
})().then(()=>{
 window.MIC_BOOT?.ready();
},err=>{
 console.error('Mixedincolour initialisation failed:',err);
 window.MIC_BOOT?.fail();
});
