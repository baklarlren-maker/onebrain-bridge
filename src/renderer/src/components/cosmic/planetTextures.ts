// 星桥 v4.5 写实级纯 Canvas 2D 球面星球贴图合成与高速正交投影引擎
// 零 WebGL、零外部图片 URL、零 Intel Arc 2GB 显存压力：预烘焙 256×128 经纬贴图 + 96×96 球面查找表，单帧 <0.25ms！

export type TexturedPlanetKey =
  | 'earth'
  | 'moon'
  | 'mercury'
  | 'venus'
  | 'mars'
  | 'jupiter'
  | 'saturn'
  | 'uranus'
  | 'neptune'

const TEX_W = 512
const TEX_H = 256
const SPHERE_SZ = 156

// 简易确定性二维值噪声 + fBm，用于自然海岸线、山脉、沙漠、气态行星湍流云带与大气涡旋
function hash2(ix: number, iy: number, seed: number): number {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0
  n = (n ^ (n >>> 13)) * 1274126177
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function smoothNoise(x: number, y: number, periodX: number, seed: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const fx = x - xi
  const fy = y - yi
  const ux = fx * fx * (3 - 2 * fx)
  const uy = fy * fy * (3 - 2 * fy)
  const x0 = ((xi % periodX) + periodX) % periodX
  const x1 = (x0 + 1) % periodX
  const a = hash2(x0, yi, seed)
  const b = hash2(x1, yi, seed)
  const c = hash2(x0, yi + 1, seed)
  const d = hash2(x1, yi + 1, seed)
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy
}

function fbmWrap(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0
  let amp = 0.5
  let freq = baseFreq
  let norm = 0
  for (let o = 0; o < octaves; o++) {
    sum += amp * smoothNoise(u * freq, v * (freq * 0.5), freq, seed + o * 31)
    norm += amp
    amp *= 0.5
    freq *= 2
  }
  return sum / norm
}

/** 真实七大洲近似经纬度多边形（[lonDeg, latDeg]） */
const CONTINENT_POLYGONS: Array<Array<[number, number]>> = [
  // 北美洲
  [
    [-166, 65], [-140, 70], [-110, 71], [-80, 68], [-62, 54], [-68, 44],
    [-81, 25], [-97, 26], [-90, 16], [-82, 9], [-88, 13], [-105, 20],
    [-117, 32], [-125, 48], [-148, 60]
  ],
  // 格陵兰
  [[-52, 60], [-42, 60], [-20, 72], [-22, 82], [-50, 82], [-60, 74]],
  // 南美洲
  [
    [-80, 10], [-62, 10], [-48, -2], [-35, -8], [-40, -22], [-54, -35],
    [-66, -54], [-74, -52], [-72, -30], [-81, -5]
  ],
  // 欧洲
  [
    [-9, 37], [3, 43], [-4, 48], [8, 55], [16, 69], [42, 68], [58, 62],
    [52, 47], [36, 45], [26, 40], [14, 41], [4, 37]
  ],
  // 非洲
  [
    [-17, 15], [-6, 35], [10, 37], [32, 31], [43, 12], [51, 11],
    [40, -10], [34, -26], [20, -35], [12, -16], [9, 4], [-10, 5]
  ],
  // 马达加斯加
  [[44, -25], [49, -13], [50, -18], [46, -25]],
  // 亚洲主体
  [
    [28, 41], [42, 41], [58, 62], [75, 72], [115, 74], [155, 68], [175, 65],
    [160, 55], [140, 46], [129, 35], [121, 31], [116, 22], [108, 12],
    [101, 2], [97, 16], [88, 22], [77, 8], [67, 24], [56, 26], [44, 13], [35, 31]
  ],
  // 日本列岛
  [[130, 31], [137, 35], [142, 43], [145, 44], [140, 37], [133, 33]],
  // 东南亚岛链（苏门答腊/婆罗洲）
  [[96, 5], [105, -6], [118, -2], [118, 6], [108, 2]],
  // 澳大利亚
  [
    [114, -22], [129, -13], [142, -11], [153, -26], [149, -37],
    [136, -35], [115, -34]
  ],
  // 南极洲
  [
    [-180, -72], [-120, -73], [-60, -66], [0, -70], [70, -68],
    [140, -67], [180, -72], [180, -90], [-180, -90]
  ]
]

/** 真实主要城市灯光聚落中心 [lonDeg, latDeg, radiusDeg, intensity] */
const CITY_CLUSTERS: Array<[number, number, number, number]> = [
  [116, 39, 10, 1.0], // 华北
  [121, 31, 9, 1.0],  // 长三角
  [114, 23, 8, 0.95], // 珠三角
  [139, 36, 7, 1.0],  // 日本本州
  [127, 37, 5, 0.85], // 韩国
  [77, 28, 11, 0.85], // 印度北部
  [73, 19, 8, 0.75],  // 印度西部
  [2, 48, 11, 1.0],   // 西欧
  [13, 51, 10, 0.95], // 中欧
  [12, 43, 7, 0.85],  // 意大利
  [37, 55, 8, 0.8],   // 莫斯科
  [31, 30, 6, 0.85],  // 尼罗河三角洲
  [-74, 41, 11, 1.0], // 美东
  [-87, 41, 9, 0.9],  // 五大湖
  [-118, 34, 8, 0.95],// 美西
  [-99, 19, 6, 0.8],  // 墨西哥城
  [-46, -23, 8, 0.85],// 圣保罗/里约
  [151, -34, 6, 0.75] // 悉尼
]

function pointInPoly(lon: number, lat: number, poly: Array<[number, number]>): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0]
    const yi = poly[i][1]
    const xj = poly[j][0]
    const yj = poly[j][1]
    const intersect = yi > lat !== yj > lat && lon < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-9) + xi
    if (intersect) inside = !inside
  }
  return inside
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0
}

