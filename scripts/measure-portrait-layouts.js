// Run in the assembled storefront's browser context when tag art changes.
// The output is used before the browser loads or measures either image.
async function measurePortraitLayouts(){
  const boards=new Set(),bands=[];
  const widthRatios={'rough-collie':1.18,westie:1.10,pug:1.10,'french-bulldog':1.10,
    'border-collie':1.22,'tu-song':1.10,bernese:1.10,samoyed:1.11};
  const assetKey=src=>src.split('/').pop().split('.')[0];
  for(const base of Object.values(baseVariants)){
    const img=await loadExportImage(base.front);
    bands.push(await nameBandGeometry(img));
    boards.add(assetKey(base.front));
  }
  // Use the common interior of all palette variants, including their
  // slightly different antialiased curves. Every size uses the same pose.
  const band={
    left:Math.max(...bands.map(b=>b.left)),right:Math.min(...bands.map(b=>b.right)),cx:175,
    logoBottom:Array.from({length:350},(_,x)=>Math.max(...bands.map(b=>b.logoBottom[x]))),
    top:Array.from({length:350},(_,x)=>{
      const valid=bands.map(b=>b.top[x]).filter(y=>y>=0);
      return valid.length?Math.min(...valid):-1;
    })
  };
  const masks=Array.from({length:64},(_,mask)=>FRONT_DECOR_SLOTS.filter((_,i)=>mask&(1<<i))
    .map(s=>({x:s.x*3.5,y:s.y*3.99})));
  const portraits={};
  for(const breed of breedCatalog)for(const color of breed.colors){
    const src=breedAvatar(breed,color),key=assetKey(src);
    if(portraits[key])continue;
    const img=await loadExportImage(src),rows=mobilePortraitRows(img),poses=[],indices=[];
    const widthRatio=widthRatios[breed.key]||1;
    const minHeightRatio=breed.key === 'border-collie' ? .95 : .98;
    for(const charms of masks){
      const rect=fitTagPortrait(rows,img.naturalWidth/img.naturalHeight,band,charms,widthRatio,minHeightRatio);
      if(!rect)throw Error('No safe placement for '+breed.key+' '+color);
      const pose=[rect.left,rect.top,rect.width,rect.height].map(v=>Math.round(v*100)/100);
      const id=pose.join(',');
      let index=indices.indexOf(id);
      if(index<0){index=indices.push(id)-1;}
      poses.push(index);
    }
    portraits[key]={poses:indices.map(id=>id.split(',').map(Number)),masks:poses};
    const sourceBounds=portraitSourceBounds(img);
    if(sourceBounds)portraits[key].sourceBounds=[...sourceBounds];
    if(minHeightRatio!==.98)portraits[key].minHeightRatio=minHeightRatio;
    if(widthRatio!==1)portraits[key].widthRatio=widthRatio;
  }
  return {boards:[...boards],slots:FRONT_DECOR_SLOTS.map(({x,y})=>[x,y]),portraits};
}
