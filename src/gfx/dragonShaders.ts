/**
 * Materialien des Drachen. Alles ist prozedural (keine Texturen): Schuppenrelief, goldene
 * Einzelschuppen, Energielinien zwischen den Schuppen, Sternbild-Punkte, Augen, Flughaut.
 * Dadurch bleibt die Oberfläche auch in Nahaufnahmen scharf.
 */

const COMMON = /* glsl */ `
uniform vec3 uBack, uBelly, uGold, uGlow, uLight, uAmbA, uAmbB, uRim;
uniform float uVit, uEnergy, uTime, uLit, uGoldAmt, uSheen, uPulse, uHurt, uGhost;
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
/** Relief ohne Tangenten: Höhenfeld über Bildschirmableitungen (Mikkelsen). */
vec3 perturb(vec3 N, vec3 p, float h, float k){
  vec3 dpx = dFdx(p), dpy = dFdy(p);
  float hx = dFdx(h), hy = dFdy(h);
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  return normalize(abs(det)*N - k*sign(det)*(hx*r1 + hy*r2));
}
vec3 shade(vec3 base, vec3 em, vec3 N, vec3 V, float spec, float gloss, vec3 specCol){
  vec3 L = normalize(uLight);
  float dif = smoothstep(-0.3, 1.0, dot(N, L));
  float sp = pow(max(dot(N, normalize(L + V)), 0.0), gloss) * spec;
  float fr = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  vec3 R = reflect(-V, N);
  vec3 envc = mix(uAmbB, uAmbA, smoothstep(-0.7, 0.8, R.y));
  vec3 amb = mix(uAmbB, uAmbA, N.y*0.5 + 0.5);
  vec3 col = base*(amb*1.1 + vec3(1.0, 0.96, 0.88)*dif*1.15)*uLit
           + specCol*sp*uLit*1.3
           + envc*fr*(0.35 + spec*0.5)*uLit
           + uRim*fr*(0.2 + 0.45*uEnergy)*(0.25 + 0.75*uLit)
           + em;
  float l = dot(col, vec3(0.3, 0.55, 0.15));
  col = mix(vec3(l)*vec3(0.62, 0.7, 0.84)*1.15 + vec3(0.012, 0.016, 0.03), col, uVit);
  col = mix(col, vec3(l)*vec3(0.62, 0.72, 1.0)*0.85 + vec3(0.02, 0.03, 0.07), uGhost);
  return col / (1.0 + max(max(col.r, col.g), col.b)*0.22);
}`;

