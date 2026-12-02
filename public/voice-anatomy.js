// PC4 V4.2: reglas conservadoras compartidas entre el navegador y el servidor.
// La detección sugiere una región anatómica; no infiere una enfermedad ni un síntoma.
export const REGIONS = Object.freeze({
 'Cabeza':'Uma','Tórax':'Qhasqu','Abdomen':'Wiksa',
 'Espalda alta':'Wasa hanan','Espalda baja (lumbar)':'Wasa uran',
 'Nuca':'Kunka qhipa','Glúteos':'Siki','Brazo izquierdo':'Lluq’i maki',
 'Brazo derecho':'Paña maki','Pierna izquierda':'Lluq’i chaki',
 'Pierna derecha':'Paña chaki','Otra zona':'Huk kiti'
});
export const canonicalRegion = value => typeof value==='string' && Object.hasOwn(REGIONS,value) ? value : '';
export const regionName = (value,lang='es') => canonicalRegion(value) ? (lang==='qu'?REGIONS[value]:value) : '';
export const normalizeAnatomy = value => String(value??'').toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replace(/['’‘ʼ`]/g,'').replace(/\s+/g,' ').trim();
const RULES = [
 ['Cabeza',/\b(?:cabeza|frente|cefalea|craneo|sien(?:es)?|uma(?:y|ymi|mi|ta|pi|n|yki)?)\b/g],
 ['Tórax',/\b(?:pecho|torax|costilla(?:s)?|qhasqu(?:y|ymi|mi|ta|pi|n)?|qasqu(?:y|mi|pi)?)\b/g],
 ['Abdomen',/\b(?:abdomen|abdominal|vientre|barriga|estomago|wiksa(?:y|ymi|mi|ta|pi|n)?)\b/g],
 ['Espalda baja (lumbar)',/\b(?:espalda baja|zona lumbar|lumbar|lumbares|lumbalgia|wasa uran(?:pi|mi)?|uran wasa(?:y|pi)?)\b/g],
 ['Espalda alta',/\b(?:espalda alta|omoplato(?:s)?|zona dorsal|dorsal|wasa hanan(?:pi|mi)?|hanan wasa(?:y|pi)?)\b/g],
 ['Nuca',/\b(?:nuca|cuello posterior|parte posterior del cuello|kunka qhipa(?:pi|mi)?|qhipa kunka(?:y|pi)?)\b/g],
 ['Glúteos',/\b(?:gluteo(?:s)?|nalga(?:s)?|siki(?:y|ymi|mi|ta|pi|n)?)\b/g],
 ['Brazo izquierdo',/\b(?:(?:brazo|antebrazo|mano|codo|muneca) izquierd[oa]|lluq[iy]? maki(?:y|ymi|mi|pi)?|maki(?:y)? lluq[iy]?)\b/g],
 ['Brazo derecho',/\b(?:(?:brazo|antebrazo|mano|codo|muneca) derech[oa]|pana maki(?:y|ymi|mi|pi)?|maki(?:y)? pana)\b/g],
 ['Pierna izquierda',/\b(?:(?:pierna|rodilla|pie|tobillo|muslo) izquierd[oa]|lluq[iy]? chaki(?:y|ymi|mi|pi)?|chaki(?:y)? lluq[iy]?)\b/g],
 ['Pierna derecha',/\b(?:(?:pierna|rodilla|pie|tobillo|muslo) derech[oa]|pana chaki(?:y|ymi|mi|pi)?|chaki(?:y)? pana)\b/g],
];
// Una negación o incertidumbre sin contraste explícito no permite afirmar una región.
const NEGATIVE=/\b(?:no|sin|niego|ningun[oa]?|mana|manam|quizas|tal vez|posiblemente)\b/;
const CORRECTION=/\b(?:corrijo|corrige|correccion|me equivoque|la zona correcta es|la molestia (?:principal )?es en|en realidad|quise decir|allinchay)\b/;
export function detectAnatomy(text){
 const t=normalizeAnatomy(text);
 const contrast=t.match(/\b(?:sino(?: que)?|en realidad)\b/);
 const negationRepair=/\b(?:no es|no me duele|no tengo dolor|mana|manam)\b/.test(t) && /[,;.]\s*(?:es|me duele|el dolor esta|la molestia esta)\b/.test(t);
 const correction=CORRECTION.test(t)||!!(contrast&&NEGATIVE.test(t.slice(0,contrast.index)))||negationRepair;
 const scope=contrast&&NEGATIVE.test(t.slice(0,contrast.index)) ? t.slice(contrast.index+contrast[0].length) : negationRepair ? t.slice(t.search(/[,;.]\s*(?:es|me duele|el dolor esta|la molestia esta)\b/)+1) : t;
 const candidates=new Set();
 // Conserva solo segmentos positivos; no convierte «no me duele» en selección.
 for(const clause of scope.split(/[,;.!?]+|\bpero\b/)){
  if(NEGATIVE.test(clause))continue;
  for(const [region,re] of RULES){re.lastIndex=0;if(re.test(clause))candidates.add(region);}
  // «Espalda» sin altura o extremidad sin lateralidad es ambigua.
  if(/\b(?:espalda|wasa(?:y|ymi|mi|pi)?)\b/.test(clause)&&!/(?:espalda (?:alta|baja)|wasa (?:hanan|uran)|(?:hanan|uran) wasa)/.test(clause)){candidates.add('Espalda alta');candidates.add('Espalda baja (lumbar)');}
  for(const [term,left,right] of [[/\b(?:brazo|antebrazo|mano|codo|muneca|maki(?:y|mi|pi)?)\b/,'Brazo izquierdo','Brazo derecho'],[/\b(?:pierna|rodilla|pie|tobillo|muslo|chaki(?:y|mi|pi)?)\b/,'Pierna izquierda','Pierna derecha']]){
   if(term.test(clause)&&!/(?:izquierd[oa]|derech[oa]|pana|lluq[iy]?)/.test(clause)){candidates.add(left);candidates.add(right);}
  }
 }
 const regions=[...candidates];
 return {region:regions.length===1?regions[0]:'',candidates:regions,correction};
}
// Las propuestas no sustituyen una selección manual ni un motivo principal ya establecido.
export function resolveAnatomy({region='',source='',text='',index=0}){
 const found=detectAnatomy(text),current=canonicalRegion(region);
 if(found.region && (found.correction || (index===0 && (!current||source!=='manual'))))return {region:found.region,source:'speech',candidates:[],correction:found.correction};
 return {region:current,source,candidates:found.candidates.filter(z=>z!==current),correction:found.correction};
}
export function anatomyMessage(kind,zone,lang='es'){
 const label=regionName(zone,lang),qu=lang==='qu';
 if(kind==='selected')return label?(qu?`Akllarqani: ${label}`:`Zona seleccionada: ${label}`):(qu?'Akllasqa kitita qichurqani.':'He quitado la selección de la zona.');
 if(kind==='ack')return label?(qu?`Allinmi. Akllasqa kiti: ${label}.`:`De acuerdo. Región registrada: ${label}.`):(qu?'Allinmi. Mana kitin akllasqachu.':'De acuerdo. Región sin seleccionar.');
 if(kind==='marked')return label?(qu?`Akllasqa kiti: ${label}`:`Zona marcada: ${label}`):(qu?'Mana kitin willasqachu':'Zona sin indicar');
 return label;
}
// Discrepancia descriptiva, nunca diagnóstico. El relato previo no se sobrescribe.
export function anatomyConflict(motive,region){
 const detected=detectAnatomy(motive);
 return Boolean(canonicalRegion(region) && region!=='Otra zona' && detected.region && detected.region!==region);
}
