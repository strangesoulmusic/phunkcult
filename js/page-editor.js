(()=>{
'use strict';
const PC=window.PCpages,$=id=>document.getElementById(id);
const tabs={home:'home',beats:'beats',about:'about me',contact:'contact',socials:'socials',player:'player'};

const frame=$('pagePreview'),studio=$('studio'),form=$('pageForm');
let client,user,data,live,pass='',tab='home',phone=false,online=false,ready=false,busy=false,loading=false,dirty=false,started=false,base=0;
function status(msg){$('studio-status').textContent=msg}
function node(tag,parent,text){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;parent.append(el);return el}
function button(parent,text,fn){const b=node('button',parent,text);b.type='button';b.onclick=fn;return b}
function box(parent,cls){const b=node('div',parent);b.className=cls;return b}
function warn(e){e.preventDefault();e.returnValue=''}
function changed(flag=true){
 dirty=flag;
 if(dirty||pass)window.addEventListener('beforeunload',warn);else window.removeEventListener('beforeunload',warn);
 $('edition').textContent=(online?'live v'+live.revision:'local preview')+(dirty?' · unsaved':'')+(pass?' · password pending':'');
 $('publish').disabled=!online||busy||loading;
}
function guard(){return !(dirty||pass)||confirm('Replace your unsaved edits?')}
function fit(){
 if(studio.hidden)return;
 const screen=$('screen'),w=phone?390:1440,h=phone?812:900;
 screen.style.width=phone?'min(100%,390px)':'100%';
 const ratio=screen.clientWidth/w;
 screen.style.height=(h*ratio+2)+'px';
 frame.width=w;frame.height=h;frame.style.transform='scale('+ratio+')'
}
new ResizeObserver(fit).observe(document.querySelector('.proof'));
function preview(){
 if(ready&&data)frame.contentWindow.postMessage({type:'pc-preview',page:tab==='player'?'home':tab,content:data},location.origin)
}
window.addEventListener('message',e=>{
 if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.type==='pc-ready'){ready=true;preview()}
});
let refresh;
function edit(){changed();status('');clearTimeout(refresh);refresh=setTimeout(preview,120)}
function draw(){render();edit()}
function field(parent,label,value,update,{max=70,lines=0,type='text',help='',hint=''}={}){
 const l=node('label',parent,label);
 const i=node(lines?'textarea':'input',l);
 if(lines)i.rows=lines;else i.type=type;
 i.maxLength=max;i.value=value;i.placeholder=hint;
 if(type==='password')i.autocomplete='new-password';
 i.oninput=()=>{update(i.value);edit()};
 if(help)node('small',l,help);
 return i
}
function entry(key,label,max,lines,type,help){
 return field(form,label,data[key],v=>data[key]=v,{max,lines,type,help})
}
function actions(parent,array,index,remove=true){
 const bar=box(parent,'line');
 for(const [d,caption] of [[-1,'↑'],[1,'↓']]){
 const b=button(bar,caption,()=>{const [v]=array.splice(index,1);array.splice(index+d,0,v);draw()});
 b.disabled=index+d<0||index+d>=array.length;b.ariaLabel=d===1?'Move down':'Move up'
 }
 if(remove)button(bar,'remove',()=>{array.splice(index,1);draw()})
}
async function imageFile(file){
 if(!['image/jpeg','image/webp','image/png'].includes(file.type)||file.size>25000000)throw Error('Use a JPG, PNG or WebP up to 25 MB.');
 const bitmap=await createImageBitmap(file);
 const scale=Math.min(1,3840/Math.max(bitmap.width,bitmap.height));
 const c=document.createElement('canvas');c.width=Math.max(1,Math.round(scale*bitmap.width));c.height=Math.max(1,Math.round(scale*bitmap.height));
 c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);bitmap.close();
 const url=c.toDataURL('image/webp',.93);
 if(url.length>13000000)throw Error('Please use a smaller picture.');
 return url
}
function picker(parent,label,put){
 const l=node('label',parent,label),pick=node('input',l);pick.type='file';pick.accept='image/jpeg,image/webp,image/png';
 pick.onchange=async()=>{
  const file=pick.files[0];if(!file)return;
  lock(true);status('Preparing picture…');
  try{put(await imageFile(file));draw()}catch(e){status(e.message)}finally{lock(false)}
 }
}
function pictures(){
 const pics=data[tab+'Pics'];
 node('h2',form,'[pictures.]');
 pics.forEach((pic,j)=>{
 const wrap=box(form,'item');node('img',wrap).src=pic.src;
 field(wrap,'image description',pic.alt,v=>pic.alt=v,{max:220});
 actions(wrap,pics,j)
 });
 if(pics.length<10)picker(form,'add a picture above the text',src=>pics.push({src,alt:''}))
}
function socials(){
 node('p',form,'Clear a URL to hide the link. Twitch also controls the link on About Me.');
 data.order.forEach((k,j)=>{
 const wrap=box(form,'item');
 field(wrap,k+' label',data[k+'Label'],v=>data[k+'Label']=v,{max:30});
 field(wrap,k+' link',data[k],v=>data[k]=v.trim(),{type:'url',max:1600,hint:'https://'});
 actions(wrap,data.order,j,false)
 });
 data.extra.forEach((item,j)=>{
 const wrap=box(form,'item');
 field(wrap,'link name',item.label,v=>item.label=v,{max:40});
 field(wrap,'link address',item.url,v=>item.url=v.trim(),{type:'url',max:1600});
 actions(wrap,data.extra,j)
 });
 if(data.extra.length<12)button(form,'+ add a link',()=>{data.extra.push({label:'',url:''});draw()})
}
function render(){
 form.replaceChildren();$('pageTabs').replaceChildren();
 for(const [k,name] of Object.entries(tabs))button($('pageTabs'),name,()=>{tab=k;render();preview()}).setAttribute('aria-pressed',String(k===tab));
 node('h2',form,'['+tabs[tab]+'.]');
 if(tab!=='player')entry(tab+'Title','heading',22,0,'text','Brackets and final full stop are added automatically.');
 if(tab==='home'){entry('home','homepage message',450,4);entry('button','listen button',40)}
 if(tab==='beats'){
  entry('search','search hint',60);entry('gateTitle','download heading',22);entry('gateLabel','password label',42);
  field(form,'new download password',pass,v=>pass=v,{type:'password',max:72,hint:'leave blank to keep current',help:'Use a unique phrase of at least 8 characters. Never use your account password. The prompt only gates the download button. Preview audio remains public. Passwords are excluded from drafts and restores.'})
 }
 if(tab==='about'){entry('about','bio',8000,9);pictures()}
 if(tab==='contact'){
  entry('contact','intro',4000,4);entry('email','direct email address',254,0,'email','The direct email and copy buttons use this address. Form delivery is configured separately.');
  entry('label','email link text',40);entry('send','send button',34);pictures()
 }
 if(tab==='player'){entry('player','player name',22);entry('signoff','test bar sign-off',32);entry('radio','phunk radio playlist',1600,0,'url','Use an HTTPS link. Leave blank to hide Phunk Radio.')}
 if(tab==='socials')entry('socials','intro',450,4);
 if(tab!=='player'){
  const k=tab+'BG';
  node('h2',form,'[background.]');
  if(data[k]){node('img',form).src=data[k];button(form,'restore original',()=>{data[k]='';draw()})}
  picker(form,'replace picture',src=>data[k]=src);
  node('p',form,'Landscape 16∶9 works best. Keep the subject on the right. The original stays available.')
 }
 if(tab==='socials')socials()
}
function validate(){
 for(const k of ['homeTitle','aboutTitle','contactTitle','socialsTitle','beatsTitle','button','gateTitle','gateLabel','send','label','player']){
  if(!data[k].trim())throw Error('Fill in '+k+' before publishing.')
 }
 if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.email))throw Error('Check the Contact email address.');
 for(const k of [...PC.networks,'radio'])if(data[k]&&!PC.url(data[k]))throw Error('Use a full HTTPS link for '+k+'.');
 if(data.extra.some(x=>!x.label.trim()||!PC.url(x.url)))throw Error('Each extra link needs a name and HTTPS address.');
 if(pass&&(pass.trim().length<8||new TextEncoder().encode(pass).length>72))throw Error('Use 8 or more characters and at most 72 bytes for the download password.');
 if(base!==live.revision)throw Error('A newer version is live. Export your draft, then load the live version to review it.')
}
function lock(value){
 busy=value;studio.inert=value;$('logout-button').disabled=value;$('toTracks').disabled=value;changed(dirty)
}
function draftDB(action,value){
 const key=user;
 return new Promise((resolve,reject)=>{
 const req=indexedDB.open('pc-editor',1);
 req.onupgradeneeded=()=>req.result.createObjectStore('drafts');
 req.onerror=()=>reject(req.error);
 req.onsuccess=()=>{
  const db=req.result,tx=db.transaction('drafts','readwrite'),bucket=tx.objectStore('drafts');
  const r=action==='save'?bucket.put(value,key):action==='remove'?bucket.delete(key):bucket.get(key);
  tx.oncomplete=()=>{resolve(r.result);db.close()};tx.onabort=()=>{reject(tx.error);db.close()}
 }
 })
}
function replaceDraft(value,msg){
 if(!guard())return;
 pass='';data=PC.normal(value,true);base=live.revision;draw();status(msg)
}
async function history(){
 const panel=$('history');panel.replaceChildren();
 if(!online)return;
 const owner=user;
 const {data:versions,error}=await client.rpc('phunk_page_history');
 if(owner!==user)return;
 if(error){node('p',panel,'History unavailable. Reload to retry.');return}
 for(const version of versions||[]){
  if(version.revision===live.revision)continue;
  button(panel,'preview v'+version.revision+' · '+new Date(version.published_at).toLocaleString('en-GB'),()=>replaceDraft(version.content,'Previewing v'+version.revision+'. Publish to restore.')).className='history-row'
 }
 if(!panel.children.length)node('p',panel,'No earlier publishes yet. The original design is always available.')
}
async function upload(src){
 if(!src.startsWith('data:'))return src;
 const blob=await (await fetch(src)).blob();
 const path='page-'+crypto.randomUUID()+'.'+blob.type.split('/')[1];
 const {error}=await client.storage.from('artwork').upload(path,blob,{contentType:blob.type,upsert:false});
 if(error)throw error;
 return PC.artRoot+path
}
async function publish(){
 if(!online||busy||!user)return;
 lock(true);
 try{
  validate();status('Preparing your pages…');
  await draftDB('save',{base,data}).catch(()=>{});
  const next=structuredClone(data);
  for(const k of Object.keys(tabs))if(next[k+'BG'])next[k+'BG']=await upload(next[k+'BG']);
  for(const pic of [...next.aboutPics,...next.contactPics])pic.src=await upload(pic.src);
  status('Publishing…');
  const {data:state,error}=await client.rpc('phunk_publish_pages',{expected_revision:base,page_content:next,new_pass:pass||null});
  if(error)throw error;
  pass='';live=state;base=state.revision;data=PC.normal(state.content);
  await draftDB('remove').catch(()=>{});
  changed(false);render();preview();status('Published v'+base+' · refresh phunkcult.com to see your changes.');history()
 }catch(e){status('Could not confirm publication. '+e.message+' Your draft is still here.')}
 finally{lock(false)}
}
async function load(){
 if(loading)return;
 loading=true;lock(true);status('Loading your pages…');
 const owner=user;
 const draft=await draftDB('read').catch(()=>null);
 let response;
 try{response=await client.rpc('phunk_live_pages')}catch{}
 if(owner!==user)return;
 online=!!response?.data&&!response.error;
 live=online?response.data:{revision:0,content:{}};
 base=draft?.base??live.revision;
 data=PC.normal(draft?.data||live.content,true);
 loading=false;started=true;lock(false);changed(false);render();history();preview();
 status(!online?'Publishing unavailable. You can still save and export a draft. Reload to retry.':draft?(base===live.revision?'Loaded your browser draft.':'Your draft predates the live page. Export it before replacing it.'):'Editing the live copy. Your edits stay in this browser until you publish.');
 try{$('oldDraft').hidden=!localStorage.getItem('pc-copy-v1')}catch{}
}
function navigate(){
 const active=location.hash==='#pages';
 document.title=active?'PHUNK CULT — Page Editor':'PHUNK CULT — Beat Uploader';
 studio.hidden=!active;
 document.querySelector('.admin-heading h1').textContent=active?'[page editor.]':'[beat uploader.]';
 $('toTracks').setAttribute('aria-pressed',!active);$('toPages').setAttribute('aria-pressed',active);
 if(active&&user){
  if(!frame.hasAttribute('src'))frame.src='./?page-preview=1#home';
  fit();if(!started)load()
 }
}
$('desktopView').onclick=$('phoneView').onclick=e=>{
 phone=e.currentTarget.id==='phoneView';$('phoneView').setAttribute('aria-pressed',phone);$('desktopView').setAttribute('aria-pressed',!phone);fit()
};
$('toPages').onclick=()=>location.hash='pages';$('toTracks').onclick=()=>location.hash='beats';
window.addEventListener('hashchange',navigate);
form.onsubmit=e=>e.preventDefault();
$('draft').onclick=async()=>{
 lock(true);
 try{await draftDB('save',{base,data});changed(false);status('Draft saved in this browser.'+(pass?' Password excluded.':''))}
 catch{status('Browser storage unavailable. Export your draft instead.')}finally{lock(false)}
};
$('publish').onclick=()=>{
 try{validate()}catch(e){status(e.message);return}
 const before=PC.normal(live.content),keys=Object.keys(data).filter(k=>JSON.stringify(data[k])!==JSON.stringify(before[k]));
 if(!keys.length&&!pass){status('No changes to publish.');return}
 $('changeList').textContent=keys.length+(keys.length===1?' changed setting':' changed settings')+(pass?' and a new download password':'')+' · based on v'+base;
 $('confirmPages').showModal()
};
$('keepEditing').onclick=()=>$('confirmPages').close();
$('confirmLive').onclick=()=>{$('confirmPages').close();publish()};
$('liveCopy').onclick=()=>replaceDraft(live.content,'Loaded the published copy.');
$('factory').onclick=()=>replaceDraft(PC.original,'Previewing the original design.');
$('exportCopy').onclick=()=>{
 const link=document.createElement('a');link.download='phunk-cult-pages.json';
 link.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000)
};
function importData(raw){
 const value=JSON.parse(raw);
 if(typeof value.about!=='string'||typeof value.contact!=='string')throw Error();
 replaceDraft({...live.content,...value},'Imported for preview. Review before publishing.')
}
$('importCopy').onchange=async e=>{try{importData(await e.target.files[0].text())}catch{status('Choose a PHUNK CULT draft file.')}e.target.value=''};
$('oldDraft').onclick=()=>{try{importData(localStorage.getItem('pc-copy-v1'))}catch{status('That old draft could not be read.')}};
window.mountPageEditor=(supabase,id)=>{client=supabase;user=id;navigate()};
window.closePageEditor=()=>{
 if($('confirmPages').open)$('confirmPages').close();
 $('studio-status').textContent='';$('edition').textContent='';clearTimeout(refresh);
 user=null;started=ready=loading=false;pass='';data=live=null;form.replaceChildren();$('history').replaceChildren();frame.removeAttribute('src');studio.hidden=true;
 window.removeEventListener('beforeunload',warn);dirty=false
};
})();
