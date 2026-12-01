/* Detection stays lightweight; whole-film metrics are an explicit separate job. */
(()=>{
'use strict';
const params=$('#macDetectionOptions'),sensitivity=$('#sensitivity'),minFrames=$('#minShot');
if(!params)return;
const fields=[...params.querySelectorAll(':scope > .field')];
const presets=document.createElement('div');presets.className='field detectionPresets';
presets.innerHTML='<label for="detectionPreset">检测灵敏度</label><select id="detectionPreset" class="select"><option value="22">保守</option><option value="36">标准</option><option value="52">灵敏</option><option value="custom">自定义</option></select><p class="detectionHint"></p>';
params.querySelector('header').after(presets);
const preset=presets.querySelector('select'),hint=presets.querySelector('p');
const secondsField=document.createElement('div');secondsField.className='field detectionSeconds';
secondsField.innerHTML='<label for="detectionSeconds">最短镜头时长</label><div class="frameInputs"><input class="select" id="detectionSeconds" type="number" min="1" max="100000" step="1" value="12"><span>帧</span></div><small id="detectionFrames"></small>';
presets.after(secondsField);const seconds=secondsField.querySelector('input');
const notice=document.createElement('p');notice.className='detectionHint';notice.textContent='重新检测时应用参数并复用扫描数据，操作可撤销。';params.append(notice);
const fps=()=>Number($('#fpsInput').value)||nativeFps||25;
function refreshOptions(custom=false){
 if(!custom)preset.value=['22','36','52'].includes(sensitivity.value)?sensitivity.value:'custom';
 fields.forEach(field=>field.classList.toggle('detectionAdvancedHidden',preset.value!=='custom'));
 // The original frame input remains the authoritative value and persistence format.
 minFrames.closest('.field')?.classList.add('detectionAdvancedHidden');
 seconds.value=minFrames.value;
 $('#detectionFrames').textContent=`原片 ${Number(fps().toFixed(3))} fps`;
 $('#senseText').textContent=Number(sensitivity.value)<28?'保守':Number(sensitivity.value)<46?'标准':'敏感';
 hint.textContent=preset.value==='22'?'减少运动、闪光引起的误切，可能漏掉细微切换。':preset.value==='36'?'平衡切换识别与误切，适合大多数视频。':preset.value==='52'?'识别较小的画面变化，可能产生更多切点。':'手动调整灵敏度；向右增加切点。';
}
preset.onchange=()=>{if(preset.value!=='custom')sensitivity.value=preset.value;refreshOptions(true);scheduleLapSave()};
sensitivity.addEventListener('input',()=>{preset.value='custom';refreshOptions(true);scheduleLapSave()});
seconds.onchange=()=>{if(!seconds.checkValidity())return;minFrames.value=seconds.value;updateFrameHint();refreshOptions(true);scheduleLapSave()};
const previousRestore=restoreStoredProject;
restoreStoredProject=async function(...args){
 // Preserve frame-based settings, including the existing 12-frame default.
 sensitivity.value='36';minFrames.value=12;
 await previousRestore.apply(this,args);refreshOptions();syncStatistics();
};
$('#fpsInput').addEventListener('input',()=>refreshOptions(true));
params.addEventListener('beforetoggle',e=>{if(e.newState==='open')refreshOptions(preset.value==='custom')});

const overview=document.querySelector('[data-panel="timeline"]'),metricTabs=overview.querySelector('.metricTabs');
const statistics=document.createElement('div');statistics.className='statisticsPrompt';
statistics.innerHTML='<div><b>全片统计</b><p>按需生成亮度、指纹与音频波形，不影响镜头检测。</p></div><button class="btn" type="button">分析全片</button>';
metricTabs.before(statistics);
const generate=statistics.querySelector('button'),status=statistics.querySelector('p');
const trackButton=document.createElement('button');trackButton.type='button';trackButton.className='btn generateWave';trackButton.textContent='生成音频波形';$('#trackMode .audioTrack').append(trackButton);
let statisticsBusy=false;
function ready(){return brightnessCurve.length>0&&colorCurve.length>0}
function syncStatistics(){
 const complete=ready();statistics.hidden=complete;
 generate.disabled=busy||videoLoading||!sourceFile||!desktopApi?.analyzeStatistics;
 trackButton.hidden=complete;trackButton.disabled=generate.disabled;
 for(const key of ['brightness','color','audio']){const tab=overview.querySelector(`[data-metric="${key}"]`);if(tab)tab.hidden=!complete}
 if(!complete&&['brightness','color','audio'].includes(overviewMetric)){overviewMetric='density';renderOverviewCurve()}
 if(!statisticsBusy)status.textContent=desktopApi?.analyzeStatistics?'按需生成亮度、指纹与音频波形，不影响镜头检测。':'全片统计请在最新版桌面应用中生成。';
}
async function generateStatistics(){
 if(busy||videoLoading||!sourceFile||!desktopApi?.analyzeStatistics)return;
 const key=lapStorageKey(),path=sourcePath;
 busy=true;cancelled=false;statisticsBusy=true;window.pianlalaStopTransport?.();
 $('#cancelBtn').classList.remove('hidden');generate.textContent='正在分析…';syncStatistics();
 try{
  const result=await desktopApi.analyzeStatistics({path});
  if(cancelled)throw new Error('__cancel__');
  if(key!==lapStorageKey()||path!==sourcePath)return;
  brightnessCurve=result.brightness||[];colorCurve=result.color||[];audioCurve=result.audio||[];
  overviewMetric='brightness';renderOverviewCurve();applyModeView();saveLapNotes();await projectWriteQueue;
  toast('全片统计已生成并保存');
 }catch(e){toast(cancelled||e.message==='__cancel__'?'已取消全片统计':'全片统计失败：'+e.message)}
 finally{busy=false;statisticsBusy=false;generate.textContent='分析全片';$('#cancelBtn').classList.add('hidden');if(cancelled)$('#progressWrap').classList.add('hidden');applyModeView();syncStatistics()}
}
generate.onclick=generateStatistics;trackButton.onclick=e=>{e.stopPropagation();generateStatistics()};
const priorProgress=setProgress;setProgress=function(p,label){priorProgress(p,label);if(statisticsBusy)status.textContent=`${label} ${Math.round(p)}%`};
const priorAnalyze=analyze;analyze=async function(...args){
 if(busy)return;
 if(!seconds.checkValidity())return toast('最短镜头时长必须为至少 1 帧的整数');
 const key=lapStorageKey(),metrics=[brightnessCurve,colorCurve,audioCurve];
 try{return await priorAnalyze.apply(this,args)}finally{
  // A cut edit does not invalidate source-derived metrics; detection itself creates none.
  if(key===lapStorageKey()){[brightnessCurve,colorCurve,audioCurve]=metrics;renderOverviewCurve();applyModeView();saveLapNotes()}
  syncStatistics();
 }
};
const oldView=applyModeView;applyModeView=function(...args){const result=oldView.apply(this,args);syncStatistics();return result};
const style=document.createElement('style');style.textContent=`
html[data-design=mac] .detectionAdvancedHidden{display:none!important}
#macDetectionOptions .field{margin:12px 0}
#macDetectionOptions .detectionPresets,#macDetectionOptions .detectionSeconds{display:grid;grid-template-columns:minmax(0,1fr) 132px;gap:10px;align-items:center}
#macDetectionOptions .detectionHint,#detectionFrames{grid-column:1/-1;margin:0;color:var(--muted);font-size:12px;line-height:1.6}
#macDetectionOptions select,#detectionSeconds{width:100%;min-width:0}
#macDetectionOptions select{color-scheme:light dark}#macDetectionOptions option{background:var(--panel);color:var(--text)}
.statisticsPrompt{display:flex;align-items:center;gap:12px;padding:12px;border-bottom:1px solid var(--line);font-size:12px}
.statisticsPrompt p{margin:4px 0 0;color:var(--muted);line-height:1.5}.statisticsPrompt .btn{margin-left:auto;white-space:nowrap}
.generateWave{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2}
.statisticsPrompt[hidden],.generateWave[hidden],[data-metric][hidden]{display:none!important}
`;document.head.append(style);refreshOptions();syncStatistics();
})();