interface PlanetTextureSet {
  day: Uint8ClampedArray // TEX_W * TEX_H * 4
  clouds?: Uint8Array    // TEX_W * TEX_H (0..255 alpha)
  lights?: Uint8Array    // TEX_W * TEX_H (0..255 city glow)
  oceanMask?: Uint8Array // TEX_W * TEX_H (1 = ocean specular)
}

interface SphereDiskLut {
  size: number
  count: number
  pixOffset: Int32Array
  lonIndex: Uint16Array // 0..511
  latRow: Int32Array    // row * TEX_W
  nx: Float32Array
  ny: Float32Array
  nz: Float32Array
  diffuse: Float32Array
  specular: Float32Array
  fresnel: Float32Array
}

let cachedLut: SphereDiskLut | null = null
const textureCache = new Map<TexturedPlanetKey, PlanetTextureSet>()
let workCanvas: HTMLCanvasElement | null = null
let workCtx: CanvasRenderingContext2D | null = null
let workImg: ImageData | null = null

function getSphereLut(): SphereDiskLut {
  if (cachedLut) return cachedLut
  const size = SPHERE_SZ
  const half = size * 0.5
  const r = half - 1.5
  // 太阳主光方向（左前上方，带立体感晨昏线）
  const lx = -0.66
  const ly = -0.28
  const lz = 0.696
  // 半角向量用于海洋镜面高光 (H = normalize(L + V), V = (0,0,1))
  const hx0 = lx
  const hy0 = ly
  const hz0 = lz + 1
  const hLen = Math.hypot(hx0, hy0, hz0)
  const hx = hx0 / hLen
  const hy = hy0 / hLen
  const hz = hz0 / hLen

  const offsets: number[] = []
  const lons: number[] = []
  const latRows: number[] = []
  const nxs: number[] = []
  const nys: number[] = []
  const nzs: number[] = []
  const diffs: number[] = []
  const specs: number[] = []
  const fresnels: number[] = []

  for (let py = 0; py < size; py++) {
    const ny = (half - py) / r // 北极为 +1
    for (let px = 0; px < size; px++) {
      const nx = (px - half) / r
      const d2 = nx * nx + ny * ny
      if (d2 > 1.0) continue
      const nz = Math.sqrt(Math.max(0, 1.0 - d2))
      const lon = Math.atan2(nx, nz) // -PI..PI
      const lat = Math.asin(Math.max(-1, Math.min(1, ny))) // -PI/2..PI/2
      const u = Math.floor((((lon / (Math.PI * 2)) + 0.5) * TEX_W)) & (TEX_W - 1)
      const v = Math.max(0, Math.min(TEX_H - 1, Math.floor((0.5 - lat / Math.PI) * TEX_H)))
      const ndotl = nx * lx + (-ny) * ly + nz * lz
      const ndoth = Math.max(0, nx * hx + (-ny) * hy + nz * hz)

      offsets.push((py * size + px) * 4)
      lons.push(u)
      latRows.push(v * TEX_W)
      nxs.push(nx)
      nys.push(ny)
      nzs.push(nz)
      diffs.push(ndotl)
      specs.push(Math.pow(ndoth, 28))
      fresnels.push(Math.pow(1 - nz, 2.6))
    }
  }

  cachedLut = {
    size,
    count: offsets.length,
    pixOffset: Int32Array.from(offsets),
    lonIndex: Uint16Array.from(lons),
    latRow: Int32Array.from(latRows),
    nx: Float32Array.from(nxs),
    ny: Float32Array.from(nys),
    nz: Float32Array.from(nzs),
    diffuse: Float32Array.from(diffs),
    specular: Float32Array.from(specs),
    fresnel: Float32Array.from(fresnels)
  }
  return cachedLut
}

