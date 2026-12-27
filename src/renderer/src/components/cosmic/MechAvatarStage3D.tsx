import React, { useCallback, useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRM, VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm'
import type { WorldProgressSave } from '@shared/types'

interface Props {
  salvoCount: number
  syncLevel: number
  syncChargePct: number
  openTasksCount: number
  femaleAiLine: string
  worldProgress?: WorldProgressSave
  avatarDir?: string
  onTriggerSalvo: () => void
  onOpenAvatarDir: () => void
}

interface ProceduralHeroRig {
  root: THREE.Group
  head: THREE.Group
  chest: THREE.Group
  rightArm: THREE.Group
  leftArm: THREE.Group
  wings: THREE.Group[]
  laserBeams: THREE.Mesh[]
  pedestalRing: THREE.Mesh
}

function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.geometry) {
      mesh.geometry.dispose()
    }
    const mat = mesh.material
    if (Array.isArray(mat)) {
      for (const m of mat) {
        disposeMaterial(m)
      }
    } else if (mat) {
      disposeMaterial(mat)
    }
  })
}

function disposeMaterial(mat: THREE.Material): void {
  const rec = mat as unknown as Record<string, unknown>
  for (const val of Object.values(rec)) {
    if (val && typeof val === 'object' && 'isTexture' in (val as Record<string, unknown>)) {
      ;(val as THREE.Texture).dispose()
    }
  }
  mat.dispose()
}

function buildProceduralCommanderRig(): ProceduralHeroRig {
  const root = new THREE.Group()

  const armorDark = new THREE.MeshStandardMaterial({
    color: 0x162436,
    metalness: 0.78,
    roughness: 0.26
  })
  const armorEmerald = new THREE.MeshStandardMaterial({
    color: 0x059669,
    emissive: 0x00f5a0,
    emissiveIntensity: 0.42,
    metalness: 0.65,
    roughness: 0.22
  })
  const visorGold = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xfbbf24,
    emissiveIntensity: 0.85,
    metalness: 0.4,
    roughness: 0.15
  })

  // 全息底座
  const baseGeo = new THREE.CylinderGeometry(0.54, 0.62, 0.08, 32)
  const baseMesh = new THREE.Mesh(baseGeo, armorDark)
  baseMesh.position.y = 0.04
  root.add(baseMesh)

  const ringGeo = new THREE.TorusGeometry(0.58, 0.02, 12, 48)
  const pedestalRing = new THREE.Mesh(ringGeo, armorEmerald)
  pedestalRing.rotation.x = Math.PI / 2
  pedestalRing.position.y = 0.09
  root.add(pedestalRing)

  // 双腿重装外骨骼
  for (const side of [-1, 1]) {
    const leg = new THREE.Group()
    leg.position.set(side * 0.16, 0.08, 0)
    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.42, 0.18), armorDark)
    thigh.position.y = 0.56
    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.42, 0.2), armorDark)
    shin.position.y = 0.2
    const knee = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.08, 0.22), armorEmerald)
    knee.position.y = 0.39
    leg.add(thigh, shin, knee)
    root.add(leg)
  }

  // 胸甲与双脑反应炉
  const chest = new THREE.Group()
  chest.position.set(0, 1.06, 0)
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.28), armorDark)
  const reactor = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), armorEmerald)
  reactor.position.set(0, 0.05, 0.16)
  chest.add(torso, reactor)

  // 双肩重甲
  for (const side of [-1, 1]) {
    const pauldron = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.3), armorDark)
    pauldron.position.set(side * 0.34, 0.18, 0)
    pauldron.rotation.z = -side * 0.18
    const trim = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.035, 0.31), armorEmerald)
    trim.position.set(side * 0.34, 0.26, 0)
    trim.rotation.z = -side * 0.18
    chest.add(pauldron, trim)
  }

  // 左臂护盾 + 右臂电磁轨炮刃
  const leftArm = new THREE.Group()
  leftArm.position.set(-0.36, 0.12, 0)
  const lUpper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.14), armorDark)
  lUpper.position.y = -0.18
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.24), armorEmerald)
  shield.position.set(-0.08, -0.24, 0.04)
  leftArm.add(lUpper, shield)
  chest.add(leftArm)

  const rightArm = new THREE.Group()
  rightArm.position.set(0.36, 0.12, 0)
  const rUpper = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.44, 0.14), armorDark)
  rUpper.position.y = -0.18
  const railgun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, 0.56), armorDark)
  railgun.position.set(0.02, -0.34, 0.22)
  const railCore = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.58), visorGold)
  railCore.position.set(0.02, -0.34, 0.24)
  rightArm.add(rUpper, railgun, railCore)
  chest.add(rightArm)

  // 头部与破晓 V 字天线面罩
  const head = new THREE.Group()
  head.position.set(0, 0.38, 0)
  const helm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.27, 0.27), armorDark)
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.04), visorGold)
  visor.position.set(0, 0.02, 0.14)
  const crestL = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.03), visorGold)
  crestL.position.set(-0.08, 0.15, 0.13)
  crestL.rotation.z = 0.42
  const crestR = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.03), visorGold)
  crestR.position.set(0.08, 0.15, 0.13)
  crestR.rotation.z = -0.42
  head.add(helm, visor, crestL, crestR)
  chest.add(head)

  root.add(chest)

  // 指挥官轨炮齐射光束
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0x00f5a0,
    transparent: true,
    opacity: 0
  })
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 2.2, 10), beamMat)
  beam.rotation.x = Math.PI / 2
  beam.position.set(0.02, -0.34, 1.45)
  rightArm.add(beam)

  return {
    root,
    head,
    chest,
    rightArm,
    leftArm,
    wings: [],
    laserBeams: [beam],
    pedestalRing
  }
}

