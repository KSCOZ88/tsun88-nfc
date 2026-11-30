// Place the visible pixels in the same 350 × 399 artwork coordinates as the base.
// The PNG's transparent border can be uneven on all four sides.
function fitPetPortrait(img){
  if(!img||img.closest('#home'))return Promise.resolve();
  const board=img.closest('.board'),bg=board?.querySelector('.board-bg');
  if(!bg)return Promise.resolve();
  const ticket={};
  portraitClearanceJobs.set(img,ticket);
  portraitClearanceObserver.observe(board);
  const task=(async()=>{
    try{
      await Promise.all([img.decode(),bg.decode()]);
      const band=await nameBandGeometry(bg);
      if(!img.isConnected||portraitClearanceJobs.get(img)!==ticket)return;
      const bw=board.clientWidth,bh=board.clientHeight;
      if(!bw||!bh)return;
      clearPortraitClearance(img);
      fitLegacyPetPortrait(img);
      const rows=mobilePortraitRows(img);
      if(!rows.length)return;
      const first=Math.min(...rows.map(row=>row.spans[0].left));
      const last=Math.max(...rows.map(row=>row.spans[row.spans.length-1].right));
      const top=rows[0].y-.5/512,bottom=rows[rows.length-1].y+.5/512;
      const aspect=img.naturalWidth/img.naturalHeight;
      const unit=Math.min(bw/bg.naturalWidth,bh/bg.naturalHeight)/
                 Math.min(350/bg.naturalWidth,399/bg.naturalHeight);
      const style=getComputedStyle(img);
      const scale=style.transform==='none'?1:new DOMMatrixReadOnly(style.transform).a;
      let preferred=Math.min(parseFloat(style.width),parseFloat(style.height)*aspect)*scale/unit;
      if(img.classList.contains('board-dog-beagle'))preferred*=.88;
      const bodyWidth=(band.right-band.left)/(1-2*NAME_SAFE_MARGIN);
      const reserved=img.dataset.frontDecor==='1';
      if(!reserved&&img.classList.contains('board-dog-westie'))preferred=bodyWidth*.74/(last-first);
      // The inner edges of the two charm columns leave a clear central corridor.
      const maxWidth=reserved?(FRONT_DECOR_SLOTS[1].x-FRONT_DECOR_SLOTS[0].x-2*9.8)*3.5:bodyWidth*.88;
      const widthLimit=Math.min(preferred,maxWidth/(last-first));
      const logo=Math.max(...band.logoBottom.slice(92,258));
      const nameTop=band.top[Math.round(band.cx)];
      let width=Math.min(widthLimit,(nameTop-logo-16)*aspect/(bottom-top));
      // Account for the curved band and the two '8' marks under the actual head.
      const edge=(column)=>Math.max(0,Math.min(349,column));
      const leftEdge=edge(Math.floor(band.cx-width*(last-first)/2));
      const rightEdge=edge(Math.ceil(band.cx+width*(last-first)/2));
      let upper=logo,lower=nameTop;
      for(let x=leftEdge;x<=rightEdge;x++){
        upper=Math.max(upper,band.logoBottom[x]);
        if(band.top[x]>=0)lower=Math.min(lower,band.top[x]);
      }
      width=Math.min(width,(lower-upper-16)*aspect/(bottom-top));
      const height=width/aspect;
      if(!(width>0&&Number.isFinite(height)))return;
      const left=band.cx-width*(first+last)/2;
      const y=(upper+lower)/2-height*(top+bottom)/2;
      // Percentages survive the 3D review's cloning and resizing of the flat board.
      const pose={left:((left-175)*unit/bw*100+50)+'%',top:((y-199.5)*unit/bh*100+50)+'%',
        width:width*unit/bw*100+'%',height:height*unit/bh*100+'%',transform:'none',translate:'none'};
      for(const [key,value] of Object.entries(pose))img.style.setProperty(key,value,'important');
      img.dataset.portraitClearance='8';
    }catch(error){console.warn('Portrait clearance:',error);}
  })();
  img.portraitFitPromise=task;
  return task;
}
