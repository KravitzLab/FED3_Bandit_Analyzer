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
async function load(list){if(datasetBusy)return;if(demoMode){alert('Clear the synthetic sample before loading recordings.');return}let pending=[],sources=[];uploadWarnings=[];async function add(name,txt){try{if([...files,...pending].some(f=>f.name===name))throw Error('already loaded');let f=parse(name,txt);f.contentFingerprint=await recordingFingerprint(txt);if(files.some(other=>other.name===name))throw Error('already loaded');pending.push(f)}catch(e){logs.push(name+' · '+e.message);if(e.message!=='already loaded')uploadWarnings.push(name+' — '+e.message)}}for(let file of list){try{const before=pending.length;if(/\.zip$/i.test(file.name)){let z=await JSZip.loadAsync(file),csv=Object.values(z.files).filter(item=>!item.dir&&/\.csv$/i.test(item.name)&&!item.name.includes('__MACOSX'));if(!csv.length)throw Error('No CSV recordings found in ZIP');for(let item of csv)await add(item.name,await item.async('string'))}else if(/\.csv$/i.test(file.name))await add(recordingUploadPath(file),await file.text());else throw Error('Unsupported recording file; choose a FED CSV or ZIP');if(pending.length>before)sources.push(file.webkitRelativePath||file.name)}catch(e){logs.push(file.name+' · '+e.message);uploadWarnings.push(file.name+' — '+e.message)}}files.push(...pending);if(key.length){for(const f of pending){match(f,files);calc(f)}for(const f of files){if(pending.includes(f)||f.status!=='Matched')continue;const hits=keyMatches(f,key,files);if(hits===null){f.meta={...f.baseMeta};f.status='Ambiguous';calc(f)}}}loadedSources.push(...sources);render();if(pending.length)await rememberDataset()}
