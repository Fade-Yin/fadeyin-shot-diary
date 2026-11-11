const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),{execFileSync}=require('node:child_process');
function detector(main){
  const source=fs.readFileSync(main,'utf8'),ctx={};
  vm.runInNewContext(source.slice(source.indexOf('function localMaxima('),source.indexOf('function downsampleMetric(')),ctx);
  return ctx.localMaxima;
}
const detect=detector(path.join(__dirname,'../main.js'));
const make=(n,score,frameDifference)=>({time:Number((n/30).toFixed(6)),score,frameDifference});
const known=Array.from({length:600},(_,n)=>make(n,.008,.007));
for(const [n,s,d] of [[459,.756,.305],[487,.008,.020],[488,.102,.060],[489,.016,.054],[490,0,.054],[491,.0596,.031],[492,.067,.057],[493,.503,.254],[494,.0004,.0002],[504,.001,.0005],[505,.654,.257]])known[n]=make(n,s,d);
assert.deepEqual(Array.from(detect(known,36,.4,20,30)),[0,15.3,16.433333,16.833333,20]);
const single=[make(0,0,0),make(1,.8,.8),make(2,.9,.9),make(3,0,0)];
assert.deepEqual(Array.from(detect(single,36,1/30,.2,30)),[0,.033333,.066667,.2]);
console.log('PASS hard cut beats earlier motion peak, exact 12-frame gap, one-frame shots');
if(process.argv[2]){
  const source=process.argv[2],ffmpeg=process.env.PIANLALA_FFMPEG||'ffmpeg';
  const text=execFileSync(ffmpeg,['-v','error','-i',source,'-vf',"settb=AVTB,select='gte(scene,0)',signalstats,metadata=print:file=-",'-an','-f','null','-'],{encoding:'utf8',maxBuffer:32*1024*1024});
  const frames=[];
  let current;
  for(const l of text.split(/\r?\n/)){
    const t=l.match(/\bpts:\s*(-?\d+)\b/);if(t){current={time:+t[1]/1e6,score:0,frameDifference:0};frames.push(current)}
    const s=l.match(/lavfi\.scene_score=([\d.]+)/),d=l.match(/lavfi\.signalstats\.YDIF=([\d.]+)/);
    if(current&&s)current.score=+s[1];if(current&&d)current.frameDifference=+d[1]/255;
  }
  const cuts=detect(frames,36,.4,60.052,30);
  assert.ok(cuts.includes(16.433333)&&cuts.includes(16.833333)&&!cuts.includes(16.266667),JSON.stringify(cuts.filter(t=>t>15&&t<18)));
  if(process.argv[3]){
    const old=detector(process.argv[3])(frames,36,.4,60.052,30);
    console.log(JSON.stringify({oldShots:old.length-1,newShots:cuts.length-1,removed:old.filter(t=>!cuts.includes(t)),added:cuts.filter(t=>!old.includes(t))}));
  }
  console.log('PASS real source: expected first wide frame 493 and first close-up frame 505');
}
