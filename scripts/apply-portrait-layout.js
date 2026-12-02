// The catalogue is measured in 350 × 399 tag coordinates. Applying its
// percentages synchronously keeps the first frame, bark animation and zoom aligned.
const measuredTagLayouts=__MEASURED_TAG_LAYOUTS__;
const standaloneAssetKeys=__STANDALONE_ASSET_KEYS__;
const measuredTagBoards=new Set(measuredTagLayouts.boards);

function tagArtKey(img){
  const src=img.getAttribute('src')||'';
  if(!src.startsWith('data:'))return src.split('/').pop().split('.')[0];
  const offset=Math.floor(src.length/2);
  return standaloneAssetKeys[src.length+':'+src.slice(offset,offset+24)+':'+src.slice(-24)];
}

function measuredPortraitBox(img,bg,charms){
  const portrait=measuredTagLayouts.portraits[tagArtKey(img)];
  if(!portrait||!measuredTagBoards.has(tagArtKey(bg)))return null;
  let mask=0;
  for(const {x,y} of charms){
    const index=measuredTagLayouts.slots.findIndex(slot=>slot[0]===x&&slot[1]===y);
    if(index<0)return null;
    mask|=1<<index;
  }
  return portrait.poses[portrait.masks[mask]];
}

function fitPortraitToBand(img,band,charms,widthRatio){
  const rows=mobilePortraitRows(img);
  if(!rows.length)return null;
  return fitTagPortrait(rows,img.naturalWidth/img.naturalHeight,band,
    charms.map(({x,y})=>({x:x*3.5,y:y*3.99})),widthRatio,measuredTagLayouts.portraits[tagArtKey(img)]?.minHeightRatio);
}

async function printPortraitWidthRatio(img,baseSrc,charms){
  const ratio=tagPortraitWidthRatio(img);
  if(ratio===1)return 1;
  const bg=await loadExportImage(baseSrc);
  const pose=measuredPortraitBox(img,bg,charms);
  const box=pose?{width:pose[2],height:pose[3]}:fitPortraitToBand(img,await nameBandGeometry(bg),charms,ratio);
  return box?box.width/box.height*img.naturalHeight/img.naturalWidth:1;
}

function tagPortraitWidthRatio(img){
  return measuredTagLayouts.portraits[tagArtKey(img)]?.widthRatio||1;
}

function applyPortraitBox(img,left,top,width,height,widthRatio=1){
  const style={left:left/350*100+'%',top:top/399*100+'%',width:width/350*100+'%',height:height/399*100+'%',
    transform:'none',translate:'none','object-fit':widthRatio===1?'contain':'fill','object-position':'center'};
  for(const [key,value] of Object.entries(style))img.style.setProperty(key,value,'important');
}

function whenTagImageLoads(img){
  if(img.complete)return Promise.resolve();
  return new Promise(resolve=>{
    function done(){
      img.removeEventListener('load',done);
      img.removeEventListener('error',done);
      resolve();
    }
    img.addEventListener('load',done);
    img.addEventListener('error',done);
  });
}

function fitPetPortrait(img){
  if(!img||img.closest('#home'))return Promise.resolve();
  const board=img.closest('.board'),bg=board?.querySelector('.board-bg');
  if(!bg)return Promise.resolve();
  const ticket={};portraitClearanceJobs.set(img,ticket);
  const charms=Array.from(board.querySelectorAll('.decor-layer .decor'),node=>({
    x:parseFloat(node.style.left),y:parseFloat(node.style.top)
  }));
  const measured=measuredPortraitBox(img,bg,charms);
  const widthRatio=tagPortraitWidthRatio(img);
  if(measured){
    applyPortraitBox(img,...measured,widthRatio);
    img.dataset.portraitClearance='catalogue';
    img.portraitFitPromise=Promise.all([whenTagImageLoads(img),whenTagImageLoads(bg)]);
    return img.portraitFitPromise;
  }
  // New artwork and older nonstandard charm positions can still be measured.
  // Until then the image fits entirely between the logo and the name band.
  applyPortraitBox(img,80,135,190,150);
  img.dataset.portraitClearance='pending';
  const task=(async()=>{
    await Promise.all([whenTagImageLoads(img),whenTagImageLoads(bg)]);
    if(!img.naturalWidth||!bg.naturalWidth)return;
    const band=await nameBandGeometry(bg);
    if(!img.isConnected||portraitClearanceJobs.get(img)!==ticket)return;
    const box=fitPortraitToBand(img,band,charms,widthRatio);
    if(!box)return;
    applyPortraitBox(img,box.left,box.top,box.width,box.height,widthRatio);
    img.dataset.portraitClearance='measured';
  })().catch(error=>console.warn('Portrait clearance:',error));
  img.portraitFitPromise=task;return task;
}
