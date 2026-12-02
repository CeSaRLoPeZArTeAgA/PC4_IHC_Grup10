"""Motor académico local de TTS Cusco. No almacena solicitudes ni expone el servidor fuera de localhost por defecto."""
import os, io, json, wave, hmac, threading, socket
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
# PC4-VOZ-NATURAL-V44: motor bilingüe, ambos modelos se precalientan al iniciar.
MODEL = 'facebook/mms-tts-quz'
SPANISH_MODEL = 'facebook/mms-tts-spa'

def load_engine(model_id=MODEL):
    import torch
    from transformers import AutoTokenizer, VitsModel
    tokenizer = AutoTokenizer.from_pretrained(model_id)
    model = VitsModel.from_pretrained(model_id).eval()
    def synth(text):
        inputs = tokenizer(text, return_tensors='pt')
        with torch.inference_mode():
            audio = model(**inputs).waveform.squeeze().detach().cpu().clamp(-1,1)
        pcm = (audio * 32767).to(torch.int16).numpy().astype('<i2').tobytes()
        buf = io.BytesIO()
        with wave.open(buf,'wb') as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(model.config.sampling_rate); w.writeframes(pcm)
        return buf.getvalue()
    return synth

def lazy_engine(model_id):
    engine = None
    def speak(text):
        nonlocal engine
        if engine is None:
            engine = load_engine(model_id)
        return engine(text)
    return speak

def handler_for(synth, token='', synth_es=None):
    locks = {lang: threading.Lock() for lang in ('es','qu')}
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_): pass
        def do_GET(self):
            if self.path != '/healthz': return self.send_error(404)
            self.send_response(200); self.send_header('Content-Length','2'); self.end_headers(); self.wfile.write(b'OK')
        def do_POST(self):
            if self.path != '/speak': return self.send_error(404)
            if token and not hmac.compare_digest(self.headers.get('Authorization',''), 'Bearer '+token): return self.send_error(401)
            try:
                n=int(self.headers.get('Content-Length','0'))
                if not 0<n<=10000: return self.send_error(400)
                data=json.loads(self.rfile.read(n)); text=data.get('text')
                lang=data.get('lang')
                if lang not in ('qu','es') or not isinstance(text,str) or not 0<len(text.strip())<=1500: return self.send_error(400)
                engine=synth if lang=='qu' else synth_es
                if engine is None: return self.send_error(503)
                lock=locks[lang]
                if not lock.acquire(timeout=0.15): return self.send_error(503)
                try: wav=engine(text.strip())
                finally: lock.release()
                self.send_response(200); self.send_header('Content-Type','audio/wav'); self.send_header('Content-Length',str(len(wav))); self.end_headers(); self.wfile.write(wav)
            except Exception: self.send_error(500)
    return Handler

if __name__=='__main__':
    host=os.environ.get('QU_TTS_HOST','127.0.0.1'); token=os.environ.get('VOICE_QU_TTS_TOKEN','')
    if host not in ('127.0.0.1','localhost') and not token: raise SystemExit('Configura VOICE_QU_TTS_TOKEN antes de exponer el servicio.')
    synth=load_engine()
    synth_es=load_engine(SPANISH_MODEL)
    synth("Allin p’unchay")
    synth_es("Hola")
    print('Motor quechua listo:', MODEL, flush=True)
    class Server(ThreadingHTTPServer):
        address_family = socket.AF_INET6 if ':' in host else socket.AF_INET
        def server_bind(self):
            if self.address_family == socket.AF_INET6:
                self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
            super().server_bind()
    Server((host,int(os.environ.get('QU_TTS_PORT',os.environ.get('PORT','8765')))),handler_for(synth,token,synth_es)).serve_forever()