function buildProceduralFemaleAiRig(): ProceduralHeroRig {
  const root = new THREE.Group()

  const pearlWhite = new THREE.MeshStandardMaterial({
    color: 0xe2f1ff,
    metalness: 0.48,
    roughness: 0.2
  })
  const cyberSlate = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.72,
    roughness: 0.24
  })
  const neonCyan = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.72,
    metalness: 0.35,
    roughness: 0.16
  })
  const haloRose = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    emissive: 0xec4899,
    emissiveIntensity: 0.6,
    metalness: 0.3,
    roughness: 0.2
  })

  // 全息底座
  const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.58, 0.08, 32), cyberSlate)
  baseMesh.position.y = 0.04
  root.add(baseMesh)

  const pedestalRing = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.018, 12, 48), neonCyan)
  pedestalRing.rotation.x = Math.PI / 2
  pedestalRing.position.y = 0.09
  root.add(pedestalRing)

  // 流线女武神双腿
  for (const side of [-1, 1]) {
    const leg = new THREE.Group()
    leg.position.set(side * 0.12, 0.08, 0)
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.44, 14), pearlWhite)
    thigh.position.y = 0.56
    const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.045, 0.44, 14), cyberSlate)
    boot.position.y = 0.2
    const anklet = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.012, 8, 20), neonCyan)
    anklet.rotation.x = Math.PI / 2
    anklet.position.y = 0.4
    leg.add(thigh, boot, anklet)
    root.add(leg)
  }

  // 纤细装甲胸腔与灵枢心核
  const chest = new THREE.Group()
  chest.position.set(0, 1.04, 0)
  const bodice = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.13, 0.44, 16), pearlWhite)
  const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 16, 1, true), cyberSlate)
  skirt.position.y = -0.22
  const heartCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), haloRose)
  heartCore.position.set(0, 0.08, 0.18)
  chest.add(bodice, skirt, heartCore)

  // 双臂
  const leftArm = new THREE.Group()
  leftArm.position.set(-0.24, 0.15, 0)
  leftArm.rotation.z = 0.18
  const lLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.42, 12), pearlWhite)
  lLimb.position.y = -0.18
  leftArm.add(lLimb)
  chest.add(leftArm)

  const rightArm = new THREE.Group()
  rightArm.position.set(0.24, 0.15, 0)
  rightArm.rotation.z = -0.18
  const rLimb = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.42, 12), pearlWhite)
  rLimb.position.y = -0.18
  rightArm.add(rLimb)
  chest.add(rightArm)

  // 头部 + 银青面甲 + 双兔耳神经天线 + 脑后全息光环
  const head = new THREE.Group()
  head.position.set(0, 0.36, 0)
  const face = new THREE.Mesh(new THREE.SphereGeometry(0.145, 20, 18), pearlWhite)
  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.062, 0.06), neonCyan)
  visor.position.set(0, 0.01, 0.12)
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.22, 8), neonCyan)
    ear.position.set(side * 0.12, 0.19, -0.02)
    ear.rotation.z = -side * 0.28
    head.add(ear)
  }
  const headHalo = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.012, 10, 32), haloRose)
  headHalo.position.set(0, 0.08, -0.12)
  head.add(face, visor, headHalo)
  chest.add(head)

  // 背部六翼灵枢浮游炮 (6 Wings + 6 Salvo Beams)
  const wings: THREE.Group[] = []
  const laserBeams: THREE.Mesh[] = []
  const wingAngles = [-1.05, -0.62, -0.22, 0.22, 0.62, 1.05]
  wingAngles.forEach((ang, idx) => {
    const pivot = new THREE.Group()
    pivot.position.set(0, 0.12, -0.16)
    pivot.rotation.z = ang

    const blade = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.56, 0.03),
      idx % 2 === 0 ? neonCyan : pearlWhite
    )
    blade.position.set(Math.sin(ang) * 0.24, 0.36, -0.04)

    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.58, 0.04), neonCyan)
    edge.position.copy(blade.position)

    const beamMat = new THREE.MeshBasicMaterial({
      color: idx % 2 === 0 ? 0x38bdf8 : 0xf472b6,
      transparent: true,
      opacity: 0
    })
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.03, 2.4, 8), beamMat)
    beam.rotation.x = Math.PI / 2.2
    beam.position.set(blade.position.x, 0.44, 1.1)

    pivot.add(blade, edge, beam)
    chest.add(pivot)
    wings.push(pivot)
    laserBeams.push(beam)
  })

  root.add(chest)
  return {
    root,
    head,
    chest,
    rightArm,
    leftArm,
    wings,
    laserBeams,
    pedestalRing
  }
}

