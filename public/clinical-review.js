// PC4-REVISION-CLINICA-V2: normalizacion descriptiva, sin inferir diagnosticos.
const raw = v => String(v ?? '').trim().replace(/\s+/g,' ');
const key = v => raw(v).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[.!?]+$/,'').trim();
const quoted = v => raw(v) ? 'Referido: «'+raw(v)+'»' : 'No consignado';
const symptoms = [
 [/^(?:me duele la cabeza|dolor de cabeza|cefalea)$/, 'Cefalea referida'],
 [/^(?:me duele la espalda|dolor de espalda|dolor en la espalda|dorsalgia)$/, 'Dolor de espalda referido (localización no precisada)'],
 [/^(?:me duele la espalda baja|dolor lumbar|lumbalgia|dolor en la zona lumbar)$/, 'Dolor lumbar referido'],
 [/^(?:me duele la garganta|dolor de garganta|dolor en la garganta)$/, 'Dolor faríngeo referido'],
 [/^(?:me duele el abdomen|me duele la barriga|dolor abdominal|dolor de barriga)$/, 'Dolor abdominal referido'],
 [/^(?:me duele el pecho|dolor de pecho|dolor en el pecho)$/, 'Dolor torácico referido'],
 [/^(?:tengo tos|tos)$/, 'Tos referida'],
 [/^(?:tengo fiebre|fiebre)$/, 'Sensación febril referida; temperatura no consignada'],
 [/^(?:tengo nauseas|nauseas)$/, 'Náuseas referidas'],
 [/^(?:tengo mareos?|mareos?)$/, 'Mareo referido']
];
const stripAssistant = v => raw(v).replace(/\s*[.!?]\s*t[oó]mate el tiempo que necesites[.!?]?(?:\s*si lo deseas,? pulsa explicar m[aá]s f[aá]cil[.!?]?)?$/iu,'').trim();
export function clinicalReview(region, answers={}) {
 const m=key(stripAssistant(answers.motivo)), i=key(answers.intensidad), a=key(answers.adicionales), t=key(answers.inicio), z=key(region);
 const reason=symptoms.find(([re])=>re.test(m))?.[1]||quoted(stripAssistant(answers.motivo));
 let onset=/^hace\s+(?:un|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+)\s+(?:dia|dias|semana|semanas|mes|meses|ano|anos|hora|horas|minuto|minutos)$/.test(t) ? raw(answers.inicio).replace(/[.!?]+$/,'').toLocaleLowerCase('es-PE').replace(/^hace\s+/,'')+' de evolución referida' : quoted(answers.inicio);
 const weeks=t.match(/^hace (una|un|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez|\d+) semanas?$/);
 if(weeks){const n=Number(weeks[1])||({una:1,un:1,dos:2,tres:3,cuatro:4,cinco:5,seis:6,siete:7,ocho:8,nueve:9,diez:10})[weeks[1]];if(n)onset='Aproximadamente '+(7*n)+' días de evolución referida';}
 const intensity=({leve:'Leve, según percepción del paciente',moderada:'Moderada, según percepción del paciente',moderado:'Moderada, según percepción del paciente',fuerte:'Intensa, según percepción del paciente',intensa:'Intensa, según percepción del paciente','muy fuerte':'Muy intensa, según percepción del paciente'})[i]||quoted(answers.intensidad);
 const associated=/^(?:no|ninguno|ninguna|no tengo mas sintomas|no tengo otros sintomas|sin otros sintomas|no tengo ninguna otra molestia|no tengo mas molestias?)$/.test(a)?'No refiere otros síntomas':a==='no hay mayor molestia'?'No precisa síntomas asociados; refiere que no hay mayor molestia':quoted(answers.adicionales);
 const discordance=(/^(torax|pecho)$/.test(z)&&/^(?:me duele la espalda(?: baja)?|dolor (?:de|en la) espalda|dolor lumbar|lumbalgia|dorsalgia)$/.test(m))?'La región seleccionada es tórax, pero el relato refiere dolor de espalda. Verificar la localización con el paciente.':'';
 return {region:({cabeza:'Cefálica (cabeza)',torax:'Torácica (tórax)',abdomen:'Abdominal'})[z]||raw(region)||'No consignada',reason,onset,intensity,associated,discordance,echo:stripAssistant(answers.motivo)!==raw(answers.motivo)};
}
export function clinicalSummary(region,answers){const r=clinicalReview(region,answers);return ['Región seleccionada: '+r.region,'Motivo de consulta: '+r.reason,'Tiempo de evolución: '+r.onset,'Intensidad referida: '+r.intensity,'Síntomas asociados: '+r.associated,r.discordance&&'Observación: '+r.discordance,'Pendiente de valoración profesional; no constituye diagnóstico'].filter(Boolean).join('. ')+'.';}