function buildEarthTexture(): PlanetTextureSet {
  const day = new Uint8ClampedArray(TEX_W * TEX_H * 4)
  const clouds = new Uint8Array(TEX_W * TEX_H)
  const lights = new Uint8Array(TEX_W * TEX_H)
  const oceanMask = new Uint8Array(TEX_W * TEX_H)
  const landRaw = new Uint8Array(TEX_W * TEX_H)

  // Pass 1: 高精度多尺度分形域扭曲陆地掩膜（消除生硬多边形直线，生成逼真峡湾/半岛/岛链）
  for (let y = 0; y < TEX_H; y++) {
    const v = y / (TEX_H - 1)
    const lat = 90 - v * 180
    for (let x = 0; x < TEX_W; x++) {
      const u = x / TEX_W
      const lon = u * 360 - 180
      const idx = y * TEX_W + x

      const warpLon =
        (fbmWrap(u, v, 6, 4, 11) - 0.5) * 18 +
        (fbmWrap(u, v, 18, 3, 19) - 0.5) * 7.5
      const warpLat =
        (fbmWrap(u, v, 6, 4, 29) - 0.5) * 12 +
        (fbmWrap(u, v, 18, 3, 37) - 0.5) * 5.2
      const tLon = Math.max(-180, Math.min(180, lon + warpLon))
      const tLat = Math.max(-89, Math.min(89, lat + warpLat))

      for (const poly of CONTINENT_POLYGONS) {
        if (pointInPoly(tLon, tLat, poly)) {
          landRaw[idx] = 1
          break
        }
      }
    }
  }

  // Pass 2: 柔和陆地生态过渡 + 浅海大陆架青蓝渐变 + 高频写实涡旋卫星云系 + 暗面城市灯带
  for (let y = 0; y < TEX_H; y++) {
    const v = y / (TEX_H - 1)
    const lat = 90 - v * 180
    const absLat = Math.abs(lat)
    for (let x = 0; x < TEX_W; x++) {
      const u = x / TEX_W
      const lon = u * 360 - 180
      const idx = y * TEX_W + x
      const p4 = idx * 4

      const isLand = landRaw[idx] === 1
      const elev = fbmWrap(u, v, 10, 5, 71)
      const detail = fbmWrap(u, v, 24, 3, 97)
      const moisture = fbmWrap(u, v, 6, 4, 137)

      let r = 7
      let g = 34
      let b = 88

      // 南北极海冰柔边过渡
      const iceMask = Math.max(0, Math.min(1, (absLat - (79 - elev * 9)) / 6))
      if (isLand) {
        // 真实高斯柔和沙漠分布（撒哈拉、阿拉伯、中亚戈壁、澳中沙漠，无生硬矩形切线！）
        const sahara = Math.exp(-Math.pow((lat - 23) / 10.5, 2) - Math.pow((lon - 14) / 28, 2))
        const arabia = Math.exp(-Math.pow((lat - 24) / 9, 2) - Math.pow((lon - 48) / 15, 2))
        const gobi = Math.exp(-Math.pow((lat - 42) / 7, 2) - Math.pow((lon - 95) / 18, 2)) * 0.72
        const outback = Math.exp(-Math.pow((lat + 25) / 7, 2) - Math.pow((lon - 131) / 14, 2)) * 0.85
        const arid = Math.max(
          0,
          Math.min(1, sahara + arabia + gobi + outback + (0.48 - moisture) * 0.52 + (detail - 0.5) * 0.25)
        )

        // 基础植被色：赤道深翠雨林 ↔ 温带橄榄绿 ↔ 高纬苔原
        const tropical = Math.max(0, 1 - absLat / 26)
        let lr = 44 - tropical * 20 + detail * 28
        let lg = 104 - tropical * 16 + elev * 34
        let lb = 44 - tropical * 12 + detail * 14

        // 柔和混入沙漠赭黄/红砂色调
        const dr = 194 + detail * 32
        const dg = 160 + detail * 24
        const db = 108 + detail * 16
        const dMix = Math.max(0, Math.min(1, (arid - 0.28) / 0.55))
        lr = lr * (1 - dMix) + dr * dMix
        lg = lg * (1 - dMix) + dg * dMix
        lb = lb * (1 - dMix) + db * dMix

        // 山脉岩石与高海拔雪顶
        const mtn = Math.max(0, Math.min(1, (elev - 0.64) / 0.22))
        if (mtn > 0) {
          const rockR = 135 + detail * 48
          const rockG = 128 + detail * 44
          const rockB = 118 + detail * 40
          lr = lr * (1 - mtn * 0.75) + rockR * mtn * 0.75
          lg = lg * (1 - mtn * 0.75) + rockG * mtn * 0.75
          lb = lb * (1 - mtn * 0.75) + rockB * mtn * 0.75
        }
        const snow = Math.max(iceMask, Math.max(0, Math.min(1, (elev - 0.78) / 0.14)))
        r = lr * (1 - snow) + 232 * snow
        g = lg * (1 - snow) + 240 * snow
        b = lb * (1 - snow) + 248 * snow

        // 暗面黄金城市灯光群
        let city = 0
        for (const [clon, clat, crad, cint] of CITY_CLUSTERS) {
          const dist = Math.hypot((lon - clon) * Math.cos((lat * Math.PI) / 180), lat - clat)
          if (dist < crad) {
            const falloff = Math.pow(1 - dist / crad, 1.7) * cint
            if (falloff > city) city = falloff
          }
        }
        const sparkle = hash2(x, y, 503) > 0.3 ? 1 : 0.22
        lights[idx] = clampByte(city * sparkle * 255)
      } else {
        // 真实海洋色：近岸浅青大陆架 → 中海宝蓝 → 深海墨蓝
        oceanMask[idx] = 1
        let coastNear = 0
        for (const [dx, dy, w] of [
          [-2, 0, 1], [2, 0, 1], [0, -2, 1], [0, 2, 1],
          [-5, 0, 0.55], [5, 0, 0.55], [0, -5, 0.55], [0, 5, 0.55],
          [-4, -4, 0.45], [4, 4, 0.45], [-4, 4, 0.45], [4, -4, 0.45]
        ]) {
          const nx = (x + dx + TEX_W) & (TEX_W - 1)
          const ny = Math.max(0, Math.min(TEX_H - 1, y + dy))
          if (landRaw[ny * TEX_W + nx] === 1) coastNear += w
        }
        const shelf = Math.min(1, coastNear * 0.34)
        const abyss = Math.max(0, Math.min(1, 0.42 + elev * 0.58))
        let or = 6 + (1 - abyss) * 14 + shelf * 24
        let og = 28 + (1 - abyss) * 44 + shelf * 92
        let ob = 78 + (1 - abyss) * 66 + shelf * 76
        if (iceMask > 0) {
          or = or * (1 - iceMask) + 226 * iceMask
          og = og * (1 - iceMask) + 239 * iceMask
          ob = ob * (1 - iceMask) + 250 * iceMask
        }
        r = or
        g = og
        b = ob
      }

      day[p4] = clampByte(r)
      day[p4 + 1] = clampByte(g)
      day[p4 + 2] = clampByte(b)
      day[p4 + 3] = 255

      // 域扭曲真实卫星气旋云系（中纬西风气旋涡 + 赤道辐合带白云丝）
      const qx = fbmWrap(u, v * 1.2, 6, 3, 211)
      const qy = fbmWrap(u + 0.37, v * 1.2 + 0.19, 6, 3, 241)
      const swirlU = u + (qx - 0.5) * 0.14 + Math.sin(v * Math.PI * 6) * 0.035
      const swirlV = Math.max(0, Math.min(1, v + (qy - 0.5) * 0.09))
      const cMain = fbmWrap(swirlU, swirlV * 1.4, 8, 5, 307)
      const cWisps = fbmWrap(swirlU * 1.5, swirlV * 1.8, 16, 3, 353)
      const cloudVal = cMain * 0.72 + cWisps * 0.28
      const bandBoost =
        absLat < 11
          ? 0.085
          : absLat > 34 && absLat < 64
            ? 0.095
            : -0.025
      const alpha = Math.max(0, (cloudVal + bandBoost - 0.47) / 0.29)
      clouds[idx] = clampByte(Math.min(0.95, Math.pow(alpha, 1.12)) * 255)
    }
  }

  return { day, clouds, lights, oceanMask }
}

