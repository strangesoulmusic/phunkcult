(function(){
 'use strict';
 const settings=window.PHUNK_SUPABASE;
 const defaults=window.MIC_DEFAULTS;
 const bucket='mixedincolour-audio';
 const preview=new URLSearchParams(location.search).get('preview')==='1';
 const clone=o=>JSON.parse(JSON.stringify(o));
 const safePath=p=>typeof p==='string'&&/^[a-f0-9-]{36}\.(mp3|wav|flac|m4a|aac|ogg)$/i.test(p);
 const string=(v,f='',max=12000)=>typeof v==='string'?v.slice(0,max):f;
 const merge=(input={},allowBlob=false)=>{
  const base=clone(defaults);
  if(!input||typeof input!=='object')return base;
  const inputCopy=input.copy||{};
  for(const row of window.MIC_SCHEMA)if(typeof inputCopy[row.key]==='string')base.copy[row.key]=string(inputCopy[row.key],row.value);
  const addr=string(input.contactEmail,'',254).trim();
  base.contactEmail=/^[^\s@<>?#]+@[^\s@<>?#]+\.[^\s@<>?#]+$/.test(addr)?addr:'';
  if(Array.isArray(input.examples)){
   base.examples=input.examples.slice(0,60).map((e,i)=>{
    e=e||{};
    const path=p=>safePath(p)||(allowBlob&&typeof p==='string'&&p.startsWith('blob:'+location.origin+'/'))?p:'';
    return {id:string(e.id,'mix-'+i,80),title:string(e.title,'Mix',180),before:path(e.before),after:path(e.after)};
   });
  }
  if(['available','limited','booked','hidden'].includes(input.availability))base.availability=input.availability;
  // Existing published content may not have FAQ data yet. An explicit empty array hides the section.
  if(Array.isArray(input.faq)){
   base.faq=input.faq.slice(0,40).map(item=>{
    item=item&&typeof item==='object'?item:{};
    return {q:string(item.q,'',180),a:string(item.a,'',3000)};
   });
  }
  return base;
 };
 const audioURL=p=>{
  if(preview&&typeof p==='string'&&p.startsWith('blob:'+location.origin+'/'))return p;
  return safePath(p)&&settings?settings.url+'/storage/v1/object/public/'+bucket+'/'+encodeURIComponent(p):'';
 };
 const applyCopy=(node,copy)=>{
  node.querySelectorAll('[data-copy]').forEach(el=>{
   const k=el.dataset.copy;if(typeof copy[k]==='string')el.textContent=copy[k];
  });
  node.querySelectorAll('[data-copy-placeholder]').forEach(el=>{
   const k=el.dataset.copyPlaceholder;if(typeof copy[k]==='string')el.placeholder=copy[k];
  });
 };
 async function load(){
  if(preview){
   try{const draft=sessionStorage.getItem('mic-preview');if(draft){sessionStorage.removeItem('mic-preview');return merge(JSON.parse(draft),true)}}catch{}
  }
  if(!settings)return clone(defaults);
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),5000);
  try{
   const r=await fetch(settings.url+'/rest/v1/mixedincolour_content?id=eq.1&select=content',{headers:{apikey:settings.key},cache:'no-store',signal:controller.signal});
   if(!r.ok)throw Error('Content unavailable');
   const rows=await r.json();
   return merge(rows[0]?.content);
  }catch(err){console.warn('Showing built-in mixedincolour content:',err.message);return clone(defaults)}
  finally{clearTimeout(timer)}
 }
 window.MIC={settings,bucket,clone,merge,audioURL,applyCopy,load,safePath};
})();
