// FEDViz — bootstrap.js
{const dialog=$('metricDefinitionsDialog');let backdropDown=false;const outside=e=>{const r=dialog.getBoundingClientRect();return e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)};dialog.addEventListener('pointerdown',e=>{backdropDown=outside(e)});dialog.addEventListener('click',e=>{if(backdropDown&&outside(e))dialog.close();backdropDown=false});}
bind('runValidation',showValidation);
bind('saveSession',saveVizSession);
bind('loadSession',()=>$('vizInput').click());
$('vizInput').onchange=async e=>{const f=e.target.files[0];e.target.value='';await loadVizSession(f)};

$('uploadAbsoluteTime').onchange=()=>{savePreferences();uploadPelletPreview()};
restorePreferences();
bind('betaTesting',()=>{betaTestingEnabled=!betaTestingEnabled;$('betaTesting').setAttribute('aria-pressed',String(betaTestingEnabled));$('betaTesting').textContent=betaTestingEnabled?'Beta features: on':'Beta features';render()});
bind('resetSettings',resetPreferences);
// Save analysis preferences separately from the last-dataset cache.
for(const event of ['change','input','click'])document.addEventListener(event,e=>{
 if(e.target instanceof HTMLInputElement||e.target instanceof HTMLSelectElement){if(e.target.type!=='file')queueMicrotask(savePreferences)}
});
window.addEventListener('pagehide',savePreferences);
render();

