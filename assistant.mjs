// Adaptación del motor de intents y modos de Lab11 a la PWA unificada.
// Uso académico: registra relatos, nunca emite diagnósticos ni clasifica urgencia clínica.
// Tarea 1 (Lec-LAB 11): la personalidad graduable de seis ejes define el estilo de cada turno,
// tanto en las frases locales (sin clave de API) como en el prompt enviado al LLM.
import crypto from 'node:crypto';
// PC4-ANATOMIA-V42
import {canonicalRegion,regionName,detectAnatomy,resolveAnatomy,anatomyMessage,anatomyConflict} from './public/voice-anatomy.js';
import {normalizePersonality,presetKey,matchPreset,buildPersonalityPrompt,localGreeting,localQuestion,localTurn} from './public/personality.js';

const sessions=new Map();
const questionsQu=['¿Imaynanmi nanasunki?','¿Hayk’aqmantataq chay nanay qallarin?','¿Pisi, chawpi icha sinchitachu nanasunki?','¿Huk nanaykunapas kachkanchu?'];
const keys=['motivo','inicio','intensidad','adicionales'];
const clean=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'');
const patterns={
 alarm:/no puedo respirar|me falta el aire|me estoy ahogando|dolor (?:muy |fuerte |intenso )?(?:en el pecho|de pecho)|convulsion|perdi el conocimiento|sangrado abundante|hemorragia|quiero suicidarme|me quiero matar/i,
 explain:/no entiendo|no comprendo|que significa|explicame|mas simple|no se que responder/i,
 distress:/tengo miedo|estoy nervios|me preocupa|estoy angustiad|estoy asustad/i,
 hurry:/tengo prisa|rapido por favor|no tengo tiempo|contesta rapido/i,
 reset:/ya estoy tranquil|ahora entiendo|ya comprendo|sin prisa/i,
 complex:/por que|podria ser|deberia|tratamiento|medicamento|recomiendas|diferencia/i
};
const safety='Registra información declarada para pre-triaje simulado. No diagnostiques, no indiques medicamentos, dosis ni tratamientos, ni asignes una prioridad clínica. Una señal de peligro exige atención humana urgente. Haz una pregunta a la vez. No inventes datos.';
const warning={es:'Lo descrito podría requerir atención urgente. Detén esta entrevista y busca ayuda médica inmediata. En Perú puedes llamar al SAMU 106.',qu:'Chay nisqaykiqa usqhay yanapayta munanman. Kunan pacha hampiq yanapayninta maskhay. Perú suyupi SAMU 106 yupayman waqyay.'};

// Ejes explícitos > preset elegido > preset por defecto (Acompañante).
function applyPersonality(s,persona,personality){
  if(personality&&typeof personality==='object'){s.personality=normalizePersonality(personality,persona||s.persona);s.persona=matchPreset(s.personality);}
  else if(persona){s.persona=presetKey(persona);s.personality=normalizePersonality(null,s.persona);}
}
const usted=s=>s.personality.formalidad>=7;
const question=(s,i)=>s.lang==='qu'?questionsQu[i]:localQuestion(s.personality,i);

export function newSession(lang='es',persona,personality,patient=null){
  const id=crypto.randomUUID();
  const s={id,lang:lang==='qu'?'qu':'es',persona:presetKey(persona),personality:null,slots:{},region:'',regionSource:'',regionCandidates:[],index:0,mode:'rutina',history:[],ended:false,confirmed:false,caseCode:null,patient:patient&&typeof patient==='object'?{dni:String(patient.dni||''),nombre:String(patient.nombre||'')}:null};
  s.personality=normalizePersonality(null,s.persona);
  applyPersonality(s,persona,personality);
  sessions.set(id,s);
  const reply=s.lang==='qu'?'Allin p’unchay. TriageVoz Rural kani. ¿Imaynanmi nanasunki?':localGreeting(s.personality);
  s.history.push({role:'assistant',text:reply});return output(s,reply,'inicio');
}
function output(s,reply,route){return {session:s.id,reply,route,mode:s.mode,slots:{...s.slots},region:s.region,regionSource:s.regionSource,regionCandidates:[...s.regionCandidates],index:s.index,complete:s.index===4,ended:s.ended,lang:s.lang,persona:s.persona,personality:{...s.personality}};}

