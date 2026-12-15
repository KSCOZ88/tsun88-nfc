// Measure the visible silhouette once per portrait. Coordinates are fractions
// of the source image, including any transparent padding.
const portraitContours=new WeakMap();
function portraitContour(rows){
  if(portraitContours.has(rows))return portraitContours.get(rows);
  const upper=new Float32Array(512).fill(1),lower=new Float32Array(512);
  let first=512,last=-1;
  for(const row of rows)for(const span of row.spans){
    const a=Math.round(span.left*512),b=Math.round(span.right*512);
    first=Math.min(first,a);last=Math.max(last,b-1);
    for(let x=a;x<b;x++){
      upper[x]=Math.min(upper[x],row.y-.5/512);
      lower[x]=row.y+.5/512;
    }
  }
  const shape={upper,lower,first,last};
  portraitContours.set(rows,shape);
  return shape;
}

// Centre the visible ink in both the breed picker and coat menu. Original
// uploads may have different canvas padding; their proportions stay intact.
function fitPortraitThumbnail(img){
  const rows=mobilePortraitRows(img);
  if(!rows.length)return;
  const {first,last}=portraitContour(rows);
  const aspect=img.naturalWidth/img.naturalHeight;
  const frame=img.parentElement;
  const frameAspect=frame.clientWidth/frame.clientHeight;
  if(!Number.isFinite(frameAspect)||frameAspect<=0)return;
  const visibleWidth=(last-first+1)/512,visibleHeight=rows.at(-1).y-rows[0].y+1/512;
  const width=.9/Math.max(visibleWidth,visibleHeight*frameAspect/aspect),height=width*frameAspect/aspect;
  frame.style.position='relative';
  Object.assign(img.style,{
    position:'absolute',padding:'0',width:width*100+'%',height:height*100+'%',
    left:(.5-width*(first+last+1)/1024)*100+'%',
    top:(.5-height*(rows[0].y+rows.at(-1).y)/2)*100+'%'
  });
  applyPortraitSourceClip(img,aspect);
}
const portraitThumbnailResize=new ResizeObserver(entries=>{
  for(const {target} of entries){
    if(!target.isConnected){portraitThumbnailResize.unobserve(target);continue;}
    const img=target.querySelector('img');
    if(img?.complete&&img.naturalWidth)fitPortraitThumbnail(img);
  }
});
document.addEventListener('load',event=>{
  const img=event.target;
  if(!(img instanceof HTMLImageElement)||!img.matches('.breed-avatar-preview img,.portrait-thumb img'))return;
  fitPortraitThumbnail(img);
  portraitThumbnailResize.observe(img.parentElement);
},true);

function fitTagPortrait(rows,aspect,band,charms,widthRatio=1,minHeightRatio=.98){
  const {upper,lower,first,last}=portraitContour(rows);
  // All front boards use the same 350 × 399 design coordinates.
  // Keep the ink centred even when the PNG has uneven transparent margins.
  const midpoint=(first+last+1)/1024;
  const bodyWidth=(band.right-band.left)/(1-2*NAME_SAFE_MARGIN);
  const widest=bodyWidth*.94*512/(last-first+1);
  const original=widthRatio===1?null:fitTagPortrait(rows,aspect,band,charms);
  function place(width){
    const height=Math.max(original?original.height*minHeightRatio:0,width/(aspect*widthRatio));
    const left=band.cx-midpoint*width;
    let ceiling=85-rows[0].y*height,floor=399;
    const blocked=charms.map(()=>[Infinity,-Infinity]);
    for(let col=first;col<=last;col++){
      if(lower[col]===0)continue;
      const x0=left+col*width/512,x1=x0+width/512;
      const head=upper[col]*height,chin=lower[col]*height;
      for(let x=Math.floor(x0);x<=Math.ceil(x1);x++){
        if(band.logoBottom[x]>=0)ceiling=Math.max(ceiling,band.logoBottom[x]+5-head);
        if(band.top[x]>=0)floor=Math.min(floor,band.top[x]-13-chin);
      }
      if(floor<ceiling)return null;
      for(let i=0;i<charms.length;i++){
        const c=charms[i];
        if(x1<c.x-19||x0>c.x+19)continue;
        blocked[i][0]=Math.min(blocked[i][0],c.y-19-chin);
        blocked[i][1]=Math.max(blocked[i][1],c.y+19-head);
      }
    }
    let best=null;
    const middle=(ceiling+floor)/2;
    function consider(lo,hi){
      if(lo>hi)return;
      const top=Math.max(lo,Math.min(hi,middle));
      if(best===null||Math.abs(top-middle)<Math.abs(best-middle))best=top;
    }
    let start=ceiling;
    for(const [lo,hi] of blocked.sort((a,b)=>a[0]-b[0])){
      if(lo>floor)break;
      consider(start,Math.min(lo,floor));
      start=Math.max(start,hi);
    }
    consider(start,floor);
    return best===null?null:{left,top:best,width,height};
  }
  let result=place(widest);
  if(result)return result;
  let low=original?.width||0,high=widest;
  for(let i=0;i<14;i++){
    const mid=(low+high)/2,attempt=place(mid);
    if(attempt){low=mid;result=attempt;}else high=mid;
  }
  // With charms on both sides there may be no room to widen the portrait.
  // Keep the original fit if widening would reduce the visible portrait area.
  if(original&&(!result||result.width*result.height<=original.width*original.height))return original;
  return result;
}
