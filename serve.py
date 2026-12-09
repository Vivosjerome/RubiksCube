"""Lance l'app sur le réseau local pour l'ouvrir sur ton téléphone.
Usage : python serve.py   puis ouvre l'adresse affichée sur ton téléphone (même Wi-Fi)."""
import http.server, socket, socketserver, os

PORT = 8080
os.chdir(os.path.dirname(os.path.abspath(__file__)))
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
try:
    s.connect(('10.255.255.255', 1)); ip = s.getsockname()[0]
except Exception:
    ip = '127.0.0.1'
finally:
    s.close()
Handler = http.server.SimpleHTTPRequestHandler
Handler.extensions_map['.webmanifest'] = 'application/manifest+json'
with socketserver.ThreadingTCPServer(('0.0.0.0', PORT), Handler) as httpd:
    print(f'Sur ce PC      : http://localhost:{PORT}')
    print(f'Sur le téléphone : http://{ip}:{PORT}   (même Wi-Fi)')
    httpd.serve_forever()
