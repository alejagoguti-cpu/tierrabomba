import * as THREE from 'three';
import { alturaEn } from './geo.js';

// Dos modos: VUELO (orbita alrededor de un punto) y CAMINAR (a pie, WASD + arrastrar para mirar).
export class Controles {
  constructor(cam, dom, terreno) {
    this.cam = cam; this.dom = dom; this.terreno = terreno;
    this.modo = 'vuelo';
    this.t = new THREE.Vector3(0, 0, 0);       // punto que se mira (vuelo)
    this.yaw = 0.6; this.pitch = 0.5; this.dist = 6000;
    this.pos = new THREE.Vector3();            // posicion a pie
    this.cy = 0;                               // altura suavizada a pie
    this.teclas = new Set(); this.vel = new THREE.Vector3();
    this.anim = null; this.ray = new THREE.Raycaster();
    this.colision = null;                      // funcion (x,z,nx,nz)->[x,z] puesta por el mundo
    this.piso = null;                          // funcion (x,z)-> altura del piso dentro de una casa, o null
    this.palanca = [0, 0];                    // pantalla táctil: [lado, adelante] entre -1 y 1
    this._eventos(); this._palanca();
  }

  _eventos() {
    const d = this.dom; let arr = null, boton = 0, ult = [0, 0], toques = [];
    d.addEventListener('contextmenu', e => e.preventDefault());
    d.addEventListener('pointerdown', e => { d.setPointerCapture(e.pointerId); arr = { x: e.clientX, y: e.clientY }; boton = e.button; ult = [e.clientX, e.clientY]; this.anim = null; });
    d.addEventListener('pointerup', e => { arr = null; });
    d.addEventListener('pointermove', e => {
      if (!arr) return;
      const dx = e.clientX - ult[0], dy = e.clientY - ult[1]; ult = [e.clientX, e.clientY];
      if (this.modo === 'caminar') { this.yaw -= dx * 0.0032; this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch + dy * 0.0032)); return; }
      if (boton === 2 || e.shiftKey) this.panear(dx, dy);
      else { this.yaw -= dx * 0.0045; this.pitch = Math.max(0.03, Math.min(1.5, this.pitch + dy * 0.0045)); }
    });
    d.addEventListener('wheel', e => {
      e.preventDefault();
      if (this.modo === 'caminar') return;
      this.dist = Math.max(8, Math.min(30000, this.dist * Math.exp(e.deltaY * 0.0011)));
    }, { passive: false });
    d.addEventListener('dblclick', e => {
      const p = this.punto(e.clientX, e.clientY); if (!p) return;
      if (this.modo === 'vuelo') this.irA(p.x, p.z, Math.max(120, this.dist * 0.4)); else this.pos.set(p.x, 0, p.z);
    });
    // tactil: un dedo gira/mira, dos dedos acercan y desplazan
    let tp = null;
    d.addEventListener('touchstart', e => { tp = [...e.touches].map(t => [t.clientX, t.clientY]); }, { passive: true });
    d.addEventListener('touchmove', e => {
      const n = [...e.touches].map(t => [t.clientX, t.clientY]);
      if (tp && tp.length === 2 && n.length === 2 && this.modo === 'vuelo') {
        const a = Math.hypot(tp[0][0] - tp[1][0], tp[0][1] - tp[1][1]), b = Math.hypot(n[0][0] - n[1][0], n[0][1] - n[1][1]);
        this.dist = Math.max(8, Math.min(30000, this.dist * (a / Math.max(b, 1))));
        this.panear((n[0][0] + n[1][0] - tp[0][0] - tp[1][0]) / 2, (n[0][1] + n[1][1] - tp[0][1] - tp[1][1]) / 2);
      }
      tp = n;
    }, { passive: true });
    addEventListener('keydown', e => { if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return; this.teclas.add(e.code); if (e.code === 'KeyV') this.alternar(); });
    addEventListener('keyup', e => this.teclas.delete(e.code));
    addEventListener('blur', () => this.teclas.clear());
  }

  _palanca() {
    if (!navigator.maxTouchPoints) return;
    const base = document.createElement('div'), pomo = document.createElement('div'); base.id = 'palanca'; base.appendChild(pomo); document.body.appendChild(base);
    let dedo = null;
    const mover = (e) => {
      const r = base.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
      this.palanca = [x, -y]; pomo.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
    };
    const soltar = () => { dedo = null; this.palanca = [0, 0]; pomo.style.transform = ''; };
    base.addEventListener('pointerdown', (e) => { dedo = e.pointerId; base.setPointerCapture(dedo); mover(e); });
    base.addEventListener('pointermove', (e) => { if (e.pointerId === dedo) mover(e); });
    base.addEventListener('pointerup', soltar); base.addEventListener('pointercancel', soltar);
  }

  panear(dx, dy) {
    const k = this.dist * 0.0016;
    const rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);   // derecha de la camara en el plano
    const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw);  // adelante
    // el terreno acompana al cursor: el punto mirado se mueve al reves
    this.t.x += (-dx * rx + dy * fx) * k; this.t.z += (-dx * rz + dy * fz) * k;
  }

  punto(cx, cy) {
    const r = this.dom.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.cam);
    const o = this.ray.ray.origin, dir = this.ray.ray.direction;
    // marcha sobre el relieve (rapida): 2 pasadas, gruesa y fina
    let t = 0, prev = 0;
    for (let i = 0; i < 4000; i++) {
      const p = o.clone().addScaledVector(dir, t), h = Math.max(alturaEn(p.x, p.z), 0);
      if (p.y < h) {
        let a = prev, b = t;
        for (let k = 0; k < 24; k++) { const m = (a + b) / 2, q = o.clone().addScaledVector(dir, m); if (q.y < Math.max(alturaEn(q.x, q.z), 0)) b = m; else a = m; }
        const q = o.clone().addScaledVector(dir, (a + b) / 2); return { x: q.x, y: Math.max(alturaEn(q.x, q.z), 0), z: q.z };
      }
      prev = t; t += Math.max(2, t * 0.01);
      if (t > 60000) break;
    }
    return null;
  }

  irA(x, z, dist = null, yaw = null, pitch = null, dur = 1.6) {
    const a = { t: this.t.clone(), dist: this.dist, yaw: this.yaw, pitch: this.pitch };
    const b = { t: new THREE.Vector3(x, Math.max(alturaEn(x, z), 0), z), dist: dist ?? this.dist, yaw: yaw ?? this.yaw, pitch: pitch ?? this.pitch };
    if (b.yaw - a.yaw > Math.PI) b.yaw -= 2 * Math.PI; if (b.yaw - a.yaw < -Math.PI) b.yaw += 2 * Math.PI;
    this.anim = { a, b, k: 0, dur };
  }

  alternar() { this.modo === 'vuelo' ? this.caminar() : this.volar(); }
  caminar(x = null, z = null) {
    if (x === null) { x = this.t.x; z = this.t.z; }
    const dentro = this.piso ? this.piso(x, z) : null;
    if (dentro === null && alturaEn(x, z) < 0.1) { // en el mar: buscar tierra cercana
      let best = null;
      for (let r = 20; r < 2500 && !best; r += 20) for (let a = 0; a < 24; a++) { const xx = x + Math.cos(a * 0.2618) * r, zz = z + Math.sin(a * 0.2618) * r; if (alturaEn(xx, zz) > 0.6) { best = [xx, zz]; break; } }
      if (best) [x, z] = best;
    }
    this.modo = 'caminar'; this.pos.set(x, 0, z); this.cy = (dentro ?? Math.max(alturaEn(x, z), 0)) + 1.7; this.pitch = 0.0; this.anim = null;
    document.body.dataset.modo = 'caminar';
  }
  volar() {
    this.modo = 'vuelo'; this.t.set(this.pos.x, Math.max(alturaEn(this.pos.x, this.pos.z), 0), this.pos.z);
    this.dist = 220; this.pitch = 0.55; this.anim = null; document.body.dataset.modo = 'vuelo';
  }

  actualizar(dt) {
    const T = this.teclas, cam = this.cam;
    if (this.anim) {
      const an = this.anim; an.k = Math.min(1, an.k + dt / an.dur); const e = an.k < .5 ? 2 * an.k * an.k : 1 - Math.pow(-2 * an.k + 2, 2) / 2;
      this.t.lerpVectors(an.a.t, an.b.t, e);
      // la distancia se interpola en logaritmo (suave de 8000 a 100 m)
      this.dist = Math.exp(Math.log(an.a.dist) * (1 - e) + Math.log(an.b.dist) * e);
      this.yaw = an.a.yaw + (an.b.yaw - an.a.yaw) * e; this.pitch = an.a.pitch + (an.b.pitch - an.a.pitch) * e;
      if (an.k >= 1) this.anim = null;
    }
    let fw = (T.has('KeyW') || T.has('ArrowUp') ? 1 : 0) - (T.has('KeyS') || T.has('ArrowDown') ? 1 : 0);
    let dr = (T.has('KeyD') || T.has('ArrowRight') ? 1 : 0) - (T.has('KeyA') || T.has('ArrowLeft') ? 1 : 0);
    if (this.modo === 'caminar' && (this.palanca[0] || this.palanca[1])) { dr = this.palanca[0]; fw = this.palanca[1]; }
    if (this.modo === 'caminar') {
      const turbo = T.has('ShiftLeft') || T.has('ShiftRight');
      const rapido = T.has('KeyT');
      const bajoTecho = this.piso && this.piso(this.pos.x, this.pos.z) !== null;
      const v = bajoTecho ? (turbo ? 3.4 : 2.1) : rapido ? 60 : turbo ? 9 : 3.8;
      const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
      let mx = (fx * fw + rx * dr), mz = (fz * fw + rz * dr); const l = Math.hypot(mx, mz) || 1;
      let nx = this.pos.x + (mx / l) * v * dt * Math.min(1, Math.hypot(fw, dr)), nz = this.pos.z + (mz / l) * v * dt * Math.min(1, Math.hypot(fw, dr));
      if (this.colision) [nx, nz] = this.colision(this.pos.x, this.pos.z, nx, nz);
      // no se camina mar adentro (el agua llega al pecho)
      if (alturaEn(nx, nz) > -1.0 || (this.piso && this.piso(nx, nz) !== null)) { this.pos.x = nx; this.pos.z = nz; }
      const enCasa = this.piso ? this.piso(this.pos.x, this.pos.z) : null;
      const g = (enCasa ?? Math.max(alturaEn(this.pos.x, this.pos.z), -0.6)) + (enCasa === null ? 1.7 : 1.58);
      this.cy += (g - this.cy) * (1 - Math.exp(-14 * dt));
      cam.position.set(this.pos.x, this.cy, this.pos.z);
      cam.rotation.order = 'YXZ'; cam.rotation.set(-this.pitch, this.yaw, 0);
    } else {
      if (fw || dr) {
        const v = this.dist * 0.9 * dt * (T.has('ShiftLeft') ? 3 : 1);
        const fx = -Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = Math.cos(this.yaw), rz = -Math.sin(this.yaw);
        this.t.x += (fx * fw + rx * dr) * v; this.t.z += (fz * fw + rz * dr) * v; this.anim = null;
      }
      if (T.has('KeyQ')) this.dist = Math.max(8, this.dist * Math.exp(-dt * 1.2));
      if (T.has('KeyE')) this.dist = Math.min(30000, this.dist * Math.exp(dt * 1.2));
      const gy = Math.max(alturaEn(this.t.x, this.t.z), 0); this.t.y += (gy - this.t.y) * (1 - Math.exp(-6 * dt));
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      cam.position.set(this.t.x + Math.sin(this.yaw) * cp * this.dist, this.t.y + sp * this.dist, this.t.z + Math.cos(this.yaw) * cp * this.dist);
      // no atravesar el relieve
      const suelo = Math.max(alturaEn(cam.position.x, cam.position.z), 0) + 3;
      if (cam.position.y < suelo) cam.position.y = suelo;
      cam.lookAt(this.t);
    }
    // plano cercano segun altura sobre el suelo (con buffer logaritmico el rango es holgado)
    cam.near = this.modo === 'caminar' ? 0.15 : Math.max(0.5, Math.min(60, (cam.position.y - Math.max(alturaEn(cam.position.x, cam.position.z), 0)) * 0.02));
    cam.far = 90000; cam.fov = this.modo === 'caminar' ? 66 : 55; cam.updateProjectionMatrix();
  }
}
