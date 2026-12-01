// PCM16 mono little endian, promediado al reducir frecuencia; lotes de 100 ms.
class VoicePCM extends AudioWorkletProcessor{
 constructor(){super();this.sum=0;this.count=0;this.phase=0;this.out=new Int16Array(1600);this.i=0;}
 process(inputs){const input=inputs[0]?.[0];if(!input)return true;for(const v of input){this.sum+=v;this.count++;this.phase+=16000;if(this.phase>=sampleRate){this.phase-=sampleRate;const a=Math.max(-1,Math.min(1,this.sum/this.count));this.out[this.i++]=a<0?a*32768:a*32767;this.sum=0;this.count=0;if(this.i===1600){const bytes=new ArrayBuffer(3200);const d=new DataView(bytes);for(let i=0;i<1600;i++)d.setInt16(i*2,this.out[i],true);this.port.postMessage(bytes,[bytes]);this.i=0;}}}return true;}
}
registerProcessor('voice-pcm',VoicePCM);
