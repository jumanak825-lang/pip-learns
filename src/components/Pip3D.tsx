// Pip in 3D: a small seed-shaped student with round glasses and a sprout. Built from three.js
// primitives (no model file), so it loads fast and works offline. Follows the pointer, reacts to
// its mood, waves on hover and jumps when clicked. Loaded lazily; Pip.tsx falls back to the SVG Pip.
import { memo, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { AnimatePresence, motion } from 'motion/react'
import type { Mood } from './Pip'

const INK = '#1d1b16'
const BODY = '#ffd95e'
const BODY_2 = '#f2bf3c'
const LEAF = '#22a65a'
const CHEEK = '#ff6f9c'

/** Seed outline: wide at the bottom, a little narrower at the top. */
function radiusAt(y: number): number {
  const u = Math.min(1, Math.max(-1, (y + 1) / 1.025 - 1))
  // Round bottom, slightly narrower and softly pointed top (a seed).
  const round = Math.sqrt(Math.max(0, 1 - u * u))
  const taper = 1 - 0.16 * Math.max(0, u) ** 1.4
  return 1.0 * round * taper
}

function surface(x: number, y: number, lift = 0): { pos: THREE.Vector3; quat: THREE.Quaternion } {
  const r = radiusAt(y)
  const z = Math.sqrt(Math.max(0.0001, r * r - x * x))
  const normal = new THREE.Vector3(x, (radiusAt(y - 0.01) - radiusAt(y + 0.01)) * 2.5, z).normalize()
  const pos = new THREE.Vector3(x, y, z).addScaledVector(normal, lift)
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)
  return { pos, quat }
}

const pointer = { x: 0, y: 0 }
let listening = 0
function onMove(e: PointerEvent) {
  pointer.x = e.clientX
  pointer.y = e.clientY
}

function useGlobalPointer() {
  useEffect(() => {
    if (listening++ === 0) window.addEventListener('pointermove', onMove, { passive: true })
    return () => {
      if (--listening === 0) window.removeEventListener('pointermove', onMove)
    }
  }, [])
}

interface Props {
  mood: Mood
  box: React.RefObject<HTMLDivElement | null>
  hover: boolean
  jumpAt: number
}

