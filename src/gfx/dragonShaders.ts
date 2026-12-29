/**
 * Materialien des Drachen. Alles ist prozedural (keine Texturen): Schuppenrelief, goldene
 * Einzelschuppen, Energielinien zwischen den Schuppen, Sternbild-Punkte, Augen, Flughaut.
 * Dadurch bleibt die Oberfläche auch in Nahaufnahmen scharf.
 */

const COMMON = /* glsl */ `
uniform vec3 uBack, uBelly, uGold, uGlow, uLight, uAmbA, uAmbB, uRim;
uniform float uVit, uEnergy, uTime, uLit, uGoldAmt, uSheen, uPulse, uHurt, uGhost;
float sq(float x){ return x*x; }
float h21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
/** Relief ohne Tangenten: Höhenfeld über Bildschirmableitungen (Mikkelsen). */
vec3 perturb(vec3 N, vec3 p, float h, float k){
  vec3 dpx = dFdx(p), dpy = dFdy(p);
  float hx = dFdx(h), hy = dFdy(h);
  vec3 r1 = cross(dpy, N), r2 = cross(N, dpx);
  float det = dot(dpx, r1);
  return normalize(abs(det)*N - k*sign(det)*(hx*r1 + hy*r2));
}
/** Lebenskraft (entsättigt und kühlt aus) und Spiegelgestalt (blass, bläulich). */
vec3 life(vec3 col){
  float l = dot(col, vec3(0.3, 0.55, 0.15));
  col = mix(vec3(l)*vec3(0.62, 0.7, 0.84)*1.15 + vec3(0.012, 0.016, 0.03), col, uVit);
  return mix(col, vec3(l)*vec3(0.62, 0.72, 1.0)*0.85 + vec3(0.02, 0.03, 0.07), uGhost);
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
  col = life(col);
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
 * Sternendrache nach dem Vorbild der App (Design Ilias): kein fester Schuppenpanzer, sondern ein
 * dunkler Körper, der von innen leuchtet – helle Kontur, Lichtfäden zwischen den Schuppen,
 * Strähnen entlang des Körpers und Sternpunkte.
 * vKind: 0 Körper · 1 Kopf und Gliedmaßen · 2 Geweih, Barteln, Flügelknochen (Lichtadern) · 3 Zähne und Klauen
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
  float rim = pow(clamp(1.0 - dot(N, V), 0.0, 1.0), 2.2);
  vec3 base; vec3 em = vec3(0.0); float spec = 0.3; float gloss = 26.0; vec3 specCol = vec3(0.8, 1.0, 0.92);
  if (vKind < 1.5) {
    // Überlappende Schuppen: zwei versetzte Lagen. Sichtbar bleiben vor allem ihre leuchtenden Fugen.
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
    N = perturb(N, vW, h*detail, 0.04);
    float goldPick = step(1.0 - 0.06*uGoldAmt*(0.35 + 0.65*isBody), hs) * (1.0 - belly);
    float dull = uHurt * step(0.45, h21(id + 4.7));
    vec3 scaleCol = mix(uBack*0.08, uBack*0.42, dome) * (0.8 + 0.4*hs);
    scaleCol = mix(scaleCol, uGold*(0.25 + 0.4*dome)*(1.0 - 0.75*dull), goldPick);
    scaleCol = mix(uBack*0.24, scaleCol, detail);
    vec3 bellyCol = uBack*(0.1 + 0.2*plate*detail);
    base = mix(scaleCol, bellyCol, belly);
    spec = (0.25 + 0.9*goldPick*(1.0 - dull)) * (0.3 + 0.7*dome);
    gloss = mix(30.0, 70.0, goldPick);
    specCol = mix(uGlow, uGold*1.5, goldPick);
    float en = 0.3 + 0.7*uEnergy;
    // Leuchtende Kontur: der Körper zeichnet sich als Lichtgestalt ab.
    em += uGlow * rim * (0.5 + 0.75*uEnergy);
    // Lichtfäden in den Fugen, mit einem Impuls, der durch den Körper läuft.
    float flow = 0.5 + 0.5*sin(u*34.0 - uTime*1.3 + a*3.0);
    float pulse = uPulse < -0.5 ? 0.0 : exp(-sq((u - uPulse)/0.075));
    // Ruhiger Eigenpuls vom Kopf zum Schweif (Lebenszeichen), unabhängig von der Regie.
    float beat = exp(-sq((u - fract(uTime*0.16))/0.06)) * uEnergy * isBody;
    float lines = groove * detail * (1.0 - 0.6*belly) * (1.0 - 0.7*dull);
    em += uGlow * lines * (0.16 + 0.42*flow*en + 1.8*pulse*isBody + 0.9*beat);
    em += uGlow * (pulse*0.45 + beat*0.14) * isBody;
    // Strähnen aus Licht entlang des Körpers.
    float st1 = pow(max(0.0, 0.5 + 0.5*sin(a*44.0 + u*38.0 + sin(u*13.0 + uTime*0.4)*2.2)), 7.0);
    em += uGlow * st1 * 0.22 * en * (1.0 - belly) * (0.4 + 0.6*detail);
    // Bauchplatten: feine Querlinien.
    em += uGlow * belly * (1.0 - plate) * 0.22 * en * detail;
    // Sternpunkte, wie im Sternbild der App.
    vec2 cg = vec2(u*uTile.x/5.0, a*uTile.y/4.2); vec2 ci = floor(cg); vec2 cf = fract(cg) - 0.5;
    vec2 off = (vec2(h21(ci + 3.1), h21(ci + 9.2)) - 0.5)*0.6;
    float dd = dot(cf - off, cf - off);
    float stp = step(0.5, h21(ci)) * (exp(-dd*130.0) + 0.22*exp(-dd*22.0));
    float tw = 0.7 + 0.3*sin(uTime*1.6 + h21(ci)*40.0);
    em += mix(uGlow, vec3(1.0), 0.6) * stp * tw * 2.0 * (1.0 - belly) * en;
    // Goldener Lichtreflex, der über die Schuppen wandert.
    float sh = uSheen < -0.5 ? 0.0 : exp(-sq((u - uSheen)/0.06)) * isBody;
    em += uGold * sh * (0.35 + 0.9*dome) * 1.2;
  } else if (vKind < 2.5) {
    // Lichtadern: zur Spitze hin heller, mit leichtem Flackern wie bei einem Blitz.
    float tip = smoothstep(0.0, 1.0, u);
    float flick = 0.82 + 0.18*sin(uTime*3.1 + u*18.0);
    base = uBack*0.2;
    spec = 0.5; gloss = 50.0; specCol = uGlow;
    em = mix(uGlow, vec3(1.0), 0.35*tip) * (0.3 + 0.9*tip) * flick * (0.3 + 0.9*uEnergy) * (1.0 - 0.5*uHurt)
       + uGlow * rim * 0.5 + uGold * uGoldAmt * 0.12 * (1.0 - tip);
  } else {
    base = mix(vec3(0.5, 0.72, 0.64), uGlow, 0.35) * (0.45 + 0.4*u);
    spec = 0.9; gloss = 60.0; specCol = vec3(0.9, 1.0, 0.95);
    em = uGlow * (0.12 + 0.3*u) * (0.3 + 0.7*uEnergy);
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
/** Schwingen aus Licht: keine Haut, sondern ein Schleier aus Adern, Sternpunkten und heller Kante (additiv). */
export const WING_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv; varying vec3 vW;
${COMMON}
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 w = f*f*(3.0 - 2.0*f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), w.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), w.x), w.y); }
void main(){
  float u = vUv.x, v = vUv.y;
  float fx = fract(u*4.0);
  float bone = exp(-min(fx, 1.0 - fx)*26.0);
  float fil = pow(max(0.0, 0.5 + 0.5*sin(u*150.0 + vn(vec2(u*9.0, v*5.0))*7.0)), 9.0) * (0.35 + 0.65*v);
  float veins = pow(vn(vec2(u*30.0 + v*4.0, v*7.0)), 3.0);
  float edge = smoothstep(0.84, 1.0, v);
  float flow = 0.5 + 0.5*sin(v*9.0 - uTime*1.1 + u*6.0);
  vec2 sg = vec2(u*12.0, v*8.0); vec2 si = floor(sg);
  vec2 so = fract(sg) - 0.5 - (vec2(h21(si + 3.1), h21(si + 9.2)) - 0.5)*0.6;
  float star = step(0.55, h21(si)) * exp(-dot(so, so)*90.0);
  float en = 0.25 + 0.75*uEnergy;
  vec3 em = uGlow*(0.04 + 0.28*fil + 0.14*veins + 0.42*bone + 0.5*edge + 0.08*v*flow)*en
          + mix(uGlow, vec3(1.0), 0.55)*star*1.3*en;
  float fade = 0.4 + 0.6*smoothstep(0.0, 0.3, v);
  gl_FragColor = vec4(max(life(em)*fade, 0.0), 1.0);
}`;