// PC4: validación conservadora y terminología clínica descriptiva, sin diagnóstico.
function clinicalAnswer(index,original,lang){
 const raw=original.trim().replace(/[.!?]+$/,'');const t=clean(raw);
 if(lang==='qu')return /^(ari|mana|allinmi|sulpayki|gracias|si|no)$/.test(t)&&index!==3?null:raw;
 if(/^(?:muchas gracias|gracias|de nada|ok|okay|bien|si|claro|correcto|entendido|aj[aá]|buenos dias|hola)$/.test(t))return null;
 if(index===0){
  if(/^(?:no|nada|no se|tengo sintomas|me siento mal|estoy mal|me duele|dolor|molestia|tengo dolor)$/.test(t))return null;
  const terms={'dolor de cabeza':'Cefalea referida','me duele la cabeza':'Cefalea referida','dolor de garganta':'Dolor faríngeo referido','me duele la garganta':'Dolor faríngeo referido','dolor de barriga':'Dolor abdominal referido','dolor de estomago':'Dolor abdominal referido','me duele el estomago':'Dolor abdominal referido','tos':'Tos referida','fiebre':'Fiebre referida (sin medición informada)','mareo':'Mareo referido','mareos':'Mareos referidos'};
  return terms[t]||raw;
 }
 if(index===1){if(/^(?:no se|no recuerdo|desconozco)$/.test(t))return 'Tiempo de evolución no precisado';if(/^(?:hace |desde )?[0-9]+$/.test(t)||!/\b(?:hoy|ayer|anteayer|hora[s]?|dia[s]?|semana[s]?|mes(?:es)?|ano[s]?|manana|noche|tarde|momento|recien|anoche)\b/.test(t))return null;return raw;}
 if(index===2){const m=t.match(/^(?:(?:es|esta|dolor|molestia|intensidad)\s+)*(leve|moderad[oa]|fuerte|intens[oa]|sever[oa])$/);if(m)return /leve/.test(m[1])?'Leve':/moderad/.test(m[1])?'Moderada':'Intensa';if(/^(no se|no puedo precisar)$/.test(t))return 'No precisada';return null;}
 if(/^(no|ninguno|ninguna|ningun sintoma|no tengo mas sintomas|no tengo otros sintomas|sin otros sintomas|nada mas)$/.test(t))return 'No refiere otros síntomas';
 if(/^(?:tengo |si tengo |hay |tengo otros |tengo mas )?(?:mas |otros )?sintomas$/.test(t)||/^(si tengo|si hay|no se|tengo mas|tengo otros)$/.test(t))return null;
 return raw;
}
function clinicalNarrative(s){const a=s.slots;return ['Motivo de consulta: '+(a.motivo||'No precisado'),'Tiempo de evolución referido: '+(a.inicio||'No precisado'),'Intensidad referida: '+(a.intensidad||'No precisada'),'Síntomas asociados: '+(a.adicionales||'No precisados')].map(v=>v.replace(/[.]+$/,'')).join('. ')+'.';}

