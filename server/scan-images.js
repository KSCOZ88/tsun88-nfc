'use strict';
const {PNG}=require('pngjs');
const png=(name,data)=>({filename:name+'.png',content_type:'image/png',content:data.toString('base64')});
async function portrait(owner,slug){
  if(owner.provider && owner.order_id){
    try{
      const api=require('./paid-production-assets');
      const order=await api.loadPaidProduction(owner.provider,owner.order_id);
      if(order.printCount===1 && order.quantity===1){
        const data=await api.loadPaidProductionImage(owner.provider,owner.order_id,'1','print_dog');
        if(data.length<600000)return png('pet',data);
      }
    }catch{}
  }
  const res=await fetch('https://zujdfvnhxbalyhjmmmtl.supabase.co/rest/v1/rpc/get_pet_profile',{method:'POST',headers:{apikey:'sb_publishable_w1uZ3XHIO_QhB4bDdZCPfg_48EiAGvl','Content-Type':'application/json'},body:JSON.stringify({p_slug:slug}),signal:AbortSignal.timeout(1800)});
  if(!res.ok)return;
  const profile=await res.json();
  const m=/^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(profile?.photo_data||'');
  if(m&&m[2].length<800000)return {filename:'pet.'+m[1],content_type:'image/'+m[1],content:m[2]};
}
const fs=require('node:fs/promises');
async function thumbnail({latitude:lat,longitude:lon}){
  if(Math.abs(lat)>85||Math.abs(lon)>=180)return;
  // Only a coarse tile index goes to the tile provider. Exact marker is drawn locally.
  const z=14,n=2**z,x=(lon+180)/360*n,y=(1-Math.asinh(Math.tan(lat*Math.PI/180))/Math.PI)/2*n;
  const tx=Math.floor(x),ty=Math.floor(y),key=z+'/'+tx+'/'+ty+'.png';
  const path='/tmp/tsun-'+key.replaceAll('/','-');
  let data;
  try{if(Date.now()-(await fs.stat(path)).mtimeMs<604800000)data=await fs.readFile(path)}catch{}
  if(!data){
    const url=(process.env.SCAN_TILE_BASE||'https://tile.openstreetmap.org')+'/'+key;
    const r=await fetch(url,{headers:{'User-Agent':'8TSUN8PetTag/1.0 (+https://www.8tsun8.com; tsunlab888@gmail.com)'},signal:AbortSignal.timeout(2200)});
    if(!r.ok)return;
    data=Buffer.from(await r.arrayBuffer());
    if(data.length>500000||data.readUInt32BE(16)!==256||data.readUInt32BE(20)!==256)return;
    await fs.writeFile(path,data).catch(()=>{});
  }
  const tile=PNG.sync.read(data),out=new PNG({width:256,height:122});
  const px=Math.floor((x-tx)*256),py=Math.floor((y-ty)*256),top=Math.max(0,Math.min(134,py-61));
  PNG.bitblt(tile,out,0,top,256,122,0,0);
  for(let j=0;j<122;j++)for(let i=0;i<256;i++){
    const d=Math.hypot(i-px,j+top-py);
    if(d<=11)out.data.writeUInt32BE(d<7?0xdc394dff:0xffffffff,4*(i+j*256));
  }
  return png('map',PNG.sync.write(out));
}
module.exports={thumbnail,portrait};