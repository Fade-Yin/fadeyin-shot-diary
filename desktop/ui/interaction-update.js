(()=>{
const player=$('#videoBox');
for(const type of ['dragenter','dragover'])player.addEventListener(type,e=>{if(![...e.dataTransfer.types].includes('Files'))return;e.preventDefault();e.stopPropagation();player.classList.add('videoDropActive')});
player.addEventListener('dragleave',e=>{if(!player.contains(e.relatedTarget))player.classList.remove('videoDropActive')});
player.addEventListener('drop',e=>{if(![...e.dataTransfer.types].includes('Files'))return;e.preventDefault();e.stopPropagation();player.classList.remove('videoDropActive');const file=[...e.dataTransfer.files].find(f=>f.type.startsWith('video/')||/\.(mp4|mov|mkv|webm|m4v|avi)$/i.test(f.name));if(file&&!busy&&!videoLoading){pendingProject=null;window.pianlalaImportVideo?window.pianlalaImportVideo(file):acceptVideo(file)}else if(!file){const subtitles=window.pianlalaSubtitles,caption=[...e.dataTransfer.files].find(f=>subtitles?.isSubtitle(f));if(caption&&!busy&&!videoLoading)subtitles.importFile(caption);else toast('请拖入视频或 SRT／VTT 字幕，或等待当前任务完成')}else toast('请等待当前任务完成')});
$('#feishuBtn').onclick=()=>{if(!sourceFile||!shots.length)return toast('请先完成镜头分析');saveLapNotes();const base=(lapMeta.title||sourceFile.name.replace(/\.[^.]+$/,'')).replace(/[\\/:*?"<>|]/g,'_');download(new Blob([buildFeishuCsv()],{type:'text/csv;charset=utf-8'}),`${base}_飞书拉片表.csv`);toast('CSV 已导出')};
function scrub(surface,line){line.addEventListener('pointerdown',e=>{if(busy||e.button!==0)return;e.preventDefault();e.stopPropagation();activeEnd=null;shotStopToken++;clearTimeout(shotStopTimer);video.pause();line.setPointerCapture(e.pointerId);const move=event=>{const r=surface.getBoundingClientRect();if(Number.isFinite(video.duration))video.currentTime=Math.max(0,Math.min(video.duration-.001,(event.clientX-r.left)/r.width*video.duration))};move(e);line.onpointermove=move;line.onpointerup=line.onpointercancel=()=>{line.onpointermove=null;line.onpointerup=line.onpointercancel=null}},true)}
scrub($('#timeline'),$('#playhead'));const tracks=document.querySelector('.trackCanvas');if(tracks)scrub(tracks,document.querySelector('.trackPlayhead'));
for(const surface of [$('#timelineCard'),$('#trackMode')].filter(Boolean))surface.addEventListener('wheel',e=>{if(!e.ctrlKey&&!e.metaKey)return;e.preventDefault();const track=surface.id==='trackMode',slider=track?surface.querySelector('input[type=range]'):$('#timelineZoom'),viewport=track?surface.querySelector('.trackViewport'):$('#timeline').parentElement;if(!slider)return;const r=viewport.getBoundingClientRect(),old=Number(slider.value),point=viewport.scrollLeft+e.clientX-r.left;slider.value=Math.max(Number(slider.min),Math.min(Number(slider.max),old+(e.deltaY<0?1:-1)*Number(slider.step||1)));slider.dispatchEvent(new Event('input',{bubbles:true}));viewport.scrollLeft=point*Number(slider.value)/Math.max(.01,old)-(e.clientX-r.left)},{passive:false});
// Replace filtered native datalists with a full, editable preset menu.
const choices=document.createElement('div');choices.className='lapPresetMenu';choices.setAttribute('popover','auto');document.body.append(choices);let choiceInput=null;
function openChoices(input){if(busy)return;choiceInput=input;input.removeAttribute('list');choices.replaceChildren();const field=input.dataset.field,values=[...new Set([...(lapPresets[field]||[]),...(lapCustomOptions[field]||[])])];for(const value of values){const b=document.createElement('button');b.className='btn';b.textContent=value;b.onclick=()=>{if(!choiceInput?.isConnected)return;choiceInput.value=value;choiceInput.dispatchEvent(new Event('input',{bubbles:true}));choiceInput.dispatchEvent(new Event('change',{bubbles:true}));choices.hidePopover();choiceInput.focus()};choices.append(b)}const r=input.getBoundingClientRect();choices.style.width=Math.max(160,r.width)+'px';choices.style.left=Math.max(8,Math.min(r.left,innerWidth-Math.max(160,r.width)-8))+'px';choices.style.top=Math.min(r.bottom+4,innerHeight-160)+'px';if(!choices.matches(':popover-open'))choices.showPopover()}
$('#lapBody').addEventListener('click',e=>{const input=e.target.closest('.lapChoice');if(input)openChoices(input)});
window.PianlalaOpenChoices=openChoices;
$('#lapBody').addEventListener('keydown',e=>{const input=e.target.closest('.lapChoice');if(input&&e.key==='ArrowDown'){e.preventDefault();openChoices(input);choices.querySelector('button')?.focus()}});
function followFocusedShot(){
  if(!['lap','analysis'].includes(appMode)||busy||videoLoading||!shots.length)return;
  const i=shots.findIndex((s,n)=>video.currentTime>=s.start&&(video.currentTime<s.end||n===shots.length-1&&video.currentTime===s.end));
  document.querySelectorAll('.lapCurrentShot,.analysisCurrentShot').forEach(r=>r.classList.remove('lapCurrentShot','analysisCurrentShot'));
  if(i<0)return;
  const s=activeScene();
  if(s&&(i<s.startShot||i>=s.endShot)||activeSceneId==='unassigned'&&scenes.some(x=>i>=x.startShot&&i<x.endShot))return;
  const lap=appMode==='lap',editing=!!document.activeElement?.closest('#lapBody'),selector=lap?`[data-lap-play="${i}"]`:`[data-play="${i}"]`;
  let target=document.querySelector(selector);
  if(!target){if(editing)return;(lap?renderLapTable:renderAnalysisRows)();target=document.querySelector(selector)}
  const row=target?.closest(lap?'tr':'.shotRow');
  if(row){row.classList.add(lap?'lapCurrentShot':'analysisCurrentShot');if(!editing)row.scrollIntoView({block:'nearest',inline:'nearest'})}
}
video.addEventListener('seeked',followFocusedShot);

// One transport cancellation path for all timeline pointer operations.
for(const surface of [$('#timeline'),tracks].filter(Boolean))surface.addEventListener('pointerdown',()=>{if(!busy)window.pianlalaStopTransport?.()},true);

function placeChoices(){if(!choiceInput?.isConnected)return;const r=choiceInput.getBoundingClientRect(),below=innerHeight-r.bottom-12,above=r.top-12,down=below>=Math.min(240,choices.scrollHeight)||below>=above;choices.style.maxHeight=Math.max(40,Math.min(240,down?below:above))+'px';choices.style.top=(down?r.bottom+4:Math.max(8,r.top-choices.getBoundingClientRect().height-4))+'px'}
choices.addEventListener('toggle',()=>{if(choices.matches(':popover-open')){placeChoices();choices.querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.textContent===choiceInput?.value))}});
choices.addEventListener('keydown',e=>{const items=[...choices.querySelectorAll('button')],i=items.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();const n=e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;items[n]?.focus()}if(e.key==='Escape'){e.preventDefault();choices.hidePopover();choiceInput?.focus()}});
window.addEventListener('resize',()=>{if(choices.matches(':popover-open'))placeChoices()});

// Density depends on actual pixel width, not the total shot count.
let densityFrame=0;
function scheduleDensity(){if(!densityFrame)densityFrame=requestAnimationFrame(()=>{densityFrame=0;for(const container of [$('#timeline'),document.querySelector('.trackClips')].filter(Boolean)){const width=container.getBoundingClientRect().width;for(const el of container.querySelectorAll('.segment,.trackClip')){const px=parseFloat(el.style.width)/100*width;el.classList.toggle('densityTiny',px<8);el.classList.toggle('densityCompact',px<36);el.classList.toggle('densityNoImage',px<72)}}})}
const densityObserver=new ResizeObserver(scheduleDensity);
for(const surface of [$('#timeline'),document.querySelector('.trackClips')].filter(Boolean)){densityObserver.observe(surface);new MutationObserver(scheduleDensity).observe(surface,{childList:true})}
const oldSelection=updateSelectionTools;updateSelectionTools=function(...args){oldSelection.apply(this,args);document.querySelectorAll('.trackClip').forEach(c=>{const on=selectedShots.has(Number(c.dataset.shotIndex));c.classList.toggle('selected',on);c.setAttribute('aria-pressed',String(on))})};scheduleDensity();
const saveStatus=$('#lapSaveStatus'),warning=document.createElement('span');warning.className='saveWarning';warning.setAttribute('role','status');document.querySelector('.editorTopbar').append(warning);new MutationObserver(()=>{warning.textContent=saveStatus.textContent.includes('失败')?'保存失败 · 请导出备份':'';warning.title=saveStatus.textContent}).observe(saveStatus,{childList:true,characterData:true,subtree:true});
})();
