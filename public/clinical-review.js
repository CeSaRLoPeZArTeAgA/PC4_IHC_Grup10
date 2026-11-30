// PC4-REVISION-CLINICA-V5: structured clinical description, no diagnosis.
const raw=v=>String(v??'').trim().replace(/\s+/g,' ');
const key=v=>raw(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.!?]+$/,'').trim();
const quoted=v=>raw(v)?'Descripción pendiente de precisión: «'+raw(v)+'»':'No consignado';
const neg=/\b(?:no|niego|sin|nunca|tampoco)\b/;
function symptom(v){
 const t=key(v).replace(/^(?:si[, ]+|tambien\s+|yo\s+)+/,'').replace(/\s+tambien$/,'');
 if(!t)return 'No consignado';
 // Preserve qualifiers, negations and compound narratives rather than silently dropping information.
 if(neg.test(t)||/\b(?:pero|aunque|quizas|tal vez|podria|antes|cuando|desde|y|o|con)\b/.test(t))return quoted(v);
 const p=t.replace(/^(?:me duele|me esta doliendo|tengo(?: un)? dolor(?: de| en)?|siento(?: un)? dolor(?: de| en)?|dolor(?: de| en)?|cefalea(?: de)?)\s*/,'').replace(/^(?:la|el|las|los)\s+/,'').trim();
 const head=/^(?:cabeza(?: frontal| en la frente)?|(?:parte|zona|region) frontal(?: de la cabeza)?|frente|frontal|area frontal)$/.test(p);
 if(head&&/^(?:me duele|me esta doliendo|tengo(?: un)? dolor|siento(?: un)? dolor|dolor|cefalea)/.test(t))return /frontal|frente/.test(p)?'Cefalea de localización frontal referida':'Cefalea referida';
 if(/^(?:cabeza|cefalea)$/.test(t))return 'Cefalea referida';
 const map=[[/^(?:espalda baja|zona lumbar|lumbar|lumbalgia)$/,'Dolor lumbar referido'],[/^(?:espalda alta|dorsal|zona dorsal)$/,'Dolor dorsal referido'],[/^(?:espalda|dorsalgia)$/,'Dolor de espalda referido (localización no precisada)'],[/^(?:garganta|faringe|faringeo)$/,'Dolor faríngeo referido'],[/^(?:abdomen|barriga|estomago|vientre|abdominal)$/,'Dolor abdominal referido'],[/^(?:pecho|torax|toracico)$/,'Dolor torácico referido'],[/^(?:cuello|nuca|cervical)$/,'Dolor cervical referido']];
 if(/^(?:me duele|me esta doliendo|tengo(?: un)? dolor|siento(?: un)? dolor|dolor|lumbalgia|dorsalgia)/.test(t)){for(const [re,label] of map)if(re.test(p))return label;}
 if(/^(?:(?:estoy|sigo) arrojando|arrojo)$/.test(t))return 'Posible emesis; confirmar significado de la expresión';
 if(/^(?:(?:estoy|sigo) vomitando|(?:he|acabo de) vomitar|he vomitado|(?:tengo )?vomitos|vomito)$/.test(t))return 'Emesis (vómitos) referida';
 const simple=t.replace(/^(?:tengo|siento|presento)\s+/,'');
 return ({nauseas:'Náuseas referidas',mareo:'Mareo referido',mareos:'Mareos referidos',tos:'Tos referida',fiebre:'Fiebre referida; temperatura no consignada',cansancio:'Cansancio referido',diarrea:'Diarrea referida',escalofrios:'Escalofríos referidos'})[simple]||quoted(v);
}
function duration(v){const t=key(v).replace(/^(?:desde hace|hace|desde)\s+/,'');
 const words={un:1,una:1,uno:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10,once:11,doce:12,quince:15,veinte:20,treinta:30};
 const m=t.match(/^(\d+(?:[.,]\d+)?|[a-z]+)\s+(dia|dias|semana|semanas|mes|meses|hora|horas|ano|anos)(?:\s+y\s+(media|medio))?$/);
 if(m){let n=words[m[1]]??Number(m[1].replace(',','.'));if(Number.isFinite(n)&&n>0){n+=m[3]?0.5:0;const u=m[2];if(u.startsWith('semana')){const d=n*7;return 'Aproximadamente '+(Number.isInteger(d)?d:Math.floor(d)+'–'+Math.ceil(d))+' días de evolución referida';}return n.toLocaleString('es-PE')+' '+(u.startsWith('ano')?(n===1?'año':'años'):u)+' de evolución referida';}}
 if(t==='hoy')return 'Inicio referido el día de hoy';if(t==='ayer')return 'Inicio referido el día anterior';return quoted(v);
}
function associated(v){const t=key(v).replace(/^no\s*[,;]\s*/,'');if(/^(?:no|ninguno|ninguna|no\s+tengo\s+(?:mas|mayor|mayores|otras?|otros?|ninguna otra)\s+(?:sintomas?|molestias?)|sin\s+(?:otros sintomas|otras molestias))$/.test(t))return 'No refiere molestias adicionales';return symptom(v);}
export function clinicalReview(region,answers={}){
 const z=key(region);const selected=({cabeza:'Cefálica',torax:'Torácica',abdomen:'Abdominal',nuca:'Cervical posterior','espalda baja (lumbar)':'Lumbar','espalda alta':'Dorsal'})[z]||raw(region)||'No consignada';
 let reason=symptom(answers.motivo);const onset=duration(answers.inicio),extra=associated(answers.adicionales);
 const pain=key(answers.motivo);if(/^(?:(?:tengo|siento|presento) (?:un )?)?dolor(?: (?:muy )?(?:intenso|fuerte|leve|moderado))?$/.test(pain)){const descriptor=selected==='Cefálica'?'Dolor en región cefálica seleccionada':selected==='No consignada'?'Dolor de localización no precisada':'Dolor en región seleccionada ('+selected+')';reason=descriptor+'; localización verbal no precisada';}
 const i=key(answers.intensidad).replace(/^(?:intensidad|es)\s+/,'');const intensity=({leve:'Leve',moderada:'Moderada',moderado:'Moderada',fuerte:'Intensa',intensa:'Intensa','muy fuerte':'Muy intensa','muy intensa':'Muy intensa'})[i];
 const location=reason.startsWith('Cefalea de localización frontal')?'Cefálica frontal':reason.startsWith('Cefalea')?'Cefálica':reason.startsWith('Dolor torácico')?'Torácica':reason.startsWith('Dolor lumbar')?'Lumbar':reason.startsWith('Dolor dorsal')?'Dorsal':reason.startsWith('Dolor abdominal')?'Abdominal':reason.startsWith('Dolor de espalda')?'Espalda (sin precisión)':reason.startsWith('Dolor cervical')?'Cervical':'';
 const compatible=location&& (location.startsWith(selected)||selected.startsWith(location)||(/Espalda|Dorsal|Lumbar/.test(location)&&/Dorsal|Lumbar|Espalda/.test(selected))||(/Cervical/.test(location)&&/Cervical/.test(selected)));
 const discordance=location&&!compatible&&selected!=='No consignada'&&!/^Otra zona$/i.test(selected)?'Discordancia entre región seleccionada ('+selected+') y localización referida ('+location+'). Verificar con el paciente.':'';
 const observation=(reason.startsWith('Cefalea')||reason.startsWith('Dolor en región cefálica'))&&intensity==='Muy intensa'?'Se recomienda valoración médica urgente por cefalea de intensidad muy elevada.':'Pendiente de evaluación profesional';
 const level=intensity?intensity+', según percepción del paciente':quoted(answers.intensidad);
 const summary=['Región anatómica seleccionada: '+selected+'.',reason+'.',onset+'.','Intensidad: '+level+'.','Síntomas asociados: '+extra+'.',discordance,observation.replace(/[.]$/,'')+'.'].filter(Boolean).join(' ');
 return {region:selected,location,reason,onset,intensity:level,associated:extra,discordance,observation,summary};
}
export function clinicalSummary(region,answers){return clinicalReview(region,answers).summary+' No constituye diagnóstico.';}
