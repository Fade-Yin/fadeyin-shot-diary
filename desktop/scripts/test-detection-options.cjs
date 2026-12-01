const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync(require('node:path').join(__dirname,'../main.js'),'utf8');
let scans=0,audios=0,barcodes=0,thumbs=0,mtime=1,fail=false;
const frames=Array.from({length:120},(_,i)=>({time:i/30,score:i===60?.6:.001,frameDifference:i===60?.6:.001,brightness:.5}));
const ctx={fs:{statSync:()=>({size:100,mtimeMs:mtime,ctimeMs:1}),existsSync:()=>true},cancelled:false,
videoFile:p=>p,probeVideo:async()=>({fps:30,duration:4}),sendProgress(){},
scanScenes:async()=>{scans++;return {frames,brightness:[{t:0,v:.5}]}},
scanAudio:async()=>{audios++;if(fail)throw Error('__cancel__');return [{t:0,v:.3}]},
scanBarcode:async()=>{barcodes++;return [{t:0,rgb:[1,2,3]}]},
thumbnail:async()=>{thumbs++;return 'image'},downsampleMetric:()=>[{t:0,v:.5}]};
vm.createContext(ctx);
vm.runInContext(source.slice(source.indexOf('function localMaxima('),source.indexOf('function downsampleMetric(')),ctx);
vm.runInContext(source.slice(source.indexOf('async function mapLimit('),source.indexOf('async function splitVideo(')),ctx);
(async()=>{
 const options={path:'sample.mp4',sensitivity:36,minFrames:12};
 const first=await ctx.analyzeVideo(null,options);assert.equal(first.shots.length,2);assert.equal(first.audio,undefined);
 assert.equal(scans,1);assert.equal(audios,0);assert.equal(barcodes,0);assert.equal(thumbs,2);
 await ctx.analyzeVideo(null,{...options,sensitivity:22});assert.equal(scans,1);assert.equal(thumbs,2);
 await ctx.analyzeStatistics(null,options);assert.equal(audios,1);assert.equal(barcodes,1);assert.equal(scans,1);
 await ctx.analyzeStatistics(null,options);assert.equal(audios,1);
 mtime++;await ctx.analyzeVideo(null,options);assert.equal(scans,2);assert.equal(thumbs,4);
 fail=true;await assert.rejects(ctx.analyzeStatistics(null,options),/__cancel__/);fail=false;
 await ctx.analyzeStatistics(null,options);assert.equal(audios,3);assert.equal(barcodes,2);
 await ctx.analyzeVideo(null,{...options,path:'different.mp4'});assert.equal(scans,3);
 console.log('PASS detection skips statistics; scan/thumbnail reuse; file/path invalidation; statistics cache; cancelled job retry');
})().catch(e=>{console.error(e);process.exitCode=1});
