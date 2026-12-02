# PC4-VOZ-NATURAL-V44: HTTP y selección de idioma, sin descargar modelos.
import importlib.util, pathlib, threading, urllib.request, urllib.error, json, unittest
from http.server import ThreadingHTTPServer
module_path=pathlib.Path(__file__).resolve().parents[1]/'voice-engine'/'quechua_tts.py'
spec=importlib.util.spec_from_file_location('voice_engine',module_path)
engine=importlib.util.module_from_spec(spec);spec.loader.exec_module(engine)
class TestVoice(unittest.TestCase):
    def setUp(self):
        self.calls=[]
        self.server=ThreadingHTTPServer(('127.0.0.1',0),engine.handler_for(lambda t:self.record('qu',t),'test',lambda t:self.record('es',t)))
        self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
        self.url='http://127.0.0.1:'+str(self.server.server_port)
    def record(self,lang,text):
        self.calls.append((lang,text));return b'RIFF-mock-WAVE'
    def tearDown(self):
        self.server.shutdown();self.server.server_close();self.thread.join()
    def post(self,lang,token='test'):
        request=urllib.request.Request(self.url+'/speak',data=json.dumps({'text':'Prueba','lang':lang}).encode(),headers={'Authorization':'Bearer '+token,'Content-Type':'application/json'})
        return urllib.request.urlopen(request,timeout=2).read()
    def test_languages_and_authentication(self):
        self.assertEqual(urllib.request.urlopen(self.url+'/healthz',timeout=2).read(),b'OK')
        self.post('es');self.post('qu');self.assertEqual(self.calls,[('es','Prueba'),('qu','Prueba')])
        for lang,token,status in [('fr','test',400),('es','wrong',401)]:
            with self.assertRaises(urllib.error.HTTPError) as context:self.post(lang,token)
            self.assertEqual(context.exception.code,status)
        self.assertEqual(len(self.calls),2)
if __name__=='__main__':unittest.main()
