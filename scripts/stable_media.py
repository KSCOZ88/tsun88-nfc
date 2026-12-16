"""Present complete tag artwork without changing the store's motion timelines."""

READY = r"""
async function tsImageReady(img){
 if(!img.complete)await new Promise(done=>{
  const finish=()=>{img.removeEventListener('load',finish);img.removeEventListener('error',finish);done()};
  img.addEventListener('load',finish);img.addEventListener('error',finish);
 });
 if(img.naturalWidth&&img.decode)try{await img.decode()}catch(_){}
 return !!img.naturalWidth;
}
function tsCoverReady(button){
 const img=button.querySelector('.ts-book-photo img'),cover=button.querySelector('.ts-book-motion');
 if(!img||!cover||img.complete)return;
 cover.style.opacity='0';
 tsImageReady(img).then(()=>{cover.style.opacity=''});
}
function tsWithDeadline(pending,ms=4500){
 let timer;
 return Promise.race([pending,new Promise(resolve=>{timer=setTimeout(resolve,ms)})]).finally(()=>clearTimeout(timer));
}
function tsBoardReady(board){
 const dog=board.querySelector('.board-dog');
 return tsWithDeadline(Promise.allSettled([
  ...Array.from(board.querySelectorAll('img'),tsImageReady),
  dog?.portraitFitPromise,centerNameInColourBand(board)
 ]));
}
const tsPainting=new WeakMap();
function tsPresentBoard(board,paint,keep=false){
 const previous=tsPainting.get(board);
 let still=previous?.still;
 if(!keep&&still){still.remove();still=null}
 if(!previous&&keep&&board.offsetWidth&&board.querySelector('.board-bg')?.naturalWidth){
  // A non-interactive copy holds the last finished design during a name redraw.
  still=board.cloneNode(true);still.removeAttribute('id');
  still.inert=true;still.setAttribute('aria-hidden','true');
  still.querySelectorAll('canvas').forEach(el=>el.remove());
  still.querySelectorAll('[data-gaze-active]').forEach(el=>el.removeAttribute('data-gaze-active'));
  if(board.hasAttribute('data-awaiting-portrait'))still.querySelector('.board-dog')?.remove();
  const ids=new Map();
  for(const node of still.querySelectorAll('[id]')){
   const id=node.id;node.id='held_'+id;ids.set(id,node.id);
  }
  for(const node of still.querySelectorAll('*'))for(const a of [...node.attributes]){
   if(a.localName==='href'&&a.value.startsWith('#')&&ids.has(a.value.slice(1)))a.value='#'+ids.get(a.value.slice(1));
   if(a.value.includes('url(#'))a.value=a.value.replace(/url\(#([^)]+)\)/g,(v,id)=>ids.has(id)?'url(#'+ids.get(id)+')':v);
  }
  const css=getComputedStyle(board);
  still.style.cssText+=';position:absolute!important;pointer-events:none!important;margin:0!important;inset:auto!important;'+
   'left:'+board.offsetLeft+'px!important;top:'+board.offsetTop+'px!important;width:'+css.width+'!important;height:'+css.height+'!important;transform:'+css.transform+'!important;transform-origin:'+css.transformOrigin+'!important;z-index:2';
  board.after(still);
 }
 const job={still,opacity:previous?.opacity??board.style.opacity};
 tsPainting.set(board,job);
 board.style.opacity='0';
 const finish=()=>{
  if(tsPainting.get(board)!==job)return;
  tsPainting.delete(board);still?.remove();board.style.opacity=job.opacity;
 };
 try{paint();tsBoardReady(board).then(finish,finish)}catch(error){finish();throw error}
}
"""

def optimize_media(page, replace):
    def patch(old, new):
        nonlocal page
        page = replace(page,old,new)

    patch('</head>', '<script>\n'+READY+'\n</script></head>')
    patch("if(compactBooks)button.parentElement.style.visibility='hidden';",
          "if(compactBooks)button.parentElement.style.visibility='hidden';else tsCoverReady(button);")
    patch("item.slot.style.visibility='visible';mounted.add(i);",
          "tsCoverReady(button);item.slot.style.visibility='visible';mounted.add(i);")
    patch("for(const img of gate.querySelectorAll('[data-showcase-src]')){",
          """const art=Array.from(gate.querySelectorAll('[data-showcase-src]'));
      for(const img of art){
        img.style.opacity='0';img.loading='eager';""")
    patch("img.removeAttribute('data-showcase-src');\n      }",
          """img.removeAttribute('data-showcase-src');
      }
      tsWithDeadline(Promise.allSettled(art.map(tsImageReady))).then(()=>{
        art.forEach(img=>{img.style.opacity=''});
      });""")
    patch("paintWaveArtwork(slot,item,metrics.compact);","""paintWaveArtwork(slot,item,metrics.compact);
          // Prime the next entering tile on each belt without delaying the first row.
          if(i===(row.direction>0?0:count-1)){
            const after=(index-Math.sign(row.direction)+rowLength)%rowLength;
            const next=waveDesigns[waveRows[lane][lane?(count-1-after+rowLength)%rowLength:after]];
            slot.nextArt=new Image();slot.nextArt.fetchPriority='low';
            slot.nextArt.src=(metrics.compact&&next.opening)||next.src;
          }
          """)
    patch("renderBoard(el,side,el.id==='builderPreview' && side==='front'?name:undefined);",
          """const paint=()=>renderBoard(el,side,el.id==='builderPreview' && side==='front'?name:undefined);
    if(el.id==='builderPreview'||el.id==='infoBack')tsPresentBoard(el,paint,intact&&previous.side===side);
    else paint();""")
    patch('visibleBoardViews.set(el,{layoutKey,nameKey,decorKey,contactKey,bg:',
          'visibleBoardViews.set(el,{side,layoutKey,nameKey,decorKey,contactKey,bg:')
    patch("renderBoard(document.getElementById('payFront_'+index),'front');renderBoard(document.getElementById('payBack_'+index),'back');",
          """for(const side of ['front','back']){
 const board=document.getElementById((side==='front'?'payFront_':'payBack_')+index);
 tsPresentBoard(board,()=>renderBoard(board,side));
}""")
    # Only flip once both sides have the correct portrait and fitted lettering.
    start=page.index('   // Show and animate the assembled tag immediately.')
    end=page.index(' function setOpen(open)',start)
    before=page[start:end]
    intro=before[before.index('   pairs.forEach'):before.index('   // Names still fit')]
    patch(before,"""   Promise.all(pairs.map(([id])=>tsBoardReady(document.getElementById(id)))).then(()=>{
     if(ticket!==viewTicket||!page.classList.contains('active'))return;
"""+intro+"""   });
 }
""")
    return page
