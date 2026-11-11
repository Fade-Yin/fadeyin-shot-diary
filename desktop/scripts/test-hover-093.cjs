const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const wrap={append(c){this.canvas=c}},videoEvents={};
const events={},frames=new Map(),decoded=new Map(),draws=[];let serial=0;
const shots=[{start:0,end:5},{start:5,end:10}],sliders=[{value:'0'},{value:'0'}];
const surfaces=shots.map((s,i)=>({isConnected:true,classList:{add(){},remove(){}},contains(n){return n===this},closest(){return {querySelector(){return sliders[i]}}},querySelector(sel){return sel.includes('[data-play]')?{dataset:{play:String(i)}}:this.canvas||null},append(c){this.canvas=c}}));
const nodes=surfaces.map(surface=>({closest(sel){return sel.includes('.shotHoverPreview')?surface:null}}));
const video={currentTime:0,readyState:2,seeking:false,videoWidth:1920,videoHeight:1080,muted:false,paused:true,closest(){return wrap},addEventListener(k,fn){videoEvents[k]=fn},requestVideoFrameCallback(fn){decoded.set(++serial,fn);return serial},cancelVideoFrameCallback(id){decoded.delete(id)},play(){this.paused=false;return Promise.resolve()},pause(){this.paused=true}};
const context={shots,sourceFile:{},busy:false,videoLoading:false,nativeFps:25,video,activeEnd:null,frameFmt:String,toast:assert.fail,requestAnimationFrame(fn){frames.set(++serial,fn);return serial},cancelAnimationFrame(id){frames.delete(id)},window:{addEventListener(){},pianlalaStopTransport(){video.pause();context.activeEnd=null}},document:{addEventListener(k,fn){events[k]=fn},querySelectorAll(sel){const i=Number(sel.match(/="(\d+)"/)[1]);return [{querySelector(s){return s==='input'?sliders[i]:{textContent:''}}}]},createElement(){const c={setAttribute(){},getContext(){return {drawImage(from){c.frame=from===video?video.decodedTime:from.frame;if(from===video)draws.push(c.frame)}}}};return c},head:{append(){}}}};
vm.runInNewContext(fs.readFileSync('ui/hover-playback.js','utf8'),context);
function over(i){events.pointerover({target:nodes[i],relatedTarget:null,pointerType:'mouse'})}
function out(i){events.pointerout({target:surfaces[i],relatedTarget:null})}
function present(time,clock=time){const [id,fn]=decoded.entries().next().value;decoded.delete(id);video.currentTime=clock;video.decodedTime=time;fn(0,{mediaTime:time})}
over(0);assert.equal(video.paused,false);present(1.2);out(0);assert.equal(video.paused,true);assert.equal(sliders[0].value,30);
over(0);assert.equal(video.currentTime,1.2);assert.equal(video.paused,false);
const stale=decoded.values().next().value;
out(0);over(1);assert.equal(video.currentTime,5);stale(0,{mediaTime:1.24});present(4.96,5.01);assert.deepEqual(draws,[1.2]);present(6.4);out(1);assert.equal(sliders[1].value,35);
over(0);present(4.96);present(5,4.98);assert.equal(video.paused,true);assert.equal(video.currentTime,4.96);
assert.deepEqual(draws,[1.2,6.4,4.96]);assert.equal(sliders[0].value,124);
assert.equal(wrap.canvas.hidden,false);assert.equal(wrap.canvas.frame,4.96);
videoEvents.seeking();assert.equal(wrap.canvas.hidden,false,'internal stop seek keeps the held frame');
video.currentTime=2;videoEvents.seeking();assert.equal(wrap.canvas.hidden,true,'manual seek dismisses the held frame');
over(1);present(9.96);present(9.9999996,9.98);assert.equal(video.paused,true);assert.equal(draws.at(-1),9.96);
assert.equal(wrap.canvas.frame,9.96);assert.equal(wrap.canvas.hidden,false);
videoEvents.play();assert.equal(wrap.canvas.hidden,true,'manual play dismisses the held frame');
assert.equal(frames.size,0);assert.equal(decoded.size,0);
console.log('PASS decoded PTS gate, stale callback rejection, exact and rounded cut edges, last valid frame, progress and cleanup');
