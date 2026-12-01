// HTTP por bloques hacia Node, WebSocket persistente Node -> Gemini.
// MediaRecorder se mantiene en paralelo como respaldo, sin pedir repetir la voz.
const encode=buffer=>{const a=new Uint8Array(buffer);let s='';for(const b of a)s+=String.fromCharCode(b);return btoa(s)};
export function startLiveCapture(ctx,stream,lang,{fetcher=globalThis.fetch}={}){
 let markAttached;const attached=new Promise(r=>{markAttached=r});
 let id,node,source,gain,ended=false,failed=false,disposed=false,pending=0,chain=Promise.resolve(),batches=[],count=0;
 const request=async(action,body)=>{const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),action==='finish'?6500:4000);try{const r=await fetcher('/api/voice/live/'+action,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),signal:controller.signal});const data=await r.json();if(!r.ok||data.error)throw Error(data.error||'VOICE_LIVE_UNAVAILABLE');return data;}finally{clearTimeout(timer)}};
 const dispose=()=>{if(disposed)return;disposed=true;try{source?.disconnect();node?.disconnect();gain?.disconnect()}catch{}};
 const cancelRemote=()=>{if(id)void request('cancel',{id}).catch(()=>{})};
 const flush=()=>{if(!count||failed||!id)return;const bytes=new Uint8Array(count);let pos=0;for(const b of batches){bytes.set(new Uint8Array(b),pos);pos+=b.byteLength}batches=[];count=0;if(pending>=8){failed=true;cancelRemote();return}pending++;chain=chain.then(async()=>{if(!failed)await request('chunk',{id,audio:encode(bytes.buffer)})}).catch(()=>{failed=true;cancelRemote()}).finally(()=>pending--);};
 const ready=(async()=>{try{
  if(!ctx?.audioWorklet||!globalThis.AudioWorkletNode||ctx.sampleRate<16000)throw Error('Live not supported');
  // Abrir conexión y configurar captura en paralelo. Si llegan muestras antes de
  // setup, se mantienen unos bloques en memoria y se envían al obtener id.
  const session=request('start',{lang}).then(r=>{id=r.id;if(failed)cancelRemote();else flush();}).catch(()=>{failed=true;});
  await ctx.audioWorklet.addModule('/voice-pcm-worklet.js');if(ended){markAttached(false);await session;return;}
  source=ctx.createMediaStreamSource(stream);node=new AudioWorkletNode(ctx,'voice-pcm');gain=ctx.createGain();gain.gain.value=0;source.connect(node);node.connect(gain);gain.connect(ctx.destination);
  node.port.onmessage=e=>{if(ended||failed)return;batches.push(e.data);count+=e.data.byteLength;if(count>32000&&!id){failed=true;cancelRemote();return}if(count>=6400)flush()};
  markAttached(true);await session;
 }catch{failed=true;markAttached(false);cancelRemote();dispose()}})();
 return {attached,async finish(){ended=true;await ready;flush();dispose();await chain;if(failed||!id){cancelRemote();return null}try{return await request('finish',{id})}catch{cancelRemote();return null}},cancel(){ended=true;failed=true;dispose();cancelRemote()},ready};
}
export async function liveOrRest(live,blob,lang,signal,rest){
 let data=null,timer,resolveAbort;const aborted=new Promise(r=>{resolveAbort=r});const abort=()=>{live?.cancel?.();resolveAbort(null)};
 signal?.addEventListener('abort',abort,{once:true});try{if(signal?.aborted)abort();else if(live){data=await Promise.race([Promise.resolve().then(()=>live.finish()),new Promise(r=>{timer=setTimeout(()=>{live.cancel?.();r(null)},900)}),aborted]);}}catch{live?.cancel?.()}finally{clearTimeout(timer);signal?.removeEventListener('abort',abort)}
 if(signal?.aborted)throw new DOMException('Aborted','AbortError');
 if(data?.text?.trim()&&data.lang===lang){console.info('[voice:timing]',{transport:'live',model:data.model,finalizeMs:data.finalizeMs,totalMs:data.totalMs});return data;}
 console.info('[voice:timing]',{transport:'rest-fallback',lang});return rest(blob,lang,signal);
}