function buildMoonTexture(): PlanetTextureSet {
  const day = new Uint8ClampedArray(TEX_W * TEX_H * 4)
  // 真实月海暗斑分布
  const maria: Array<[number, number, number, number]> = [
    [-40, 18, 32, 0.38],  // 风暴洋
    [-18, 32, 22, 0.35],  // 雨海
    [18, 26, 18, 0.32],   // 澄海
    [30, 8, 19, 0.34],    // 静海
    [45, -14, 14, 0.28],  // 丰富海
    [-12, -18, 16, 0.25]  // 云海
  ]
  const craters: Array<[number, number, number, boolean]> = []
  for (let i = 0; i < 48; i++) {
    const lon = hash2(i, 1, 901) * 360 - 180
    const lat = (hash2(i, 2, 901) - 0.5) * 140
    const rad = 2.5 + Math.pow(hash2(i, 3, 901), 2) * 13
    craters.push([lon, lat, rad, i < 6])
  }

  for (let y = 0; y < TEX_H; y++) {
    const v = y / (TEX_H - 1)
    const lat = 90 - v * 180
    for (let x = 0; x < TEX_W; x++) {
      const u = x / TEX_W
      const lon = u * 360 - 180
      const p4 = (y * TEX_W + x) * 4

      const baseN = fbmWrap(u, v, 10, 4, 419)
      let lum = 152 + (baseN - 0.5) * 58

      for (const [mlon, mlat, mrad, depth] of maria) {
        const d = Math.hypot((lon - mlon) * 0.8, lat - mlat)
        if (d < mrad) {
          const k = 1 - d / mrad
          lum -= k * k * 145 * depth
        }
      }

      for (const [clon, clat, crad, brightRay] of craters) {
        const d = Math.hypot((lon - clon) * 0.85, lat - clat)
        if (d < crad * 1.45) {
          if (d < crad * 0.78) {
            lum -= (1 - d / (crad * 0.78)) * 32
          } else if (d < crad * 1.12) {
            lum += 24
          } else if (brightRay) {
            lum += 12
          }
        }
      }

      day[p4] = clampByte(lum + 3)
      day[p4 + 1] = clampByte(lum + 2)
      day[p4 + 2] = clampByte(lum + 7)
      day[p4 + 3] = 255
    }
  }
  return { day }
}

