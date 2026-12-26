// Uso: node captura.mjs <url> <carpeta_salida> <espera_s> "<js1>" "<js2>" ...
// Abre Edge sin pantalla con la tarjeta grafica real, corre cada js (que debe llamar __visor.cuadro()) y guarda una captura por js.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const [url, outDir, espera = '25', ...vistas] = process.argv.slice(2);
mkdirSync(outDir, { recursive: true });
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const perfil = mkdtempSync(join(tmpdir(), 'tbcdp-'));
const port = 9600 + Math.floor(Math.random() * 300);
const W = +(process.env.W || 1600), H = +(process.env.H || 900);
const pr = spawn(EDGE, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${perfil}`, `--window-size=${W},${H}`,
  '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let ws = null;
for (let i = 0; i < 40 && !ws; i++) { await sleep(500); try { const l = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); const p = l.find(t => t.type === 'page'); if (p) ws = p.webSocketDebuggerUrl; } catch {} }
if (!ws) { console.log('sin CDP'); pr.kill(); process.exit(1); }
const s = new WebSocket(ws); let id = 0; const pend = new Map();
const call = (method, params = {}) => new Promise((res) => { const i = ++id; pend.set(i, res); s.send(JSON.stringify({ id: i, method, params })); });
s.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pend.has(d.id)) { pend.get(d.id)(d.result || d); pend.delete(d.id); return; }
  if (d.method === 'Runtime.exceptionThrown') console.log('[excepcion]', (d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text).slice(0, 500));
  if (d.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(d.params.type)) console.log('[consola ' + d.params.type + ']', d.params.args.map(a => a.value ?? a.description ?? '').join(' ').slice(0, 300));
  if (d.method === 'Network.responseReceived' && d.params.response.status >= 400) console.log('[http ' + d.params.response.status + ']', d.params.response.url);
};
await new Promise(r => s.onopen = r);
await call('Runtime.enable'); await call('Page.enable'); await call('Network.enable');
await call('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
await call('Page.navigate', { url });
await sleep(+espera * 1000);
let n = 0;
for (const js of vistas) {
  const t0 = Date.now();
  const r = await call('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) console.log('[eval error]', JSON.stringify(r.exceptionDetails).slice(0, 400));
  else if (r.result && r.result.value !== undefined) console.log('valor:', JSON.stringify(r.result.value).slice(0, 600));
  await sleep(+(process.env.ESPERA_VISTA || 6000));
  const shot = await call('Page.captureScreenshot', { format: 'png' });
  const f = join(outDir, `v${n++}.png`); writeFileSync(f, Buffer.from(shot.data, 'base64')); console.log('guardado', f, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
s.close(); pr.kill(); await sleep(1500); try { rmSync(perfil, { recursive: true, force: true }); } catch {} process.exit(0);
