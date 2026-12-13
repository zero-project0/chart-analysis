/* Visual records share the table's TOP20 selection, ties and 25-item pagination. */
(()=>{
 'use strict';
 const font='Meiryo,"Yu Gothic UI",sans-serif';
 function fitLines(ctx,value,width,{size,minSize=size,maxLines=2,bold=false}){
  const weight=bold?700:400;
  let lines;
  for(;size>=minSize;size--){
   ctx.font=`${weight} ${size}px ${font}`;
   lines=[];
   let line='';
   for(const letter of String(value??'').trim()){
    if(line&&ctx.measureText(line+letter).width>width){
     const space=line.lastIndexOf(' ');
     if(space>0&&ctx.measureText(line.slice(0,space)).width>=width*.6){
      lines.push(line.slice(0,space+1));line=line.slice(space+1);
     }else{lines.push(line);line='';}
    }
    if(!line&&lines.length&&letter===' ')lines[lines.length-1]+=letter;
    else line+=letter;
   }
   if(line)lines.push(line);
   if(lines.length<=maxLines)return{lines:lines.map(line=>line.trimEnd()),size};
  }
  return{lines:[...lines.slice(0,maxLines-1),lines.slice(maxLines-1).join('')].map(line=>line.trimEnd()),size:minSize};
 }
 function draw(o){
  const {canvas,rows,metric,ranks,annual,streak,liveEntity,liveYear,liveScope,chart,title,model,context,accent,pageIndex,pages,rowArtwork,artwork,resultUnit,movementForRow,drawRankArrow}=o;
  const header=document.createElement('canvas');header.width=canvas.width;header.height=390;header.getContext('2d').drawImage(canvas,0,0);
  const W=1800,H=2400,cols=5,left=96,pitch=1608/cols,compact=rows.length>20,start=compact?262:425,nRows=compact?5:4,rowHeight=(2220-start)/nRows;
  const frameInset=6,frameTop=10,frameBottom=14,framePadding=10;
  const titleOffset=compact?55:58,titleSize=compact?24:25,labelSize=compact?19:21;
  const titleStep=titleSize+2,labelStep=labelSize+2,periodSize=compact?17:18,captionWidth=270;
  canvas.width=W;canvas.height=H;Object.assign(canvas.dataset,{columns:String(cols),layout:'visual',aspectRatio:'3:4',headerStyle:compact?'compact':'original'});
  const ctx=canvas.getContext('2d'),ink='#1d1d1f',muted='#697078';ctx.textBaseline='top';
  const captions=rows.map(r=>{
   let name=String(r[1]||'');if(!annual&&name.startsWith('Yes! 東京 (feat.'))name='Yes! 東京';if(!annual&&name==='罪と罰と雨とキス (佐野勇斗&吉田仁人)')name='罪と罰と雨とキス';
   const sub=annual?String(r[0])+'年':liveEntity==='artist'&&!streak?'登場 '+r[4]+'週':r[2];
   const title=fitLines(ctx,name,captionWidth,{size:titleSize,minSize:18,maxLines:3,bold:true}),label=fitLines(ctx,sub,captionWidth,{size:labelSize,minSize:17,bold:annual});
   return {title,label,height:title.lines.length*titleStep+label.lines.length*labelStep+(streak?periodSize+4:0)};
  });
  const textHeight=titleOffset+Math.max(0,...captions.map(c=>c.height))+3;
  const imageSize=Math.min(296,Math.floor(rowHeight-frameBottom-framePadding-textHeight));
  const imageInset=(pitch-imageSize)/2;
  ctx.fillStyle='#f5f5f7';ctx.fillRect(0,0,W,H);ctx.fillStyle='#fff';ctx.beginPath();ctx.roundRect(48,38,W-96,H-86,38);ctx.fill();ctx.strokeStyle='#e1e1e6';ctx.lineWidth=1;ctx.stroke();
  function text(value,x,y,size=24,color=ink,bold=true,max=1608,minSize=size){
   const original=String(value??'');
   ctx.textAlign='left';ctx.font=`${bold?700:400} ${size}px ${font}`;
   while(size>minSize&&ctx.measureText(original).width>max){size--;ctx.font=`${bold?700:400} ${size}px ${font}`;}
   let label=original;
   if(ctx.measureText(label).width>max){while(label.length>1&&ctx.measureText(label+'…').width>max)label=label.slice(0,-1);label+='…';}
   ctx.fillStyle=color;ctx.fillText(label,x,y);
  }
  function right(value,x,y,size,color){ctx.textAlign='right';ctx.font=`700 ${size}px Arial,${font}`;ctx.fillStyle=color;ctx.fillText(String(value),x,y);ctx.textAlign='left';}
  function round(x,y,w,h,color,r=12){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
  if(!compact)ctx.drawImage(header,0,0);
  else{
   text('Billboard JAPAN / '+chart,left,61,26,ink);right(model.latest.replaceAll('-','.'),1704,66,21,muted);
   text(({boys:'ボーイズグループ',girls:'ガールズグループ',korean:'K-POPグループ',combined:'ボーイズ＆ガールズグループ',all:'全アーティスト'})[liveScope],left,111,32,accent);
   text(title,left,154,43,ink,true,1608);
   if(pages.length>1)right((pageIndex+1)+' / '+pages.length+'枚',1704,202,19,muted);
   ctx.strokeStyle='#d2d2d7';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(left,230);ctx.lineTo(W-left,230);ctx.stroke();
  }
  const bounds=[];
  rows.forEach((r,i)=>{
   const cellX=left+i%cols*pitch,x=cellX+imageInset,y=start+Math.floor(i/cols)*rowHeight,value=Number(r[metric]),rank=ranks.get(value);
   const frame={x:cellX+frameInset,y:y-frameTop,w:pitch-frameInset*2,h:rowHeight+frameTop-frameBottom};
   const highlighted=streak?r[6]==='はい':annual&&liveYear==='all'&&String(r[0])===String(model.latest).slice(0,4);
   const color=ink,rankColor=({1:'#af8a37',2:'#8896a4',3:'#ad7b58'})[rank]||'#244d70';
   // Rank colors express placement only. A separate card background expresses record status.
   if(highlighted){
    ctx.save();ctx.globalAlpha=.11;round(frame.x,frame.y,frame.w,frame.h,accent,16);
    ctx.globalAlpha=.72;ctx.strokeStyle=accent;ctx.lineWidth=4;ctx.stroke();ctx.restore();
   }
   const art=rowArtwork(r);
   if(!artwork?.paint(ctx,art,x,y,imageSize)){round(x,y,imageSize,imageSize,'#e8ebee',7);text('画像未取得',x+25,y+imageSize/2-12,20,muted,false,imageSize-45);}
   // Rank crosses only the lower-right edge; the count occupies the left gap.
   const rankSize=compact?(rank<10?80:70):(rank<10?100:84),bottom=y+imageSize+(compact?48:54);
   ctx.save();ctx.globalAlpha=.84;ctx.fillStyle=rankColor;ctx.font=`italic 900 ${rankSize}px Impact,"Arial Narrow",Arial,sans-serif`;ctx.textAlign='right';ctx.textBaseline='alphabetic';
   const rankText=String(rank),rankInk=ctx.measureText(rankText);
   const rightEdge=Math.min(x+imageSize+4,frame.x+frame.w-framePadding-Math.max(0,rankInk.actualBoundingBoxRight));
   ctx.fillText(rankText,rightEdge,bottom);ctx.restore();ctx.textBaseline='top';ctx.textAlign='left';
   drawRankArrow(ctx,movementForRow.get(r),rightEdge-Math.max(rankInk.width,rankInk.actualBoundingBoxLeft)-12,bottom-13,compact?25:30);
   ctx.font=`700 ${compact?32:33}px Arial`;ctx.fillStyle=color;const number=value.toLocaleString();ctx.fillText(number,x,y+imageSize+(compact?10:14));const numberW=ctx.measureText(number).width;text(resultUnit,x+numberW+5,y+imageSize+(compact?23:26),compact?18:19,color,true,32);
   const {title,label,height}=captions[i],titleY=y+imageSize+titleOffset,labelY=titleY+title.lines.length*titleStep;
   const captionX=Math.min(x,frame.x+frame.w-framePadding-captionWidth);
   ctx.font=`700 ${title.size}px ${font}`;ctx.fillStyle=ink;
   title.lines.forEach((line,j)=>ctx.fillText(line,captionX,titleY+j*titleStep,captionWidth));
   ctx.font=`${annual?700:400} ${label.size}px ${font}`;ctx.fillStyle=annual?color:muted;
   label.lines.forEach((line,j)=>ctx.fillText(line,captionX,labelY+j*labelStep,captionWidth));
   const lastY=titleY+height;
   if(streak){const ongoing=r[6]==='はい',period=String(r[4]).replaceAll('-','.')+' — '+(ongoing?'継続中':String(r[5]).replaceAll('-','.'));text(period,captionX,lastY-periodSize,periodSize,ongoing?accent:muted,ongoing,captionWidth,15);}
   bounds.push({rank,x,y,size:imageSize,cellX,cellWidth:pitch,bottom:lastY,rowBottom:start+(Math.floor(i/cols)+1)*rowHeight,ongoing:streak&&r[6]==='はい',highlighted:Boolean(highlighted),rankColor,frame});
  });
  canvas.dataset.cardBounds=JSON.stringify(bounds);
  ctx.strokeStyle='#d2d2d7';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(left,2230);ctx.lineTo(W-left,2230);ctx.stroke();
  text(context,left,2252,18,muted,false,1608);
  text(streak?'背景・枠線付き：最新週まで継続中の記録。':annual&&liveYear==='all'?'背景・枠線付き：'+String(model.latest).slice(0,4)+'年の記録。':resultUnit==='週'?'楽曲ごとにランクインした週を合計。':'1曲×1週＝1回。同週の複数曲は別々に加算。',left,2292,20,muted,false,1608);
  text('出典：Billboard JAPAN',left,2318,20,muted,false,1608);
  window.drawImageSignature(ctx,{right:left,bottom:82,font:'400 20px '+font,color:muted});
  if(!rows.length)text('該当する記録はありません',left,start+70,30,muted);
 }
 window.RecordJacketGrid={draw,fitLines};
})();