function updateRegionFromText(s,text){
 const found=detectAnatomy(text),result=resolveAnatomy({region:s.region,source:s.regionSource,text,index:s.index});
 if(found.candidates.length){s.region=result.region;s.regionSource=result.source;s.regionCandidates=result.candidates;}
 return result;
}
function regionReply(s){const rest=s.index>=4?summary(s)+(s.lang==='qu'?' ¿Allinchu?':' ¿Es correcta la información?'):(question(s,s.index)||'');return anatomyMessage('ack',s.region,s.lang)+' '+rest;}
export async function replyTo({session,text,lang,persona,personality,provider='groq',consent=false,region,regionOnly=false,languageOnly=false}){
  let s=sessions.get(session);if(!s)return newSession(lang,persona,personality);
  if(lang==='qu'||lang==='es')s.lang=lang;
  applyPersonality(s,persona,personality);
  // PC4-VOZ-NATURAL-V44: consultar la pregunta en el idioma nuevo sin consumir el turno.
  if(languageOnly===true){
    const message=s.ended?(s.mode==='alarma'?warning[s.lang]:(s.lang==='qu'?'Triajeqa tukusqañam.':'La entrevista ha terminado.')):s.confirmed||s.caseCode?(s.lang==='qu'?'Triajeqa tukusqañam.':'La entrevista ha terminado.'):s.index>=4?(s.lang==='qu'?'¿Allinchu? «Ari» utaq «Mana» niy.':'¿Es correcta la información? Responde sí o no.'):question(s,s.index);
    return output(s,message,'idioma_actualizado');
  }
  if(regionOnly===true){
    if(s.ended||s.confirmed||s.caseCode)return output(s,s.lang==='qu'?'Triajeqa tukusqañam.':'La entrevista ha terminado.','region_bloqueada');
    if(region!==''&&!canonicalRegion(region))return output(s,s.lang==='qu'?'Allin kitita akllay.':'Selecciona una región válida.','region_invalida');
    s.region=canonicalRegion(region);s.regionSource='manual';s.regionCandidates=[];
    s.history.push({role:'patient',text:anatomyMessage('selected',s.region,s.lang)});
    return end(s,regionReply(s),'region_actualizada');
  }
  const original=String(text||'').trim().slice(0,1500);if(!original)return output(s,s.lang==='qu'?'Ama hina kaychu, yapamanta rimay.':(usted(s)?'No le escuché. Por favor, repita o escriba.':'No te escuché. Por favor, repite o escribe.'), 'intencion');
  const t=clean(original);
  s.history.push({role:'patient',text:original});
  if(patterns.alarm.test(t)&&!/no tengo|sin dolor|niego|no presento/.test(t)){if(!s.region&&s.index===0)updateRegionFromText(s,original);s.ended=true;s.mode='alarma';return end(s,warning[s.lang],'seguridad')}
  if(/^(reiniciar|empezar de nuevo|borrar conversacion)$/i.test(t))return newSession(s.lang,s.persona,s.personality,s.patient);
  if(s.ended)return end(s,warning[s.lang],'seguridad');
  if(patterns.explain.test(t)){s.mode='comprension';return end(s,s.lang==='qu'?'Allinmi. Aswan sut’ita tapusayki: '+questionsQu[s.index]:(usted(s)?'Le explicaré con palabras sencillas. Intensidad significa qué tan fuerte siente la molestia. ':'Te explicaré con palabras sencillas. Intensidad significa qué tan fuerte sientes la molestia. ')+(question(s,s.index)||'¿La información está correcta?'),'intent_contextual')}
  if(patterns.distress.test(t)){s.mode='contencion';return end(s,s.lang==='qu'?'Ama manchakuychu. Samaykuspa kutichiy. '+questionsQu[s.index]:(usted(s)?'Entiendo su preocupación. Responda a su ritmo. ':'Entiendo tu preocupación. Responde a tu ritmo. ')+(question(s,s.index)||''),'intent_contextual')}
  // Prisa: pregunta sin ejemplos, aunque la personalidad sea muy paciente.
  if(patterns.hurry.test(t)){s.mode='brevedad';return end(s,s.lang==='qu'?'Usqhaylla. '+(questionsQu[s.index]||''):'Iré al punto. '+(localQuestion({...s.personality,paciencia:0},s.index)||''),'intent_contextual')}
  if(patterns.reset.test(t))s.mode='rutina';
  if(/^(resumen|resumir|que dije|mis sintomas)$/i.test(t))return end(s,summary(s),'intent_resumen');
  if(/^(hola|buenos dias|buenas tardes)$/i.test(t))return end(s,question(s,s.index)||summary(s),'intent_saludo');
  // La corrección explícita de zona no responde la pregunta pendiente.
  const foundRegion=detectAnatomy(original);
  if(!s.confirmed&&s.index>0&&foundRegion.correction&&foundRegion.candidates.length){
    const resolved=updateRegionFromText(s,original);
    if(resolved.correction&&foundRegion.region)return end(s,regionReply(s),'region_actualizada');
    return end(s,(s.lang==='qu'?'Ama hina kaychu, huk kitita akllay. ':'Selecciona la región principal en la silueta. ')+(s.index>=4?summary(s):(question(s,s.index)||'')),'region_aclaracion');
  }
  if(s.index>=4){
    // PC4-CONFIRMACION-NATURAL-V2: acepta frases naturales ("sí, es correcto", "de acuerdo", "Ari, allinmi")
    // siempre que no contengan negaciones ni pedidos de corrección.
    const affirmative=/^(?:si|sip|ok|okay|vale|claro|correcto|exacto|perfecto|confirmo|confirmado|de acuerdo|asi es|esta bien|todo bien|todo esta bien|todo correcto|es correcto|esta correcto|ari|allinmi|chiqapmi|chiqap)\b/;
    const negative=/\b(?:no|mana|pero|corregir|corrige|corrijo|correccion|cambiar|cambia|incorrect[oa]|equivocad[oa]|falta|error|mal)\b/;
    if(affirmative.test(t)&&!negative.test(t)){s.confirmed=true;return end(s,s.lang==='qu'?'Willakuyqa chiqapchasqam. Hampiq runaman apachisqa.':'Información confirmada. El caso se registrará para revisión del personal de salud.','confirmacion')}
    if(/^(no|mana|corregir)/i.test(t)){s.index=0;s.slots={};s.region='';s.regionSource='';s.regionCandidates=[];s.confirmed=false;return end(s,question(s,0),'correccion')}
    return end(s,s.lang==='qu'?summary(s)+' ¿Allinchu? «Ari» utaq «Mana» niy.':'No entendí si la información es correcta. Para guardar tu caso responde «sí» o «confirmo». Si algo está mal, di «corregir». '+summary(s),'resumen');
  }
  if((patterns.complex.test(t)||(s.lang==='qu'&&/imarayku|imayna|imataq|imapaq/.test(t)))&&consent){
    const result=await askLLM({provider,system:safety,question:original,slots:s.slots,lang:s.lang,personality:s.personality,mode:s.mode});
    return end(s,result.text,result.route);
  }
  // La entrevista estructura cuatro campos en secuencia, con confirmación final.
  const validated=clinicalAnswer(s.index,original,s.lang);
  if(validated===null){const prompts=['¿Cuál es tu molestia principal? Por ejemplo, dolor de cabeza, tos o fiebre.','¿Desde cuándo empezó? Indica un tiempo, por ejemplo hace dos días.','¿La molestia es leve, moderada o fuerte?','¿Qué otros síntomas tienes? Menciónalos uno por uno, o indica que no tienes otros.'];return end(s,s.lang==='qu'?question(s,s.index):prompts[s.index],'aclaracion');}
  updateRegionFromText(s,original);
  s.slots[keys[s.index]]=validated;s.index++;
  if(s.index===4)return end(s,summary(s)+(s.lang==='qu'?' ¿Allinchu?':' ¿Es correcta la información?'),'intent_resumen');
  return end(s,s.lang==='qu'?questionsQu[s.index]:localTurn(s.personality,s.index),'intent_pregunta');
}
function summary(s){const labels=s.lang==='qu'?['Nanay','Qallariy','Sinchi kay','Huk nanaykuna']:keys;const vals=keys.map((k,i)=>`${labels[i]}: ${s.slots[k]||'—'}`).join('; ');const zone=regionName(s.region,s.lang);const conflict=anatomyConflict(s.slots.motivo,s.region);return s.lang==='qu'?`Kaymi willakuyki: Akllasqa kiti: ${zone||'Mana willasqachu'}; ${vals}.${conflict?' Akllasqa kitiqa ñawpaq willakuymanta hukmi. Hampiq qhawarinan.':''} Hampiq qhawarinanpaqmi, manam unquy sutichaychu.`:`Resumen para revisión médica: Región anatómica seleccionada: ${zone||'No precisada'}. ${clinicalNarrative(s)}${conflict?' La región seleccionada difiere de la referida en el motivo original; verificar con el paciente.':''} No constituye un diagnóstico.`;}
function end(s,msg,route){s.history.push({role:'assistant',text:msg});return output(s,msg,route)}
export function forgetSession(id){sessions.delete(id)}
export function confirmedSession(id){const s=sessions.get(id);return s?.confirmed&&s.index===4?s:null}

