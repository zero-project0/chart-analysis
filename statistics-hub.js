/* Statistics are derived from the same complete histories as the detail views. */
(()=>{
  'use strict';
  const $=s=>document.querySelector(s),escape=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const countColors=['#b5dcff','#8ec9ff','#69b6fc','#46a3f3','#268de4','#0878d3','#0068bf','#0058a9','#004a93','#003c7b'];
  const colors=['#0088ff','#e87500','#af52de','#008c95','#e63b7a','#5856d6','#ff383c','#8c6d46','#248a3d','#b58a00','#32ade6','#b85a28','#7d7aff','#5d8060','#c75b95','#527ba3','#a78040','#7f647f','#c64d46','#429e81','#526176','#9b8d48','#9b5b70','#567f93'];
  const songColor=index=>colors[index]||'hsl('+Math.round((index*137.508)%360)+' 46% '+(index%2?43:53)+'%)';
  const section=document.createElement('section');section.id='statistics';section.className='section statistics-section';
  section.innerHTML=`<div class="wrap"><div class="section-head"><div><p class="kicker">CHART RECORDS</p><h2>記録と実績を探す</h2></div><p class="section-copy">週ごとの厚み、継続力、積み重ねをひとつの場所で。</p></div><div class="stats-panel panel"><div class="stats-tabs" role="tablist" aria-label="統計の種類"><button data-stat-tab="boxes" role="tab">週別ボックス</button><button data-stat-tab="streaks" role="tab">連続記録</button><button data-stat-tab="totals" role="tab">累積記録</button><button data-stat-tab="years" role="tab">年別の実績</button></div><div class="stats-controls"><label id="statYearLabel">集計年<select id="statYear"></select></label><label id="statEntityLabel">比較対象<select id="statEntity"><option value="artist">アーティスト</option><option value="song">楽曲</option></select></label><label id="statLimitLabel">順位の条件<select id="statLimit"><option value="10">TOP10</option><option value="3">TOP3</option><option value="100">TOP100</option></select></label><label id="statRunLabel">記録の種類<select id="statRun"><option value="longest">最長の連続記録</option><option value="debut">初登場からの連続記録</option><option value="ongoing">最新週まで継続中</option></select></label><label id="statColorLabel">マスの色<select id="statColor"><option value="song">楽曲ごと</option><option value="count">週の曲数ごと</option></select></label><button class="stats-export" id="statExport">CSVを保存</button></div><div class="stats-content" id="statContent" role="tabpanel" tabindex="0"></div><p class="stats-context" id="statContext" aria-live="polite"></p></div></div>`;
  $('#overview').after(section);
  const modeBar=document.createElement('div');modeBar.className='stats-mode';modeBar.innerHTML='<div role="group" aria-label="記録の表示方法"><button data-stat-view="linked" data-stat-layout="table" aria-pressed="true" class="active">表版</button><button data-stat-view="linked" data-stat-layout="grid" aria-pressed="false">ビジュアル版</button><button data-stat-view="data" aria-pressed="false">データを見る</button></div><p>表示中の条件から画像を生成し、PNGで保存できます。</p>';section.querySelector('.stats-panel').prepend(modeBar);
  const viewer=document.createElement('dialog');viewer.id='recordImageDialog';viewer.innerHTML='<div class="modal-head"><div><p class="kicker">CHART RECORDS</p><h2 id="recordImageTitle"></h2></div><button class="close" id="recordImageClose" aria-label="画像を閉じる">×</button></div><div class="record-image-toolbar"><span id="recordImageMeta"></span><a id="recordImageDownload" class="record-save" download>このPNGを保存</a><a id="recordImageOpen" target="_blank" rel="noopener">画像を開く</a></div><div class="record-image-preview"><img id="recordImageFull" alt="" /></div><p class="record-save-help">スマホで保存先の選択が出ない場合は「画像を開く」から長押しして保存できます。</p>';document.body.append(viewer);
  $('#recordImageClose').addEventListener('click',()=>viewer.close());
  let view='linked',layout='table';
  section.addEventListener('click',e=>{const button=e.target.closest('button');if(!button)return;if(button.dataset.linkedPreview){openLinked(Number(button.dataset.linkedPreview)||0);}else if(button.dataset.statView){view=button.dataset.statView;if(button.dataset.statLayout)layout=button.dataset.statLayout;render();}});
  const boxPicker=document.createElement('div');boxPicker.className='box-artist-picker';boxPicker.innerHTML='<div class="box-picker-mode"><button data-box-mode="top" class="active">累積TOP10</button><button data-box-mode="custom">アーティストを選ぶ</button><button data-box-mode="years">アーティストの年別比較</button></div><div id="boxArtistFields" hidden><label for="boxArtistInput">表示するアーティスト（最大10組）</label><div class="box-artist-search"><input id="boxArtistInput" list="boxArtistOptions" placeholder="名前を入力・選択" autocomplete="off"><datalist id="boxArtistOptions"></datalist><button id="boxArtistAdd">追加</button></div><div id="boxArtistSelected"></div><p id="boxArtistStatus" role="status">分類外のアーティストを追加すると「すべて」に切り替わります。</p></div>';section.querySelector('.stats-controls').after(boxPicker);
  let boxMode='top',yearArtist='',chosenYears=[],chosenArtists=[],linkedPayload=null,linkedObjectUrls=[];
  const yearPicker=document.createElement('div');yearPicker.id='boxYearFields';yearPicker.hidden=true;yearPicker.innerHTML='<label for="boxYearArtist">比較するアーティスト</label><div class="box-artist-search"><input id="boxYearArtist" list="boxArtistOptions" placeholder="名前を入力・選択" autocomplete="off"><button id="boxYearApply">表示</button></div><fieldset class="box-year-options"><legend>比較する年（複数選択）</legend><div id="boxYearOptions"></div></fieldset><p id="boxYearStatus" role="status">同じ楽曲は各年で同じ色。各年を1〜53週の共通幅で表示します。</p>';boxPicker.append(yearPicker);
  async function applyYearArtist(){const name=$('#boxYearArtist').value.trim();if(!name)return;let model=normalize(dashboard);if(!model.artists.some(a=>a.name===name)){await activateDashboard('all',chartCode);model=normalize(dashboard);}if(!model.artists.some(a=>a.name===name)){$('#boxYearStatus').textContent='収録されている名前を候補から選んでください。';return;}yearArtist=name;render();}
  $('#boxYearApply').addEventListener('click',applyYearArtist);$('#boxYearArtist').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();applyYearArtist();}});
  $('#boxYearArtist').addEventListener('focus',async()=>{try{const source=await loadDashboard('all',chartCode);$('#boxArtistOptions').innerHTML=normalize(source).artists.map(a=>'<option value="'+escape(a.name)+'"></option>').join('');}catch{}});
  $('#boxYearOptions').addEventListener('change',()=>{chosenYears=[...$('#boxYearOptions').querySelectorAll('input:checked')].map(e=>e.value);render();});
  function yearBoxes(model){
    const artist=model.artists.find(a=>a.name===yearArtist);exportRows=[['アーティスト','公開日','ランクイン曲数','曲名']];
    if(!artist)return heading('アーティストの年別比較','アーティストを入力して「表示」を押してください。');
    if(!chosenYears.length)return heading(artist.name+' 年別比較','比較する年を1つ以上選んでください。');
    let html=heading(artist.name+' 年別比較','各年の横幅は53週で共通。最新年は集計済みの週までを表示します。')+'<div class="stats-box-grid year-comparison">';const allRows=[];
    const weekCounts=new Map();for(const song of artist.songs)for(const point of song.history)if(chosenYears.includes(point.date.slice(0,4)))weekCounts.set(point.date,(weekCounts.get(point.date)||0)+1);const sharedPeak=Math.max(1,...weekCounts.values());for(const selectedYear of [...chosenYears].sort()){
      const part=document.createElement('div');part.innerHTML=boxes(model,{year:selectedYear,artist,peak:sharedPeak});allRows.push(...exportRows.slice(1));const card=part.querySelector('.stats-box-card');
      if(card){card.querySelector('h4').textContent=selectedYear+'年'+(selectedYear===model.latest.slice(0,4)?'（'+Number(model.latest.slice(5,7))+'/'+Number(model.latest.slice(8))+'まで）':'');card.dataset.boxYear=selectedYear;card.style.removeProperty('grid-column');card.style.removeProperty('grid-row');html+=card.outerHTML;}
    }
    exportRows=[['アーティスト','公開日','ランクイン曲数','曲名'],...allRows];return html+'</div>';
  }
  function syncBoxPicker(model){boxPicker.hidden=tab!=='boxes';$('#boxArtistFields').hidden=boxMode!=='custom';$('#boxYearFields').hidden=boxMode!=='years';const available=Object.keys(dashboard.publicationDates||{}).sort();chosenYears=chosenYears.filter(y=>available.includes(y));if(!yearArtist)yearArtist=model.artists.find(a=>a.songs.length)?.name||'';if(!chosenYears.length&&!yearPicker.dataset.initialized){chosenYears=available.slice(-3);yearPicker.dataset.initialized='true';}$('#boxYearArtist').value=yearArtist;$('#boxYearOptions').innerHTML=available.map(y=>'<label><input type="checkbox" value="'+y+'"'+(chosenYears.includes(y)?' checked':'')+'>'+y+'年</label>').join('');section.querySelectorAll('[data-box-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.boxMode===boxMode);b.setAttribute('aria-pressed',String(b.dataset.boxMode===boxMode));});$('#boxArtistOptions').innerHTML=model.artists.map(a=>'<option value="'+escape(a.name)+'"></option>').join('');$('#boxArtistSelected').innerHTML=chosenArtists.map(a=>'<button class="box-artist-chip" data-box-remove="'+escape(a)+'">'+escape(a)+' <span aria-hidden="true">×</span></button>').join('');}
  $('#boxArtistInput').addEventListener('focus',async()=>{try{const source=await loadDashboard('all',chartCode);$('#boxArtistOptions').innerHTML=normalize(source).artists.map(a=>'<option value="'+escape(a.name)+'"></option>').join('');}catch{}});
  async function addBoxArtist(){const name=$('#boxArtistInput').value.trim();if(!name)return;if(chosenArtists.length>=10){$('#boxArtistStatus').textContent='最大10組まで選べます。先に選択を外してください。';return;}let model=normalize(dashboard);if(!model.artists.some(a=>a.name===name)){await activateDashboard('all',chartCode);model=normalize(dashboard);}if(!model.artists.some(a=>a.name===name)){$('#boxArtistStatus').textContent='収録されている名前を候補から選んでください。';return;}if(!chosenArtists.includes(name))chosenArtists.push(name);$('#boxArtistInput').value='';render();}
  $('#boxArtistAdd').addEventListener('click',addBoxArtist);$('#boxArtistInput').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();addBoxArtist();}});
  boxPicker.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.boxMode){boxMode=b.dataset.boxMode;render();}else if(b.dataset.boxRemove){chosenArtists=chosenArtists.filter(a=>a!==b.dataset.boxRemove);render();}});
  let tab='boxes',year=String(dashboard.latestDate).slice(0,4),entity='artist',threshold=10,runMode='longest',colorMode='song',limit=20,linkedPage=0,exportRows=[],revision=0;
  let totalsRange='100',rankMovements=[];
  const totalsControl=document.createElement('label');
  totalsControl.hidden=true;
  totalsControl.innerHTML='集計する順位<select id="statTotalsRange"><option value="100">TOP100</option><option value="10">TOP10</option><option value="3">TOP3</option><option value="1">1位のみ</option></select>';
  $('#statEntityLabel').after(totalsControl);
  const recordParams=new URLSearchParams(location.hash.slice(1)),recordPage=document.documentElement.dataset.page==='records';
  const pick=(key,allowed,fallback)=>allowed.includes(recordParams.get(key))?recordParams.get(key):fallback;
  const arrayParam=key=>{try{const a=JSON.parse(recordParams.get(key));return Array.isArray(a)?a.filter(v=>typeof v==='string').slice(0,20):[];}catch{return[];}};
  if(recordPage){
    tab=pick('recordTab',['boxes','streaks','totals','years'],tab);view=pick('recordView',['linked','data'],view);layout=pick('recordLayout',['table','grid'],layout);
    const requestedYear=recordParams.get('recordYear');if(requestedYear==='all'||/^\d{4}$/.test(requestedYear||''))year=requestedYear;
    entity=pick('recordEntity',['artist','song'],entity);threshold=Number(pick('recordLimit',['3','10','100'],String(threshold)));runMode=pick('recordRun',['longest','debut','ongoing'],runMode);colorMode=pick('recordColor',['song','count'],colorMode);
    totalsRange=pick('recordTotalsRange',['1','3','10','100'],totalsRange);
    linkedPage=Math.max(0,Math.min(100,Number(recordParams.get('recordPage'))||0));boxMode=pick('recordBox',['top','custom','years'],boxMode);yearArtist=recordParams.get('recordArtist')||'';chosenArtists=arrayParam('recordArtists').slice(0,10);chosenYears=arrayParam('recordYears');if(recordParams.has('recordYears'))yearPicker.dataset.initialized='true';
  }
  function syncRecordState(){
    if(!recordPage)return;const hash=new URLSearchParams(location.hash.slice(1));
    const state={recordTab:tab,recordYear:year,recordView:view,recordLayout:layout,recordEntity:entity,recordLimit:threshold,recordRun:runMode,recordColor:colorMode,recordPage:linkedPage,recordBox:boxMode};
    if(tab==='totals')state.recordTotalsRange=totalsRange;else hash.delete('recordTotalsRange');
    for(const [key,value]of Object.entries(state))hash.set(key,String(value));
    for(const [key,value]of Object.entries({recordArtist:yearArtist,recordArtists:chosenArtists.length?JSON.stringify(chosenArtists):'',recordYears:boxMode==='years'?JSON.stringify(chosenYears):''})){if(value)hash.set(key,value);else hash.delete(key);}
    history.replaceState(history.state,'',location.pathname+location.search+'#'+hash);
  }
  const cache=new WeakMap();
  function normalize(source){
    if(cache.has(source))return cache.get(source);
    const dates=[...new Set(Object.values(source.publicationDates||{}).flat())].sort(),dateIndex=new Map(dates.map((d,i)=>[d,i]));
    const artists=(source.artistDetails||[]).map(a=>{
      const songs=(a.allSongs||a.songs||[]).map(s=>{
        const seen=new Set(),history=(s.allTimeHistory||s.history||[]).filter(p=>p.date&&p.rank>=1&&p.rank<=100&&!seen.has(p.date)&&seen.add(p.date)).sort((x,y)=>x.date.localeCompare(y.date));
        return{title:s.title,artist:a.artist,history};
      }).filter(s=>s.history.length);
      return{name:a.artist,songs};
    });
    const model={artists,songs:artists.flatMap(a=>a.songs),dates,dateIndex,latest:source.latestDate};cache.set(source,model);return model;
  }
  const selectedHistory=s=>year==='all'?s.history:s.history.filter(p=>p.date.startsWith(year));
  function metrics(a){const points=a.songs.flatMap(selectedHistory),dates=new Set(points.map(p=>p.date));return{name:a.name,count:points.length,weeks:dates.size,songs:a.songs.filter(s=>selectedHistory(s).length).length,top10:points.filter(p=>p.rank<=10).length,top3:points.filter(p=>p.rank<=3).length,top1:points.filter(p=>p.rank===1).length,best:points.length?Math.min(...points.map(p=>p.rank)):null};}
  function rankedArtists(model){return model.artists.map(metrics).filter(a=>a.count).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'ja'));}
  function table(head,rows){return'<p class="stats-scroll-hint">表は横にスクロールできます →</p><div class="table-wrap stats-table"><table><thead><tr>'+head.map(h=>'<th>'+escape(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';}
  function artistButton(name){return`<button class="stat-link" data-stat-artist="${escape(name)}">${escape(name)}</button>`;}
  function songButton(s){return`<button class="stat-link" data-stat-song="${escape(s.title)}" data-stat-owner="${escape(s.artist)}">${escape(s.title)}</button><small>${escape(s.artist)}</small>`;}
  function heading(title,copy){return`<div class="stats-heading"><h3>${escape(title)}</h3><p>${escape(copy)}</p></div>`;}
  function rankedSlice(rows,key){const cutoff=rows[limit-1]?.[key];return rows.filter((row,i)=>i<limit||row[key]===cutoff);}
  function rankMovementsFor(rows,key,score,previousRows,previousScore=score){
    const prior=previousRows.map(row=>({key:key(row),score:previousScore(row)}))
      .filter(row=>row.score>0).sort((a,b)=>b.score-a.score);
    const previousRanks=new Map();
    let priorRank=0;
    prior.forEach((row,i)=>{
      if(i===0||row.score!==prior[i-1].score)priorRank=i+1;
      previousRanks.set(row.key,priorRank);
    });
    let currentRank=0;
    return rows.map((row,i)=>{
      if(i===0||score(row)!==score(rows[i-1]))currentRank=i+1;
      const previous=previousRanks.get(key(row));
      return previous&&previous!==currentRank?{previous,current:currentRank}:null;
    });
  }
  function latestCount(songs,date,cutoff=100){
    return songs.filter(song=>{
      const point=song.history.at(-1);
      return point?.date===date&&point.rank<=cutoff;
    }).length;
  }
  const songKey=s=>JSON.stringify([s.artist,s.title]);
  const pointsAtLatest=(model,cutoff)=>new Map(model.artists.map(a=>[a.name,latestCount(a.songs,model.latest,cutoff)]));
  function rankArrow(movement){
    return movement.current<movement.previous?'⬆︎':'⬇︎';
  }
  function rankLabel(rank,i){
    const change=rankMovements[i];
    if(!change)return String(rank);
    const direction=change.current<change.previous?'up':'down';
    const description='前週'+change.previous+'位 → 今週'+change.current+'位';
    return rank+' <span class="stat-rank-move" data-rank-move="'+direction+'" title="'+description+'" aria-label="'+description+'">'+rankArrow(change)+'</span>';
  }
  function drawRankArrow(ctx,movement,x,y,size){
    if(!movement)return;
    ctx.save();
    ctx.font=`700 ${size}px "Segoe UI Symbol",Meiryo,sans-serif`;
    ctx.textAlign='right';
    ctx.textBaseline='middle';
    ctx.fillStyle=movement.current<movement.previous?'#247153':'#9b4b3f';
    ctx.fillText(rankArrow(movement),x,y);
    ctx.restore();
  }
  function more(count,metric=tab==='years'?2:3){
    const records=exportRows.slice(1),cutoff=records[limit-1]?.[metric],shown=records.filter((r,i)=>i<limit||r[metric]===cutoff).length;
    return count>shown?`<button class="stats-more" id="statMore">さらに20件表示（全${count.toLocaleString()}件）</button>`:'';
  }
  function boxes(model,options={}){
    if(boxMode==='years'&&!options.artist)return yearBoxes(model);
    const boxYear=options.year||year,historyFor=s=>s.history.filter(p=>p.date.startsWith(boxYear));
    const ranked=options.artist?[{name:options.artist.name,count:options.artist.songs.flatMap(historyFor).length,songs:options.artist.songs.filter(s=>historyFor(s).length).length}]:boxMode==='custom'?chosenArtists.map(name=>model.artists.find(a=>a.name===name)).filter(Boolean).map(metrics):rankedArtists(model).slice(0,10),dates=model.dates.filter(d=>d.startsWith(boxYear));
    exportRows=[['アーティスト','公開日','ランクイン曲数','曲名']];
    let html=heading(`${boxYear}年の週別ランクイン ${boxMode==='custom'?'選択アーティスト':'TOP'+ranked.length}`,'1マス＝1曲の1週分。1列8マスまで、9曲以上は横幅を縮めて折り返します。マスの高さはすべての週で共通。スマホは横スクロールで全期間を確認できます。');
    if(!ranked.length)return html+'<p class="stats-empty">この期間の記録はありません。</p>';
    const peak=Math.max(1,options.peak||0,...ranked.flatMap(r=>dates.map(d=>model.artists.find(a=>a.name===r.name).songs.filter(s=>s.history.some(p=>p.date===d)).length)));
    html+='<div class="stats-box-grid'+('')+'">';
    for(const [rank,r]of ranked.entries()){
      const a=model.artists.find(a=>a.name===r.name),songs=a.songs.filter(s=>options.artist||historyFor(s).length).sort((x,y)=>(options.artist?y.history.length-x.history.length:historyFor(y).length-historyFor(x).length)||x.title.localeCompare(y.title,'ja'));
      const weekly=dates.map(date=>({date,songs:songs.filter(s=>s.history.some(p=>p.date===date))}));
      const svgWidth=1040,left=20,right=20,slot=(svgWidth-left-right)/Math.max(1,options.artist?53:dates.length),base=152,cellHeight=11,cellGap=3,height=218;
      const rects=weekly.map((w,i)=>{exportRows.push([a.name,w.date,w.songs.length,w.songs.map(s=>s.title).join(' / ')]);const count=w.songs.length,n=Math.max(1,Math.ceil(count/8)),cellWidth=(slot-4-(n-1))/n;const marks=w.songs.map((s,j)=>{const col=Math.floor(j/8),row=j%8,c=colorMode==='song'?songColor(songs.indexOf(s)):countColors[Math.min(9,Math.floor((count-1)/Math.max(1,peak-1)*9))];return`<rect data-week="${w.date}" data-columns="${n}" x="${(left+i*slot+col*(cellWidth+1)).toFixed(2)}" y="${(base-(row+1)*(cellHeight+cellGap)).toFixed(2)}" width="${cellWidth.toFixed(2)}" height="${cellHeight}" rx="1" fill="${c}"><title>${escape(w.date+' / '+s.title+' / この週 '+count+'曲')}</title></rect>`;}).join('');return marks+`<text x="${left+i*slot+(slot-4)/2}" y="${base-Math.min(8,count)*14-8}" text-anchor="middle" font-size="11" font-weight="600" fill="#62626b" data-week-count="${count}">${count}</text>`;}).join('');
      const months=dates.filter((d,i)=>!i||d.slice(5,7)!==dates[i-1].slice(5,7)).map(d=>{const first=dates.indexOf(d),last=dates.findLastIndex(v=>v.slice(5,7)===d.slice(5,7));return{month:Number(d.slice(5,7)),first,last};});
      const labels=months.map(m=>`<line x1="${left+m.first*slot}" y1="165" x2="${left+m.first*slot}" y2="172" stroke="#d2d2d7"/><text data-month="${m.month}" x="${left+(m.first+m.last+1)*slot/2-2}" y="195" text-anchor="middle" fill="#62626b" font-size="14" font-weight="600">${m.month}月</text>`).join('');
      const showNames=ranked.length===1&&(boxMode!=='years'||chosenYears.length===1);
      const legend=showNames?'<div class="box-song-legend" aria-label="楽曲一覧">'+songs.filter(s=>historyFor(s).length).map(song=>'<span class="box-song-item" data-song-title="'+escape(song.title)+'" data-song-color="'+(colorMode==='song'?songColor(songs.indexOf(song)):'#8e8e93')+'"><i aria-hidden="true" style="background:'+(colorMode==='song'?songColor(songs.indexOf(song)):'#8e8e93')+'"></i><span>'+escape(song.title)+'</span></span>').join('')+'</div>':'';
      html+=`<article class="stats-box-card" style="grid-column:${Math.floor(rank/5)+1};grid-row:${rank%5+1}"><div class="stats-box-head"><h4><span>${rank+1}</span>${artistButton(r.name)}</h4><p><strong>${r.count}</strong> 回 <span> / ${r.songs}曲・週最多${Math.max(...weekly.map(w=>w.songs.length))}曲</span></p></div><div class="stats-box-scroll"><svg viewBox="0 0 ${svgWidth} ${height}" role="img" aria-label="${escape(r.name+'、'+boxYear+'年、累積'+r.count+'回')}" data-stat-box="${escape(r.name)}" data-total="${r.count}"><line x1="20" y1="${base}" x2="1020" y2="${base}" stroke="#e5e5ea"/>${rects}${labels}</svg></div>${legend}<details class="stats-week-data"><summary>各週の曲数・楽曲名を見る</summary>${table(['公開日','曲数','曲名'],weekly.map(w=>`<tr><td>${w.date}</td><td>${w.songs.length}</td><td>${escape(w.songs.map(s=>s.title).join(' / ')||'—')}</td></tr>`))}</details></article>`;
    }
    html+='</div>';
    html+=`<p class="stats-footnote">${colorMode==='song'?'楽曲の色は各アーティスト内で固定。曲名はマスにカーソルを合わせるか、各週の一覧で確認できます。':'色が濃いほど各週の曲数が多いことを示します（1〜'+peak+'曲の共通尺度）。数字と曲名は各週の一覧で確認できます。'} スマホは図の内部を横にスクロールできます。</p>`;return html;
  }
  function streakRecords(model,cutoff){
    const records=[];
    for(const s of model.songs){
      let current=null,best=null;const runs=[];
      for(const p of s.history){if(p.date>cutoff)break;if(p.rank>threshold){current=null;continue;}const idx=model.dateIndex.get(p.date);if(idx===undefined)continue;
        if(!current||idx!==current.lastIndex+1){current={start:p.date,end:p.date,weeks:1,lastIndex:idx};runs.push(current);}else{current.weeks++;current.end=p.date;current.lastIndex=idx;}}
      if(runMode==='debut')best=runs.find(r=>r.start===s.history[0]?.date);else if(runMode==='ongoing')best=runs.find(r=>r.end===cutoff);else best=[...runs].sort((a,b)=>b.weeks-a.weeks||a.start.localeCompare(b.start))[0];
      if(best)records.push({...best,s,ongoing:best.end===model.latest,leftCensored:s.history[0]?.date===model.dates[0]&&best.start===model.dates[0]});
    }
    return records;
  }
  function streaks(model){
    const records=streakRecords(model,model.latest);
    records.sort((a,b)=>b.weeks-a.weeks||a.start.localeCompare(b.start)||a.s.title.localeCompare(b.s.title,'ja'));
    const previous=model.dates[model.dateIndex.get(model.latest)-1];
    if(previous)rankMovements=rankMovementsFor(records,row=>songKey(row.s),row=>row.weeks,streakRecords(model,previous));
    exportRows=[['順位','曲名','アーティスト','連続週数','開始公開日','終了公開日','継続中','チャート開始時点からの記録'],...records.map((r,i)=>[i&&records[i-1].weeks===r.weeks?records.findIndex(x=>x.weeks===r.weeks)+1:i+1,r.s.title,r.s.artist,r.weeks,r.start,r.end,r.ongoing?'はい':'いいえ',r.leftCensored?'はい':'いいえ'])];
    return heading(`TOP${threshold} 連続週数`,'順位は連続週数順。同週数は同順位。連続の判定にはチャートの公開週一覧を使い、年をまたいで数えます。')+table(['順位','楽曲・アーティスト','連続週数','記録期間','状態'],rankedSlice(records,'weeks').map((r,i)=>`<tr><td>${rankLabel(exportRows[i+1][0],i)}</td><td>${songButton(r.s)}${r.leftCensored?'<small>開始週以前は未確認</small>':''}</td><td class="stat-number">${r.weeks}<small>週</small></td><td>${r.start}<small>〜 ${r.end}</small></td><td>${r.ongoing?'<span class="stat-live">継続中</span>':'確定'}</td></tr>`))+(!records.length?'<p class="stats-empty">この条件の記録はありません。</p>':'')+more(records.length);
  }
  const firstPlaceLabel=songMode=>songMode?'首位獲得週数':'首位獲得回数';
  function totals(model){
    const songMode=entity==='song',unit=songMode?'週':'回',bounded=totalsRange!=='100',firstOnly=totalsRange==='1',topLimit=bounded?Number(totalsRange):10,topMetric='top'+topLimit,metric=bounded?topMetric:'count';
    const source=songMode?model.songs.map(s=>{
      const h=selectedHistory(s);
      return {s,name:s.title,count:h.length,weeks:h.length,[topMetric]:h.filter(p=>p.rank<=topLimit).length,best:h.length?Math.min(...h.map(p=>p.rank)):null};
    }):model.artists.map(metrics);
    const rows=source.filter(r=>r[metric]).sort((a,b)=>b[metric]-a[metric]||a.name.localeCompare(b.name,'ja'));
    if(year==='all'||model.latest.startsWith(year)){
      const cutoff=Number(totalsRange), latest=pointsAtLatest(model,cutoff);
      rankMovements=rankMovementsFor(rows,row=>row.s?songKey(row.s):row.name,row=>row[metric],rows,
        row=>row[metric]-(row.s?latestCount([row.s],model.latest,cutoff):latest.get(row.name)));
    }
    let rank=0;
    const totalLabel=songMode?'累積登場週数':'累積登場数',topLabel=firstOnly?firstPlaceLabel(songMode):'TOP'+topLimit+(songMode?'登場週数':'登場数');
    exportRows=[['順位',songMode?'楽曲':'アーティスト','アーティスト（楽曲の場合）',totalLabel,'登場週',topLabel,'最高順位'],...rows.map((r,i)=>{
      if(!i||rows[i-1][metric]!==r[metric])rank=i+1;
      return [rank,r.name,r.s?.artist||'',r.count,r.weeks,r[topMetric],r.best];
    })];
    const detail=firstOnly?(songMode?'楽曲ごとに1位を獲得した週を合計します。':'アーティストごとに、各楽曲が1位を獲得した週を合計します。')+(songMode?'':'登場週はTOP100に入った週数です。'):songMode?'楽曲ごとにランクインした週を合計します。':'同じ週に複数曲がランクインした場合は、曲ごとに加算します。登場週はTOP100に入った週数です。';
    const countCell=(value,primary)=>`<td${primary?' class="stat-number"':''}>${value.toLocaleString()}<small>${unit}</small></td>`;
    return heading(`${year==='all'?'歴代':year+'年'}の${firstOnly?topLabel:'TOP'+totalsRange+'累積ランクイン'}`,detail)
      +table(['順位',songMode?'楽曲・アーティスト':'アーティスト',totalLabel,...(songMode?[]:['登場週']),topLabel,'最高'],
        rankedSlice(rows,metric).map((r,i)=>`<tr><td>${rankLabel(exportRows[i+1][0],i)}</td><td>${r.s?songButton(r.s):artistButton(r.name)}</td>${countCell(r.count,!bounded)}${songMode?'':`<td>${r.weeks}週</td>`}${countCell(r[topMetric],bounded)}<td>${r.best}位</td></tr>`))
      +(!rows.length?'<p class="stats-empty">この期間の記録はありません。</p>':'')+more(rows.length,bounded?5:3);
  }
  function years(model){
    if(year==='all')return annualHistory(model);
    const ranked=rankedArtists(model),songRows=model.songs.map(s=>({s,h:selectedHistory(s)})).filter(x=>x.h.length).sort((a,b)=>b.h.length-a.h.length||a.s.title.localeCompare(b.s.title,'ja')),total=ranked.reduce((n,r)=>n+r.count,0);
    exportRows=[['年','アーティスト','累積登場数','登場週','楽曲数','TOP10登場数','最高順位'],...ranked.map(r=>[year,r.name,r.count,r.weeks,r.songs,r.top10,r.best])];
    if(model.latest.startsWith(year)){
      const latest=pointsAtLatest(model,100);
      rankMovements=rankMovementsFor(ranked,row=>row.name,row=>row.count,ranked,row=>row.count-latest.get(row.name));
    }
    const leader=ranked[0],hit=songRows[0];
    return heading(`${year}年の主な実績`,'年はチャート公開日の1月〜12月で集計。最終年は取得済みの最新公開分まで。Billboardの年間チャートとは集計期間が異なります。')+`<div class="stats-highlights"><article><span>ランクインした対象</span><strong>${ranked.length.toLocaleString()}<small>組</small></strong><p>${songRows.length.toLocaleString()}曲 / 累積${total.toLocaleString()}回</p></article><article><span>アーティスト累積1位</span><strong class="stats-highlight-name">${leader?escape(leader.name):'—'}</strong><p>${leader?leader.count.toLocaleString()+'回・'+leader.songs+'曲':'記録なし'}</p></article><article><span>楽曲の登場週数1位</span><strong class="stats-highlight-name">${hit?escape(hit.s.title):'—'}</strong><p>${hit?escape(hit.s.artist)+' / '+hit.h.length+'週':'記録なし'}</p></article></div>`+table(['順位','アーティスト','累積登場数','楽曲数','TOP10','最高'],rankedSlice(ranked,'count').map((r,i)=>`<tr><td>${rankLabel(ranked.findIndex(x=>x.count===r.count)+1,i)}</td><td>${artistButton(r.name)}</td><td class="stat-number">${r.count.toLocaleString()}<small>回</small></td><td>${r.songs}曲</td><td>${r.top10}回</td><td>${r.best}位</td></tr>`))+more(ranked.length);
  }
  function annualHistory(model){
    const rows=[];
    for(const a of model.artists){const byYear=new Map();for(const s of a.songs)for(const p of s.history){const y=p.date.slice(0,4);if(!byYear.has(y))byYear.set(y,{year:y,name:a.name,count:0,dates:new Set(),songs:new Set(),top10:0,best:100});const r=byYear.get(y);r.count++;r.dates.add(p.date);r.songs.add(s.title);if(p.rank<=10)r.top10++;r.best=Math.min(r.best,p.rank);}rows.push(...byYear.values());}
    rows.sort((a,b)=>b.count-a.count||b.year.localeCompare(a.year)||a.name.localeCompare(b.name,'ja'));
    const latest=pointsAtLatest(model,100),latestYear=model.latest.slice(0,4);
    rankMovements=rankMovementsFor(rows,row=>JSON.stringify([row.year,row.name]),row=>row.count,rows,
      row=>row.count-(row.year===latestYear?latest.get(row.name):0));
    exportRows=[['年','アーティスト','累積登場数','登場週','楽曲数','TOP10登場数','最高順位'],...rows.map(r=>[r.year,r.name,r.count,r.dates.size,r.songs.size,r.top10,r.best])];
    return heading('単年登場回数 歴代ランキング','グループ・アーティスト×年の比較。各年1〜12月の公開日で集計し、最終年は最新取得分まで。分類・名義はこのサイトに合わせます。')+table(['順位','アーティスト','年','累積登場数','楽曲数','TOP10'],rankedSlice(rows,'count').map((r,i)=>`<tr><td>${rankLabel(rows.findIndex(x=>x.count===r.count)+1,i)}</td><td>${artistButton(r.name)}</td><td>${r.year}</td><td class="stat-number">${r.count}<small>回</small></td><td>${r.songs.size}曲</td><td>${r.top10}回</td></tr>`))+more(rows.length);
  }
  function openLinked(page=0){const a=linkedPayload?.[page];if(!a)return;$('#recordImageTitle').textContent=a.title;$('#recordImageMeta').textContent=a.context;$('#recordImageFull').src=a.src;$('#recordImageFull').alt=a.title;$('#recordImageDownload').href=a.src;$('#recordImageDownload').download=a.filename;$('#recordImageDownload').textContent='このPNGを保存';$('#recordImageOpen').href=a.openSrc||a.src;if(!viewer.open)viewer.showModal();$('.record-image-preview').scrollTop=0;}
  async function renderLinked(model,token){
    const source=$('#statContent'),raw=exportRows.slice(1),boxCards=[...source.querySelectorAll('.stats-box-card')].map(el=>({name:el.querySelector('h4 .stat-link')?.textContent||el.querySelector('h4').textContent,total:el.querySelector('.stats-box-head p strong').textContent,svg:el.querySelector('svg').outerHTML,songs:[...el.querySelectorAll('[data-song-title]')].map(e=>({title:e.dataset.songTitle,color:e.dataset.songColor}))}));
    const liveLayout=layout,liveTab=tab,liveYear=year,liveScope=scopeCode,liveChart=chartCode,liveEntity=entity,liveThreshold=threshold,liveRun=$('#statRun').selectedOptions[0].textContent,scope=scopeLabel().replace(/総合/g,''),chart=dashboard.chartName.replace(/^Billboard Japan /i,''),context=$('#statContext').textContent.replace(/ \/ 出典：Billboard JAPAN$/,'').replace(/総合/g,'');
    const movementForRow=new Map(raw.map((row,i)=>[row,rankMovements[i]]));
    const boundedTotals=liveTab==='totals'&&totalsRange!=='100',firstOnly=boundedTotals&&totalsRange==='1';
    const annual=liveTab==='years',streak=liveTab==='streaks',box=liveTab==='boxes',metric=annual?2:boundedTotals?5:3,accent=streak?({hot100:'#326d52',stsongs:'#006c9c',dlsongs:'#9a5934'})[liveChart]:({boys:'#006c9c',girls:'#a34d68',korean:'#886b00',combined:'#326d52',all:'#326d52'})[liveScope];
    const songTotal=liveTab==='totals'&&liveEntity==='song',resultUnit=streak||songTotal?'週':'回';
    const ranks=new Map();if(!box)raw.forEach((r,i)=>{const value=Number(r[metric]);if(!ranks.has(value))ranks.set(value,i+1);});
    const rows=box?raw:raw.filter(r=>ranks.get(Number(r[metric]))<=20);
    const pages=[];if(box)pages.push(rows);else for(let i=0;i<rows.length;i+=25)pages.push(rows.slice(i,i+25));if(!pages.length)pages.push([]);
    const finalRank=box?boxCards.length:ranks.get(Number(rows.at(-1)?.[metric]))||0,titleRank=rows.length>=20?20:finalRank;
    linkedPage=Math.max(0,Math.min(linkedPage,pages.length-1));syncRecordState();const chosenPage=linkedPage;
    const pageStart=box?1:ranks.get(Number(pages[chosenPage][0]?.[metric]))||0,pageEnd=box?boxCards.length:ranks.get(Number(pages[chosenPage].at(-1)?.[metric]))||0;
    const title=box?boxMode==='years'?`${yearArtist} 年別ランクイン推移`:`${liveYear}年 週別ランクイン ${boxMode==='custom'?'選択アーティスト':'TOP'+boxCards.length}`:streak?`TOP${liveThreshold} 連続週数`:annual?(liveYear==='all'?`単年登場回数 歴代TOP${titleRank}`:`${liveYear}年 主な実績 TOP${titleRank}`):`${liveYear==='all'?'歴代':liveYear+'年'} ${firstOnly?firstPlaceLabel(songTotal):(boundedTotals?'TOP'+totalsRange+' ':'')+(songTotal?'累積登場週数':'累積登場数')} TOP${titleRank}`;
    const subtitle=box?'1マス＝1曲×1週。曲が多い週は細いマスで横に折り返し。':streak?liveRun+' · 楽曲ごとの連続週数 · 同順位を含む':annual?'アーティスト×年の記録 · 同順位を含む':`${liveEntity==='artist'?'アーティスト':'楽曲'}ごとの${firstOnly?'首位獲得':'累積ランクイン'} · 同順位を含む`;
    linkedPayload=null;
    if(box&&!boxCards.length){source.innerHTML='<p class="stats-empty">上の入力欄からアーティストを追加してください。</p>';return;}
    source.innerHTML='<div class="linked-record-head"><div><h3>'+escape(title)+'</h3><p>上部の分類・チャートと、この画面の条件に連動します。'+(!box?' TOP20・同順位を含み、1枚25件まで。26件目以降は2枚目に掲載します。画像は3：4です。':'')+(box?' 縦1列のPNGとして保存できます。':'')+'</p></div><span class="linked-record-status">画像を生成中…</span></div><div id="linkedRecordPreview" class="linked-record-preview"></div><div id="linkedRecordActions" class="record-image-actions"></div><p class="stats-footnote">サイトと同じ集計結果から作成。条件の変更は画像と集計結果に反映されます。</p>';
    await window.RecordArtwork?.ready;
    if(token!==revision||view!=='linked')return;
    const artwork=window.RecordArtwork;
    const rowArtwork=r=>streak||(!annual&&liveEntity==='song')?artwork?.song(r[2],r[1]):artwork?.artist(r[1]);
    await artwork?.ensure(box?boxCards.map(card=>artwork.artist(card.name)):pages[chosenPage].map(rowArtwork));
    if(token!==revision||view!=='linked')return;
    const legendMeasure=document.createElement('canvas').getContext('2d');legendMeasure.font='400 26px Meiryo,"Yu Gothic UI",sans-serif';
    let nextBoxY=250;
    for(const card of boxCards){
      card.legend=[];let rowY=0;
      for(let i=0;i<card.songs.length;i+=2){const pair=card.songs.slice(i,i+2).map((song,j)=>{let line='',lines=[];for(const ch of song.title){if(line&&legendMeasure.measureText(line+ch).width>746){lines.push(line);line='';}line+=ch;}if(line)lines.push(line);return{...song,lines,x:80+j*824,y:rowY};});card.legend.push(...pair);rowY+=Math.max(...pair.map(a=>a.lines.length))*36+12;}
      card.y=nextBoxY;card.height=280+(card.legend.length?rowY+18:0);nextBoxY+=card.height+24;
    }
    const compactBoxes=box&&boxCards.length>=7;
    if(compactBoxes){const gap=10,start=190,height=(2220-start-gap*(boxCards.length-1))/boxCards.length;boxCards.forEach((card,i)=>{card.y=start+i*(height+gap);card.height=height;});}
    const allRows=rows,images=[];const rankFirst=r=>Number(r[metric])===Number(allRows[0]?.[metric]);
    for(const [pageIndex,rows]of pages.entries()){
      if(pageIndex!==chosenPage)continue;
      const canvas=document.createElement('canvas'),W=1800,tableTop=430,rowHeight=box?80:Math.floor((2140-tableTop)/Math.max(20,rows.length)),H=box?(compactBoxes?2400:Math.max(900,nextBoxY+170)):2400;canvas.width=W;canvas.height=H;canvas.id=pageIndex?'linkedRecordCanvas'+(pageIndex+1):'linkedRecordCanvas';canvas.dataset.page=String(pageIndex+1);canvas.dataset.pages=String(pages.length);canvas.setAttribute('aria-label',scope+' / '+title);canvas.dataset.rows=JSON.stringify(rows);canvas.dataset.recordScope=liveScope;canvas.dataset.recordChart=liveChart;canvas.dataset.year=liveYear;canvas.dataset.tab=liveTab;canvas.dataset.columns='1';if(!box){canvas.dataset.aspectRatio='3:4';canvas.dataset.layout='table';}canvas.dataset.legendSongs=JSON.stringify(boxCards.map(b=>({name:b.name,songs:b.songs})));canvas.dataset.boxLayout=JSON.stringify(boxCards.map(b=>({y:b.y,height:b.height}))); canvas.dataset.artistOrder=JSON.stringify(boxCards.map((b,i)=>({name:b.name,column:1,row:i+1})));
      const ctx=canvas.getContext('2d'),font='Meiryo,"Yu Gothic UI",sans-serif';
      function text(value,x,y,size=28,color='#1d1d1f',bold=false,max=1500){ctx.font=`${bold?650:400} ${size}px ${font}`;while(ctx.measureText(String(value)).width>max&&size>18){size--;ctx.font=`${bold?650:400} ${size}px ${font}`;}let label=String(value);if(ctx.measureText(label).width>max){while(label.length&&ctx.measureText(label+'…').width>max)label=label.slice(0,-1);label+='…';}ctx.fillStyle=color;ctx.textAlign='left';ctx.fillText(label,x,y);}
      function rightText(value,x,y,size=28,color='#1d1d1f',bold=false){ctx.font=`${bold?700:400} ${size}px Arial,${font}`;ctx.fillStyle=color;ctx.textAlign='right';ctx.fillText(String(value),x,y);ctx.textAlign='left';}
      function round(x,y,w,h,color,r=16){ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
      ctx.fillStyle='#f5f5f7';ctx.fillRect(0,0,W,H);ctx.textBaseline='top';
      if(box){const dy=compactBoxes?-24:0;text('Billboard JAPAN / '+chart,60,compactBoxes?22:34,compactBoxes?23:25,'#6e6e73');text(title,58,84+dy,compactBoxes?42:48,'#1d1d1f',true,1680);text(scope+' / '+subtitle,60,157+dy-(compactBoxes?12:0),compactBoxes?21:24,'#6e6e73',false,1680);text(colorMode==='song'?'色＝楽曲（同一アーティスト内で固定）':'色が濃いほど週の曲数が多い',60,199+dy-(compactBoxes?16:0),compactBoxes?20:23,'#6e6e73');}
      else{ctx.save();ctx.shadowColor='#00000013';ctx.shadowBlur=24;ctx.shadowOffsetY=10;round(48,38,W-96,H-86,'#fff',38);ctx.restore();ctx.strokeStyle='#e1e1e6';ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(48,38,W-96,H-86,38);ctx.stroke();round(96,89,8,49,accent,4);text('Billboard JAPAN / '+chart,125,89,32,'#1d1d1f',true);rightText(model.latest.replaceAll('-','.'),1698,96,24,'#6e6e73');text(({boys:'ボーイズグループ',girls:'ガールズグループ',korean:'K-POPグループ',combined:'ボーイズ＆ガールズグループ',all:'全アーティスト'})[liveScope],96,183,52,accent,true);text(title,92,261,62,'#1d1d1f',true,1610);text(subtitle+(pages.length>1?' · '+pageStart+'〜'+pageEnd+'位 · '+(pageIndex+1)+' / '+pages.length+'枚':''),99,347,26,'#6e6e73',false,1600);}
      if(box){
        for(const [i,b]of boxCards.entries()){
          const svg=new DOMParser().parseFromString(b.svg,'image/svg+xml').documentElement;
          const y=b.y;round(48,y,1704,b.height,'#fff',20);
          const photo=artwork?.artist(b.name);artwork?.paint(ctx,photo,80,y+(compactBoxes?4:10),48);text((boxMode==='years'?'':(i+1)+'. ')+b.name,photo?144:80,y+(compactBoxes?8:16),compactBoxes?32:40,'#1d1d1f',true,1360);rightText(b.total+'回',1720,y+(compactBoxes?6:14),compactBoxes?36:44,accent,true);
          const sx=1640/1040,ox=80,plotScale=b.legend.length?1:Math.max(.75,(b.height-150)/120),base=b.legend.length?y+211:y+b.height-50;
          ctx.strokeStyle='#e5e5ea';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(ox+20*sx,base);ctx.lineTo(ox+1020*sx,base);ctx.stroke();
          for(const r of svg.querySelectorAll('rect'))round(ox+Number(r.getAttribute('x'))*sx,base+(Number(r.getAttribute('y'))-152)*plotScale,Number(r.getAttribute('width'))*sx,Number(r.getAttribute('height'))*plotScale,r.getAttribute('fill'),1.5);
          for(const label of svg.querySelectorAll('[data-week-count]')){ctx.font=(compactBoxes?'500 16px ':'500 19px ')+font;ctx.fillStyle='#62626b';ctx.textAlign='center';const ly=base+(Number(label.getAttribute('y'))-152)*plotScale-(compactBoxes?14:17);ctx.fillText(label.textContent,ox+Number(label.getAttribute('x'))*sx,ly);ctx.textAlign='left';}
          for(const m of svg.querySelectorAll('[data-month]')){const mx=ox+Number(m.getAttribute('x'))*sx;ctx.strokeStyle='#d2d2d7';ctx.beginPath();ctx.moveTo(mx,base+6);ctx.lineTo(mx,base+10);ctx.stroke();ctx.font=(compactBoxes?'600 22px ':'600 26px ')+font;ctx.fillStyle='#62626b';ctx.textAlign='center';ctx.fillText(m.textContent,mx,base+23);ctx.textAlign='left';}
          for(const item of b.legend){round(item.x,y+286+item.y,16,16,item.color,4);item.lines.forEach((line,j)=>text(line,item.x+30,y+280+item.y+j*36,26,'#515158',false,748));}
        }
      }else{
        const displayName=(name,y)=>name==='三代目 J SOUL BROTHERS from EXILE TRIBE'?'三代目 J SOUL BROTHERS':name==='GENERATIONS from EXILE TRIBE'?'GENERATIONS':name==='THE RAMPAGE from EXILE TRIBE'?'THE RAMPAGE':name==='櫻坂46'&&Number(y)<2020?'欅坂46（現・櫻坂46）':name==='日向坂46'&&Number(y)<2019?'けやき坂46（現・日向坂46）':name;
        const barX=annual?1080:1240,barW=annual?443:283,headingY=tableTop-35;
        if(!rows.length)text('該当する記録はありません',111,tableTop+16,30,'#6e6e73');
        ctx.strokeStyle='#d2d2d7';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(96,385);ctx.lineTo(W-96,385);ctx.stroke();
        text('順位',111,headingY,21,'#6e6e73');text(streak||liveEntity==='song'&&!annual?'楽曲 / アーティスト':liveScope==='all'?'アーティスト':'グループ名',216,headingY,21,'#6e6e73');text(streak?'連続期間':annual?'年':'補足',948,headingY,21,'#6e6e73');text(streak?'連続週数':annual?'単年の累積登場回数':firstOnly?firstPlaceLabel(songTotal):boundedTotals?('TOP'+totalsRange+(songTotal?'登場週数':'登場数')):songTotal?'累積登場週数':'累積登場数',barX,headingY,21,'#6e6e73');
        const maximum=Math.max(1,...allRows.map(r=>Number(r[metric]))),step=firstOnly?1:streak?10:50,axis=Math.ceil(maximum/step)*step,tint=streak?({hot100:'#e7f2eb',stsongs:'#e9f3fb',dlsongs:'#faece5'})[liveChart]:({boys:'#e9f3fb',girls:'#f9ebf0',korean:'#fff5cc',combined:'#e7f2eb',all:'#e7f2eb'})[liveScope];
        rows.forEach((r,i)=>{const y=tableTop+i*rowHeight,value=Number(r[metric]),highlight=streak?r[6]==='はい':annual?liveYear==='all'&&r[0]===String(model.latest).slice(0,4):rankFirst(r);
          if(highlight||i%2===0)round(96,y,1608,rowHeight-4,highlight?tint:'#f7f7f9',14);
          const rank=ranks.get(value);text(String(rank),115,y+(rowHeight-32)/2,29,'#6e6e73',true);drawRankArrow(ctx,movementForRow.get(r),205,y+rowHeight/2,21);
          const art=rowArtwork(r),artSize=Math.min(56,rowHeight-12),hasArt=artwork?.paint(ctx,art,216,y+(rowHeight-artSize)/2,artSize),nameX=hasArt?288:216;
          const hasArtist=streak||!annual&&liveEntity==='song',nameWidth=(annual?920:912)-nameX;
          const name=annual?displayName(r[1],r[0]):r[1],nameSize=annual?32:rowHeight<72?27:30;
          const fit=window.RecordJacketGrid?.fitLines;
          let caption=fit?.(ctx,name,nameWidth,{size:nameSize,maxLines:1,minSize:hasArtist?22:24,bold:true});
          if(caption?.lines.some(line=>ctx.measureText(line).width>nameWidth))caption=fit(ctx,name,nameWidth,{size:hasArtist?22:26,minSize:19,bold:true});
          if(caption){
            const step=caption.size+2,artistSize=rowHeight<72?17:19;
            const labelY=y+Math.max(3,(rowHeight-caption.lines.length*step-(hasArtist?artistSize+1:0))/2);
            ctx.fillStyle='#1d1d1f';ctx.font=`700 ${caption.size}px ${font}`;
            caption.lines.forEach((line,j)=>ctx.fillText(line,nameX,labelY+j*step,nameWidth));
            if(hasArtist){
              const artist=fit(ctx,r[2],nameWidth,{size:artistSize,minSize:14,maxLines:1});
              ctx.fillStyle='#6e6e73';ctx.font=`400 ${artist.size}px ${font}`;
              artist.lines.forEach(line=>ctx.fillText(line,nameX,labelY+caption.lines.length*step,nameWidth));
            }
          }else{
            text(name,nameX,y+(hasArtist?5:(rowHeight-36)/2),nameSize,'#1d1d1f',true,nameWidth);
            if(hasArtist)text(r[2],nameX,y+38,19,'#6e6e73',false,nameWidth);
          }
          if(streak){text(r[4].replaceAll('-','.'),948,y+(rowHeight<72?6:10),rowHeight<72?21:23,'#6e6e73');text(r[6]==='はい'?'— 継続中':'— '+r[5].replaceAll('-','.'),948,y+(rowHeight<72?35:42),rowHeight<72?21:23,highlight?accent:'#6e6e73',highlight);}else if(annual){text(r[0],927,y+(rowHeight-36)/2,34,highlight?accent:'#6e6e73',highlight);}else text(boundedTotals?'TOP100 '+r[3]+resultUnit:songTotal?'TOP10 '+r[5]+'週':r[4]+'週 / TOP10 '+r[5]+'回',948,y+24,22,'#6e6e73',false,275);
          const barHeight=rowHeight<72?20:24,barY=y+(rowHeight-barHeight)/2;round(barX,barY,barW,barHeight,'#e7e7ec',12);round(barX,barY,Math.max(2,barW*value/axis),barHeight,highlight?accent:'#acb1b5',12);rightText(value.toLocaleString(),1660,y+(rowHeight-46)/2,42,highlight?accent:'#1d1d1f',true);rightText(resultUnit,1692,y+(rowHeight-22)/2,18,'#6e6e73');
        });
      }
      const footer=box?H-140:H-160,sourceY=footer+(box?84:74);ctx.strokeStyle='#d2d2d7';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(96,footer-20);ctx.lineTo(W-96,footer-20);ctx.stroke();text(context,99,footer+4,21,'#6e6e73',false,1600);text(streak?'連続判定は収録済みの公開週順。最新週までの記録のみ「継続中」。':songTotal?'楽曲ごとにランクインした週を合計。':'1曲×1週＝1回。同週に複数曲が入った場合は別々に加算。',99,footer+44,22,'#6e6e73',false,1600);text('出典：Billboard JAPAN',99,sourceY,21,'#6e6e73',false,1600);
      if(!box&&liveLayout==='grid'&&window.RecordJacketGrid){
        window.RecordJacketGrid.draw({canvas,rows,allRows,ranks,metric,annual,streak,liveEntity,liveYear,liveScope,scope,chart,title,model,context,accent,pageIndex,pages,rowArtwork,artwork,liveRun,resultUnit,movementForRow,drawRankArrow});
      }else{
        window.drawImageSignature(ctx,{right:96,bottom:H-sourceY,font:'400 20px '+font,color:'#6e6e73'});
      }
      canvas.dataset.artworkCount=String(box?boxCards.filter(b=>artwork?.artist(b.name)).length:rows.filter(r=>rowArtwork(r)).length);
      if(token!==revision||view!=='linked')return;
      const src=canvas.toDataURL('image/png'),filename=`billboard-${liveScope}-${liveChart}-${liveTab}${boundedTotals?'-top'+totalsRange:''}-${streak?'all':boxMode==='years'&&box?'selected-years':liveYear}-${model.latest}${pages.length>1?'-'+(pageIndex+1):''}.png`;
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      if(token!==revision||view!=='linked')return;
      images.push({canvas,src,blob,filename,title:scope+' / '+title,context});
    }
    if(token!==revision||view!=='linked')return;
    linkedObjectUrls.forEach(url=>URL.revokeObjectURL(url));
    linkedObjectUrls=images.map(image=>URL.createObjectURL(image.blob));
    linkedPayload=images.map((image,index)=>({...image,openSrc:linkedObjectUrls[index]}));
    images.forEach((image,index)=>{
      if(pages.length>1){const label=document.createElement('p');label.className='linked-record-page-label';label.textContent=(chosenPage+1)+'枚目（'+pageStart+'〜'+pageEnd+'位・'+(chosenPage*25+1)+'〜'+(chosenPage*25+pages[chosenPage].length)+'件）';$('#linkedRecordPreview').append(label);}
      $('#linkedRecordPreview').append(image.canvas);
    });
    $('#linkedRecordActions').innerHTML=images.map((image,index)=>`<a class="record-save" id="linkedRecordSave${index?index+1:''}" href="${image.src}" download="${image.filename}">${images.length>1?(index+1)+'枚目のPNGを保存':'このPNGを保存'}</a><button data-linked-preview="${index}">${images.length>1?(index+1)+'枚目を拡大':'拡大して見る'}</button>`).join('');
    if(pages.length>1){const nav=document.createElement('label');nav.className='record-page-select';nav.textContent='掲載ページ ';const select=document.createElement('select');select.id='recordPage';pages.forEach((page,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=(i+1)+'枚目（'+ranks.get(Number(page[0][metric]))+'〜'+ranks.get(Number(page.at(-1)[metric]))+'位・'+(i*25+1)+'〜'+(i*25+page.length)+'件）';option.selected=i===chosenPage;select.append(option);});nav.append(select);$('#linkedRecordPreview').before(nav);}
    $('.linked-record-status').textContent='サイトのデータから生成済み'+(pages.length>1?' · 全'+pages.length+'枚':'');
    section.dataset.imageReady=String(token);
  }
  function render(){
    if(recordPage&&(scopeCode!==requestedScopeCode||chartCode!==requestedChartCode)){$('#statContent').innerHTML='<p class="stats-empty">選択した分類・チャートを読み込んでいます…</p>';return;}
    section.dataset.view=view;section.querySelector('.stats-controls').hidden=false;
    section.querySelectorAll('[data-stat-view]').forEach(b=>{b.hidden=b.dataset.statLayout==='grid'&&tab==='boxes';const active=b.dataset.statView===view&&(!b.dataset.statLayout||b.dataset.statLayout===(tab==='boxes'?'table':layout));b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
    revision++;const model=normalize(dashboard);syncBoxPicker(model);const years=Object.keys(dashboard.publicationDates||{}).sort().reverse();
    if(!years.includes(year)&&year!=='all')year=years[0];if(tab==='boxes'&&year==='all')year=years[0];
    syncRecordState();
    $('#statYear').innerHTML=(tab==='totals'?'<option value="all">全期間</option>':tab==='years'?'<option value="all">単年記録の歴代比較</option>':'')+years.map(y=>`<option value="${y}"${y===year?' selected':''}>${y}年</option>`).join('');$('#statYear').value=year;
    totalsControl.hidden=tab!=='totals';$('#statTotalsRange').value=totalsRange;
    $('#statEntity').value=entity;$('#statLimit').value=String(threshold);$('#statRun').value=runMode;$('#statColor').value=colorMode;
    $('#statYearLabel').hidden=tab==='streaks'||tab==='boxes'&&boxMode==='years';$('#statEntityLabel').hidden=tab!=='totals';$('#statLimitLabel').hidden=tab!=='streaks';$('#statRunLabel').hidden=tab!=='streaks';$('#statColorLabel').hidden=tab!=='boxes';
    document.querySelectorAll('[data-stat-tab]').forEach(b=>{const active=b.dataset.statTab===tab;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active));b.tabIndex=active?0:-1;});
    rankMovements=[];
    $('#statContent').innerHTML=({boxes,streaks,totals,years:windowYear})[tab](model);
    $('#statContext').textContent=`${scopeLabel()} / ${dashboard.chartName} / 集計期間：${tab==='streaks'||year==='all'?model.dates[0]:model.dates.find(d=>d.startsWith(year))||year+'-01-01'} 〜 ${tab==='streaks'||year==='all'?model.latest:model.dates.filter(d=>d.startsWith(year)).at(-1)||year+'-12-31'}（チャート公開日） / 出典：Billboard JAPAN`;
    if(tab==='boxes'&&boxMode==='years')$('#statContext').textContent=yearArtist+' / '+dashboard.chartName+' / 対象年：'+[...chosenYears].sort().join('・')+' / 最新公開日：'+model.latest+' / 出典：Billboard JAPAN';
    section.dataset.tab=tab;section.dataset.revision=revision;
    if(view==='data')window.RecordArtwork?.decorate($('#statContent'));
    if(view==='linked')renderLinked(model,revision).catch(error=>{console.error(error);const status=$('.linked-record-status');if(status)status.textContent='画像を作成できませんでした。「データを見る」で集計結果を確認できます。';});
  }
  // Avoid a name collision between the list of available years and the renderer.
  const windowYear=years;
  section.addEventListener('click',e=>{const button=e.target.closest('button');if(!button)return;if(button.dataset.statTab){linkedPage=0;tab=button.dataset.statTab;limit=20;if(tab==='totals'||tab==='years')year='all';render();}else if(button.id==='statMore'){limit+=20;render();}else if(button.dataset.statArtist){openDetail(button.dataset.statArtist);}else if(button.dataset.statSong){openSongDetail(button.dataset.statOwner,button.dataset.statSong);}else if(button.id==='statExport'){
    const csv='\ufeff'+exportRows.map(row=>row.map(v=>'"'+String(v??'').replaceAll('"','""')+'"').join(',')).join('\r\n'),url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=`billboard-${scopeCode}-${chartCode}-${tab}${tab==='totals'&&totalsRange!=='100'?'-top'+totalsRange:''}-${tab==='streaks'?'all':year}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  }});
  section.addEventListener('change',e=>{const id=e.target.id;if(id==='recordPage'){linkedPage=Number(e.target.value);render();return;}linkedPage=0;if(id==='statYear')year=e.target.value;else if(id==='statEntity')entity=e.target.value;else if(id==='statTotalsRange')totalsRange=e.target.value;else if(id==='statLimit')threshold=Number(e.target.value);else if(id==='statRun')runMode=e.target.value;else if(id==='statColor')colorMode=e.target.value;else return;limit=20;render();});
  $('.stats-tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const tabs=[...section.querySelectorAll('[data-stat-tab]')],i=tabs.indexOf(document.activeElement),next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(i+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;tabs[next].click();tabs[next].focus();});
  const baseApply=applyDashboard;applyDashboard=function(...args){const value=baseApply.apply(this,args);limit=20;render();return value;};
  render();
})();
