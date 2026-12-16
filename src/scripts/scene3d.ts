/**
 * Pemandangan 3D (Three.js): lantai papan catur di bawah lapisan air yang memantul,
 * lima Raja raksasa 3D, dan black hole dengan cahaya sabit. Semua dibuat dari kode.
 * prefers-reduced-motion → hanya satu frame statis (tanpa riak/gerak kamera).
 */
import * as THREE from 'three';
import { pageSignal } from './page';
import { isBackgroundPaused, onBackgroundChange } from './background';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { withBase } from '../lib/url';

/* Karakter di layar judul. Model sudah dioptimalkan untuk web (public/models). */
const HERO = {
  url: withBase('/models/hero.glb'),
  height: 4,   // tinggi di dunia 3D
  dist: 40,      // jarak dari kamera
  side: 0,       // posisi mendatar: 0 = tengah, 1 = tepi kanan layar
  turn: Math.PI / 1.5, // membelakangi kamera, menghadap black hole
  sink: 0.3,     // seberapa dalam kaki tenggelam di air (0 = berdiri di atas air)
  hair: '#0a0a0c',   // warna rambut
  hairFrom: 0.86,    // batas bawah area rambut (porsi tinggi badan, 0 = kaki, 1 = ujung kepala)
  wind: 4,           // goyangan ujung jubah (0 = diam, 2 = angin kencang)
  windSpeed: 2,      // kecepatan goyangan
  gravity: 0.7,      // jubah yang terangkat ditarik turun (0 = bentuk asli model, 1 = jatuh penuh)
};

const BG = new THREE.Color('#0b0c10');
const CAM_Y = 4;
const HORIZON_FROM_TOP = 0.45; // selaras dengan tata letak judul/menu (45vh)

/* ------------------------------------------------------------------
 * Bidak Raja: profil putar (lathe) dari siluet yang sama dengan versi SVG.
 * Satuan: tinggi total 260, jari-jari maksimal ±49.
 * ------------------------------------------------------------------ */
const KING_PROFILE: [number, number][] = [
  [0, 0], [48, 0], [49, 3], [48, 8], [46, 12], [48, 16], [46, 20], [41, 28], [35, 38], [28, 55],
  [30, 59], [28, 62], [24, 64], [21, 70], [18, 80], [16.5, 100], [16, 110], [16, 143], [30, 144.5],
  [38, 148], [40, 153], [35, 158], [22, 159], [23, 160], [25.5, 163], [24, 166], [21, 168], [22, 170],
  [25, 173], [23, 176], [21, 178], [27, 192], [35, 206], [36.5, 211], [32, 215], [18, 215.5],
  [7, 217], [9, 220], [6, 222], [6, 229], [0, 229],
];

function makeKingGeometry() {
  const lathe = new THREE.LatheGeometry(
    KING_PROFILE.map(([r, h]) => new THREE.Vector2(r, h)),
    56,
  );
  // salib: batang tegak, lengan, dan tonjolan atas
  const parts = [
    new THREE.BoxGeometry(20, 27, 12).translate(0, 242.5, 0),
    new THREE.BoxGeometry(40, 17, 11).translate(0, 240.5, 0), // lebih tipis: hindari z-fighting
    new THREE.BoxGeometry(14, 4, 10).translate(0, 258, 0),
  ];
  return { lathe, parts };
}

/* ------------------------------------------------------------------
 * Air di atas papan catur (shader untuk Reflector)
 * ------------------------------------------------------------------ */
export const WATER = {
  waves: 17,          // jumlah lapis gelombang (lebih banyak = lebih detail, lebih berat)
  wavesMobile: 9,     // jumlah lapis di layar kecil (HP)
  scale: 0.9,         // ukuran riak: >1 lebih lebar/landai, <1 lebih kecil/rapat
  speed: 0.4,         // kecepatan riak
  wind: 0.5,          // 0 = riak dari segala arah, 1 = semua searah angin
  choppy: 0.3,        // kekasaran permukaan (makin besar makin bergelombang)
  distort: 0.02,      // seberapa kuat pantulan bergoyang oleh riak
  streak: 0,      // pantulan memanjang/kabur vertikal di kejauhan (0 = cermin tajam)
  fresnelMin: 0.2,   // kekuatan pantulan saat melihat lurus ke bawah
  glint: 0.9,         // kilau tajam dari black hole di puncak riak
  glintSharp: 560,    // makin besar makin kecil & tajam titik kilaunya
  caustics: 0.35,     // pola cahaya bergerak di dasar (papan catur)
  deep: '#0a1622',    // warna air dalam (dasar memudar ke warna ini)
  absorb: 0.01,       // seberapa cepat dasar memudar ke warna air dalam
};
const WAVE_COUNT =
  typeof matchMedia !== 'undefined' && matchMedia('(max-width: 640px)').matches
    ? WATER.wavesMobile
    : WATER.waves;

