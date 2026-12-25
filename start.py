"""Local-only booth launcher, Python 3.8+. Never opens an external interface."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import errno
import threading
import webbrowser

class LocalGame(SimpleHTTPRequestHandler):
    extensions_map = dict(SimpleHTTPRequestHandler.extensions_map, **{'.wasm':'application/wasm','.js':'text/javascript'})
    def log_message(self,*args):
        pass
    def list_directory(self, path):
        self.send_error(403)
    def end_headers(self):
        self.send_header("Permissions-Policy", "camera=(self), microphone=()")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Content-Security-Policy", "default-src 'self'; connect-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; frame-ancestors 'none'")
        super().end_headers()

def serve():
    handler = partial(LocalGame, directory=str(Path(__file__).resolve().parent / 'dist'))
    try:
        return ThreadingHTTPServer(('127.0.0.1', 8765), handler)
    except OSError as error:
        if error.errno != errno.EADDRINUSE:
            raise
        return ThreadingHTTPServer(('127.0.0.1', 0), handler)

if __name__ == '__main__':
    with serve() as http:
        url=f'http://127.0.0.1:{http.server_port}/'
        print('Open',url,'in Chrome or Edge. Press Ctrl+C to stop.')
        threading.Timer(.6,webbrowser.open,args=(url,)).start()
        try: http.serve_forever()
        except KeyboardInterrupt: pass