/** Prompt de sistema completo: reglas de seguridad + personalidad graduable (Tarea 1). */
export function assistantSystemPrompt(personality,lang='es',system=safety){
  return system+'\n\n'+buildPersonalityPrompt(personality,lang)+(lang==='qu'?'\nResponde exclusivamente en quechua sureño del Cusco (quz), nunca en español, incluso cuando la consulta esté en español. Si no puedes responder en quechua, devuelve exactamente: Ama hina kaychu, qillqayta atinki.':'\nResponde exclusivamente en español, incluso si la consulta está en otro idioma.');
}

export async function askLLM({provider,system=safety,question,slots={},lang='es',personality,persona,mode='rutina'}){
  const p=normalizePersonality(personality,persona);
  const systemText=assistantSystemPrompt(p,lang,system);
  const prompt='Modo de la sesión: '+mode+'.\nDatos declarados: '+JSON.stringify(slots)+'\nConsulta: '+question;
  try{
    if(provider==='gemini'){
      const key=process.env.GEMINI_API_KEY;if(!key)return {text:lang==='qu'?'Mana kunan yanapay atikunchu. Qillqayta atinki.':'Gemini no está configurado; continúa con las preguntas de registro.',route:'sin_clave'};
      const model=process.env.GEMINI_MODEL||'gemini-2.5-flash';
      const r=await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,{method:'POST',headers:{'content-type':'application/json','x-goog-api-key':key},body:JSON.stringify({systemInstruction:{parts:[{text:systemText}]},contents:[{role:'user',parts:[{text:prompt}]}],generationConfig:{temperature:0.6,maxOutputTokens:300}}),signal:AbortSignal.timeout(18000)});
      if(!r.ok)throw Error('Gemini HTTP '+r.status);const j=await r.json();return {text:j.candidates?.[0]?.content?.parts?.map(p=>p.text||'').join(' ').slice(0,1500)||(lang==='qu'?'Mana kunan yanapay atikunchu. Qillqayta atinki.':'No pude responder.'),route:'llm_gemini'};
    }
    const key=process.env.GROQ_API_KEY;if(!key)return {text:lang==='qu'?'Mana kunan yanapay atikunchu. Qillqayta atinki.':'Groq no está configurado; continúa con las preguntas de registro.',route:'sin_clave'};
    const r=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+key},body:JSON.stringify({model:process.env.GROQ_CHAT_MODEL||'openai/gpt-oss-120b',messages:[{role:'system',content:systemText},{role:'user',content:prompt}],temperature:0.6,max_tokens:330}),signal:AbortSignal.timeout(18000)});
    if(!r.ok)throw Error('Groq HTTP '+r.status);const j=await r.json();return {text:String(j.choices?.[0]?.message?.content||'No pude responder.').slice(0,1500),route:'llm_groq'};
  }catch{return {text:lang==='qu'?'Mana kunan yanapay atikunchu. Qillqayta atinki.':'El servicio de IA no está disponible. Continúa por texto o con las preguntas guiadas.',route:'llm_error'}}
}
