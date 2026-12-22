(()=>{
 const networks=['twitch','discord','instagram','youtube','soundcloud','bandcamp','spotify'];
 const original={
 homeTitle:'phunk cult',home:'the fridge is humming in E minor.\nwe put drums on it.',button:'hear the evidence',
 beatsTitle:'beats',search:'search title, bpm or key',gateTitle:'download',gateLabel:'vault password',
 aboutTitle:'about me',about:window.pageCopy.about.replace(/\n+you can watch this happen live on twitch\.$/i,''),aboutPics:[],
 contactTitle:'contact',contact:window.pageCopy.contact,email:window.pageCopy.email,label:'email directly',contactPics:[],
 socialsTitle:'socials',socials:'i’m not very social.\ni’ve made seven accounts about it.',
 radio:'https://open.spotify.com/playlist/538ftlOg069GGsk8dHBZVw?si=fdc461f7862647bf',
 signoff:'end of transmission.',send:'send message',player:'phunk radio',order:networks.slice(),extra:[],
 homeBG:'',beatsBG:'',aboutBG:'',contactBG:'',socialsBG:''
 };
 const links=['https://www.twitch.tv/strangesoul_','https://discord.gg/YbWP9Cayfq','https://www.instagram.com/strangesoulmusic/','https://www.youtube.com/@strangesoulmusic','https://soundcloud.com/strgsl','https://strangesoulmusic.bandcamp.com/','https://open.spotify.com/playlist/6MjalpkReEJVIc2rivrljc'];
 networks.forEach((name,i)=>{original[name]=links[i];original[name+'Label']=name});
 const settings=window.PHUNK_SUPABASE;
 const artRoot=settings.url+'/storage/v1/object/public/artwork/';
 function url(value){try{const u=new URL(value);if(u.protocol==='https:'&&!u.username&&!u.password)return u.href}catch{}return ''}
 function image(src,preview){return typeof src==='string'&&((src.startsWith(artRoot)&&/^https:[^"'()\s]+$/.test(src))||(preview&&/^data:image\/(jpeg|png|webp);base64,[a-z0-9+/=]+$/i.test(src)))?src:''}
 function normal(data={},preview=false){
  const out=structuredClone(original);
  for(const k of Object.keys(out)){
   if(typeof out[k]==='string'&&typeof data[k]==='string')out[k]=data[k];
   if(k.endsWith('BG'))out[k]=image(out[k],preview)
  }
  for(const k of ['aboutPics','contactPics'])out[k]=Array.isArray(data[k])?data[k].slice(0,10).map(p=>({src:image(p?.src,preview),alt:String(p?.alt||'')})).filter(p=>p.src):[];
  out.order=[...new Set([...(Array.isArray(data.order)?data.order:[]),...networks])].filter(k=>networks.includes(k));
  out.extra=Array.isArray(data.extra)?data.extra.slice(0,12).map(x=>({label:String(x?.label||''),url:url(x?.url)})):[];
  return out
 }
 async function rpc(name,body={}){
  const res=await fetch(settings.url+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:settings.key,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(7000)});
  if(res.status===404&&name==='phunk_live_pages'&&(await res.clone().json()).code==='PGRST202')return {revision:0,customGate:false};
  if(!res.ok)throw Error('Page service unavailable');
  return res.json()
 }
 window.PCpages={original,networks,url,image,normal,rpc,artRoot};
})();