/**
 * 硬件自适应真 3D 双角色全息舞台（Three.js + @pixiv/three-vrm）：
 * - 仅在「机甲纪元 + 高画质档位」懒加载挂载；切回工作态或低配本时彻底释放 WebGL 上下文（0 显存残留）；
 * - 自动扫描并热加载 `.starbridge-state/avatars/` 下的 `commander*.glb` 与 `valkyrie*.vrm/.glb`；
 * - 外部模型放入前内置高精 PBR 多关节「指挥官·我 (CMD-PRIME)」与六翼浮游炮「女AI分身 (AURA-02)」，支持 360° 拖拽旋转、鼠标视线追踪与 E 键 3D 六翼齐射！
 */
const MechAvatarStage3D: React.FC<Props> = ({
  salvoCount,
  syncLevel,
  syncChargePct,
  openTasksCount,
  femaleAiLine,
  worldProgress,
  onTriggerSalvo,
  onOpenAvatarDir
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null)
  const [reloadToken, setReloadToken] = useState(0)
  const [cmdSource, setCmdSource] = useState<string>('内置PBR破晓骨骼')
  const [aiSource, setAiSource] = useState<string>('内置PBR六翼女武神')
  const [localSalvoTick, setLocalSalvoTick] = useState(0)

  const orbitYawRef = useRef(0)
  const orbitDistRef = useRef(3.55)
  const pointerNdcRef = useRef({ x: 0, y: 0 })
  const salvoBurstUntilRef = useRef(0)

  useEffect(() => {
    if (salvoCount > 0 || localSalvoTick > 0) {
      salvoBurstUntilRef.current = performance.now() + 1450
    }
  }, [salvoCount, localSalvoTick])

  const handleReloadModels = useCallback(() => {
    setReloadToken((t) => t + 1)
  }, [])

  useEffect(() => {
    const container = mountRef.current
    if (!container) return

    let disposed = false
    const width = Math.max(280, container.clientWidth || 348)
    const height = Math.max(200, container.clientHeight || 236)

    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 30)
    camera.position.set(0, 1.18, orbitDistRef.current)
    camera.lookAt(0, 0.95, 0)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      })
    } catch {
      return
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
    renderer.setSize(width, height)
    renderer.outputColorSpace = THREE.SRGBColorSpace
    container.innerHTML = ''
    container.appendChild(renderer.domElement)

    // 赛博双色轮廓光照明
    const ambient = new THREE.AmbientLight(0xdbeafe, 1.15)
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.85)
    keyLight.position.set(2.2, 3.6, 3.2)
    const emeraldRim = new THREE.PointLight(0x00f5a0, 2.4, 7)
    emeraldRim.position.set(-2.1, 1.7, -1.2)
    const cyanRim = new THREE.PointLight(0x38bdf8, 2.6, 7)
    cyanRim.position.set(2.1, 1.8, -1.2)
    scene.add(ambient, keyLight, emeraldRim, cyanRim)

    // 舞台全息网格地面
    const grid = new THREE.GridHelper(3.8, 14, 0x00f5a0, 0x1e3a5f)
    grid.position.y = 0.005
    scene.add(grid)

    const stageRoot = new THREE.Group()
    scene.add(stageRoot)

    const cmdProc = buildProceduralCommanderRig()
    cmdProc.root.position.set(-0.88, 0, 0)
    cmdProc.root.rotation.y = 0.18
    stageRoot.add(cmdProc.root)

    const aiProc = buildProceduralFemaleAiRig()
    aiProc.root.position.set(0.88, 0, 0)
    aiProc.root.rotation.y = -0.18
    stageRoot.add(aiProc.root)

    const activeVrms: VRM[] = []
    let customCmdGroup: THREE.Object3D | null = null
    let customAiGroup: THREE.Object3D | null = null

    const loadExternalRole = async (role: 'commander' | 'femaleAi'): Promise<void> => {
      try {
        const res = await window.starbridge.readCustomAvatarModel(role)
        if (disposed || !res.ok || !res.bytes || !res.fileName) {
          if (!disposed) {
            if (role === 'commander') setCmdSource('内置PBR破晓骨骼')
            else setAiSource('内置PBR六翼女武神')
          }
          return
        }

        const loader = new GLTFLoader()
        loader.register((parser) => new VRMLoaderPlugin(parser))
        const ab = res.bytes.buffer.slice(
          res.bytes.byteOffset,
          res.bytes.byteOffset + res.bytes.byteLength
        ) as ArrayBuffer

        const gltf = await new Promise<import('three/examples/jsm/loaders/GLTFLoader.js').GLTF>(
          (resolve, reject) => {
            loader.parse(ab, '', (parsed) => resolve(parsed), (err) => reject(err))
          }
        )
        if (disposed) return

        const vrm = gltf.userData.vrm as VRM | undefined
        const modelRoot: THREE.Object3D = vrm ? vrm.scene : gltf.scene
        if (vrm) {
          VRMUtils.removeUnnecessaryVertices(gltf.scene)
          VRMUtils.rotateVRM0(vrm)
          activeVrms.push(vrm)
        }

        // 归一化外部模型尺寸至 1.65 舞台高度并居中立于全息底座
        const box = new THREE.Box3().setFromObject(modelRoot)
        const size = new THREE.Vector3()
        const center = new THREE.Vector3()
        box.getSize(size)
        box.getCenter(center)
        const scale = size.y > 0.01 ? 1.65 / size.y : 1
        modelRoot.scale.setScalar(scale)

        const postBox = new THREE.Box3().setFromObject(modelRoot)
        const postCenter = new THREE.Vector3()
        postBox.getCenter(postCenter)

        const holder = new THREE.Group()
        modelRoot.position.set(-postCenter.x, -postBox.min.y + 0.09, -postCenter.z)
        holder.add(modelRoot)

        if (role === 'commander') {
          cmdProc.chest.visible = false
          for (const child of cmdProc.root.children) {
            if (child !== cmdProc.pedestalRing && child !== cmdProc.root.children[0]) {
              child.visible = false
            }
          }
          holder.position.set(-0.88, 0, 0)
          holder.rotation.y = 0.16
          stageRoot.add(holder)
          customCmdGroup = holder
          setCmdSource(`真3D · ${res.fileName}`)
        } else {
          aiProc.chest.visible = false
          for (const child of aiProc.root.children) {
            if (child !== aiProc.pedestalRing && child !== aiProc.root.children[0]) {
              child.visible = false
            }
          }
          holder.position.set(0.88, 0, 0)
          holder.rotation.y = -0.16
          stageRoot.add(holder)
          customAiGroup = holder
          setAiSource(`真3D · ${res.fileName}`)
        }
      } catch {
        if (!disposed) {
          if (role === 'commander') setCmdSource('内置PBR破晓骨骼')
          else setAiSource('内置PBR六翼女武神')
        }
      }
    }

    void loadExternalRole('commander')
    void loadExternalRole('femaleAi')

    // 交互：拖拽 360° 旋转舞台 + 鼠标视线追踪 + 滚轮微距缩放
    let dragging = false
    let lastX = 0
    const dom = renderer.domElement

    const onPointerDown = (e: PointerEvent): void => {
      dragging = true
      lastX = e.clientX
      dom.setPointerCapture(e.pointerId)
    }
    const onPointerMove = (e: PointerEvent): void => {
      const rect = dom.getBoundingClientRect()
      pointerNdcRef.current = {
        x: Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1)),
        y: Math.max(-1, Math.min(1, -(((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1)))
      }
      if (dragging) {
        const dx = e.clientX - lastX
        lastX = e.clientX
        orbitYawRef.current += dx * 0.012
      }
    }
    const onPointerUp = (e: PointerEvent): void => {
      if (dragging) {
        dragging = false
        try {
          dom.releasePointerCapture(e.pointerId)
        } catch {
          // ignore
        }
      }
    }
    const onWheel = (e: WheelEvent): void => {
      e.preventDefault()
      e.stopPropagation()
      orbitDistRef.current = Math.max(2.35, Math.min(4.8, orbitDistRef.current + (e.deltaY > 0 ? 0.22 : -0.22)))
    }

    dom.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('pointermove', onPointerMove)
    dom.addEventListener('pointerup', onPointerUp)
    dom.addEventListener('wheel', onWheel, { passive: false })

    const onResize = (): void => {
      if (!container || disposed) return
      const w = Math.max(280, container.clientWidth || 348)
      const h = Math.max(200, container.clientHeight || 236)
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h)
    }
    window.addEventListener('resize', onResize)

    const clock = new THREE.Clock()
    let rafId = 0

    const animate = (): void => {
      if (disposed) return
      rafId = requestAnimationFrame(animate)
      const dt = Math.min(0.05, clock.getDelta())
      const t = clock.elapsedTime
      const now = performance.now()
      const salvoActive = now < salvoBurstUntilRef.current

      stageRoot.rotation.y += (orbitYawRef.current - stageRoot.rotation.y) * 0.14
      camera.position.z += (orbitDistRef.current - camera.position.z) * 0.14
      camera.lookAt(0, 0.96, 0)

      // 底座能量环旋转
      cmdProc.pedestalRing.rotation.z = t * 0.8
      aiProc.pedestalRing.rotation.z = -t * 1.05

      // 呼吸律动与光标视线追踪
      const px = pointerNdcRef.current.x
      const py = pointerNdcRef.current.y

      cmdProc.chest.position.y = 1.06 + Math.sin(t * 2.1) * 0.018
      cmdProc.head.rotation.y = px * 0.42
      cmdProc.head.rotation.x = -py * 0.22
      cmdProc.rightArm.rotation.x = salvoActive ? -0.92 : -0.18 + Math.sin(t * 1.7) * 0.05

      aiProc.chest.position.y = 1.06 + Math.sin(t * 2.5 + 0.9) * 0.026
      aiProc.head.rotation.y = px * 0.48
      aiProc.head.rotation.x = -py * 0.25

      // 女 AI 分身六翼浮游炮展开与激光齐射
      const baseAngles = [-1.05, -0.62, -0.22, 0.22, 0.62, 1.05]
      aiProc.wings.forEach((w, idx) => {
        const spread = salvoActive ? 1.38 : 1 + Math.sin(t * 2.4 + idx * 0.6) * 0.06
        w.rotation.z = baseAngles[idx] * spread
        w.rotation.x = salvoActive ? 0.36 : Math.sin(t * 1.8 + idx) * 0.08
      })

      const beamOpacity = salvoActive ? 0.82 * (0.65 + 0.35 * Math.sin(t * 28)) : 0
      for (const b of [...cmdProc.laserBeams, ...aiProc.laserBeams]) {
        const mat = b.material as THREE.MeshBasicMaterial
        mat.opacity = beamOpacity
        b.visible = beamOpacity > 0.02
      }

      if (customCmdGroup) {
        customCmdGroup.position.y = Math.sin(t * 1.8) * 0.012
      }
      if (customAiGroup) {
        customAiGroup.position.y = Math.sin(t * 2.2 + 0.8) * 0.015
      }

      for (const vrm of activeVrms) {
        vrm.update(dt)
      }

      renderer.render(scene, camera)
    }

    rafId = requestAnimationFrame(animate)

    return () => {
      disposed = true
      cancelAnimationFrame(rafId)
      dom.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('pointermove', onPointerMove)
      dom.removeEventListener('pointerup', onPointerUp)
      dom.removeEventListener('wheel', onWheel)
      window.removeEventListener('resize', onResize)
      disposeObject3D(scene)
      renderer.dispose()
      try {
        renderer.forceContextLoss()
      } catch {
        // ignore
      }
      if (dom.parentNode) {
        dom.parentNode.removeChild(dom)
      }
    }
  }, [reloadToken])

  const completedTasks = worldProgress?.tasksCompletedCount ?? 0
  const gitCommits = worldProgress?.gitCommitsCount ?? 0

  return (
    <div
      className="mech-stage-3d-dock"
      onClick={(e) => e.stopPropagation()}
      data-testid="mech-avatar-stage-3d"
    >
      <div className="mech-stage-3d-hdr">
        <div>
          <strong>🧊 真 3D 双脑全息舞台</strong>
          <span className="beacon-state">
            {' '}
            · Lv.{syncLevel} ({syncChargePct}%) · 拖拽 360° 旋转
          </span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button
            type="button"
            className="mini-btn accent"
            title="触发 3D 六翼浮游炮与电磁轨炮同步展开齐射"
            onClick={() => {
              setLocalSalvoTick((n) => n + 1)
              onTriggerSalvo()
            }}
          >
            ⚡ 3D齐射
          </button>
          <button
            type="button"
            className="mini-btn"
            title="将 .glb / .vrm 模型拖入 avatars 目录后点此 0ms 热重载"
            onClick={handleReloadModels}
          >
            ↻ 热重载
          </button>
          <button
            type="button"
            className="mini-btn"
            title="打开 .starbridge-state/avatars 3D 模型直挂目录"
            onClick={onOpenAvatarDir}
          >
            📂
          </button>
        </div>
      </div>

      <div ref={mountRef} className="mech-stage-3d-canvas-wrap" />

      <div className="mech-stage-3d-badges">
        <span className="cosmic-stat-pill">🧑‍🚀 我：{cmdSource}</span>
        <span className="cosmic-stat-pill violet">🤖 女分身：{aiSource}</span>
      </div>

      <div className="mech-stage-3d-speech">
        <b>AURA-02：</b>
        {openTasksCount > 0
          ? `指挥官，当前任务板有 ${openTasksCount} 项活跃工单（累计结案 ${completedTasks} · Git提交 ${gitCommits}），随时听令出击！`
          : femaleAiLine}
      </div>
    </div>
  )
}

export default MechAvatarStage3D