/** Mähne, Rückenkamm und Flankenhaar: Flammen aus Licht (instanziert, additiv), wehen im Flugwind. */
export const MANE_VERT = /* glsl */ `
attribute float aPhase; attribute float aSide;
varying float vT; varying float vSide; varying vec3 vW;
uniform float uTime, uWind;
void main(){
  vec3 p = position;
  float t = clamp(p.y, 0.0, 1.0);
  float w = 0.5 + uWind;
  p.x += sin(uTime*(1.8 + uWind*2.2) + aPhase*6.283 + t*3.4) * 0.19 * t * t * w - uWind*0.24*t*t;
  p.z += cos(uTime*(1.5 + uWind*1.7) + aPhase*9.0 + t*2.2) * 0.14 * t * t * w;
  mat4 mm = modelMatrix * instanceMatrix;
  vec4 wp = mm * vec4(p, 1.0);
  vW = wp.xyz; vT = t; vSide = aSide;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
export const MANE_FRAG = /* glsl */ `
precision highp float;
varying float vT; varying float vSide; varying vec3 vW;
${COMMON}
void main(){
  float across = clamp(1.0 - vSide*vSide, 0.0, 1.0);
  float core = pow(across, 2.5);
  float flick = 0.8 + 0.2*sin(uTime*2.6 + vT*9.0 + vW.x*3.0);
  float along = smoothstep(0.0, 0.12, vT) * (1.0 - smoothstep(0.35, 1.0, vT)*0.85);
  vec3 col = mix(uGlow, vec3(1.0), 0.45*core*(1.0 - vT));
  col = mix(col, uGold, 0.12*uGoldAmt*vT);
  float i = (0.22*across + 0.55*core) * along * flick * (0.35 + 0.65*uEnergy);
  gl_FragColor = vec4(max(life(col)*i, 0.0), 1.0);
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
  irisCol += uGold * 0.5 * exp(-sq((r - 0.2)/0.09));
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

/** Sternbild über dem Körper: Sternpunkte (mit Strahlenkreuz) und feine Verbindungslinien. */
export const STAR_VERT = /* glsl */ `
attribute float aSize; attribute float aPhase;
uniform float uTime, uPx, uS;
varying float vA;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  vA = 0.6 + 0.4*sin(uTime*(1.1 + aPhase*2.0) + aPhase*40.0);
  gl_PointSize = max(2.0, aSize * uS * uPx / max(0.1, -mv.z));
}`;
export const STAR_FRAG = /* glsl */ `
precision highp float;
uniform vec3 uCol; uniform float uI;
varying float vA;
void main(){
  vec2 c = gl_PointCoord - 0.5; float r2 = dot(c, c);
  float core = exp(-r2*120.0), halo = exp(-r2*16.0)*0.3;
  float ray = (exp(-abs(c.x)*46.0)*exp(-abs(c.y)*6.0) + exp(-abs(c.y)*46.0)*exp(-abs(c.x)*6.0))*0.4;
  vec3 col = mix(uCol, vec3(1.0), clamp(core*1.2, 0.0, 1.0)) * (core*1.3 + halo + ray);
  gl_FragColor = vec4(col * vA * uI * smoothstep(0.5, 0.4, sqrt(r2)), 1.0);
}`;
export const LINK_VERT = /* glsl */ `
attribute float aA; varying float vA;
void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
export const LINK_FRAG = /* glsl */ `
precision highp float; uniform vec3 uCol; uniform float uI; varying float vA;
void main(){ gl_FragColor = vec4(uCol * vA * uI, 1.0); }`;

/** Sternenstaub, den der Drache im Flug hinter sich lässt (Weltkoordinaten, verglüht). */
export const TRAIL_VERT = /* glsl */ `
attribute float aBirth; attribute vec3 aSeed;
uniform float uTime, uPx, uS;
varying float vA;
void main(){
  float age = uTime - aBirth, lifeT = 1.3 + aSeed.x*1.3;
  float k = clamp(age/lifeT, 0.0, 1.0);
  vec3 p = position + (aSeed - 0.5)*age*0.55*uS + vec3(0.0, -0.12, 0.0)*age*age*uS;
  vec4 mv = viewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  vA = (1.0 - k)*(1.0 - k) * step(0.0, age) * step(age, lifeT) * (0.5 + 0.5*aSeed.y);
  gl_PointSize = max(1.5, (0.05 + 0.09*aSeed.z) * (1.0 - 0.5*k) * uS * uPx / max(0.1, -mv.z));
}`;
export const TRAIL_FRAG = /* glsl */ `
precision highp float; uniform vec3 uCol; uniform float uI; varying float vA;
void main(){
  vec2 c = gl_PointCoord - 0.5; float r2 = dot(c, c);
  float g = exp(-r2*60.0) + exp(-r2*12.0)*0.25;
  gl_FragColor = vec4(mix(uCol, vec3(1.0), 0.4*exp(-r2*140.0)) * g * vA * uI, 1.0);
}`;