function PipBody({ mood, box, hover, jumpAt }: Props) {
  const root = useRef<THREE.Group>(null)
  const head = useRef<THREE.Group>(null)
  const eyes = useRef<THREE.Group>(null)
  const pupils = useRef<THREE.Group[]>([])
  const sprout = useRef<THREE.Group>(null)
  const armL = useRef<THREE.Group>(null)
  const armR = useRef<THREE.Group>(null)
  const look = useRef(new THREE.Vector2())

  const geo = useMemo(() => {
    const pts: THREE.Vector2[] = []
    for (let i = 0; i <= 48; i++) {
      const y = -1 + (2.05 * i) / 48
      pts.push(new THREE.Vector2(radiusAt(y), y))
    }
    const stem = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0.02, 0.16, 0), new THREE.Vector3(0.08, 0.3, 0)]),
      12,
      0.035,
      8,
    )
    return {
      body: new THREE.LatheGeometry(pts, 64),
      stem,
      ball: new THREE.SphereGeometry(1, 32, 24),
      frame: new THREE.TorusGeometry(0.2, 0.032, 12, 40),
      arc: new THREE.TorusGeometry(0.12, 0.028, 8, 24, Math.PI),
      bar: new THREE.CapsuleGeometry(0.03, 0.14, 4, 8),
      mouthOpen: new THREE.CircleGeometry(0.13, 24, Math.PI, Math.PI),
      cheek: new THREE.CircleGeometry(0.09, 24),
      arm: new THREE.CapsuleGeometry(0.085, 0.28, 6, 12),
    }
  }, [])

  const mat = useMemo(
    () => ({
      body: new THREE.MeshPhysicalMaterial({ color: BODY, roughness: 0.5, clearcoat: 0.25, clearcoatRoughness: 0.5, emissive: new THREE.Color('#ffb52e'), emissiveIntensity: 0.18 }),
      body2: new THREE.MeshStandardMaterial({ color: BODY_2, roughness: 0.5, emissive: new THREE.Color('#e89a1a'), emissiveIntensity: 0.15 }),
      ink: new THREE.MeshStandardMaterial({ color: INK, roughness: 0.3 }),
      white: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.15 }),
      leaf: new THREE.MeshStandardMaterial({ color: LEAF, roughness: 0.45 }),
      cheek: new THREE.MeshBasicMaterial({ color: CHEEK, transparent: true, opacity: 0.55, depthWrite: false }),
      mouth: new THREE.MeshStandardMaterial({ color: '#7a1f33', roughness: 0.6, side: THREE.DoubleSide }),
      glass: new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.05, transmission: 0.9, transparent: true, opacity: 0.18 }),
    }),
    [],
  )

  const eyeY = 0.14
  const eyeL = useMemo(() => surface(-0.33, eyeY, 0.02), [])
  const eyeR = useMemo(() => surface(0.33, eyeY, 0.02), [])
  const cheekL = useMemo(() => surface(-0.56, -0.16, 0.005), [])
  const cheekR = useMemo(() => surface(0.56, -0.16, 0.005), [])
  const mouthAt = useMemo(() => surface(0, -0.2, 0.01), [])

  const closed = mood === 'happy' || mood === 'sleepy'
  const blinkNext = useRef(2 + Math.random() * 2)

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime
    const g = root.current
    if (!g || !head.current) return

    // Pointer, relative to this Pip's box.
    let px = 0
    let py = 0
    const el = box.current
    if (el) {
      const r = el.getBoundingClientRect()
      px = THREE.MathUtils.clamp((pointer.x - (r.left + r.width / 2)) / (window.innerWidth / 2), -1, 1)
      py = THREE.MathUtils.clamp((pointer.y - (r.top + r.height / 2)) / (window.innerHeight / 2), -1, 1)
    }
    const follow = mood === 'sleepy' ? 0.15 : mood === 'thinking' ? 0.35 : 1
    const targetLook =
      mood === 'thinking' ? new THREE.Vector2(0.5, 0.7) : mood === 'sad' ? new THREE.Vector2(px * 0.3, -0.8) : new THREE.Vector2(px, -py)
    look.current.lerp(targetLook, 1 - Math.exp(-dt * 8))

    const k = 1 - Math.exp(-dt * 5)
    const tiltZ = mood === 'thinking' ? 0.14 : mood === 'confused' ? -0.18 : 0
    const tiltX = mood === 'sad' ? 0.22 : mood === 'sleepy' ? 0.12 : py * 0.18 * follow
    head.current.rotation.y += (px * 0.55 * follow - head.current.rotation.y) * k
    head.current.rotation.x += (tiltX - head.current.rotation.x) * k
    head.current.rotation.z += (tiltZ + Math.sin(t * 1.3) * 0.03 - head.current.rotation.z) * k

    // Body motion by mood, plus a jump (with a spin) after a click.
    const since = t - jumpAt
    const jump = jumpAt > 0 && since >= 0 && since < 0.7 ? Math.sin((since / 0.7) * Math.PI) : 0
    let y = 0
    let squash = 1
    if (mood === 'happy') {
      const b = Math.abs(Math.sin(t * 4.2))
      y = b * 0.22
      squash = 1 + (b < 0.15 ? -0.06 : 0.02)
    } else if (mood === 'sleepy') {
      squash = 1 + Math.sin(t * 1.1) * 0.025
      y = -0.04
    } else if (mood === 'sad') {
      y = -0.06 + Math.sin(t * 1.4) * 0.015
    } else {
      y = Math.sin(t * 2.2) * 0.05
    }
    g.position.y = y + jump * 0.55
    g.rotation.y = jumpAt > 0 && since >= 0 && since < 0.7 ? (since / 0.7) * Math.PI * 2 : 0
    g.scale.set(1 / Math.sqrt(squash), squash, 1 / Math.sqrt(squash))

    // Pupils follow the look target.
    for (const p of pupils.current) {
      if (!p) continue
      p.position.x = look.current.x * 0.055
      p.position.y = look.current.y * 0.05
    }

    // Blink.
    if (eyes.current && !closed) {
      blinkNext.current -= dt
      const s = blinkNext.current < 0 ? Math.max(0.08, Math.abs(blinkNext.current * 14 - 1)) : 1
      if (blinkNext.current < -0.14) blinkNext.current = 2.5 + Math.random() * 3
      eyes.current.scale.y = s
    }

    // Sprout sways; droops when sad.
    if (sprout.current) {
      const sway = mood === 'happy' ? Math.sin(t * 8) * 0.25 : Math.sin(t * 1.8) * 0.1
      sprout.current.rotation.z += ((mood === 'sad' ? 0.6 : 0) + sway - sprout.current.rotation.z) * k
    }

    // Arms: hanging, raised hand when confused, wave on hover or when happy.
    const rest = 0.35
    const wave = hover || mood === 'happy'
    if (armR.current) {
      const target = mood === 'confused' ? 2.75 + Math.sin(t * 6) * 0.12 : wave ? 2.3 + Math.sin(t * 10) * 0.35 : rest + Math.sin(t * 2.2) * 0.04
      armR.current.rotation.z += (target - armR.current.rotation.z) * (1 - Math.exp(-dt * 9))
    }
    if (armL.current) {
      const target = mood === 'happy' ? -2.3 - Math.sin(t * 10) * 0.35 : -rest - Math.sin(t * 2.2) * 0.04
      armL.current.rotation.z += (target - armL.current.rotation.z) * (1 - Math.exp(-dt * 9))
    }
  })

  const mouth =
    mood === 'happy' ? (
      <mesh geometry={geo.mouthOpen} material={mat.mouth} />
    ) : mood === 'sad' ? (
      <mesh geometry={geo.arc} material={mat.ink} scale={[0.8, 0.6, 1]} position={[0, -0.06, 0]} />
    ) : mood === 'thinking' || mood === 'sleepy' ? (
      <mesh geometry={geo.bar} material={mat.ink} rotation={[0, 0, Math.PI / 2]} scale={mood === 'sleepy' ? 0.6 : 1} />
    ) : mood === 'confused' ? (
      <mesh geometry={geo.arc} material={mat.ink} rotation={[0, 0, Math.PI + 0.5]} scale={[0.7, 0.5, 1]} />
    ) : (
      <mesh geometry={geo.arc} material={mat.ink} rotation={[0, 0, Math.PI]} scale={[1, 0.85, 1]} />
    )

  return (
    <group ref={root}>
      <group ref={head}>
        <mesh geometry={geo.body} material={mat.body} castShadow />
        {/* Sprout */}
        <group ref={sprout} position={[0, 1.02, 0]}>
          <mesh geometry={geo.stem} material={mat.leaf} />
          <mesh geometry={geo.ball} material={mat.leaf} position={[0.24, 0.32, 0]} rotation={[0, 0, 0.45]} scale={[0.2, 0.06, 0.11]} />
          <mesh geometry={geo.ball} material={mat.leaf} position={[-0.1, 0.22, 0]} rotation={[0, 0, -0.5]} scale={[0.15, 0.05, 0.09]} />
        </group>

        {/* Eyes behind round glasses */}
        <group ref={eyes}>
          {[eyeL, eyeR].map((e, i) => (
            <group key={i} position={e.pos} quaternion={e.quat}>
              {closed ? (
                mood === 'happy' ? (
                  <mesh geometry={geo.arc} material={mat.ink} scale={[0.8, 0.8, 1]} position={[0, -0.03, 0.02]} />
                ) : (
                  <mesh geometry={geo.bar} material={mat.ink} rotation={[0, 0, Math.PI / 2]} position={[0, -0.02, 0.02]} />
                )
              ) : (
                <>
                  <mesh geometry={geo.ball} material={mat.white} scale={[0.15, 0.17, 0.08]} />
                  <group ref={(g) => void (g && (pupils.current[i] = g))}>
                    <mesh geometry={geo.ball} material={mat.ink} position={[0, 0, 0.06]} scale={[0.085, 0.095, 0.04]} />
                    <mesh geometry={geo.ball} material={mat.white} position={[0.03, 0.04, 0.1]} scale={0.022} />
                  </group>
                </>
              )}
              <mesh geometry={geo.frame} material={mat.ink} position={[0, 0, 0.09]} />
              <mesh geometry={geo.ball} material={mat.glass} position={[0, 0, 0.09]} scale={[0.19, 0.19, 0.02]} />
            </group>
          ))}
          <mesh geometry={geo.bar} material={mat.ink} position={[0, eyeY + 0.03, eyeL.pos.z + 0.13]} rotation={[0, 0, Math.PI / 2]} scale={[0.8, 0.55, 0.8]} />
          {mood === 'confused' && (
            <mesh geometry={geo.arc} material={mat.ink} position={[0.33, eyeY + 0.3, eyeR.pos.z + 0.02]} rotation={[0, 0.3, 0.15]} scale={[0.8, 0.4, 1]} />
          )}
          {mood === 'sad' && (
            <>
              <mesh geometry={geo.bar} material={mat.ink} position={[-0.33, eyeY + 0.29, eyeL.pos.z]} rotation={[0, 0, Math.PI / 2 - 0.35]} />
              <mesh geometry={geo.bar} material={mat.ink} position={[0.33, eyeY + 0.29, eyeR.pos.z]} rotation={[0, 0, Math.PI / 2 + 0.35]} />
            </>
          )}
        </group>

        {/* Cheeks and mouth */}
        <mesh geometry={geo.cheek} material={mat.cheek} position={cheekL.pos} quaternion={cheekL.quat} scale={[1.2, 0.75, 1]} />
        <mesh geometry={geo.cheek} material={mat.cheek} position={cheekR.pos} quaternion={cheekR.quat} scale={[1.2, 0.75, 1]} />
        <group position={mouthAt.pos} quaternion={mouthAt.quat}>
          {mouth}
        </group>
      </group>

      {/* Arms pivot at the shoulder */}
      <group ref={armR} position={[0.86, -0.18, 0.05]}>
        <mesh geometry={geo.arm} material={mat.body} position={[0, -0.22, 0]} />
      </group>
      <group ref={armL} position={[-0.86, -0.18, 0.05]}>
        <mesh geometry={geo.arm} material={mat.body} position={[0, -0.22, 0]} />
      </group>

      {/* Feet */}
      <mesh geometry={geo.ball} material={mat.body2} position={[-0.36, -0.98, 0.18]} scale={[0.24, 0.1, 0.3]} />
      <mesh geometry={geo.ball} material={mat.body2} position={[0.36, -0.98, 0.18]} scale={[0.24, 0.1, 0.3]} />
    </group>
  )
}

