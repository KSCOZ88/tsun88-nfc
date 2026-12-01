const westieContours=new WeakMap();
function fitWestieOnTag(candidate,rows,band){
  let shape=westieContours.get(rows);
  if(!shape){
    const upper=new Float32Array(512).fill(1),lower=new Float32Array(512);
    for(const row of rows)for(const span of row.spans){
      for(let x=Math.round(span.left*512);x<Math.round(span.right*512);x++){
        upper[x]=Math.min(upper[x],row.y-.5/512);
        lower[x]=row.y+.5/512;
      }
    }
    const first=lower.findIndex(value=>value>0);
    let last=lower.length-1;
    while(last>first&&!lower[last])last--;
    if(first<0||last<=first)return candidate;
    shape={upper,lower,first,last};
    westieContours.set(rows,shape);
  }
  const {upper,lower,first,last}=shape;
  const bodyWidth=(band.right-band.left)/(1-2*NAME_SAFE_MARGIN);
  const target=bodyWidth*.74*512/(last-first+1);
  const tryWidth=width=>{
    const height=width*candidate.height/candidate.width;
    const left=band.cx-(first+last+1)/1024*width;
    let upperLimit=0,lowerLimit=399-height;
    for(let column=first;column<=last;column++){
      if(!lower[column])continue;
      const a=Math.max(0,Math.floor(left+column/512*width));
      const b=Math.min(349,Math.ceil(left+(column+1)/512*width));
      for(let x=a;x<=b;x++){
        if(band.logoBottom[x]>=0)upperLimit=Math.max(upperLimit,band.logoBottom[x]+5-upper[column]*height);
        if(band.top[x]>=0)lowerLimit=Math.min(lowerLimit,band.top[x]-8-lower[column]*height);
      }
    }
    if(upperLimit>lowerLimit)return null;
    return {left,top:(upperLimit+lowerLimit)/2,width,height};
  };
  let fitting=tryWidth(target);
  if(fitting)return fitting;
  let low=0,high=target;
  for(let i=0;i<12;i++){
    const width=(low+high)/2,attempt=tryWidth(width);
    if(attempt){low=width;fitting=attempt;}else{high=width;}
  }
  return fitting||candidate;
}
