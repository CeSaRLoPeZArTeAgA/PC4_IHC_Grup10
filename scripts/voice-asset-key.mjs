import {voiceAssetKey} from '../voice-service.mjs';
const [, ,lang,...args]=process.argv;if(!['es','qu'].includes(lang)||!args.length){console.error('Uso: node scripts/voice-asset-key.mjs qu "texto"');process.exit(1);}console.log(`${lang}/${voiceAssetKey(lang,args.join(' '))}.wav`);
