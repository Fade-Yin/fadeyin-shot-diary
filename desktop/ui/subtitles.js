(() => {
function parseSubtitles(text, extension) {
  const input=text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
  const vtt=extension==='vtt';
  if(vtt&&!/^WEBVTT(?:[ \t]|\n|$)/.test(input))throw Error('不是有效的 WebVTT 文件');
  const stamp=value=>{
    const m=/^(?:(\d+):)?([0-5]\d):([0-5]\d)[.,](\d{3})$/.exec(value);
    return m?Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3])+Number(m[4])/1000:NaN;
  };
  const cues=[];
  for(const block of input.split(/\n[ \t]*\n+/).slice(vtt?1:0)){
    const lines=block.split('\n');
    if(vtt&&/^(NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(lines[0]))continue;
    const index=lines[0].includes('-->')?0:1;
    const match=/^\s*(\S+)\s+-->\s+(\S+)(?:\s+.*)?$/.exec(lines[index]||'');
    if(!match)continue;
    const start=stamp(match[1]),end=stamp(match[2]),caption=lines.slice(index+1).join('\n').trim();
    if(Number.isFinite(start)&&Number.isFinite(end)&&end>start&&caption)cues.push([start,end,caption]);
    if(cues.length>30000)throw Error('字幕条目超过 30,000 条');
  }
  if(!cues.length)throw Error('没有找到有效的字幕时间轴');
  return cues.sort((a,b)=>a[0]-b[0]);
}
function decodeSubtitles(bytes){
  if(bytes[0]===255&&bytes[1]===254)return new TextDecoder('utf-16le').decode(bytes);
  if(bytes[0]===254&&bytes[1]===255)return new TextDecoder('utf-16be').decode(bytes);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{return new TextDecoder('gb18030').decode(bytes)}
}
const subtitleDefaults={font:'sans-serif',size:18,color:'#ffffff',background:'#000000',backgroundOpacity:75,opacity:100,position:'bottom',align:'center'};
const fonts={'sans-serif':'system-ui, sans-serif',serif:'Georgia, serif',monospace:'Consolas, monospace',yahei:'"Microsoft YaHei", "PingFang SC", sans-serif'};
function subtitleStyle(value){
  const v={...subtitleDefaults,...value};
  const choose=(key,options)=>options.includes(v[key])?v[key]:subtitleDefaults[key];
  const number=(key,min,max)=>Number.isFinite(Number(v[key]))?Math.max(min,Math.min(max,Number(v[key]))):subtitleDefaults[key];
  const color=key=>/^#[\da-f]{6}$/i.test(v[key])?v[key]:subtitleDefaults[key];
  return {font:choose('font',Object.keys(fonts)),size:number('size',10,56),color:color('color'),background:color('background'),backgroundOpacity:number('backgroundOpacity',0,100),opacity:number('opacity',0,100),position:choose('position',['top','middle','bottom']),align:choose('align',['left','center','right'])};
}
const isSubtitle=file=>/\.(srt|vtt)$/i.test(file?.name||'');
function pictureRect(w,h,vw,vh){
  if(!(w>0&&h>0&&vw>0&&vh>0))return null;
  const scale=Math.min(w/vw,h/vh),width=vw*scale,height=vh*scale;
  return {x:(w-width)/2,y:(h-height)/2,width,height};
}
if(typeof module!=='undefined'&&module.exports){module.exports={parseSubtitles,decodeSubtitles,subtitleStyle,isSubtitle,pictureRect};return}

const utilities=document.querySelector('.macPlayerUtilities');
if(!utilities)return;
let state=null,owner=null,track=null,importSerial=0;
const button=document.createElement('button');
button.type='button';button.className='btn subtitleButton';button.textContent='CC';
button.title='字幕';button.setAttribute('aria-label','字幕');button.setAttribute('aria-expanded','false');button.disabled=true;
const menu=document.createElement('div');
menu.className='subtitleMenu';menu.setAttribute('popover','auto');
const input=document.createElement('input');
input.type='file';input.accept='.srt,.vtt';input.hidden=true;
const filename=document.createElement('p');filename.className='subtitleFilename';
const action=(label,handler)=>{const b=document.createElement('button');b.type='button';b.className='btn';b.textContent=label;b.onclick=handler;return b};
const pick=action('导入字幕…',()=>{menu.hidePopover();input.click()});
const toggle=action('隐藏字幕',()=>{if(!state)return;state.visible=!state.visible;refresh();saveLapNotes()});
const remove=action('移除字幕',()=>{importSerial++;apply(null);saveLapNotes();menu.hidePopover();toast('已移除字幕')});
const styleBox=document.createElement('div');styleBox.hidden=true;
styleBox.className='subtitleStyle';
const back=action('‹  字幕样式',()=>showStyle(false));back.classList.add('subtitleBack');styleBox.append(back);
const openStyle=action('字幕样式 ›',()=>showStyle(true));
const fields={},meters={};
let group;
function section(title){group=document.createElement('section');const head=document.createElement('h3');head.textContent=title;group.append(head);styleBox.append(group)}
const field=(key,label,spec)=>{
  const row=document.createElement('label');row.textContent=label;
  const control=document.createElement(Array.isArray(spec)?'select':'input');
  if(Array.isArray(spec)){for(const [val,txt] of spec)control.add(new Option(txt,val))}
  else Object.assign(control,spec);
  control.oninput=()=>{if(!state||control.value==='')return;state.style=subtitleStyle({...state.style,[key]:control.value});syncFields();renderStyle();scheduleLapSave()};
  control.onchange=()=>saveLapNotes();
  fields[key]=control;row.append(control);
  if(spec.type==='range'){const value=document.createElement('output');meters[key]=value;row.append(value)}
  group.append(row);
};
section('文字');
field('font','字体',[['sans-serif','系统默认'],['yahei','中文黑体'],['serif','衬线'],['monospace','等宽']]);
field('size','字号',{type:'range',min:10,max:56});
field('color','文字颜色',{type:'color'});
field('opacity','文字不透明度',{type:'range',min:0,max:100});
section('背景');
field('background','背景颜色',{type:'color'});
field('backgroundOpacity','背景不透明度',{type:'range',min:0,max:100});
section('位置');
field('position','垂直位置',[['top','顶部'],['middle','居中'],['bottom','底部']]);
field('align','水平位置',[['left','左侧'],['center','居中'],['right','右侧']]);
styleBox.append(action('恢复默认样式',()=>{if(!state)return;state.style=subtitleStyle();syncFields();renderStyle();saveLapNotes()}));
const actions=document.createElement('div');actions.className='subtitleActions';actions.append(filename,pick,toggle,openStyle,remove);
menu.append(actions,styleBox);
document.querySelector('#videoBox').append(menu,input);
utilities.insertBefore(button,utilities.lastElementChild);
const wrap=video.closest('.previewWrap');
const overlay=document.createElement('div');overlay.className='subtitleOverlay';overlay.hidden=true;overlay.setAttribute('aria-hidden','true');wrap.append(overlay);
function layoutOverlay(){
  const v=video.getBoundingClientRect(),parent=wrap.getBoundingClientRect(),r=pictureRect(v.width,v.height,video.videoWidth,video.videoHeight);
  if(r)Object.assign(overlay.style,{left:(v.left-parent.left+r.x)+'px',top:(v.top-parent.top+r.y)+'px',width:r.width+'px',height:r.height+'px',padding:Math.min(r.width,r.height)*.05+'px'});
}
new ResizeObserver(layoutOverlay).observe(video);
for(const e of ['loadedmetadata','resize'])video.addEventListener(e,layoutOverlay);
document.addEventListener('fullscreenchange',layoutOverlay);
function showStyle(show){actions.hidden=show;styleBox.hidden=!show;menu.classList.toggle('subtitleMenuEditing',show);positionMenu();(show?back:openStyle).focus()}
function syncFields(){if(state)for(const [key,control] of Object.entries(fields)){control.value=state.style[key];if(meters[key])meters[key].textContent=state.style[key]+(key==='size'?' px':'%')}}
function renderCaptions(){
  const cues=state?.visible&&owner===sourceFile?Array.from(track?.activeCues||[]):[];
  overlay.replaceChildren();
  for(const cue of cues){const line=document.createElement('span');line.textContent=cue.getCueAsHTML().textContent;overlay.append(line)}
  overlay.hidden=!overlay.childElementCount;
}
function renderStyle(){
  if(!state)return;
  const s=state.style,rgba=(c,alpha)=>'rgba('+[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)).join(',')+','+alpha/100+')';
  Object.assign(overlay.style,{fontFamily:fonts[s.font],fontSize:s.size+'px',color:rgba(s.color,s.opacity),justifyContent:{top:'flex-start',middle:'center',bottom:'flex-end'}[s.position],alignItems:{left:'flex-start',center:'center',right:'flex-end'}[s.align],textAlign:s.align});
  overlay.style.setProperty('--caption-background',rgba(s.background,s.backgroundOpacity));
}
function refresh(){
  button.disabled=!sourceFile||!Number.isFinite(video.duration);
  button.classList.toggle('subtitleOn',!!state?.visible);
  filename.textContent=state?.name||'支持 SRT、WebVTT';
  toggle.hidden=remove.hidden=openStyle.hidden=!state;
  toggle.textContent=state?.visible?'隐藏字幕':'显示字幕';
  pick.textContent=state?'替换字幕…':'导入字幕…';
  if(track)track.mode=state?.visible?'hidden':'disabled';
  renderCaptions();
}
function apply(next){
  if(track){track.mode='hidden';for(const cue of Array.from(track.cues||[]))track.removeCue(cue)}
  state=next;owner=sourceFile;
  if(state){
    state.style=subtitleStyle(state.style);
    if(!track){track=video.addTextTrack('subtitles','导入字幕');track.addEventListener('cuechange',renderCaptions)}
    track.mode='hidden';
    for(const [start,end,caption] of state.cues)track.addCue(new VTTCue(start,end,caption));
  }
  if(!state){actions.hidden=false;styleBox.hidden=true;menu.classList.remove('subtitleMenuEditing')}
  layoutOverlay();syncFields();renderStyle();
  refresh();
}
function positionMenu(){
  const r=button.getBoundingClientRect(),m=menu.getBoundingClientRect();
  menu.style.left=Math.max(8,Math.min(innerWidth-m.width-8,r.right-m.width))+'px';
  menu.style.top=Math.max(8,Math.min(innerHeight-m.height-8,r.top>=m.height+12?r.top-m.height-6:r.bottom+6))+'px';
}
button.onclick=()=>{
  if(menu.matches(':popover-open'))return menu.hidePopover();
  actions.hidden=false;styleBox.hidden=true;menu.classList.remove('subtitleMenuEditing');menu.showPopover();positionMenu();
};
menu.addEventListener('toggle',()=>button.setAttribute('aria-expanded',String(menu.matches(':popover-open'))));
input.onchange=()=>{const file=input.files?.[0];input.value='';if(file)importFile(file)};
async function importFile(file){
  const source=sourceFile,serial=++importSerial;
  if(!source||!Number.isFinite(video.duration))return toast('请先打开视频，再导入字幕');
  try{
    const ext=file.name.split('.').pop().toLowerCase();
    if(!['srt','vtt'].includes(ext))throw Error('请选择 SRT 或 WebVTT 文件');
    if(file.size>5*1024*1024)throw Error('字幕文件不能超过 5 MB');
    const cues=parseSubtitles(decodeSubtitles(new Uint8Array(await file.arrayBuffer())),ext);
    if(source!==sourceFile||serial!==importSerial)return;
    apply({name:file.name,visible:true,cues,style:state?.style});saveLapNotes();toast('已导入字幕 · '+cues.length+' 条');
  }catch(e){toast('字幕导入失败：'+e.message)}
}
video.addEventListener('loadedmetadata',refresh);
video.addEventListener('emptied',()=>{if(owner!==sourceFile){importSerial++;apply(null)}else refresh()});
window.pianlalaSubtitles={
  importFile,isSubtitle,
  snapshot:()=>owner===sourceFile&&state?{...state}:null,
  restore:saved=>{importSerial++;apply(Array.isArray(saved?.cues)?saved:null)}
};
refresh();
})();
