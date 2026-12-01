// FEDViz — core/upload.js
async function recordingFingerprint(raw){
 // Ignore BOM, newline style, and trailing blank lines, but retain every CSV field and its order.
 const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 try{
  const subtle=globalThis.crypto?.subtle;
  if(subtle){
   const digest=await subtle.digest('SHA-256',new TextEncoder().encode(text));
   return 'sha256:'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
 }catch{}
 // Still compare exact content when Web Crypto is unavailable (for example, an offline copy).
 return 'text:'+text;
}
function folderRecordingFiles(list){return Array.from(list).filter(file=>/\.csv$/i.test(file.name)&&!(file.webkitRelativePath||file.name).split('/').some(part=>part==='__MACOSX'||part.startsWith('.')))}
function recordingUploadPath(file){return file.webkitRelativePath||file.name}
let loadedSources=[];
let uploadWarnings=[];

let importingFED=false,scanningFED=false,importCancelled=false;
function importInProgress(){return importingFED||scanningFED}
function lockImportControls(active){for(const id of ['fileInput','keyInput','clearBtn','loadSampleData','loadLastDataset','loadSession','vizInput','forgetLastDataset','resetKey','addColumn','saveSession']){const el=$(id);if(!el)continue;if(active){if(!el.hasAttribute('data-fed-import-lock')){el.dataset.fedImportLock=String(el.disabled);el.disabled=true}}else if(el.hasAttribute('data-fed-import-lock')){el.disabled=el.dataset.fedImportLock==='true';delete el.dataset.fedImportLock}}}
function checkImportCancelled(){if(importCancelled){const e=new Error('Import cancelled');e.name='AbortError';throw e}}
function setImportCancellable(active){$('cancelFEDUpload').hidden=!active;$('cancelFEDUpload').disabled=false}
function cancelFEDImport(){importCancelled=true;$('cancelFEDUpload').disabled=true;uploadProgress('Cancelling import…','Stopping after the current operation')}
const uploadYield=()=>new Promise(resolve=>setTimeout(resolve,0));
function uploadProgress(status,detail='',done=null,total=1){
 const panel=$('fedUploadProgress'),meter=$('fedUploadMeter');panel.hidden=false;
 $('fedUploadStatus').textContent=status;$('fedUploadDetail').textContent=detail;
 meter.max=Math.max(1,total);if(done===null)meter.removeAttribute('value');else meter.value=done;
}
async function load(list,continuingDrop=false){
 if(datasetBusy||importingFED||scanningFED&&!continuingDrop)return;if(demoMode){alert('Clear the synthetic sample before loading recordings.');return}
 if(!continuingDrop)importCancelled=false;importingFED=true;lockImportControls(true);setImportCancellable(true);
 let pending=[],sources=[],jobs=[],done=0,skipped=0;const previousWarnings=uploadWarnings,logStart=logs.length;uploadWarnings=[];
 const names=new Set(files.map(f=>f.name));
 try{
  uploadProgress('Preparing import…',list.length+' selected files or archives');await uploadYield();checkImportCancelled();
  for(let i=0;i<list.length;i++){
   const file=list[i];uploadProgress('Scanning files…',(i+1)+' / '+list.length+' · '+file.name,i,list.length);await uploadYield();checkImportCancelled();
   try{
    if(/\.zip$/i.test(file.name)){
     const z=await JSZip.loadAsync(file.originalFile||file),csv=Object.values(z.files).filter(item=>!item.dir&&/\.csv$/i.test(item.name)&&!item.name.includes('__MACOSX'));
     checkImportCancelled();if(!csv.length)throw Error('No CSV recordings found in ZIP');
     for(const item of csv)jobs.push({file,name:recordingUploadPath(file)+'/'+item.name,read:()=>item.async('string')});
    }else if(/\.csv$/i.test(file.name))jobs.push({file,name:recordingUploadPath(file),read:()=>file.text()});
    else throw Error('Unsupported recording file; choose a FED CSV or ZIP');
   }catch(e){if(e.name==='AbortError')throw e;logs.push(file.name+' · '+e.message);uploadWarnings.push(file.name+' — '+e.message)}
  }
  const acceptedSources=new Set();
  for(const job of jobs){
   uploadProgress('Importing recordings · '+done+' / '+jobs.length,job.name,done,jobs.length);await uploadYield();checkImportCancelled();
   try{
    if(names.has(job.name))throw Error('already loaded');
    const txt=await job.read();checkImportCancelled();const f=parse(job.name,txt);f.contentFingerprint=await recordingFingerprint(txt);checkImportCancelled();
    if(names.has(job.name))throw Error('already loaded');names.add(job.name);pending.push(f);acceptedSources.add(job.file);
   }catch(e){if(e.name==='AbortError')throw e;skipped++;logs.push(job.name+' · '+e.message);if(e.message!=='already loaded')uploadWarnings.push(job.name+' — '+e.message)}
   done++;
  }
  await uploadYield();checkImportCancelled();setImportCancellable(false);
  sources=[...acceptedSources].map(file=>file.webkitRelativePath||file.name);
  files.push(...pending);
  if(key.length){
   let n=0;const all=files.length,added=new Set(pending);
   for(const f of files){
    uploadProgress('Matching metadata · '+n+' / '+all,f.name,n,all);await uploadYield();
    if(added.has(f)){match(f,files);calc(f)}
    else if(f.status==='Matched'&&keyMatches(f,key,files)===null){f.meta={...f.baseMeta};f.status='Ambiguous';calc(f)}
    n++;
   }
  }
  loadedSources.push(...sources);uploadProgress('Updating analysis…',pending.length+' new recordings loaded');await uploadYield();render();
  if(pending.length){uploadProgress('Saving dataset locally…','Keeping recordings available in this browser');await uploadYield();await rememberDataset()}
  uploadProgress('Import complete',pending.length+' recordings loaded'+(skipped?' · '+skipped+' skipped':'')+(uploadWarnings.length?' · '+uploadWarnings.length+' warnings':''),1,1);
 }catch(e){if(e.name==='AbortError'){uploadWarnings=previousWarnings;logs.length=logStart;uploadProgress('Import cancelled','No new recordings added. Previously loaded data retained.',0,1)}else{uploadProgress('Import interrupted',e.message);console.error(e);render()}}
 finally{importingFED=false;setImportCancellable(false);if(!scanningFED){lockImportControls(false);render();if(typeof updateDatasetButtons==='function')updateDatasetButtons()}}
}
// Capture directory entries synchronously during the drop event; read every batch of children.
async function droppedRecordingFiles(transfer){
 const items=Array.from(transfer.items||[]).filter(i=>i.kind==='file');
 const entries=items.map(i=>({entry:i.webkitGetAsEntry?.()||null,file:i.getAsFile()}));
 const fallback=Array.from(transfer.files||[]),out=[];
 const allowed=p=>/\.(csv|zip)$/i.test(p)&&!p.split('/').some(v=>v==='__MACOSX'||v.startsWith('.'));
 function add(file,path){if(file&&allowed(path))out.push({name:file.name,webkitRelativePath:path===file.name?'':path,text:()=>file.text(),arrayBuffer:()=>file.arrayBuffer(),originalFile:file})}
 async function walk(entry,path){checkImportCancelled();if(entry.name.startsWith('.')||entry.name==='__MACOSX')return;const full=path?path+'/'+entry.name:entry.name;if(entry.isFile){if(allowed(full))add(await new Promise((ok,fail)=>entry.file(ok,fail)),full);return}if(entry.isDirectory){const reader=entry.createReader();while(true){checkImportCancelled();const batch=await new Promise((ok,fail)=>reader.readEntries(ok,fail));checkImportCancelled();if(!batch.length)break;for(const child of batch)await walk(child,full)}}}
 if(entries.some(x=>x.entry)){for(const x of entries){if(x.entry)await walk(x.entry,'');else if(x.file)add(x.file,x.file.name)}}else for(const file of fallback)add(file,file.webkitRelativePath||file.name);
 checkImportCancelled();return out;
}
