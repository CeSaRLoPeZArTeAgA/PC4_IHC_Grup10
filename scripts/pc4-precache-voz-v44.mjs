// PC4-VOZ-NATURAL-V44: generar exclusivamente instrucciones estáticas, antes de las pruebas con usuarios.
import {readFile,writeFile,rename,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {prepareStaticVoice,staticVoiceTexts,voiceAssetKey} from '../voice-service.mjs';
const args=process.argv.slice(2),langArg=args.find(a=>a.startsWith('--lang='))?.split('=')[1];
if(langArg&&!['es','qu'].includes(langArg))throw Error('Idioma inválido');
const preferred=args.includes('--gemini')?'gemini':'mms';
let total=0,ok=0;
for(const lang of langArg?[langArg]:['es','qu']){
 const dir=path.resolve('voice-assets','neural-cache',lang);await mkdir(dir,{recursive:true});const meta=path.join(dir,'neural-generated.json');let state={};try{state=JSON.parse(await readFile(meta,'utf8'))}catch{}
 const texts=args.includes('--muestra')?[lang==='es'?'¿Qué molestia sientes?':'¿Imaynanmi nanasunki?']:staticVoiceTexts(lang);total+=texts.length;
 for(const [i,text] of texts.entries()){
  try{const result=await prepareStaticVoice(lang,text,lang==='qu'?'mms':preferred);if(!result.audio)throw Error(result.error||'Sin audio');
   const filename=voiceAssetKey(lang,text)+'.wav',target=path.join(dir,filename),wav=Buffer.from(result.audio,'base64');
   if(!['neural-static-es','neural-static-qu','validated-recording'].includes(result.source)){
    await writeFile(target+'.tmp',wav);await rename(target+'.tmp',target);state[filename]={model:result.source==='gemini'?(process.env.GEMINI_TTS_MODEL||'gemini-2.5-flash-preview-tts'):'facebook/mms-tts-'+(lang==='es'?'spa':'quz'),voice:result.source==='gemini'?(process.env.GEMINI_TTS_VOICE||'Kore'):'MMS',sha256:createHash('sha256').update(wav).digest('hex')};await writeFile(meta+'.tmp',JSON.stringify(state,null,2)+'\n');await rename(meta+'.tmp',meta);
   }
   ok++;console.log(lang+' ['+(i+1)+'/'+texts.length+'] '+result.source+' '+text);
  }catch(e){console.error(lang+' '+text+': '+e.message);}
 }
}
console.log('Instrucciones disponibles: '+ok+'/'+total);if(ok!==total)process.exitCode=1;