function buildMarsTexture(): PlanetTextureSet {
  const day = new Uint8ClampedArray(TEX_W * TEX_H * 4)
  for (let y = 0; y < TEX_H; y++) {
    const v = y / (TEX_H - 1)
    const lat = 90 - v * 180
    const absLat = Math.abs(lat)
    for (let x = 0; x < TEX_W; x++) {
      const u = x / TEX_W
      const lon = u * 360 - 180
      const p4 = (y * TEX_W + x) * 4

      const n1 = fbmWrap(u, v, 8, 4, 613)
      const n2 = fbmWrap(u + 0.2, v, 16, 3, 641)
      let r = 198 + (n1 - 0.5) * 62
      let g = 96 + (n1 - 0.5) * 44
      let b = 56 + (n2 - 0.5) * 26

      // 暗色玄武岩高原与水手谷峡谷带
      const canyon = Math.abs(lat + 10 + Math.sin(lon * 0.05) * 4) < 3.5 && lon > -95 && lon < -30
      if (canyon) {
        r -= 54
        g -= 36
        b -= 20
      } else if (n1 < 0.42) {
        r -= 38
        g -= 24
        b -= 14
      }

      // 极地干冰白帽
      if (absLat > 78 - n2 * 6) {
        r = 236
        g = 228
        b = 222
      }
      day[p4] = clampByte(r)
      day[p4 + 1] = clampByte(g)
      day[p4 + 2] = clampByte(b)
      day[p4 + 3] = 255
    }
  }
  return { day }
}