export const SKIN_VERT = /* glsl */ `
#ifdef INSTANCED
attribute float aKind;
#endif
uniform float uKind;
varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying float vKind;
void main(){
  #ifdef INSTANCED
  mat4 mm = modelMatrix * instanceMatrix; vKind = aKind;
  #else
  mat4 mm = modelMatrix; vKind = uKind;
  #endif
  vec4 wp = mm * vec4(position, 1.0);
  vN = normalize(mat3(mm) * normal);
  vW = wp.xyz; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

/**
 * vKind: 0 Körper (Schuppen, Bauchplatten, Energie) · 1 Kopf und Gliedmaßen (Schuppen ohne Bauch)
 *        2 Horn/Geweih (Gold, leuchtende Spitzen) · 3 Zähne und Klauen (Elfenbein/Gold)
 */
export const SKIN_FRAG = /* glsl */ `
precision highp float;
varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying float vKind;
uniform vec2 uTile; uniform float uBellyAmt;
${COMMON}
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  if (!gl_FrontFacing) N = -N;
  float u = vUv.x, a = vUv.y;
  vec3 base; vec3 em = vec3(0.0); float spec = 0.3; float gloss = 26.0; vec3 specCol = vec3(0.8, 1.0, 0.92);
  if (vKind < 1.5) {
    // Überlappende Schuppen: zwei versetzte Lagen, die jeweils zum Schweif hin ansteigen (wie Dachziegel).
    vec2 g = vUv * uTile;
    vec2 ia = floor(g), fa = fract(g) - 0.5;
    vec2 ib = floor(g + 0.5), fb = fract(g + 0.5) - 0.5;
    float ha = 0.62 - length(fa*vec2(1.0, 1.08)) + fa.x*0.5;
    float hb = 0.62 - length(fb*vec2(1.0, 1.08)) + fb.x*0.5;
    float top = step(hb, ha);
    vec2 id = mix(ib + 17.0, ia, top);
    float hh = max(ha, hb);
    float edge = abs(ha - hb);
    float fw = fwidth(g.x) + fwidth(g.y);
    float detail = 1.0 - smoothstep(0.3, 0.95, fw);
    float dome = smoothstep(0.1, 0.75, hh);
    float groove = 1.0 - smoothstep(0.0, 0.07 + fw*0.5, edge);
    float hs = h21(id);
    float isBody = 1.0 - step(0.5, vKind);
    float belly = uBellyAmt * (1.0 - smoothstep(0.085, 0.15, abs(a - 0.5)));
    float pf = fract(u*uTile.x*0.5);
    float plate = smoothstep(0.0, 0.16, pf) * smoothstep(1.0, 0.8, pf);
    float h = mix(hh*1.3, plate, belly);
    N = perturb(N, vW, h*detail, 0.045);
    float goldPick = step(1.0 - 0.13*uGoldAmt*(0.35 + 0.65*isBody), hs) * (1.0 - belly);
    float dull = uHurt * step(0.45, h21(id + 4.7));
    vec3 scaleCol = mix(uBack*0.3, uBack*1.1, dome) * (0.8 + 0.4*hs);
    vec3 goldCol = uGold * (0.4 + 0.62*dome) * (1.0 - 0.75*dull);
    scaleCol = mix(scaleCol, goldCol, goldPick);
    scaleCol *= 1.0 - 0.72*groove;
    vec3 farCol = mix(uBack*0.7, uGold*0.7, 0.08*uGoldAmt);
    scaleCol = mix(farCol, scaleCol, detail);
    vec3 bellyCol = mix(uBelly*0.5, uBelly, plate*detail + (1.0 - detail)*0.7);
    base = mix(scaleCol, bellyCol, belly);
    spec = mix(0.3 + 1.1*goldPick*(1.0 - dull), 0.22, belly) * (0.3 + 0.7*dome);
    gloss = mix(26.0, 70.0, goldPick);
    specCol = mix(specCol, uGold*1.5, goldPick);
    float body = 1.0 - step(0.5, vKind);
    // Energielinien in den Fugen zwischen den Schuppen, mit einem Impuls, der durch den Körper läuft.
    float flow = 0.5 + 0.5*sin(u*34.0 - uTime*1.3 + a*3.0);
    float pulse = uPulse < -0.5 ? 0.0 : exp(-pow((u - uPulse)/0.075, 2.0));
    float lines = groove * detail * (1.0 - belly);
    lines *= isBody;
    em += uGlow * lines * (0.05 + 0.3*flow*uEnergy + 1.8*pulse*body);
    em += uGlow * pulse * 0.45 * body;
    // Sternbild: einzelne helle Punkte, Anlehnung an den Drachen der App.
    vec2 cg = vec2(u*uTile.x/6.5, a*uTile.y/5.5); vec2 ci = floor(cg); vec2 cf = fract(cg) - 0.5;
    vec2 off = (vec2(h21(ci + 3.1), h21(ci + 9.2)) - 0.5)*0.6;
    float st = step(0.6, h21(ci)) * exp(-dot(cf - off, cf - off)*110.0);
    float tw = 0.7 + 0.3*sin(uTime*1.6 + h21(ci)*40.0);
    em += mix(uGlow, vec3(1.0), 0.55) * st * tw * 1.7 * (1.0 - belly) * uEnergy * body;
    // Goldener Lichtreflex, der über die Schuppen wandert.
    float sh = uSheen < -0.5 ? 0.0 : exp(-pow((u - uSheen)/0.06, 2.0)) * body;
    em += uGold * sh * (0.35 + 0.9*dome) * 1.2;
  } else if (vKind < 2.5) {
    float ridge = 0.5 + 0.5*sin(u*46.0 + sin(a*6.283)*1.5);
    N = perturb(N, vW, ridge, 0.012);
    base = uGold * (0.4 + 0.3*ridge) * (1.0 - 0.5*uHurt);
    spec = 1.0; gloss = 54.0; specCol = uGold*1.4;
    float tip = smoothstep(0.3, 1.0, u);
    float flick = 0.8 + 0.2*sin(uTime*3.1 + u*18.0);
    em = mix(uGold, uGlow, tip) * tip * tip * flick * (0.2 + 1.3*uEnergy);
  } else {
    base = mix(vec3(0.6, 0.58, 0.48), uGold, 0.25) * (0.5 + 0.4*u);
    spec = 0.9; gloss = 60.0; specCol = vec3(1.0, 0.97, 0.85);
  }
  gl_FragColor = vec4(shade(base, em, N, V, spec, gloss, specCol), 1.0);
}`;

export const WING_VERT = /* glsl */ `
varying vec2 vUv; varying vec3 vW;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vW = wp.xyz; vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
export const WING_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; varying vec3 vW;
${COMMON}
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 w = f*f*(3.0 - 2.0*f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), w.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), w.x), w.y); }
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(cross(dFdx(vW), dFdy(vW)));
  if (dot(N, V) < 0.0) N = -N;
  float u = vUv.x, v = vUv.y;
  float fx = fract(u*4.0);
  float bone = exp(-min(fx, 1.0 - fx)*30.0);
  float veins = pow(vn(vec2(u*30.0 + v*4.0, v*7.0)), 3.0) + 0.6*pow(vn(vec2(u*70.0, v*18.0 + 4.0)), 4.0);
  vec3 base = mix(uBack*0.5, mix(uBack, uGlow, 0.3)*0.75, v) * (0.75 + 0.6*veins);
  base = mix(base, uGold*0.7, bone*0.45 + smoothstep(0.93, 1.0, v)*0.5);
  // Lichtdurchlässige Flughaut: Gegenlicht scheint durch.
  float through = pow(max(dot(-V, normalize(uLight)), 0.0), 2.0);
  vec2 sg = vec2(u*10.0, v*7.0); vec2 si = floor(sg);
  vec2 so = fract(sg) - 0.5 - (vec2(h21(si + 3.1), h21(si + 9.2)) - 0.5)*0.6;
  float star = step(0.6, h21(si)) * exp(-dot(so, so)*80.0);
  float flow = 0.5 + 0.5*sin(v*9.0 - uTime*1.1 + u*6.0);
  vec3 em = uGlow*(0.06 + 0.16*v*flow*uEnergy + through*0.5*uLit + veins*0.14*uEnergy) + mix(uGlow, vec3(1.0), 0.5)*star*1.5*uEnergy + uGold*bone*0.16*uEnergy;
  vec3 col = shade(base, em, N, V, 0.35, 30.0, vec3(0.8, 1.0, 0.92));
  float alpha = mix(0.62, 0.9, max(bone, veins*0.6)) * (0.55 + 0.45*smoothstep(0.0, 0.25, v));
  gl_FragColor = vec4(col, alpha);
}`;

/** Flammenartige Mähne und Rückenkamm (instanziert), wehen im Flugwind. */
export const MANE_VERT = /* glsl */ `
attribute float aPhase;
varying float vT; varying vec3 vN; varying vec3 vW;
uniform float uTime, uWind;
void main(){
  vec3 p = position;
  float t = clamp(p.y, 0.0, 1.0);
  float w = 0.5 + uWind;
  p.x += sin(uTime*(1.8 + uWind*2.2) + aPhase*6.283 + t*3.4) * 0.17 * t * t * w - uWind*0.22*t*t;
  p.z += cos(uTime*(1.5 + uWind*1.7) + aPhase*9.0 + t*2.2) * 0.12 * t * t * w;
  mat4 mm = modelMatrix * instanceMatrix;
  vec4 wp = mm * vec4(p, 1.0);
  vN = normalize(mat3(mm) * vec3(0.0, 0.0, 1.0));
  vW = wp.xyz; vT = t;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
export const MANE_FRAG = /* glsl */ `
precision highp float;
varying float vT; varying vec3 vN; varying vec3 vW;
${COMMON}
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN); if (dot(N, V) < 0.0) N = -N;
  vec3 base = mix(uBack*0.8, mix(uGlow, uGold, 0.35)*0.8, smoothstep(0.1, 1.0, vT));
  float flick = 0.85 + 0.15*sin(uTime*2.6 + vT*9.0 + vW.x*3.0);
  vec3 em = mix(uGlow, uGold, 0.25 + 0.3*vT) * (0.05 + 0.85*vT*vT*flick) * (0.25 + 0.9*uEnergy);
  gl_FragColor = vec4(shade(base, em, N, V, 0.25, 20.0, vec3(0.8, 1.0, 0.92)), 1.0);
}`;

/** Barteln: lange, im Flugwind nachschwingende Fäden. */
export const FLOW_VERT = /* glsl */ `
uniform float uTime, uWind, uSide, uKind;
varying vec3 vN; varying vec3 vW; varying vec2 vUv; varying float vKind;
void main(){
  vec3 p = position;
  float t = uv.x, k = t*t;
  p.y += sin(uTime*(1.4 + uWind*1.6) + t*5.5 + uSide*1.7) * 0.2 * k;
  p.z += cos(uTime*(1.1 + uWind*1.2) + t*4.2 + uSide) * 0.14 * k * uSide;
  p.x -= uWind * 0.5 * k; p.z -= uSide * uWind * 0.28 * k;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vW = wp.xyz; vUv = uv; vKind = uKind;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;

export const EYE_VERT = /* glsl */ `
varying vec3 vO; varying vec3 vN; varying vec3 vW;
void main(){
  vO = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal); vW = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
/** Auge: smaragdgrüne Iris mit Faserstruktur, Schlitzpupille, Glanzlicht, Lider (Blinzeln). */
export const EYE_FRAG = /* glsl */ `
precision highp float;
varying vec3 vO; varying vec3 vN; varying vec3 vW;
uniform vec3 uFwd, uUp; uniform float uOpen, uLook;
${COMMON}
void main(){
  vec3 V = normalize(cameraPosition - vW);
  vec3 N = normalize(vN);
  vec3 f = normalize(uFwd), up = normalize(uUp - f*dot(uUp, f)), rt = cross(up, f);
  float px = dot(vO, rt) + uLook*0.12, py = dot(vO, up), pz = dot(vO, f);
  float r = length(vec2(px, py));
  float ang = atan(py, px);
  float iris = smoothstep(0.78, 0.7, r) * step(0.0, pz);
  float fibre = 0.6 + 0.4*sin(ang*26.0 + sin(r*30.0)*1.2);
  vec3 irisCol = mix(uGlow*1.25, uBack*0.9, smoothstep(0.15, 0.78, r)) * fibre;
  irisCol += uGold * 0.5 * exp(-pow((r - 0.2)/0.09, 2.0));
  float pupil = smoothstep(1.0, 0.82, length(vec2(px/0.1, py/0.52)));
  vec3 sclera = uBack*0.25 + vec3(0.02, 0.05, 0.04);
  vec3 col = mix(sclera, irisCol*(0.5 + 1.5*uEnergy), iris);
  col = mix(col, vec3(0.0, 0.01, 0.01), pupil*iris);
  float glint = pow(max(dot(N, normalize(normalize(uLight) + V)), 0.0), 90.0);
  col += vec3(1.0)*glint*0.9*uLit;
  // Lider: oberes Lid senkt sich, unteres hebt sich leicht.
  float lidTop = mix(-0.25, 0.92, uOpen), lidBot = mix(-0.25, -0.8, uOpen);
  float lid = smoothstep(lidTop - 0.06, lidTop, py) + smoothstep(lidBot + 0.06, lidBot, py);
  vec3 lidCol = uBack*0.4*uLit*(0.6 + 0.4*max(dot(N, normalize(uLight)), 0.0));
  col = mix(col, lidCol, clamp(lid, 0.0, 1.0));
  float l = dot(col, vec3(0.3, 0.55, 0.15));
  col = mix(col, vec3(l)*vec3(0.62, 0.72, 1.0), uGhost*0.8);
  gl_FragColor = vec4(col, 1.0);
}`;

export const EYEGLOW_FRAG = /* glsl */ `
precision highp float; uniform vec3 uCol; uniform float uI; varying vec2 vUv;
void main(){
  vec2 c = vUv - 0.5; float r = length(c);
  float g = 0.012/(r*r + 0.012) * smoothstep(0.5, 0.12, r);
  float streak = exp(-abs(c.y)*38.0) * exp(-abs(c.x)*5.0) * 0.6;
  gl_FragColor = vec4(uCol*(g*0.55 + streak)*uI, 1.0);
}`;
