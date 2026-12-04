#!/usr/bin/env python3
"""Export both production plates with a common, centred eyelet."""
import json
from pathlib import Path

index = Path("index.html")
page = index.read_text(encoding="utf-8")


def replace(old, new):
    global page
    if new in page:
        return
    if page.count(old) != 1:
        raise SystemExit(f"Print loop export anchor missing or ambiguous: {old}")
    page = page.replace(old, new, 1)


# Remove the original off-centre eyelet from the two-colour template. In
# this region the source has only the green body and red eyelet; their
# green-channel levels recover the antialiased body coverage at the join.
replace(
    """      const r=data[i]-255,g=data[i+1]-255,b=data[i+2]-255;""",
    """      const pixel=i/4;
      if(pixel<canvas.width*Math.ceil(canvas.height*.16)){
        const x=pixel%canvas.width;
        if(x>=canvas.width*.38&&x<canvas.width*.63){
          const coverage=Math.max(0,Math.min(1,(data[i+1]-56)/(174-56)));
          data[i+3]=Math.round(data[i+3]*coverage);
          data[i]=body[0];data[i+1]=body[1];data[i+2]=body[2];
          continue;
        }
      }
      const r=data[i]-255,g=data[i+1]-255,b=data[i+2]-255;""",
)
replace(
    """    context.putImageData(pixels,0,0);
    return canvas.toDataURL('image/png');
  })();
  productionBoardCache""",
    """    context.putImageData(pixels,0,0);
    return {src:canvas.toDataURL('image/png'),band:'rgb('+band.join(',')+')'};
  })();
  productionBoardCache""",
)
replace(
    """  const ink=side==='back'?currentBackInk():currentNameInk(),base=escapeHtml(await productionBoardSource()),decor=productionDecorSvg(side);let content='';""",
    """  const ink=side==='back'?currentBackInk():currentNameInk(),base=await productionBoardSource(),decor=productionDecorSvg(side);let content='';""",
)
replace(
    '''  const svgMarkup=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="350" height="399" viewBox="0 0 350 399"><image href="${base}" x="0" y="0" width="350" height="399" preserveAspectRatio="xMidYMid meet"/>${content}</svg>`;''',
    '''  // The eyelet and its bore share the physical plate centre in both exports.
  // The bottom of the stem sits behind the original curved shoulder.
  const eyelet=`<path transform="translate(175 34.1)" fill="${base.band}" fill-rule="evenodd"
    d="M -34.3 28 V 0 A 34.3 34.3 0 0 1 34.3 0 V 28 Z
       M -16.4 0 A 16.4 16.4 0 1 0 16.4 0 A 16.4 16.4 0 1 0 -16.4 0 Z"/>`;
  const svgMarkup=`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="350" height="411" viewBox="0 -6 350 411">${eyelet}<image href="${escapeHtml(base.src)}" x="0" y="0" width="350" height="399" preserveAspectRatio="xMidYMid meet"/>${content}</svg>`;''',
)
replace(
    """  const url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(fittedSvg),img=await loadExportImage(url),canvas=document.createElement('canvas');canvas.width=1416;canvas.height=1612;const context=canvas.getContext('2d');context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';context.drawImage(img,8,8,1400,1596);return canvasBlob(canvas);""",
    """  const url='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(fittedSvg),img=await loadExportImage(url),canvas=document.createElement('canvas');
  // Keep the exact same 4x design scale on both sides, adding only clear space.
  canvas.width=1416;canvas.height=1660;
  const context=canvas.getContext('2d');context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
  context.drawImage(img,8,8,1400,1644);
  // Check the finished PNG raster. The bore row crosses two walls and the
  // plate row crosses its broad body. Each transition is a pixel boundary.
  function alphaEdgesAt(y){
    const row=context.getImageData(0,y,canvas.width,1).data;
    const edges=[];
    let inside=false;
    for(let x=0;x<canvas.width;x++){
      const opaque=row[x*4+3]>=128;
      if(opaque!==inside){edges.push(x);inside=opaque;}
    }
    return edges;
  }
  const rim=alphaEdgesAt(168),plate=alphaEdgesAt(700);
  const plateAxis=plate[0]+plate[plate.length-1];
  if(rim.length!==4||plate.length<2||Math.abs(rim[0]+rim[3]-plateAxis)>1||
      Math.abs(rim[1]+rim[2]-plateAxis)>1||Math.abs(plateAxis-canvas.width)>1){
    throw new Error('吊孔未與底板中線對齊，請重新產生打印圖。');
  }
  // Some SVG rasterizers round opposite edges of the circle differently.
  // Mirror the pixels above the shoulders so tracing either side gives
  // exactly the same bore, including the semi-transparent edge.
  const halfWidth=canvas.width/2-rim[0]+4;
  const rimX=canvas.width/2-halfWidth;
  const cap=context.getImageData(rimX,0,2*halfWidth,240);
  const rgba=new Uint32Array(cap.data.buffer,cap.data.byteOffset,cap.data.byteLength/4);
  for(let y=0;y<cap.height;y++){
    const row=y*cap.width;
    for(let x=0;x<halfWidth;x++)rgba[row+cap.width-1-x]=rgba[row+x];
  }
  context.putImageData(cap,rimX,0);
  return canvasBlob(canvas);""",
)

# Use the identical versioned geometry in the browser and the mail/download server.
mask = json.loads(Path('server/print-assets/registered-plate.json').read_text())
registration = Path('server/register-plate-pixels.js').read_text().split("if (typeof module")[0]
replace(
    "async function boardLayerBlob(side){",
    registration + """
let registeredPlateMaster;
function loadRegisteredPlateMaster(){
  if(!registeredPlateMaster){
    registeredPlateMaster=loadExportImage('data:image/png;base64,""" + mask + """').then(img=>{
      const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
      const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
      return ctx.getImageData(0,0,c.width,c.height).data;
    }).catch(error=>{registeredPlateMaster=null;throw error;});
  }
  return registeredPlateMaster;
}
async function boardLayerBlob(side){""",
)
# Render the substrate first so correcting the name-band boundary can never
# recolour a letter or charm. Both layers use the original SVG coordinates.
replace(
    "  const fittedSvg=new XMLSerializer().serializeToString(svgNode);",
    """  const bare=svgNode.cloneNode(false);
  bare.append(svgNode.firstElementChild,svgNode.firstElementChild.nextElementSibling);
  const serializer=new XMLSerializer();
  const foreground=await loadExportImage('data:image/svg+xml;charset=utf-8,'+
    encodeURIComponent(serializer.serializeToString(svgNode)));
  const fittedSvg=serializer.serializeToString(bare);""",
)
replace(
    "  context.putImageData(cap,rimX,0);\n  return canvasBlob(canvas);",
    """  context.putImageData(cap,rimX,0);
  const master=await loadRegisteredPlateMaster();
  const platePixels=context.getImageData(0,0,canvas.width,canvas.height);
  registerPlatePixels(platePixels,master,true);
  context.putImageData(platePixels,0,0);
  context.drawImage(foreground,8,8,1400,1644);
  const finished=context.getImageData(0,0,canvas.width,canvas.height);
  for(let i=0;i<finished.data.length;i+=4)finished.data[i+3]=master[i];
  context.putImageData(finished,0,0);
  return canvasBlob(canvas);""",
)

index.write_text(page, encoding="utf-8")