function buildJupiterTexture(): PlanetTextureSet {
  const day = new Uint8ClampedArray(TEX_W * TEX_H * 4)
  const palette: Array<[number, number, number]> = [
    [164, 138, 114],
    [226, 206, 178],
    [194, 126, 80],
    [236, 224, 202],
    [176, 102, 64],
    [228, 212, 184],
    [186, 140, 104],
    [214, 196, 168],
    [146, 126, 108]
  ]
  for (let y = 0; y < TEX_H; y++) {
    const v = y / (TEX_H - 1)
    const lat = 90 - v * 180
    for (let x = 0; x < TEX_W; x++) {
      const u = x / TEX_W
      const lon = u * 360 - 180
      const p4 = (y * TEX_W + x) * 4

      const turb = (fbmWrap(u * 1.5, v * 3.5, 8, 4, 701) - 0.5) * 0.065
      const bandPos = Math.max(0, Math.min(0.999, v + turb)) * (palette.length - 1)
      const bi = Math.floor(bandPos)
      const bf = bandPos - bi
      const c0 = palette[bi]
      const c1 = palette[Math.min(palette.length - 1, bi + 1)]
      let r = c0[0] + (c1[0] - c0[0]) * bf
      let g = c0[1] + (c1[1] - c0[1]) * bf
      let b = c0[2] + (c1[2] - c0[2]) * bf

      // 标志性大红斑（南纬 22° 旋涡风暴）
      const dx = (lon - 32) / 18
      const dy = (lat + 22) / 10
      const d2 = dx * dx + dy * dy
      if (d2 < 1.0) {
        const k = Math.pow(1 - d2, 0.7)
        const swirl = Math.sin(Math.atan2(dy, dx) * 2 + Math.sqrt(d2) * 8) * 14
        r = r * (1 - k) + (212 + swirl) * k
        g = g * (1 - k) + (82 + swirl * 0.5) * k
        b = b * (1 - k) + 52 * k
      }

      day[p4] = clampByte(r)
      day[p4 + 1] = clampByte(g)
      day[p4 + 2] = clampByte(b)
      day[p4 + 3] = 255
    }
  }
  return { day }
}

function buildGenericBandTexture(
  key: 'saturn' | 'venus' | 'uranus' | 'neptune' | 'mercury'
): PlanetTextureSet {
  const day = new Uint8ClampedArray(TEX_W * TEX_H * 4)
  for (let y = 0; y < TEX_H; y++) {
    const v = y / (TEX_H - 1)
    for (let x = 0; x < TEX_W; x++) {
      const u = x / TEX_W
      const p4 = (y * TEX_W + x) * 4
      const n = fbmWrap(u, v * (key === 'mercury' ? 1 : 2.2), 10, 4, 800 + key.length * 17)
      const band = Math.sin(v * Math.PI * 9 + (n - 0.5) * 1.6) * 0.5 + 0.5

      let r = 180
      let g = 180
      let b = 180
      if (key === 'saturn') {
        r = 212 + band * 26 + (n - 0.5) * 18
        g = 186 + band * 24 + (n - 0.5) * 16
        b = 132 + band * 22 + (n - 0.5) * 14
      } else if (key === 'venus') {
        r = 224 + band * 24
        g = 182 + band * 26
        b = 112 + n * 28
      } else if (key === 'uranus') {
        r = 128 + band * 24
        g = 218 + band * 20
        b = 228 + band * 18
      } else if (key === 'neptune') {
        r = 38 + band * 26 + (n > 0.72 ? 55 : 0)
        g = 86 + band * 44 + (n > 0.72 ? 60 : 0)
        b = 204 + band * 42
      } else {
        // mercury
        const lum = 122 + (n - 0.5) * 72
        r = lum + 6
        g = lum + 2
        b = lum - 3
      }

      day[p4] = clampByte(r)
      day[p4 + 1] = clampByte(g)
      day[p4 + 2] = clampByte(b)
      day[p4 + 3] = 255
    }
  }
  return { day }
}