function Pip3D({ mood = 'idle', size = 160, className }: { mood?: Mood; size?: number; className?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(true)
  const [hover, setHover] = useState(false)
  const [jumpAt, setJumpAt] = useState(0)
  const clock = useRef<THREE.Clock | null>(null)
  useGlobalPointer()

  useEffect(() => {
    const el = box.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setVisible(Boolean(e?.isIntersecting)))
    io.observe(el)
    return () => io.disconnect()
  }, [])

  return (
    <div
      ref={box}
      className={`relative inline-block select-none ${className ?? ''}`}
      style={{ width: size, height: size }}
      role="img"
      aria-label={`Pip looks ${mood}`}
      onPointerEnter={() => setHover(true)}
      onPointerLeave={() => setHover(false)}
      onClick={() => clock.current && setJumpAt(clock.current.elapsedTime)}
    >
      {/* Soft floor shadow */}
      <div
        className="pointer-events-none absolute left-1/2 -translate-x-1/2 rounded-[50%] bg-ink/15 blur-md"
        style={{ bottom: size * 0.15, width: size * 0.42, height: size * 0.06 }}
      />
      <Canvas
        flat
        frameloop={visible ? 'always' : 'never'}
        dpr={[1, 2]}
        camera={{ position: [0, 0.15, 6.4], fov: 30 }}
        gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
        style={{ cursor: 'pointer' }}
        onCreated={(s) => {
          clock.current = s.clock
        }}
      >
        <hemisphereLight args={['#fffdf5', '#e4f6e9', 1.5]} />
        <directionalLight position={[3, 4, 5]} intensity={1.9} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[-4, 2, -3]} intensity={1.2} color="#bfe9ff" />
        <PipBody mood={mood} box={box} hover={hover} jumpAt={jumpAt} />
      </Canvas>
      <AnimatePresence>
        {mood === 'thinking' && (
          <motion.div className="absolute top-[6%] right-[8%] flex gap-1" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="size-2 rounded-full bg-ink-2"
                animate={{ opacity: [0.2, 1, 0.2] }}
                transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
              />
            ))}
          </motion.div>
        )}
        {mood === 'sleepy' && (
          <motion.span
            className="absolute top-[4%] right-[14%] font-display text-2xl font-bold text-ink-3"
            animate={{ opacity: [0, 1, 0], y: [4, -6, -12] }}
            transition={{ duration: 2.4, repeat: Infinity }}
          >
            z
          </motion.span>
        )}
        {mood === 'confused' && (
          <motion.span
            className="absolute top-[2%] right-[6%] font-display text-3xl font-extrabold text-pink"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: [1, 1.15, 1] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 1, repeat: Infinity }}
          >
            ?
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

// Re-render only when mood or size change, not on every keystroke in the parent (the canvas re-renders
// its whole scene when its parent does).
export default memo(Pip3D)