const WaterShader = {
  name: 'ChessWater',
  uniforms: {
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    uTime: { value: 0 },
    uCam: { value: new THREE.Vector3() },
    uLight: { value: new THREE.Color('#2a2e3c') },
    uDark: { value: new THREE.Color('#07080b') },
    uFog: { value: BG.clone() },
    uSq: { value: 2.6 },
    uScale: { value: WATER.scale },
    uSpeed: { value: WATER.speed },
    uWind: { value: WATER.wind },
    uChoppy: { value: WATER.choppy },
    uDistort: { value: WATER.distort },
    uStreak: { value: WATER.streak },
    uFresMin: { value: WATER.fresnelMin },
    uGlint: { value: WATER.glint },
    uGlintSharp: { value: WATER.glintSharp },
    uCaustics: { value: WATER.caustics },
    uDeep: { value: new THREE.Color(WATER.deep) },
    uAbsorb: { value: WATER.absorb },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec3 vWorld;
    #include <common>
    #include <logdepthbuf_pars_vertex>
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorld = wp.xyz;
      vUv = textureMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */ `
    #define WAVES ${WAVE_COUNT}
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform vec3 uCam;
    uniform vec3 uLight;
    uniform vec3 uDark;
    uniform vec3 uFog;
    uniform float uSq;
    uniform float uScale, uSpeed, uWind, uChoppy, uDistort, uStreak;
    uniform float uFresMin, uGlint, uGlintSharp, uCaustics, uAbsorb;
    uniform vec3 uDeep;
    varying vec4 vUv;
    varying vec3 vWorld;
    #include <logdepthbuf_pars_fragment>

    // Permukaan air = tumpukan banyak gelombang berarah: tiap lapis lebih kecil, lebih
    // cepat pudar, dan arahnya menyebar di sekitar arah angin. Puncaknya dibuat lancip
    // (exp(sin)) seperti air sungguhan, dan tiap lapis sedikit menggeser lapis berikutnya
    // agar polanya tidak terlihat berulang.
    // Hasil: xy = kemiringan (dh/dx, dh/dz), z = kelengkungan (untuk kaustik).
    vec3 waves(vec2 p, float t, float dist) {
      vec3 acc = vec3(0.0);
      float a = 1.0;
      float k = 0.22 / uScale;
      for (int i = 0; i < WAVES; i++) {
        float fi = float(i);
        float ang = mix(fract(fi * 0.618034) * 6.2832, (fract(fi * 0.618034) - 0.5) * 2.2, uWind);
        vec2 d = vec2(sin(ang), cos(ang));
        float w = sqrt(9.8 * k) * uSpeed;          // gelombang besar lebih lambat (seperti air asli)
        float th = dot(d, p) * k + t * w + fi * 1.7;
        float s = sin(th), c = cos(th);
        float e = exp(s - 1.0);
        float lod = 1.0 - smoothstep(250.0, 1100.0, k * dist); // riak terlalu kecil di layar → pudar (anti kerlip)
        float ak = a * e * lod;
        acc.xy += d * (ak * k * c);
        acc.z += ak * k * k * (c * c - s);
        p -= d * (ak * c) * 0.35;
        a *= 0.8;
        k *= 1.19;
      }
      return acc;
    }

    void main() {
      #include <logdepthbuf_fragment>
      vec3 toCam = uCam - vWorld;
      float dist = length(toCam);
      vec3 V = toCam / dist;
      vec3 W = waves(vWorld.xz, uTime, dist);
      vec3 N = normalize(vec3(-W.x * uChoppy, 1.0, -W.y * uChoppy));

      // pantulan, terdistorsi oleh riak (makin jauh makin tenang) dan memanjang vertikal
      // di kejauhan seperti lampu yang terpantul di danau
      float amp = uDistort * clamp(40.0 / dist, 0.15, 1.0);
      vec2 ruv = vUv.xy / vUv.w + N.xz * amp;
      float st = uStreak * smoothstep(5.0, 120.0, dist);
      vec3 refl = texture2D(tDiffuse, ruv).rgb * 0.36;
      refl += texture2D(tDiffuse, ruv + vec2(0.0, st)).rgb * 0.22;
      refl += texture2D(tDiffuse, ruv - vec2(0.0, st)).rgb * 0.22;
      refl += texture2D(tDiffuse, ruv + vec2(0.0, st * 2.0)).rgb * 0.1;
      refl += texture2D(tDiffuse, ruv - vec2(0.0, st * 2.0)).rgb * 0.1;
      refl = refl / (1.0 + refl * 0.9); // redam pantulan yang sangat terang

      // papan catur di bawah air, ikut terbiaskan riak
      vec2 cp = vWorld.xz + N.xz * 0.6;
      vec2 cell = floor(cp / uSq);
      float chk = mod(cell.x + cell.y, 2.0);
      vec3 floorCol = mix(uDark, uLight, chk);
      // kaustik: cahaya terkumpul di bawah lengkungan riak → garis terang bergerak di dasar
      float caus = pow(clamp(W.z * 0.8, 0.0, 1.0), 2.0) * (1.0 - smoothstep(15.0, 110.0, dist));
      floorCol += vec3(0.5, 0.72, 0.9) * caus * uCaustics * 0.3;
      floorCol = mix(floorCol, uDark, smoothstep(30.0, 180.0, dist)); // pola memudar ke kejauhan

      // fresnel: dekat terlihat dasar, jauh seperti cermin
      float cosT = clamp(dot(N, V), 0.0, 1.0);
      // air menyerap cahaya: makin miring sudut pandang, makin tebal air yang ditembus
      float path = 1.0 / max(cosT, 0.08);
      floorCol = mix(floorCol, uDeep, 1.0 - exp(-uAbsorb * path));
      float fres = uFresMin + (1.0 - uFresMin) * pow(1.0 - cosT, 5.0);
      vec3 col = mix(floorCol, refl, fres);

      // kilau tajam ke arah black hole (berkelip di puncak riak)
      vec3 L = normalize(vec3(0.0, 0.12, -1.0));
      float rl = max(dot(reflect(-V, N), L), 0.0);
      float spec = pow(rl, uGlintSharp);
      col += vec3(0.85, 0.93, 1.0) * spec * uGlint;
      // jalur kilau lebar dari black hole ke arah penonton (tempat bayangan bidak terlihat)
      float sheen = pow(rl, 10.0) * smoothstep(12.0, 70.0, dist);
      col += vec3(0.62, 0.72, 0.82) * sheen * 0.32;

      col = mix(col, uFog, smoothstep(300.0, 1400.0, dist) * 0.6);
      gl_FragColor = vec4(col, 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
};

/* ------------------------------------------------------------------
 * Cahaya black hole: billboard dengan sabit terang di sisi kiri.
 * ------------------------------------------------------------------ */
export const BLACK_HOLE = {
  // distorsi (pelengkungan cahaya bintang & nebula di belakang black hole)
  lensing: 1.5,       // kekuatan distorsi (0 = mati, 1.5 = sangat kuat)
  twist: 0.6,         // pusaran: seberapa melintir bintang di dekat tepi (0 = lurus)
  // cahaya berputar di sekitar event horizon
  spin: 0.35,         // kecepatan putaran (negatif = arah sebaliknya)
  swirl: 1.0,         // kecerahan cahaya berputar (0 = mati)
  swirlWidth: 0.1,    // seberapa jauh cahaya menyebar keluar dari tepi (satuan = jari-jari)
  streaks: 3.0,       // jumlah serat cahaya di sekeliling lingkaran (besar = lebih banyak & pendek)
  doppler: 0.45,      // satu sisi lebih terang dari sisi lain (0 = sama rata)
  arc: 3.0,           // busur atas lebih tebal (bayangan sisi belakang piringan); 0 = rata
  // piringan cahaya melintang di tengah (garis horizontal)
  disk: 1.0,          // kecerahan piringan (0 = mati)
  diskLength: 3.7,    // panjang ke kiri/kanan dari pusat (satuan = jari-jari black hole)
  diskThick: 0.02,     // ketebalan bagian luar piringan (satuan = jari-jari)
  diskCenterThick: 0.03, // ketebalan garis di depan lubang hitam (bagian tengah)
  diskCenterBright: 0.9,  // kecerahan garis di depan lubang hitam (1 = sama dengan bagian luar)
  diskY: -0.02,           // geser garis piringan dari garis horizon (satuan = jari-jari; + naik, − turun)
  diskSpeed: 0.2,    // kecepatan aliran serat cahaya di piringan
};

function makeBlackHoleGlow(R: number) {
  const size = R * 5;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSpin: { value: BLACK_HOLE.spin },
      uSwirl: { value: BLACK_HOLE.swirl },
      uSwirlWidth: { value: BLACK_HOLE.swirlWidth },
      uStreaks: { value: BLACK_HOLE.streaks },
      uDoppler: { value: BLACK_HOLE.doppler },
      uArc: { value: BLACK_HOLE.arc },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uSpin, uSwirl, uSwirlWidth, uStreaks, uDoppler, uArc;
      varying vec2 vUv;

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise(vec3 x) {
        vec3 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                       mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                       mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }

      // Serat cahaya yang mengorbit: bagian dalam berputar lebih cepat (seperti planet),
      // jadi seratnya tertarik memanjang mengikuti lingkaran.
      vec3 swirlLight(float d, float a) {
        if (uSwirl <= 0.0) return vec3(0.0);
        float r = max(d, 1.0);
        float ang = a + uTime * uSpin / pow(r, 1.5);
        vec2 c = vec2(cos(ang), sin(ang)) * uStreaks;
        float n = noise(vec3(c, r * 16.0)) * 0.55
                + noise(vec3(c * 2.3, r * 38.0 + 4.0)) * 0.3
                + noise(vec3(c * 5.1, r * 80.0 + 9.0)) * 0.15;
        float fil = pow(smoothstep(0.45, 0.9, n), 1.5);
        // busur atas lebih tebal & terang: sisi belakang piringan yang "terangkat" oleh lensa
        float top = pow(max(sin(a), 0.0), 1.5) * uArc;
        float width = uSwirlWidth * (1.0 + top);
        float band = smoothstep(0.99, 1.04, d) * exp(-pow((d - 1.0) / width, 2.0)) * (1.0 + top * 0.35);
        float dop = max(0.0, 1.0 - uDoppler * cos(a));  // sisi kiri lebih terang
        vec3 ice = vec3(0.62, 0.83, 0.95);
        return mix(ice, vec3(1.0), fil) * fil * band * dop * uSwirl * 0.6;
      }

      void main() {
        vec2 p = (vUv - 0.5) * 5.0;           // satuan = jari-jari black hole
        float d = length(p);
        float a = atan(p.y, p.x);
        // cahaya rata di seluruh lingkaran; sisi kiri & kanan sedikit lebih tebal
        float w = pow(abs(cos(a)), 2.0);
        float pulse = 0.93 + 0.07 * sin(uTime * 0.3);
        float side = (0.9 + 0.1 * w) * pulse;
        float thick = mix(0.055, 0.085, w);
        float ring = exp(-pow((d - 1.0 - thick * 0.6) / thick, 2.0)) * side;
        float photon = exp(-pow((d - 1.01) / 0.012, 2.0)) * 0.9;
        float halo = exp(-max(d - 0.01, 0.0) * 9.9) * step(1.0, d) * (0.2 + 0.2 * w);
        float outer = exp(-max(d - 1.0, 0.0) * 1.1) * 0.022;
        vec3 white = vec3(1.0);
        vec3 ice = vec3(0.62, 0.83, 0.95);
        vec3 col = white * (ring * 1.6 + photon) + mix(ice, white, w) * halo + ice * outer;
        col += swirlLight(d, a);
        float edge = smoothstep(2.5, 2.1, d);
        gl_FragColor = vec4(col * edge, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
}

/**
 * Piringan cahaya (accretion disk) dilihat dari samping: pita horizontal tipis yang
 * melintang di depan black hole, menebal & berserabut ke kiri-kanan.
 * `s` = skala agar ukurannya di layar cocok dengan black hole (karena letaknya lebih dekat).
 */
function makeAccretionDisk(R: number, s: number) {
  const L = BLACK_HOLE.diskLength;
  const W = R * s * L * 2, H = R * s * 1.4;
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uDisk: { value: BLACK_HOLE.disk },
      uLen: { value: L },
      uThick: { value: BLACK_HOLE.diskThick },
      uCThick: { value: BLACK_HOLE.diskCenterThick },
      uCBright: { value: BLACK_HOLE.diskCenterBright },
      uSpeed: { value: BLACK_HOLE.diskSpeed },
      uDoppler: { value: BLACK_HOLE.doppler },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uDisk, uLen, uThick, uSpeed, uDoppler, uCThick, uCBright;
      varying vec2 vUv;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 x) {
        vec2 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
      }
      void main() {
        if (uDisk <= 0.0) discard;
        // satuan = jari-jari black hole; X kiri-kanan, Y atas-bawah
        float X = (vUv.x - 0.5) * 2.0 * uLen;
        float Y = (vUv.y - 0.5) * 1.4;
        float ax = abs(X);
        // tipis di depan lubang, menebal ke luar
        float th = mix(uCThick, uThick, smoothstep(0.9, uLen * 0.75, ax));
        float prof = exp(-pow(Y / th, 2.0));
        float core = exp(-pow(Y / (th * 0.25), 2.0));
        // serat memanjang horizontal yang mengalir (dua lapis beda kecepatan → tidak kaku)
        float t = uTime * uSpeed;
        float n = noise(vec2(X * 1.2 - t * 3.0, Y * 60.0 / (0.4 + th * 4.0))) * 0.6
                + noise(vec2(X * 3.1 - t * 5.0, Y * 140.0 / (0.4 + th * 4.0) + 7.0)) * 0.4;
        float fib = 0.12 + 0.88 * pow(smoothstep(0.5, 0.9, n), 1.5);
        // di depan lubang hitam: garis tipis redup; "kaki" terang tempat bertemu cincin
        float inside = 1.0 - smoothstep(0.85, 1.1, ax);
        float feet = exp(-pow((ax - 1.03) / 0.07, 2.0)) * exp(-pow(Y / 0.1, 2.0)) * 0.9;
        float dop = max(0.0, 1.0 - uDoppler * clamp(X / uLen, -1.0, 1.0) * 1.4); // kiri lebih terang
        float fade = 1.0 - smoothstep(uLen * 0.55, uLen, ax);
        float b = (prof * fib * 0.9 + core * 1.6) * mix(1.0, uCBright, inside) * fade * dop + feet;
        vec3 ice = vec3(0.6, 0.8, 0.96);
        vec3 col = mix(ice, vec3(1.0), clamp(core + feet, 0.0, 1.0)) * b * uDisk;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(W, H), mat);
}

/** Pita cahaya horizon putih kebiruan. */
function makeHorizonGlow() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        float y = abs(vUv.y - 0.5) * 2.0;
        float x = abs(vUv.x - 0.5) * 2.0;
        float band = exp(-y * y * 80.0) * 0.7 + exp(-y * 9.0) * 0.12;
        band *= 1.0 - smoothstep(0.35, 1.0, x);
        gl_FragColor = vec4(vec3(0.78, 0.9, 1.0) * band, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(4200, 160), mat);
}

/* ------------------------------------------------------------------
 * Partikel aura: titik cahaya lembut yang naik pelan.
 * Sebagian berkumpul di sekitar kaki bidak, sisanya melayang di area luas.
 * ------------------------------------------------------------------ */
const AURA = {
  count: 500,         // jumlah partikel
  nearKings: 0.6,     // porsi partikel yang muncul di sekitar bidak (0–1)
  height: 80,         // setinggi apa partikel naik sebelum menghilang
  speed: 1,         // kecepatan naik
  size: 0.4,          // ukuran partikel (satuan dunia)
  brightness: 2,    // kecerahan
};

/* Percikan cahaya kecil yang keluar dari permukaan air, terutama di dekat kamera. */
const SPARKS = {
  count: 900,         // jumlah titik (0 = mati)
  nearKings: 0,       // tidak berkumpul di bidak
  height: 6,          // naik setinggi ini lalu hilang
  speed: 0.7,         // kecepatan naik
  size: 0.05,         // ukuran titik
  brightness: 2.2,    // kecerahan
  sway: 0.25,         // goyangan ke samping
  near: 14,           // jarak terdekat dari kamera
  far: 150,           // jarak terjauh
};

function makeAura(
  kings: { x: number; z: number; h: number }[],
  cfg: typeof AURA & { sway?: number; near?: number; far?: number } = AURA,
) {
  const n = cfg.count;
  const base = new Float32Array(n * 3); // posisi dasar x, (fase naik), z
  const seed = new Float32Array(n * 4); // angka acak per partikel
  for (let i = 0; i < n; i++) {
    let x: number, z: number;
    if (Math.random() < cfg.nearKings) {
      const k = kings[i % kings.length];
      const ang = Math.random() * Math.PI * 2;
      const rad = (0.15 + Math.random() * 0.5) * k.h * 0.45;
      x = k.x + Math.cos(ang) * rad;
      z = k.z + Math.sin(ang) * rad;
    } else if (cfg.near !== undefined && cfg.far !== undefined) {
      const d = cfg.near + Math.random() * (cfg.far - cfg.near);
      x = (Math.random() * 2 - 1) * d * 0.9; // melebar mengikuti lebar pandangan
      z = -d;
    } else {
      x = (Math.random() * 2 - 1) * 170;
      z = -100 - Math.random() * 260;
    }
    base.set([x, Math.random(), z], i * 3);
    seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uSpread: { value: 1 },
      uScale: { value: 500 },
      uHeight: { value: cfg.height },
      uSpeed: { value: cfg.speed },
      uSize: { value: cfg.size },
      uBright: { value: cfg.brightness },
      uSway: { value: cfg.sway ?? 1 },
    },
    vertexShader: /* glsl */ `
      uniform float uTime, uSpread, uScale, uHeight, uSpeed, uSize, uSway;
      attribute vec4 aSeed;
      varying float vAlpha;
      varying float vTint;
      void main() {
        float speed = uSpeed * (0.5 + aSeed.x);
        float life = fract(position.y + uTime * speed / uHeight); // 0 → 1 selama naik
        vec3 p = vec3(position.x * uSpread, life * uHeight * (0.6 + 0.4 * aSeed.y), position.z);
        // melayang berkelok sedikit ke samping
        p.x += sin(uTime * (0.3 + aSeed.z * 0.4) + aSeed.w * 6.283) * (1.0 + 3.0 * life) * uSway;
        p.z += cos(uTime * (0.25 + aSeed.w * 0.3) + aSeed.z * 6.283) * (1.0 + 2.0 * life) * uSway;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * (0.6 + aSeed.y * 0.8) * uScale / -mv.z;
        // muncul perlahan, memudar di atas, berkedip pelan
        float flicker = 0.65 + 0.35 * sin(uTime * (1.2 + aSeed.x * 2.0) + aSeed.z * 20.0);
        vAlpha = smoothstep(0.0, 0.12, life) * (1.0 - smoothstep(0.55, 1.0, life)) * flicker;
        vAlpha *= 1.0 - smoothstep(250.0, 420.0, -mv.z); // redup di kejauhan
        vTint = aSeed.w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uBright;
      varying float vAlpha;
      varying float vTint;
      void main() {
        float d = length(gl_PointCoord - 0.5) * 2.0;
        float core = exp(-d * d * 6.0);
        float a = core * vAlpha * uBright;
        if (a < 0.003) discard;
        // kebanyakan putih kebiruan, sebagian kecil sedikit keemasan
        vec3 ice = vec3(0.72, 0.88, 1.0);
        vec3 gold = vec3(1.0, 0.86, 0.6);
        vec3 col = mix(ice, gold, step(0.88, vTint));
        gl_FragColor = vec4(col * a, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/* ------------------------------------------------------------------
 * Pedang tertancap berserakan di air.
 * ------------------------------------------------------------------ */
const SWORDS = {
  count: 150,        // jumlah pedang (0 = mati)
  size: 3.6,        // panjang rata-rata (tinggi karakter = HERO.height)
  color: '#0f0f0f', // warna besi
  metalness: 0.95,  // sifat logam (0 = plastik, 1 = logam penuh)
  roughness: 0.2,   // kekasaran (0 = seperti cermin, 1 = doff)
  shine: 1.0,       // kekuatan pantulan cahaya
  tilt: 0.35,       // kemiringan maksimal (radian; 0 = tegak semua)
  sink: 0.2,        // porsi panjang yang terbenam di air (0–1)
  near: 14,         // jarak pedang terdekat dari kamera
  far: 170,         // jarak pedang terjauh
  clear: 1.2,       // setengah lebar area yang benar-benar kosong di tengah (diukur di jarak karakter)
  thin: 0.7,       // makin ke tengah makin jarang (1 = merata, makin kecil = tengah makin sepi)
  seed: 9,          // ganti angkanya untuk susunan acak yang lain
};

/** Bilah berpenampang belah ketupat: punggung tengahnya membuat dua sisi memantulkan beda terang. */
function makeBlade(half: number, bend: number, len: number) {
  const rows = Array.from({ length: 11 }, (_, i) => {
    const s = i / 10;
    const y = 2 * s * (1 - s) * len * 0.3 + s * s * len;
    const x = (1 - s) * (1 - s) * bend + 2 * s * (1 - s) * bend * 0.2;
    const w = 2 * s * (1 - s) * half + s * s * half;
    // keliling penampang: tepi kiri, punggung depan, tepi kanan, punggung belakang
    return [[x - w, y, 0], [x, y, w * 0.4], [x + w, y, 0], [x, y, -w * 0.4]];
  });
  const pos: number[] = [];
  for (let i = 0; i < rows.length - 1; i++) {
    for (let k = 0; k < 4; k++) {
      const a = rows[i][k], b = rows[i][(k + 1) % 4], c = rows[i + 1][(k + 1) % 4], d = rows[i + 1][k];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  geo.computeVertexNormals(); // tanpa indeks → tiap bidang tetap tegas
  return geo;
}

/** Satu pedang: ujung bilah di y = 0, pangkal gagang di y ≈ 1. */
function makeSwordGeometry(kind: number) {
  // [lebar bilah, lengkungan, lebar pelindung, panjang bilah]
  const [bw, bend, gw, len] = [
    [0.075, 0, 0.28, 0.72], // pedang lurus
    [0.13, 0, 0.36, 0.7],   // pedang besar
    [0.06, 0.09, 0.11, 0.73], // pedang lengkung
    [0.034, 0, 0.19, 0.76], // rapier
  ][kind];
  const blade = makeBlade(bw / 2, bend, len);
  const parts = [
    blade,
    new THREE.BoxGeometry(gw, 0.028, 0.045).translate(0, len + 0.012, 0),
    new THREE.CylinderGeometry(0.018, 0.021, 0.2, 8).translate(0, len + 0.12, 0),
    new THREE.OctahedronGeometry(0.036).translate(0, len + 0.245, 0),
  ].map((g) => (g.index ? g.toNonIndexed() : g));
  return mergeGeometries(parts);
}

/** Lingkungan khusus untuk dipantulkan pedang. Logam tanpa ini terlihat gelap dan polos. */
function makeSwordEnv(renderer: THREE.WebGLRenderer) {
  const env = new THREE.Scene();
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(10, 48, 32),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir);
          float az = atan(d.x, d.z);
          vec3 col = mix(vec3(0.01, 0.012, 0.018), vec3(0.12, 0.17, 0.27), smoothstep(-0.2, 0.9, d.y));
          col += vec3(0.75, 0.88, 1.0) * exp(-pow((d.y - 0.03) / 0.07, 2.0)) * 1.6;     // horizon
          float strips = pow(max(sin(az * 5.0 + 0.6), 0.0), 14.0) * smoothstep(-0.1, 0.15, d.y)
                       * (1.0 - smoothstep(0.45, 0.8, d.y));
          col += vec3(0.9, 0.95, 1.0) * strips * 2.2;                                    // bilah cahaya
          col += vec3(1.0, 0.82, 0.55) * pow(max(dot(d, normalize(vec3(0.7, 0.35, 0.6))), 0.0), 24.0) * 1.5; // kilau hangat
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  env.add(dome);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const texture = pmrem.fromScene(env, 0.01).texture;
  pmrem.dispose();
  dome.geometry.dispose();
  dome.material.dispose();
  return texture;
}

/** Acak yang bisa diulang, supaya susunannya sama setiap halaman dibuka. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* Goyangan kamera (seperti kamera dipegang tangan). Satuan: derajat. */
const WIGGLE = {
  yaw: 0.35,   // tengok kiri-kanan
  pitch: 0.25, // angguk atas-bawah
  roll: 0.3,   // miring
  speed: 1.0,  // kecepatan goyang
};

/** Gabungan beberapa sinus dengan frekuensi tak beraturan → terasa acak tapi halus. */
function wobble(t: number, a: number, b: number, c: number) {
  return Math.sin(t * a) * 0.5 + Math.sin(t * b + 1.7) * 0.3 + Math.sin(t * c + 4.1) * 0.2;
}

/* ------------------------------------------------------------------
 * Langit: bintang + nebula di lapisan paling belakang (kubah besar di sekeliling kamera).
 * ------------------------------------------------------------------ */
const SKY = {
  stars: 1.5,          // kecerahan bintang
  starDensity: 0.9,    // kepadatan bintang kecil (0–1)
  nebula: 1.0,         // kekuatan nebula
  nebulaScale: 2.6,    // ukuran awan nebula (kecil = awan besar)
  colorA: '#9c0000',   // pendar biru di sekitar bintang terang
  colorB: '#6b4a36',   // gumpalan debu cokelat
  colorC: '#273511',   // awan dasar (biru-ungu gelap)
  colorD: '#770808',   // serat awan krem
};

function makeSky() {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uStars: { value: SKY.stars },
      uDensity: { value: SKY.starDensity },
      uNebula: { value: SKY.nebula },
      uNebScale: { value: SKY.nebulaScale },
      uColA: { value: new THREE.Color(SKY.colorA) },
      uColB: { value: new THREE.Color(SKY.colorB) },
      uColC: { value: new THREE.Color(SKY.colorC) },
      uColD: { value: new THREE.Color(SKY.colorD) },
      uBhDir: { value: new THREE.Vector3(0, 0, -1) }, // arah black hole (diisi di startScene)
      uBhAng: { value: 0.28 },                         // jari-jari sudut black hole (radian)
      uLens: { value: BLACK_HOLE.lensing },
      uTwist: { value: BLACK_HOLE.twist },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uStars, uDensity, uNebula, uNebScale;
      uniform vec3 uColA, uColB, uColC, uColD;
      uniform vec3 uBhDir;
      uniform float uBhAng, uLens, uTwist;
      varying vec3 vDir;

      // Distorsi gravitasi: arah pandang di dekat black hole dibelokkan, jadi bintang &
      // nebula di belakangnya tampak tertarik ke tepi dan melintir. mag = penguatan cahaya.
      vec3 lens(vec3 dir, out float mag) {
        mag = 1.0;
        float th = acos(clamp(dot(dir, uBhDir), -1.0, 1.0)); // jarak sudut dari pusat
        if (uLens <= 0.0 || th < 1e-4 || th > uBhAng * 5.0) return dir;
        vec3 e1 = normalize(cross(uBhDir, vec3(0.0, 1.0, 0.0)));
        vec3 e2 = cross(e1, uBhDir);
        float psi = atan(dot(dir, e2), dot(dir, e1));
        float rE = uBhAng * 0.85 * uLens;                    // jari-jari cincin Einstein
        float fade = 1.0 - smoothstep(uBhAng * 2.5, uBhAng * 5.0, th);
        float beta = th - (rE * rE / th) * fade;             // persamaan lensa
        mag = clamp(th / max(abs(beta), 1e-3), 1.0, 2.5);
        psi += uTwist * pow(uBhAng / th, 2.0) * fade;        // pusaran di dekat tepi
        return cos(beta) * uBhDir + sin(beta) * (cos(psi) * e1 + sin(psi) * e2);
      }

      float hash(vec3 p) {
        p = fract(p * 0.3183099 + 0.1);
        p *= 17.0;
        return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
      }
      float noise(vec3 x) {
        vec3 i = floor(x), f = fract(x);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x),
                       mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x),
                       mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) {
        float v = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 11.7; a *= 0.5; }
        return v;
      }
      // satu lapis bintang: tiap sel grid 3D berisi paling banyak satu bintang
      float starLayer(vec3 dir, float scale, float chance, float size) {
        vec3 p = dir * scale;
        vec3 cell = floor(p);
        float h = hash(cell);
        if (h > chance) return 0.0;
        vec3 pos = cell + 0.5 + (vec3(hash(cell + 3.1), hash(cell + 7.7), hash(cell + 13.3)) - 0.5) * 0.7;
        float d = length(p - pos);
        float tw = 0.7 + 0.3 * sin(uTime * (0.6 + h * 3.0) + h * 40.0); // berkelip
        return exp(-d * d / (size * size)) * tw * (0.4 + 0.6 * hash(cell + 21.0));
      }

      void main() {
        float mag;
        vec3 dir0 = normalize(vDir);
        vec3 dir = lens(dir0, mag);
        float up = smoothstep(-0.01, 0.12, dir0.y); // pudar ke arah horizon

        // nebula: koordinatnya dipelintir dulu supaya awannya bergumpal & berserat
        vec3 q = dir * uNebScale + vec3(0.0, 0.0, uTime * 0.004);
        vec3 warp = vec3(fbm(q * 1.4), fbm(q * 1.4 + 5.2), fbm(q * 1.4 + 9.7)) - 0.5;
        vec3 w = q + warp * 1.8;
        float cloudA = smoothstep(0.34, 0.74, fbm(w));                       // awan dasar
        float clump = smoothstep(0.47, 0.72, fbm(w * 2.1 + 3.3));            // debu cokelat
        float ridge = 1.0 - abs(fbm(w * 3.2 + 11.0) * 2.0 - 1.0);
        float fil = pow(clamp(ridge, 0.0, 1.0), 9.0);                        // serat tipis
        float lane = smoothstep(0.52, 0.66, fbm(w * 2.7 + 21.0));            // lajur gelap
        vec3 neb = uColC * cloudA * 1.2
                 + uColB * clump * 1.1
                 + uColD * fil * (cloudA * 0.6 + clump * 0.5);
        // pendar biru di beberapa titik (awan yang diterangi bintang muda di dalamnya)
        float glowStar = 0.0;
        vec3 core[3];
        core[0] = normalize(vec3(-0.50, 0.20, -0.84));
        core[1] = normalize(vec3(0.56, 0.25, -0.79));
        core[2] = normalize(vec3(0.12, 0.62, -0.77));
        for (int i = 0; i < 3; i++) {
          float d = length(dir + warp * 0.12 - core[i]);
          neb += uColA * exp(-d * d * 38.0) * (0.25 + 1.1 * smoothstep(0.35, 0.75, fbm(w * 4.0)));
          float ds = length(dir - core[i]);
          glowStar += exp(-ds * ds * 260000.0) * 2.5 + exp(-ds * ds * 9000.0) * 0.35;
        }
        neb *= 1.0 - lane * 0.82; // lajur debu menutupi cahaya di belakangnya

        float s = starLayer(dir, 260.0, 0.18 * uDensity * 2.0, 0.09)   // bintang kecil, banyak
                + starLayer(dir, 90.0, 0.06, 0.07) * 1.6                // bintang terang, jarang
                + starLayer(dir, 160.0, 0.1, 0.08) * cloudA * 1.5       // lebih rapat di dalam nebula
                + starLayer(dir, 420.0, 0.22 * uDensity, 0.1) * 0.7     // debu bintang halus
                + starLayer(dir, 45.0, 0.035, 0.055) * 2.4;             // beberapa bintang besar
        // warna bintang bervariasi: kebiruan sampai kekuningan
        vec3 starCol = mix(vec3(0.68, 0.82, 1.0), vec3(1.0, 0.88, 0.68), noise(dir * 70.0));

        // bintang di dekat tepi diperkuat (lensa mengumpulkan cahayanya), nebula tidak
        vec3 col = (neb * uNebula + starCol * (s + glowStar) * uStars * mag) * up;
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(3000, 48, 32), mat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  return sky;
}

/* ------------------------------------------------------------------ */
export function startScene(canvas: HTMLCanvasElement, onProgress?: (p: number) => void) {
  const signal = pageSignal();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = BG;
  scene.fog = new THREE.Fog(BG, 140, 900);

  const camera = new THREE.PerspectiveCamera(38, 1, 0.5, 5000);
  camera.position.set(0, CAM_Y, 0);

  /* Cahaya: dominan dari belakang (arah black hole) → tepi bidak tersorot */
  scene.add(new THREE.AmbientLight('#8ea3bb', 0.6));
  // cahaya utama dari arah black hole → bayangan bidak memanjang ke arah penonton
  const rim = new THREE.DirectionalLight('#e8f5ff', 5);
  rim.position.set(0, 48, -420);
  rim.target.position.set(0, 0, -120);
  rim.castShadow = true;
  rim.shadow.mapSize.set(2048, 2048);
  Object.assign(rim.shadow.camera, { left: -140, right: 140, top: 70, bottom: -70, near: 1, far: 900 });
  rim.shadow.bias = -0.0005;
  rim.shadow.radius = 4;
  scene.add(rim, rim.target);
  const fill = new THREE.DirectionalLight('#7d8fa8', 1.2);
  fill.position.set(0, 30, 60);
  scene.add(fill);

  /* Black hole */
  const R = 120; // 62 × 1.2 × 1.3
  const bh = new THREE.Group();
  bh.position.set(0, 0, -420); // pusat tepat di garis horizon (permukaan air)
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(R, 64, 48),
    new THREE.MeshBasicMaterial({ color: '#000000', fog: false }),
  );
  const glow = makeBlackHoleGlow(R);
  bh.add(sphere, glow);
  scene.add(bh);
  // piringan diletakkan tepat di depan bola hitam supaya melintang di depannya;
  // diperkecil sebanding jaraknya agar di layar pas dengan ukuran black hole
  const bhDist = bh.position.distanceTo(camera.position);
  const diskZ = R + 2;
  const disk = makeAccretionDisk(R, (bhDist - diskZ) / bhDist);
  // tinggi yang membuat garis piringan sejajar garis horizon (pita cahaya di z = -900)
  // dilihat dari mata kamera: makin dekat ke kamera, makin perlu diangkat
  const HORIZON_DIST = 900;
  const diskS = (bhDist - diskZ) / bhDist;
  const onHorizon = CAM_Y * (1 - (bhDist - diskZ) / HORIZON_DIST);
  disk.position.set(0, onHorizon + BLACK_HOLE.diskY * R * diskS, diskZ);
  bh.add(disk);

  /* Langit berbintang + nebula (paling belakang) */
  const sky = makeSky();
  scene.add(sky);
  const skyU = sky.material.uniforms;
  // posisi black hole dilihat dari kamera → pusat & ukuran distorsi
  const toBh = bh.position.clone().sub(camera.position);
  skyU.uBhDir.value.copy(toBh).normalize();
  skyU.uBhAng.value = Math.asin(R / toBh.length());

  const horizon = makeHorizonGlow();
  horizon.position.set(0, 0, -HORIZON_DIST);
  scene.add(horizon);

  /* Raja: enam bidak simetris — dua di tengah sama besar, lalu makin kecil & jauh ke samping */
  const { lathe, parts } = makeKingGeometry();
  const kingMat = new THREE.MeshStandardMaterial({ color: '#2b2f3a', roughness: 0.4, metalness: 0.3 });
  const rimUniforms = { uLightPos: { value: new THREE.Vector3() } };
  kingMat.onBeforeCompile = (shader) => {
  shader.uniforms.uLightPos = rimUniforms.uLightPos;
  shader.fragmentShader = shader.fragmentShader
    .replace('void main() {', 'uniform vec3 uLightPos;\nvoid main() {')
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec3 Vr = normalize(vViewPosition);              // arah ke kamera
      vec3 Lr = normalize(uLightPos + vViewPosition);  // arah ke sumber cahaya
      float fres   = 1.0 - saturate(dot(normal, Vr));  // makin ke pinggir siluet makin besar
      float facing = saturate(dot(normal, Lr) * 0.5 + 0.5); // sisi yang menghadap cahaya
      float back   = saturate(-dot(Lr, Vr));           // cahaya ada di belakang bidak?
      float width  = mix(7.0, 2.0, facing * back);     // tipis (7) sampai tebal (2)
      float rimL   = pow(fres, width) * facing * (0.25 + 0.75 * back);
      totalEmissiveRadiance += vec3(0.75, 0.88, 1.0) * rimL * 0.8;`
    );
  };
  const KING_SINK = 2; // seberapa dalam bidak tenggelam di air (tinggi bidak 50; 0 = di atas air)
  // warna tiap bidak diatur di `color`
  const KINGS = [
    { x: -20, z: -150, h: 50, color: '#000000' }, // tengah kiri
    { x: 20, z: -150, h: 50, color: '#868686' }, // tengah kanan
    { x: -58, z: -175, h: 50, color: '#868686' }, // kedua dari kiri
    { x: 58, z: -175, h: 50, color: '#000000' }, // kedua dari kanan
    { x: -94, z: -200, h: 50, color: '#000000' }, // paling kiri
    { x: 94, z: -200, h: 50, color: '#868686' }, // paling kanan
  ];
  const kingGroups = KINGS.map((k) => {
    const g = new THREE.Group();
    // salinan material per bidak; cahaya tepinya ikut disalin manual
    const mat = kingMat.clone();
    mat.color.set(k.color);
    mat.onBeforeCompile = kingMat.onBeforeCompile;
    [lathe, ...parts].forEach((geo) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      g.add(m);
    });
    g.scale.setScalar(k.h / 260);
    g.position.set(k.x, -KING_SINK, k.z);
    g.rotation.y = -0.25 * Math.sign(k.x); // salib sedikit menghadap ke tengah agar terasa 3D
    scene.add(g);
    return { g, k };
  });

  /* Pedang: satu InstancedMesh per bentuk supaya ringan walau jumlahnya banyak */
  const swordMat = new THREE.MeshStandardMaterial({
    color: SWORDS.color,
    metalness: SWORDS.metalness,
    roughness: SWORDS.roughness,
    envMap: makeSwordEnv(renderer),
    envMapIntensity: SWORDS.shine,
  });
  swordMat.onBeforeCompile = kingMat.onBeforeCompile; // cahaya tepi yang sama dengan bidak
  const rand = seeded(SWORDS.seed);
  // Disebar merata: kiri & kanan sama banyak, tiap pedang dapat "jatah" jarak sendiri,
  // dan posisi mendatarnya memakai deret rasio emas supaya tidak menggerombol.
  const perSide = Math.ceil(SWORDS.count / 2);
  const swords = Array.from({ length: SWORDS.count }, (_, i) => {
    const side = i % 2 ? 1 : -1;
    const j = i >> 1;
    const v = (j + 0.15 + rand() * 0.7) / perSide;          // lapis jarak
    return {
      kind: j % 4,
      side,
      u: (j * 0.618034 + (side > 0 ? 0.5 : 0) + rand() * 0.08) % 1, // 0 = tengah, 1 = tepi layar
      d: SWORDS.near + v * (SWORDS.far - SWORDS.near),
      len: SWORDS.size * (0.75 + rand() * 0.5),
      rx: (rand() - 0.5) * SWORDS.tilt * 1.2,
      ry: (rand() - 0.5) * 2.2,
      rz: (rand() - 0.5) * SWORDS.tilt * 2,
    };
  });
  const swordMeshes = [0, 1, 2, 3].map((kind) => {
    const list = swords.filter((s) => s.kind === kind);
    const mesh = new THREE.InstancedMesh(makeSwordGeometry(kind), swordMat, list.length);
    mesh.castShadow = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, list };
  });

  /** Disebar mengikuti lebar pandangan, jadi tetap terlihat di layar lebar maupun HP. */
  function placeSwords(halfTan: number) {
    const o = new THREE.Object3D();
    swordMeshes.forEach(({ mesh, list }) => {
      list.forEach((s, i) => {
        const z = -s.d;
        // tidak ada batas tegas: pedang makin jarang saat mendekati tengah
        const minX = (SWORDS.clear * s.d) / HERO.dist + 0.6;
        const maxX = Math.max(1.1 * s.d * halfTan, minX + 2);
        const x = s.side * (minX + Math.pow(s.u, SWORDS.thin) * (maxX - minX));
        // yang jatuh di alas bidak disembunyikan (digeser malah jadi menumpuk di pinggirnya)
        const onKing = kingGroups.some(({ g }) => Math.hypot(x - g.position.x, z - g.position.z) < 11);
        o.position.set(x, -s.len * SWORDS.sink, z);
        o.rotation.set(s.rx, s.ry, s.rz);
        o.scale.setScalar(onKing ? 0 : s.len);
        o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    });
  }

  /* Partikel aura */
  const aura = makeAura(KINGS);
  scene.add(aura);
  const au = aura.material.uniforms;
  const sparks = makeAura(KINGS, SPARKS);
  scene.add(sparks);
  const su = sparks.material.uniforms;

  /* Air + papan catur */
  const water = new Reflector(new THREE.PlaneGeometry(3200, 3200), {
    shader: WaterShader,
    clipBias: 0.003,
    textureWidth: 512,
    textureHeight: 512,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.set(0, 0, -1400);
  scene.add(water);

  /* Bayangan bidak: bidang transparan tepat di atas air yang hanya menggambar bayangan.
   * Menghadap ke atas, jadi tidak ikut muncul di render pantulan (dilihat dari bawah). */
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 700),
    new THREE.ShadowMaterial({ color: '#000000', opacity: 1.5 }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.set(0, 0.05, -200);
  shadowPlane.receiveShadow = true;
  scene.add(shadowPlane);
  const wu = (water.material as THREE.ShaderMaterial).uniforms;

  /* Karakter: dimuat belakangan supaya latar tampil dulu. Gagal dimuat → latar tetap jalan. */
  const hero = new THREE.Group();
  hero.position.z = -HERO.dist;
  hero.position.y = -HERO.sink;
  hero.rotation.y = HERO.turn;
  scene.add(hero);

  /* Rambut menyatu dengan tekstur badan, jadi diwarnai lewat shader:
   * hanya piksel di area kepala yang bukan warna kulit. */
  const hairUniforms = {
    uHair: { value: new THREE.Color(HERO.hair) },
    uHairY: { value: 0 }, // tinggi dunia tempat area rambut dimulai
  };
  /* Angin pada jubah: bukan simulasi kain, hanya menggeser titik-titik di belakang badan.
   * Makin ke bawah & makin jauh dari badan, makin lebar goyangannya. */
  const windUniforms = {
    uTime: { value: 0 },
    uWind: { value: HERO.wind },
    uFeet: { value: new THREE.Vector3() },
    uTall: { value: HERO.height },
    uGravity: { value: HERO.gravity },
    uFwd: { value: new THREE.Vector3(Math.cos(HERO.turn), 0, -Math.sin(HERO.turn)) }, // arah hadap
  };

  function paintHair(shader: THREE.WebGLProgramParametersWithUniforms) {
    Object.assign(shader.uniforms, hairUniforms, windUniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        'void main() {',
        'uniform float uTime, uWind, uTall, uGravity;\nuniform vec3 uFeet, uFwd;\nvarying float vHeroY;\nvoid main() {',
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 wp = modelMatrix * vec4(transformed, 1.0);
        vHeroY = wp.y;
        vec3 rel = (wp.xyz - uFeet) / uTall;              // posisi relatif terhadap tinggi badan
        vec3 side = vec3(-uFwd.z, 0.0, uFwd.x);
        float behind = smoothstep(0.02, 0.14, -dot(rel, uFwd));
        float low = smoothstep(0.62, 0.2, rel.y) * smoothstep(0.03, 0.14, rel.y); // telapak diam
        // gravitasi: kain yang menjauh dari sumbu badan ditarik merapat, lalu turun
        float radius = max(length(rel.xz), 0.001);
        float fall = max(radius - 0.09, 0.0) * behind * smoothstep(0.66, 0.46, rel.y) * uGravity;
        wp.xz -= rel.xz / radius * fall * uTall;
        wp.y -= min(fall * 0.6, rel.y * 0.5) * uTall;
        float w = behind * low * uWind * uTall;
        float phase = rel.y * 9.0 + dot(rel, side) * 7.0;
        wp.xyz -= uFwd * w * (0.012 + 0.018 * sin(uTime * 1.9 + phase));
        wp.xyz += side * w * 0.022 * sin(uTime * 1.3 + phase * 0.8);
        gl_Position = projectionMatrix * viewMatrix * wp;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform vec3 uHair;\nuniform float uHairY;\nvarying float vHeroY;\nvoid main() {')
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float skin = smoothstep(1.25, 1.6, diffuseColor.r / max(diffuseColor.b, 0.001))
                   * smoothstep(0.08, 0.2, diffuseColor.r);
        float hairMask = step(uHairY, vHeroY) * (1.0 - skin);
        float strand = dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)); // sisakan guratan helai
        diffuseColor.rgb = mix(diffuseColor.rgb, uHair * (0.6 + strand), hairMask);`,
      );
  }

  function placeHero() {
    const halfW = HERO.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
    const portrait = camera.aspect < 0.9;
    hero.position.x = halfW * HERO.side;
    hero.scale.setScalar(portrait ? 0.7 : 1);
    windUniforms.uFeet.value.copy(hero.position);
    windUniforms.uTall.value = HERO.height * hero.scale.y;
    hairUniforms.uHairY.value = hero.position.y + HERO.height * hero.scale.y * HERO.hairFrom;
  }

  /* Ukuran & kamera responsif */
  let pitch = 0;
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    // layar potret: rapatkan barisan & lebarkan sudut pandang agar kelima Raja muat
    const spread = THREE.MathUtils.clamp(aspect / 1.4, 0.55, 1);
    kingGroups.forEach(({ g, k }) => (g.position.x = k.x * spread));
    au.uSpread.value = spread;
    su.uSpread.value = Math.min(1, aspect / 1.6); // layar potret: rapatkan
    const needHalfH = Math.atan((94 * spread + 8) / 200) + THREE.MathUtils.degToRad(3);
    const vFromH = 2 * Math.atan(Math.tan(needHalfH) / aspect);
    camera.fov = THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(vFromH), 38, 72);
    camera.aspect = aspect;
    // tundukkan kamera sedikit supaya horizon berada di 45% dari atas
    const halfV = THREE.MathUtils.degToRad(camera.fov / 2);
    pitch = Math.atan((0.5 - HORIZON_FROM_TOP) * 2 * Math.tan(halfV));
    camera.updateProjectionMatrix();
    placeHero();
    placeSwords(Math.tan(halfV) * aspect);
    // ukuran partikel dalam piksel = ukuran dunia × uScale / jarak
    au.uScale.value = (h * renderer.getPixelRatio()) / (2 * Math.tan(halfV));
    su.uScale.value = au.uScale.value;
    const rt = (water as unknown as { getRenderTarget(): THREE.WebGLRenderTarget }).getRenderTarget();
    const pr = renderer.getPixelRatio();
    rt.setSize(Math.round(w * pr * 0.85), Math.round(h * pr * 0.85));
  }

  const t0 = performance.now();
  let raf = 0;
  function frame() {
    const t = motion.matches ? 0 : (performance.now() - t0) / 1000;
    // gerak kamera sangat pelan, hanya naik-turun agar komposisi tetap simetris
    camera.position.y = CAM_Y + Math.sin(t * 0.07) * 0.15;
    // wiggle: berayun di sekitar posisi tengah, jadi komposisi rata-rata tetap simetris
    const ws = t * WIGGLE.speed;
    const deg = Math.PI / 180;
    camera.rotation.set(
      -pitch + wobble(ws, 0.53, 1.17, 2.03) * WIGGLE.pitch * deg,
      wobble(ws, 0.41, 0.97, 1.73) * WIGGLE.yaw * deg,
      wobble(ws, 0.37, 0.83, 1.51) * WIGGLE.roll * deg,
    );
    au.uTime.value = t;
    su.uTime.value = t;
    windUniforms.uTime.value = t * HERO.windSpeed;
    skyU.uTime.value = t;
    glow.quaternion.copy(camera.quaternion);
    horizon.quaternion.copy(camera.quaternion);
    wu.uTime.value = t;
    wu.uCam.value.copy(camera.position);
    (glow.material as THREE.ShaderMaterial).uniforms.uTime.value = t;
    disk.material.uniforms.uTime.value = t;
    // posisi sumber cahaya pinggiran bidak, dihitung dari sudut pandang kamera
    camera.updateMatrixWorld();
    rimUniforms.uLightPos.value.copy(rim.position).applyMatrix4(camera.matrixWorldInverse);
    renderer.render(scene, camera);
  }

  function loop() {
    frame();
    raf = requestAnimationFrame(loop);
  }

  function run() {
    cancelAnimationFrame(raf);
    if (document.hidden) return;
    if (motion.matches || isBackgroundPaused()) frame(); // satu frame statis
    else loop();
  }

  new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    // sebagian server tidak mengirim ukuran file → pakai perkiraan ukuran model
    .loadAsync(HERO.url, (e) => onProgress?.(Math.min(0.95, e.loaded / (e.total || 740000))))
    .then(({ scene: model }) => {
      if (signal.aborted) return;
      // samakan tinggi & taruh telapak kaki tepat di permukaan air
      const box = new THREE.Box3().setFromObject(model);
      const k = HERO.height / (box.max.y - box.min.y);
      model.scale.multiplyScalar(k);
      model.position.y -= box.min.y * k;
      model.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.castShadow = true;
        (o.material as THREE.Material).onBeforeCompile = paintHair;
      });
      hero.add(model);
      frame(); // gambar dulu (shader disiapkan) baru layar loading dibuka
      onProgress?.(1);
    })
    .catch((err) => {
      console.warn('[scene3d] karakter gagal dimuat', err);
      onProgress?.(1);
    });

  resize();
  frame();
  canvas.classList.add('is-ready');
  run();
  addEventListener('resize', () => {
    resize();
    if (motion.matches || isBackgroundPaused()) frame();
  }, { signal });
  motion.addEventListener('change', run, { signal });
  onBackgroundChange(run, signal);
  document.addEventListener('visibilitychange', run, { signal });
  // halaman diganti: hentikan render & lepaskan konteks WebGL
  signal.addEventListener('abort', () => {
    cancelAnimationFrame(raf);
    renderer.dispose();
    renderer.forceContextLoss();
  });
}