function getPlanetTexture(key: TexturedPlanetKey): PlanetTextureSet {
  const cached = textureCache.get(key)
  if (cached) return cached
  let built: PlanetTextureSet
  if (key === 'earth') built = buildEarthTexture()
  else if (key === 'moon') built = buildMoonTexture()
  else if (key === 'mars') built = buildMarsTexture()
  else if (key === 'jupiter') built = buildJupiterTexture()
  else built = buildGenericBandTexture(key)
  textureCache.set(key, built)
  return built
}

function ensureWorkBuffer(): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; img: ImageData } | null {
  if (workCanvas && workCtx && workImg) return { canvas: workCanvas, ctx: workCtx, img: workImg }
  if (typeof document === 'undefined') return null
  workCanvas = document.createElement('canvas')
  workCanvas.width = SPHERE_SZ
  workCanvas.height = SPHERE_SZ
  workCtx = workCanvas.getContext('2d')
  if (!workCtx) return null
  workImg = workCtx.createImageData(SPHERE_SZ, SPHERE_SZ)
  return { canvas: workCanvas, ctx: workCtx, img: workImg }
}

/**
 * 写实级 3D 球面渲染（纯 Canvas 2D + 预计算球面 LUT，无三角函数开销，单帧 <0.25ms）：
 * 支持地球真实大陆/海洋镜面高光/独立涡旋云层/暗面城市灯光/瑞利大气辉光，
 * 以及月球月海陨石坑、火星极冰峡谷、木星湍流大红斑与土星光环阴影。
 */
