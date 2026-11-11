/* One hover owns the shared source player; progress belongs to the shot object. */
(()=>{
'use strict';
const positions=new WeakMap();let owner=null,mainFrame=null,heldTime=null;
function clearMainFrame(){
 heldTime=null;if(mainFrame)mainFrame.hidden=true;
}
function holdMainFrame(canvas){
 if(!mainFrame){
  const wrap=video.closest('.previewWrap');if(!wrap)return;
  mainFrame=document.createElement('canvas');mainFrame.className='hoverMainFrame';mainFrame.hidden=true;
  mainFrame.setAttribute('aria-hidden','true');wrap.append(mainFrame);
 }
 if(mainFrame.width!==canvas.width||mainFrame.height!==canvas.height){mainFrame.width=canvas.width;mainFrame.height=canvas.height}
 mainFrame.getContext('2d').drawImage(canvas,0,0);mainFrame.hidden=false;
}
function target(node){
 const surface=node?.closest?.('.shotHoverPreview,.lapFramePreview');
 const button=surface?.querySelector('[data-play],[data-lap-play]');
 if(!button)return null;
 const index=Number(button.dataset.play??button.dataset.lapPlay),shot=shots[index];
 return shot?{surface,index,shot}:null;
}
function present(next,time){
 const {shot,index,canvas}=next,count=Math.max(1,Math.ceil((shot.end-shot.start)*nativeFps-1e-7));
 const width=Math.min(640,video.videoWidth),height=Math.round(width*video.videoHeight/video.videoWidth);
 if(!width||!height)return;
 if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height}
 canvas.getContext('2d').drawImage(video,0,0,width,height);canvas.hidden=false;
 // The video element itself may have already submitted the next frame.
 // Keep a validated picture in front of it for the whole hover session.
 holdMainFrame(canvas);
 next.lastFrame=time;
 positions.set(shot,time);
 const value=Math.max(0,Math.min(count-1,Math.floor((time-shot.start)*nativeFps+1e-5)));
 for(const track of document.querySelectorAll(`.shotFrameTrack[data-shot-index="${index}"]`)){
  track.querySelector('input').value=value;
  track.querySelector('small').textContent=`${frameFmt(shot.start+value/nativeFps)} · ${value+1}/${count} 帧`;
 }
}
function leave(atBoundary=false){
 if(!owner)return;
 const previous=owner;owner=null;previous.surface.classList.remove('hoverPlaying');
 if(previous.frame!=null)video.cancelVideoFrameCallback(previous.frame);
 cancelAnimationFrame(previous.watch);
 window.pianlalaStopTransport();
 video.muted=previous.previousMuted;
 if(atBoundary&&Number.isFinite(previous.lastFrame)&&sourceFile===previous.source){
  heldTime=previous.lastFrame;
  video.currentTime=heldTime;
 }else clearMainFrame();
}
const valid=next=>next.surface.isConnected&&shots[next.index]===next.shot&&sourceFile===next.source&&!busy&&!videoLoading;
function watch(next){
 if(owner!==next)return;
 if(!valid(next)){leave();return}
 next.watch=requestAnimationFrame(()=>watch(next));
}
function watchFrame(next){
 next.frame=video.requestVideoFrameCallback((_,metadata)=>{
  if(owner!==next)return;
  next.frame=null;
  if(!valid(next)){leave();return}
  // currentTime is a playback clock, not the timestamp of the compositor frame.
  const time=metadata.mediaTime;
  if(!video.seeking&&Number.isFinite(time)){
   const comparable=time+1e-6; // FFmpeg and Chromium can round the same PTS differently.
   if(comparable>=next.shot.end&&(Number.isFinite(next.lastFrame)||video.currentTime>=next.shot.end)){leave(true);return}
   if(comparable>=next.shot.start&&comparable<next.shot.end)present(next,Math.max(next.shot.start,time));
  }
  watchFrame(next);
 });
}
function enter(next){
 if(!next||owner?.surface===next.surface||busy||videoLoading||!sourceFile||!video.requestVideoFrameCallback)return;
 leave();clearMainFrame();window.pianlalaStopTransport();owner=next;
 next.source=sourceFile;next.previousMuted=video.muted;
 const {shot,surface,index}=next;
 const slider=surface.closest('.shotRow,tr')?.querySelector(`.shotFrameTrack[data-shot-index="${index}"] input`);
 let time=positions.get(shot)??(shot.start+Number(slider?.value||0)/nativeFps);
 if(time>=shot.end-1.5/nativeFps)time=shot.start;
 video.currentTime=Math.max(shot.start,time);
 next.canvas=surface.querySelector('.hoverPlaybackCanvas');
 if(!next.canvas){next.canvas=document.createElement('canvas');next.canvas.className='hoverPlaybackCanvas';next.canvas.hidden=true;next.canvas.setAttribute('aria-hidden','true');surface.append(next.canvas)}
 surface.classList.add('hoverPlaying');
 // Muted hover is allowed before the first click by Chromium autoplay policy.
 // Restore the user's mute preference on leaving this preview session.
 watchFrame(next);watch(next);
 video.play().catch(error=>{
  if(owner!==next)return;
  if(error.name==='NotAllowedError'){video.muted=true;video.play().catch(()=>{if(owner===next){leave();toast('无法预览此镜头，请检查视频是否可播放')}})}
  else if(error.name!=='AbortError'){leave();toast('镜头预览失败：'+error.message)}
 });
}
video.addEventListener('ended',()=>leave(true));
video.addEventListener('play',()=>{if(!owner)clearMainFrame()});
video.addEventListener('seeking',()=>{if(!owner&&heldTime!==null&&Math.abs(video.currentTime-heldTime)>1e-6)clearMainFrame()});
video.addEventListener('emptied',()=>{leave();clearMainFrame()});
document.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const next=target(e.target);if(next&&!next.surface.contains(e.relatedTarget))enter(next)},true);
document.addEventListener('pointerout',e=>{if(owner?.surface.contains(e.target)&&!owner.surface.contains(e.relatedTarget))leave()},true);
// Horizontal mouse movement no longer seeks or pauses the hover player.
document.addEventListener('pointermove',e=>{if(target(e.target))e.stopImmediatePropagation()},true);
document.addEventListener('click',e=>{const next=target(e.target);if(!next||e.target.closest('button:not([data-play]):not([data-lap-play])'))return;e.preventDefault();e.stopImmediatePropagation();enter(next)},true);
document.addEventListener('input',e=>{const track=e.target.closest('.shotFrameTrack');if(track){const value=e.target.value;leave();e.target.value=value;const shot=shots[Number(track.dataset.shotIndex)];if(shot)positions.delete(shot)}},true);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave()});
window.addEventListener('blur',()=>leave());
const hide=document.createElement('style');hide.textContent=`
.framePlayOverlay,[data-play],[data-lap-play],.hoverPreviewOption{display:none!important}
.shotHoverPreview.hoverPlaying,.lapFramePreview.hoverPlaying{outline:2px solid var(--accent);outline-offset:2px}
.shotPreviewLine{display:none!important}`;document.head.append(hide);
hide.textContent+=' .shotHoverPreview,.lapFramePreview{position:relative}.hoverPlaybackCanvas,.hoverMainFrame{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;pointer-events:none;border-radius:inherit}.hoverMainFrame{z-index:1}.hoverMainFrame[hidden]{display:none}.shotCornerActions{z-index:4}';
})();
