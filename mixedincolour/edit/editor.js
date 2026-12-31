(async function(){
 'use strict';
 const $=id=>document.getElementById(id),mic=window.MIC,settings=mic?.settings;
 const login=$('login'),workspace=$('workspace'),status=$('status'),loginStatus=$('login-status');
 if(!window.supabase||!settings){loginStatus.textContent='Unable to connect to the editor. Please refresh.';return}
 const client=window.supabase.createClient(settings.url,settings.key);
 const bucket=client.storage.from(mic.bucket);
 let draft,baseline,revision=0,group='Home',dirty=false,busy=false;
 const files=new Map(),urls=[];
 const groups=['Home','Availability','Listen','Audio examples','Rates','FAQ','Contact','Navigation','Footer','Settings'];
 const mime={mp3:'audio/mpeg',wav:'audio/wav',flac:'audio/flac',m4a:'audio/mp4',aac:'audio/aac',ogg:'audio/ogg'};
 function node(tag,txt,cls){const el=document.createElement(tag);if(txt!==undefined)el.textContent=txt;if(cls)el.className=cls;return el}
 function btn(txt,fn,cls){const el=node('button',txt,cls);el.type='button';el.onclick=fn;return el}
 function msg(text,type=''){status.textContent=text;status.className=type}
 function changed(){dirty=true;msg('Unpublished changes.','warning')}
 function loading(on){busy=on;workspace.querySelectorAll('button,input,textarea').forEach(el=>el.disabled=on);$('signout').disabled=on}
 const checkAdmin=async()=>{const {data,error}=await client.rpc('is_phunk_admin');if(error)throw error;return data===true};
 async function authorize(){
  try{
   const {data,error}=await client.auth.getSession();if(error)throw error;
   if(!data.session)return;
   if(!await checkAdmin()){loginStatus.textContent='This account is not a PHUNK CULT administrator.';await client.auth.signOut();return}
   await reload(false);login.hidden=true;workspace.hidden=false;$('signout').hidden=false;
  }catch(e){loginStatus.textContent='Unable to open the editor: '+e.message}
 }
 $('login-form').onsubmit=async e=>{
  e.preventDefault();const b=e.currentTarget.querySelector('button');b.disabled=true;loginStatus.textContent='Signing in…';
  try{const {error}=await client.auth.signInWithPassword({email:$('email').value,password:$('password').value});if(error)throw error;$('password').value='';loginStatus.textContent='';await authorize()}
  catch(err){loginStatus.textContent=err.message}finally{b.disabled=false}
 };
 $('signout').onclick=async()=>{
  if(dirty&&!confirm('Discard unpublished changes and sign out?'))return;
  await client.auth.signOut();location.reload();
 };
 async function getPublished(){
  const {data,error}=await client.from('mixedincolour_content').select('revision,content,updated_at').eq('id',1).single();
  if(error)throw error;return data;
 }
 async function reload(confirmDiscard=true){
  if(confirmDiscard&&dirty&&!confirm('Discard unpublished changes?'))return;
  const row=await getPublished();
  revision=row.revision;draft=mic.merge(row.content);baseline=mic.clone(draft);dirty=false;files.clear();
  $('revision').textContent='Published revision '+revision;render();msg('You’re editing the published version.');
 }
 $('reload').onclick=async()=>{try{await reload()}catch(e){msg('Could not reload: '+e.message,'warning')}};
 function field(parent,label,value,callback,multi=false,description=''){
  const row=node('label',label,'field');
  if(description)row.append(node('span',' — '+description));
  const input=node(multi?'textarea':'input');input.value=value;input.maxLength=12000;
  if(multi)input.rows=3;
  input.oninput=()=>{callback(input.value);changed()};row.append(input);parent.append(row);return input
 }
 function render(){
  const nav=$('sections');nav.replaceChildren();
  for(const g of groups){const b=btn(g,()=>{group=g;render()});if(g===group)b.setAttribute('aria-current','page');nav.append(b)}
  const panel=$('fields');panel.replaceChildren(node('h2',group));
  if(group==='Audio examples'){renderExamples(panel);return}
  if(group==='FAQ'){renderFAQ(panel);return}
  if(group==='Availability'){renderAvailability(panel);return}
  if(group==='Settings'){
   const input=field(panel,'Business email',draft.contactEmail,v=>draft.contactEmail=v);input.type='email';input.maxLength=254;input.placeholder='you@example.com';
   panel.append(node('p','Optional public email link. The enquiry form sends to the configured private receiving address through the email service; changing this link does not change the delivery address.'));
   return;
  }
  for(const row of window.MIC_SCHEMA.filter(x=>x.group===group)){
   const label=row.label===row.value?(row.value.length>62?row.value.slice(0,62)+'…':row.label):row.label;
   field(panel,label,draft.copy[row.key]??row.value,v=>draft.copy[row.key]=v,row.value.length>65);
  }
 }
 function renderAvailability(panel){
  panel.append(node('p','The left-edge channel meter appears across the site. The enquiry form stays open in all states.'));
  const states=[['available','Taking on mixes'],['limited','Limited availability'],['booked','Currently booked'],['hidden','Hide status']];
  const options=node('div',undefined,'availability-options');options.setAttribute('role','group');options.setAttribute('aria-label','Availability status');
  for(const [state,label] of states){
   const button=btn(label,()=>{draft.availability=state;changed();render()},'availability-option');
   button.dataset.state=state;button.setAttribute('aria-pressed',String(draft.availability===state));options.append(button);
  }
  panel.append(options);
  const preview=node('div',undefined,'availability-editor-preview');
  const meter=node('span',undefined,'availability-editor-meter');meter.setAttribute('aria-hidden','true');
  for(let i=0;i<5;i++)meter.append(node('i'));
  const label=node('span');preview.append(meter,label);panel.append(preview);
  function updatePreview(){
   preview.dataset.state=draft.availability;
   label.textContent=draft.availability==='hidden'?'':(draft.copy['availability_'+draft.availability]||'');
   preview.hidden=draft.availability==='hidden'||!label.textContent.trim();
  }
  for(const row of window.MIC_SCHEMA.filter(x=>x.group==='Availability')){
   const input=field(panel,row.label,draft.copy[row.key]??row.value,v=>{draft.copy[row.key]=v;updatePreview()});
   input.maxLength=120;
  }
  updatePreview();
 }
 function renderFAQ(panel){
  panel.append(node('p','These questions appear beneath the rates. Add, edit, reorder or remove them here. Removing every question hides the FAQ section on the published site.'));
  for(const row of window.MIC_SCHEMA.filter(x=>x.group==='FAQ')){
   const input=field(panel,row.label,draft.copy[row.key]??row.value,v=>draft.copy[row.key]=v,row.key==='faq_intro');
   input.maxLength=row.key==='faq_heading'?180:600;
  }
  const list=node('div',undefined,'faq-editor-list');panel.append(list);
  const moveQuestion=(i,delta)=>{const [q]=draft.faq.splice(i,1);draft.faq.splice(i+delta,0,q);changed();render()};
  for(const [i,item] of draft.faq.entries()){
   const box=node('article',undefined,'pair faq-editor-item'),top=node('div',undefined,'pair-top');
   top.append(node('h3',item.q||'New question'));
   if(i>0)top.append(btn('Move up',()=>moveQuestion(i,-1),'small'));
   if(i<draft.faq.length-1)top.append(btn('Move down',()=>moveQuestion(i,1),'small'));
   top.append(btn('Remove',()=>{if(confirm('Remove this question from the next published version?')){draft.faq.splice(i,1);changed();render()}},'small'));
   box.append(top);
   const q=field(box,'Question',item.q,v=>{item.q=v;top.querySelector('h3').textContent=v||'New question'});q.maxLength=180;
   const a=field(box,'Answer',item.a,v=>item.a=v,true);a.maxLength=3000;
   list.append(box);
  }
  panel.append(btn('+ Add question',()=>{
   if(draft.faq.length>=40){msg('Up to 40 questions are supported.','warning');return}
   draft.faq.push({q:'',a:''});changed();render();
   const inputs=document.querySelectorAll('.faq-editor-item input');inputs[inputs.length-1]?.focus();
  },'primary'));
 }
 function renderExamples(panel){
  panel.append(node('p','Use two exports of the same performance, with the exact same start point and duration. Short MP3 excerpts keep loading fast. Supported: MP3, WAV, FLAC, M4A, AAC and OGG; up to 50 MB each.'));
  const ids=new Set(draft.examples.map(e=>e.id));
  for(const [i,e] of draft.examples.entries()){
   const box=node('article',undefined,'pair'),top=node('div',undefined,'pair-top');
   top.append(node('h3',e.title||'Untitled mix'));
   if(i>0)top.append(btn('↑',()=>move(i,-1),'small'));
   if(i<draft.examples.length-1)top.append(btn('↓',()=>move(i,1),'small'));
   top.append(btn('Remove',()=>{if(confirm('Remove this comparison from the next published version?')){draft.examples.splice(i,1);files.delete(e.id+':before');files.delete(e.id+':after');changed();render()}},'small'));
   box.append(top);field(box,'Example title',e.title,v=>{e.title=v;top.querySelector('h3').textContent=v});
   const grid=node('div',undefined,'file-grid');
   for(const part of ['before','after']){
    const col=node('div'),key=e.id+':'+part;
    col.append(node('label',part==='before'?'Original audio':'Mixed audio'));
    const current=node('div',undefined,'file-info'),pending=files.get(key);
    if(pending)current.textContent='Selected: '+pending.name+' (uploads on Publish)';
    else if(e[part]){
     current.append('Published: ');
     const a=node('a','Listen to file ↗');a.href=mic.audioURL(e[part]);a.target='_blank';a.rel='noopener';current.append(a)
    }else current.textContent='No file selected';
    const input=node('input');input.type='file';input.accept='.mp3,.wav,.flac,.m4a,.aac,.ogg,audio/*';input.setAttribute('aria-label',part==='before'?'Choose original audio':'Choose mixed audio');
    input.onchange=()=>{
     const file=input.files[0];if(!file)return;
     const ext=file.name.split('.').pop().toLowerCase();
     if(!mime[ext]||file.size>52428800||file.size===0){msg('Choose an MP3, WAV, FLAC, M4A, AAC or OGG file under 50 MB.','warning');input.value='';return}
     files.set(key,file);changed();render();
    };
    col.append(current,input);
    if(pending||e[part])col.append(btn('Clear file',()=>{files.delete(key);e[part]='';changed();render()},'small'));
    grid.append(col);
   }
   box.append(grid);panel.append(box);
  }
  panel.append(btn('+ Add comparison',()=>{
   if(draft.examples.length>=60){msg('Up to 60 comparisons are supported.','warning');return}
   let id;do{id=crypto.randomUUID()}while(ids.has(id));
   draft.examples.push({id,title:'New mix',before:'',after:''});changed();render()
  },'primary'));
  panel.append(node('p','Audio files become public when you publish. Only upload recordings you have permission to showcase.'));
 }
 function move(i,delta){const [e]=draft.examples.splice(i,1);draft.examples.splice(i+delta,0,e);changed();render()}
 $('preview').onclick=()=>{
  const snapshot=mic.clone(draft);
  for(const e of snapshot.examples)for(const part of ['before','after']){
   const f=files.get(e.id+':'+part);if(f){const url=URL.createObjectURL(f);urls.push(url);e[part]=url}
  }
  try{
   sessionStorage.setItem('mic-preview',JSON.stringify(snapshot));
   const target=group==='Listen'||group==='Audio examples'?'examples':(group==='Rates'||group==='FAQ')?'rates':group==='Contact'?'contact':'home';
   const preview=window.open('../?preview=1#'+target,'_blank');
   if(!preview)msg('Allow pop-ups to open the draft preview.','warning');
   sessionStorage.removeItem('mic-preview');
  }catch(e){msg('Unable to preview: '+e.message,'warning')}
 };
 function paths(c){return new Set(c.examples.flatMap(e=>[e.before,e.after]).filter(mic.safePath))}
 $('publish').onclick=async()=>{
  if(busy)return;
  if(!dirty){msg('Nothing to publish.');return}
  if(draft.contactEmail.trim()&&!/^[^\s@<>?#]+@[^\s@<>?#]+\.[^\s@<>?#]+$/.test(draft.contactEmail.trim())){msg('Enter a valid contact email in Settings.','warning');return}
  if(draft.faq.some(item=>!item.q.trim()||!item.a.trim())){msg('Add a question and answer for every FAQ entry, or remove it.','warning');return}
  for(const e of draft.examples){
   if(!e.title.trim()){msg('Give every comparison a title.','warning');return}
   const before=e.before||files.has(e.id+':before'),after=e.after||files.has(e.id+':after');
   if(Boolean(before)!==Boolean(after)){msg('Add both audio versions, or clear both, for “'+e.title+'”.','warning');return}
  }
  if(!confirm('Publish these changes to mixedincolour? New audio will be publicly accessible.'))return;
  loading(true);const next=mic.clone(draft),uploaded=[];let updateAttempted=false;
  try{
   if(!await checkAdmin())throw Error('Your admin session has expired.');
   const latest=await getPublished();if(latest.revision!==revision)throw Error('Another editor published a newer version. Export a text backup and reload first.');
   let count=0;
   for(const e of next.examples)for(const part of ['before','after']){
    const f=files.get(e.id+':'+part);if(!f)continue;
    const ext=f.name.split('.').pop().toLowerCase(),path=crypto.randomUUID()+'.'+ext;
    msg('Uploading '+(++count)+' of '+files.size+': '+f.name);
    const {error}=await bucket.upload(path,f,{contentType:mime[ext],cacheControl:'3600',upsert:false});
    if(error)throw error;
    uploaded.push(path);e[part]=path;
   }
   msg('Publishing…');updateAttempted=true;
   const {data,error}=await client.from('mixedincolour_content').update({content:next,revision:revision+1,updated_at:new Date().toISOString()}).eq('id',1).eq('revision',revision).select('revision').maybeSingle();
   if(error)throw error;
   if(!data){updateAttempted=false;throw Error('A newer revision exists; your changes were not published.')}
   const keep=paths(next),obsolete=[...paths(baseline)].filter(x=>!keep.has(x));
   revision=data.revision;baseline=mic.clone(next);draft=mic.clone(next);files.clear();dirty=false;
   $('revision').textContent='Published revision '+revision;render();msg('Published. Your changes are live.','good');
   if(obsolete.length){const {error:cleanup}=await bucket.remove(obsolete);if(cleanup)msg('Published, but old audio could not be removed from storage.','warning')}
  }catch(e){
   if(uploaded.length&&!updateAttempted)await bucket.remove(uploaded).catch(()=>{});
   msg('Publish not confirmed: '+e.message+(updateAttempted?' Reload the published version before retrying.':''),'warning');
  }finally{loading(false)}
 };
 $('export').onclick=()=>{
  const data={...draft,backupRevision:revision};
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='mixedincolour-content.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue=''}});
 await authorize();
})().then(()=>{
 window.MIC_BOOT?.ready();
},err=>{
 console.error('Mixedincolour initialisation failed:',err);
 window.MIC_BOOT?.fail();
});