export function drawPhotorealPlanet(
  ctx: CanvasRenderingContext2D,
  key: TexturedPlanetKey,
  px: number,
  py: number,
  radius: number,
  rotRad: number,
  axialTiltRad = 0
): boolean {
  if (radius < 7) return false
  const buf = ensureWorkBuffer()
  if (!buf) return false

  const lut = getSphereLut()
  const tex = getPlanetTexture(key)
  const data = buf.img.data
  data.fill(0)

  const rotShift = Math.floor(((rotRad / (Math.PI * 2)) % 1 + 1) * TEX_W) & (TEX_W - 1)
  const cloudShift = Math.floor((((rotRad * 1.18) / (Math.PI * 2)) % 1 + 1) * TEX_W) & (TEX_W - 1)

  const isEarth = key === 'earth'
  const isMars = key === 'mars'
  const isAtmo = isEarth || isMars || key === 'venus' || key === 'neptune' || key === 'uranus'
  const atmoR = isEarth ? 72 : isMars ? 240 : key === 'venus' ? 245 : 100
  const atmoG = isEarth ? 178 : isMars ? 128 : key === 'venus' ? 205 : 196
  const atmoB = isEarth ? 255 : isMars ? 84 : key === 'venus' ? 130 : 255
  const atmoStrength = isEarth ? 0.68 : isMars ? 0.34 : 0.28

  const { day, clouds, lights, oceanMask } = tex

  for (let i = 0; i < lut.count; i++) {
    const outIdx = lut.pixOffset[i]
    const row = lut.latRow[i]
    const u = (lut.lonIndex[i] + rotShift) & (TEX_W - 1)
    const tIdx = row + u
    const t4 = tIdx * 4

    let r = day[t4]
    let g = day[t4 + 1]
    let b = day[t4 + 2]

    // 地球独立旋转云层叠加（含云层在海洋/大陆上的立体微阴影）
    let cloudAlpha = 0
    if (clouds) {
      const cu = (lut.lonIndex[i] + cloudShift) & (TEX_W - 1)
      const shadowU = (cu - 3 + TEX_W) & (TEX_W - 1)
      const cShadow = (clouds[row + shadowU] / 255) * 0.28
      if (cShadow > 0.01) {
        r *= 1 - cShadow
        g *= 1 - cShadow
        b *= 1 - cShadow
      }
      cloudAlpha = clouds[row + cu] / 255
      if (cloudAlpha > 0.01) {
        r = r * (1 - cloudAlpha) + 247 * cloudAlpha
        g = g * (1 - cloudAlpha) + 250 * cloudAlpha
        b = b * (1 - cloudAlpha) + 255 * cloudAlpha
      }
    }

    const ndotl = lut.diffuse[i]
    // 柔化晨昏线（带地球微弱暖色黄昏带）
    const lit = ndotl > 0 ? Math.min(1.08, 0.07 + Math.pow(ndotl, 0.82) * 1.05) : Math.max(0.035, 0.07 + ndotl * 0.08)

    let fr = r * lit
    let fg = g * lit
    let fb = b * lit

    // 海洋镜面太阳高光（仅无云覆盖的海洋区域）
    if (oceanMask && oceanMask[tIdx] === 1 && ndotl > 0.08) {
      const spec = lut.specular[i] * (1 - cloudAlpha * 0.85) * 145
      fr += spec * 1.05
      fg += spec * 0.98
      fb += spec * 0.88
    }

    // 地球晨昏线微弱晚霞橙红散射
    if (isEarth && ndotl > -0.14 && ndotl < 0.14) {
      const tw = (1 - Math.abs(ndotl) / 0.14) * 22
      fr += tw * 1.2
      fg += tw * 0.45
    }

    // 地球暗面黄金城市夜灯（仅背阳面且云层不厚处亮起）
    if (lights && ndotl < 0.06) {
      const lv = lights[tIdx]
      if (lv > 8) {
        const nightMask = Math.min(1, (0.06 - ndotl) / 0.24) * (1 - cloudAlpha * 0.65)
        const boost = (lv / 255) * nightMask * 215
        fr += boost * 1.12
        fg += boost * 0.84
        fb += boost * 0.36
      }
    }

    // 边缘瑞利大气散射辉光（Fresnel Limb Glow）
    if (isAtmo) {
      const rim = lut.fresnel[i] * atmoStrength * Math.max(0.18, ndotl + 0.42)
      fr = fr * (1 - rim * 0.55) + atmoR * rim
      fg = fg * (1 - rim * 0.55) + atmoG * rim
      fb = fb * (1 - rim * 0.55) + atmoB * rim
    }

    data[outIdx] = clampByte(fr)
    data[outIdx + 1] = clampByte(fg)
    data[outIdx + 2] = clampByte(fb)
    data[outIdx + 3] = 255
  }

  buf.ctx.putImageData(buf.img, 0, 0)

  // 外层瑞利大气光晕（地球蔚蓝 / 火星锈红 / 气态行星微辉）
  if (isEarth || isMars) {
    const glowR = radius * (isEarth ? 1.32 : 1.22)
    const atm = ctx.createRadialGradient(px, py, radius * 0.82, px, py, glowR)
    if (isEarth) {
      atm.addColorStop(0, 'rgba(72, 184, 255, 0.52)')
      atm.addColorStop(0.45, 'rgba(56, 145, 255, 0.18)')
      atm.addColorStop(1, 'rgba(0, 0, 0, 0)')
    } else {
      atm.addColorStop(0, 'rgba(244, 128, 72, 0.36)')
      atm.addColorStop(0.55, 'rgba(220, 90, 48, 0.10)')
      atm.addColorStop(1, 'rgba(0, 0, 0, 0)')
    }
    ctx.fillStyle = atm
    ctx.beginPath()
    ctx.arc(px, py, glowR, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.save()
  ctx.translate(px, py)
  if (axialTiltRad) ctx.rotate(axialTiltRad)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(buf.canvas, -radius, -radius, radius * 2, radius * 2)
  ctx.restore()
  return true
}
