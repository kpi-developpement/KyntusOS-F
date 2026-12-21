"use client";

import React, { useMemo, useRef, useSyncExternalStore } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, Lightformer, MeshDistortMaterial } from "@react-three/drei";
import * as THREE from "three";

export type TissueAccentMode = "emerald" | "teal" | "danger" | "amber" | "violet";

interface TissueThreeCanvasProps {
  accentMode?: TissueAccentMode;
  intensity?: number;
}

const LUXURY_PALETTE: Record<
  TissueAccentMode,
  {
    silkTint: string;
    silkSecondary: string;
    orbColor: string;
    ringColor: string;
    bokehColor: string;
    cssAura: string;
  }
> = {
  emerald: {
    silkTint: "#d7f3e8",
    silkSecondary: "#e6effc",
    orbColor: "#e8faf3",
    ringColor: "#a7e8cf",
    bokehColor: "#6ee7b7",
    cssAura:
      "radial-gradient(65% 55% at 84% 14%, rgba(16, 185, 129, 0.10) 0%, transparent 72%), radial-gradient(55% 50% at 12% 88%, rgba(56, 189, 248, 0.08) 0%, transparent 70%)",
  },
  teal: {
    silkTint: "#d5f2f2",
    silkSecondary: "#e3eefc",
    orbColor: "#e6f9f9",
    ringColor: "#99e6e6",
    bokehColor: "#5eead4",
    cssAura:
      "radial-gradient(65% 55% at 84% 14%, rgba(20, 184, 166, 0.11) 0%, transparent 72%), radial-gradient(55% 50% at 12% 88%, rgba(14, 165, 233, 0.09) 0%, transparent 70%)",
  },
  danger: {
    silkTint: "#f9e3e8",
    silkSecondary: "#eef1fb",
    orbColor: "#fdf0f3",
    ringColor: "#f5b8c6",
    bokehColor: "#fda4af",
    cssAura:
      "radial-gradient(65% 55% at 84% 14%, rgba(244, 63, 94, 0.09) 0%, transparent 72%), radial-gradient(55% 50% at 12% 88%, rgba(99, 102, 241, 0.07) 0%, transparent 70%)",
  },
  amber: {
    silkTint: "#f8eed9",
    silkSecondary: "#ebf2fc",
    orbColor: "#fcf7eb",
    ringColor: "#f0d49a",
    bokehColor: "#fcd34d",
    cssAura:
      "radial-gradient(65% 55% at 84% 14%, rgba(217, 119, 6, 0.09) 0%, transparent 72%), radial-gradient(55% 50% at 12% 88%, rgba(16, 185, 129, 0.07) 0%, transparent 70%)",
  },
  violet: {
    silkTint: "#ece3fa",
    silkSecondary: "#e4effc",
    orbColor: "#f4effd",
    ringColor: "#cbb5f5",
    bokehColor: "#c4b5fd",
    cssAura:
      "radial-gradient(65% 55% at 84% 14%, rgba(139, 92, 246, 0.10) 0%, transparent 72%), radial-gradient(55% 50% at 12% 88%, rgba(56, 189, 248, 0.08) 0%, transparent 70%)",
  },
};

function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getServerReducedMotion() {
  return true;
}

function pseudoRand(seed: number) {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/* ==========================================================================
   1. Custom GLSL Liquid Nacre Silk Backdrop (Zero grids, zero wireframes)
   ========================================================================== */
const SILK_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SILK_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform vec2 uPointer;
  uniform vec3 uTint;
  uniform vec3 uSecondary;
  uniform float uEnergy;
  varying vec2 vUv;

  // Smooth procedural silk flow (domain-warped harmonic waves)
  float silkWave(vec2 p, float t) {
    vec2 q = vec2(
      sin(p.x * 2.1 + t * 0.22 + cos(p.y * 1.7 - t * 0.16)),
      cos(p.y * 1.9 - t * 0.18 + sin(p.x * 1.5 + t * 0.20))
    );
    vec2 r = vec2(
      sin(p.x * 1.4 + q.x * 1.35 + t * 0.15),
      cos(p.y * 1.6 + q.y * 1.35 - t * 0.13)
    );
    return 0.5 + 0.5 * sin((p.x + p.y) * 1.6 + r.x * 1.7 + r.y * 1.4);
  }

  void main() {
    vec2 uv = vUv;
    vec2 centered = (uv - 0.5) * 2.0;

    // Gentle cursor warp for liquid satin feel
    vec2 ptrUv = uPointer * 0.5 + 0.5;
    float distPtr = distance(uv, ptrUv);
    float cursorBloom = smoothstep(0.62, 0.0, distPtr);

    vec2 warpedUv = (uv - 0.5) * 2.35 + (ptrUv - uv) * cursorBloom * 0.14;
    float t = uTime * (0.65 + (uEnergy - 1.0) * 0.35);

    float w1 = silkWave(warpedUv, t);
    float w2 = silkWave(warpedUv * 1.45 + vec2(1.7, -1.2), t * 0.82);
    float ribbon = smoothstep(0.18, 0.88, w1 * 0.62 + w2 * 0.38);

    // Haute-couture base palette: luminous ivory, alabaster pearl, champagne silk
    vec3 ivory = vec3(0.976, 0.986, 0.996);
    vec3 champagne = vec3(0.984, 0.980, 0.966);
    vec3 alabaster = vec3(0.942, 0.965, 0.988);

    vec3 col = mix(ivory, alabaster, uv.y * 0.65 + (1.0 - uv.x) * 0.25);
    col = mix(col, champagne, smoothstep(0.35, 0.85, w2) * 0.42);

    // Gossamer jade/accent silkfolds
    col = mix(col, uSecondary, (1.0 - ribbon) * 0.34);
    col = mix(col, uTint, ribbon * 0.38);

    // Specular nacre sheen along silk crests + cursor pearlescent halo
    float crest = pow(smoothstep(0.55, 0.98, w1 * 0.55 + w2 * 0.45), 2.4);
    col += vec3(1.0, 1.0, 1.0) * crest * 0.32;
    col = mix(col, mix(uTint, vec3(1.0), 0.72), cursorBloom * 0.26);

    // Soft architectural edge vignette
    float vig = smoothstep(1.65, 0.35, length(centered * vec2(0.85, 0.95)));
    col = mix(alabaster * 0.985, col, vig);

    // Subtle anti-banding micro-dither
    float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    col += (dither - 0.5) * 0.0035;

    gl_FragColor = vec4(col, 1.0);
  }
`;

function LiquidSilkBackdrop({
  accentMode,
  intensity,
}: {
  accentMode: TissueAccentMode;
  intensity: number;
}) {
  const { viewport } = useThree();
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const targetTint = useMemo(() => new THREE.Color(), []);
  const targetSec = useMemo(() => new THREE.Color(), []);

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPointer: { value: new THREE.Vector2(0.35, 0.25) },
      uTint: { value: new THREE.Color(LUXURY_PALETTE.emerald.silkTint) },
      uSecondary: { value: new THREE.Color(LUXURY_PALETTE.emerald.silkSecondary) },
      uEnergy: { value: 1 },
    }),
    []
  );

  // At z = -3.5 with camera at z = 7 (distance 10.5 vs default 7 -> 1.5x scale)
  const scaleX = viewport.width * 1.65;
  const scaleY = viewport.height * 1.65;

  useFrame((state, rawDt) => {
    const mat = matRef.current;
    if (!mat) return;
    const dt = Math.min(rawDt, 0.05);
    const pal = LUXURY_PALETTE[accentMode];
    targetTint.set(pal.silkTint);
    targetSec.set(pal.silkSecondary);

    mat.uniforms.uTime.value += dt;
    mat.uniforms.uPointer.value.lerp(state.pointer, 0.04);
    mat.uniforms.uTint.value.lerp(targetTint, 0.045);
    mat.uniforms.uSecondary.value.lerp(targetSec, 0.045);
    mat.uniforms.uEnergy.value = THREE.MathUtils.lerp(
      mat.uniforms.uEnergy.value,
      intensity,
      0.05
    );
  });

  return (
    <mesh position={[0, 0, -3.5]} scale={[scaleX, scaleY, 1]}>
      <planeGeometry args={[1, 1, 1, 1]} />
      <shaderMaterial
        ref={matRef}
        vertexShader={SILK_VERTEX}
        fragmentShader={SILK_FRAGMENT}
        uniforms={uniforms}
        depthWrite={false}
      />
    </mesh>
  );
}

/* ==========================================================================
   2. Sculptural Iridescent Nacre Orb & Polished Glass Halo (Zero Wireframes)
   ========================================================================== */
function NacreGlassSculpture({
  accentMode,
  intensity,
}: {
  accentMode: TissueAccentMode;
  intensity: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const haloRef = useRef<THREE.Mesh>(null);
  const halo2Ref = useRef<THREE.Mesh>(null);
  const orbMatRef = useRef<
    THREE.MeshPhysicalMaterial & { distort: number; speed: number }
  >(null);
  const haloMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const targetOrb = useMemo(() => new THREE.Color(), []);
  const targetRing = useMemo(() => new THREE.Color(), []);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const pal = LUXURY_PALETTE[accentMode];
    targetOrb.set(pal.orbColor);
    targetRing.set(pal.ringColor);

    if (groupRef.current) {
      groupRef.current.position.x = THREE.MathUtils.lerp(
        groupRef.current.position.x,
        3.45 + state.pointer.x * 0.32,
        0.03
      );
      groupRef.current.position.y = THREE.MathUtils.lerp(
        groupRef.current.position.y,
        1.55 + state.pointer.y * 0.24,
        0.03
      );
      groupRef.current.rotation.y += dt * 0.12;
    }

    if (haloRef.current) {
      haloRef.current.rotation.z += dt * 0.16;
      haloRef.current.rotation.x =
        1.08 + Math.sin(state.clock.elapsedTime * 0.5) * 0.08 + state.pointer.y * 0.12;
    }

    if (halo2Ref.current) {
      halo2Ref.current.rotation.z -= dt * 0.11;
      halo2Ref.current.rotation.y =
        0.42 + Math.cos(state.clock.elapsedTime * 0.4) * 0.08 + state.pointer.x * 0.12;
    }

    if (orbMatRef.current) {
      orbMatRef.current.color.lerp(targetOrb, 0.05);
      orbMatRef.current.distort = THREE.MathUtils.lerp(
        orbMatRef.current.distort,
        intensity > 1 ? 0.34 : 0.24,
        0.04
      );
      orbMatRef.current.speed = intensity > 1 ? 1.8 : 1.05;
    }

    if (haloMatRef.current) {
      haloMatRef.current.color.lerp(targetRing, 0.05);
    }
  });

  return (
    <group ref={groupRef} position={[3.45, 1.55, -1.1]}>
      {/* Smooth high-subdivision mother-of-pearl liquid glass drop */}
      <mesh scale={0.96}>
        <icosahedronGeometry args={[1, 28]} />
        <MeshDistortMaterial
          ref={orbMatRef as never}
          color={LUXURY_PALETTE.emerald.orbColor}
          roughness={0.05}
          metalness={0.14}
          clearcoat={1}
          clearcoatRoughness={0.04}
          iridescence={0.95}
          iridescenceIOR={1.38}
          distort={0.24}
          speed={1.05}
          transparent
          opacity={0.58}
        />
      </mesh>

      {/* Ultra-fine polished glass gimbal ring 1 */}
      <mesh ref={haloRef} rotation={[1.08, 0.22, 0]}>
        <torusGeometry args={[1.48, 0.016, 24, 140]} />
        <meshPhysicalMaterial
          ref={haloMatRef}
          color={LUXURY_PALETTE.emerald.ringColor}
          roughness={0.08}
          metalness={0.35}
          clearcoat={1}
          transparent
          opacity={0.42}
        />
      </mesh>

      {/* Ultra-fine champagne-platinum glass gimbal ring 2 */}
      <mesh ref={halo2Ref} rotation={[0.52, 0.42, 0.6]}>
        <torusGeometry args={[1.76, 0.011, 20, 140]} />
        <meshPhysicalMaterial
          color="#ffffff"
          roughness={0.06}
          metalness={0.28}
          clearcoat={1}
          transparent
          opacity={0.34}
        />
      </mesh>
    </group>
  );
}

function ChampagnePearls({ accentMode }: { accentMode: TissueAccentMode }) {
  const pearls = useMemo(
    () => [
      { pos: [-4.3, 2.05, -1.7] as [number, number, number], s: 0.34, c: "#ffffff", speed: 1.0 },
      { pos: [-4.8, -1.65, -1.9] as [number, number, number], s: 0.48, c: "#eefaf5", speed: 0.85 },
      { pos: [2.35, -2.15, -1.4] as [number, number, number], s: 0.24, c: "#f0f7ff", speed: 1.25 },
      { pos: [-1.8, 2.4, -2.1] as [number, number, number], s: 0.17, c: "#fdfaf2", speed: 1.4 },
    ],
    []
  );
  const tint = LUXURY_PALETTE[accentMode].orbColor;

  return (
    <>
      {pearls.map((p, i) => (
        <Float key={i} speed={p.speed} rotationIntensity={0.22} floatIntensity={0.85}>
          <mesh position={p.pos} scale={p.s}>
            <sphereGeometry args={[1, 40, 40]} />
            <meshPhysicalMaterial
              color={i === 1 ? tint : p.c}
              roughness={0.04}
              metalness={0.12}
              clearcoat={1}
              clearcoatRoughness={0.04}
              iridescence={0.88}
              iridescenceIOR={1.36}
              transparent
              opacity={0.48}
            />
          </mesh>
        </Float>
      ))}
    </>
  );
}

/* ==========================================================================
   3. Optical Feathered Circular Bokeh Motes (Custom round shader — no squares!)
   ========================================================================== */
const BOKEH_VERTEX = /* glsl */ `
  attribute float aScale;
  attribute float aPhase;
  uniform float uTime;
  uniform float uPixelRatio;
  varying float vAlpha;

  void main() {
    vec3 pos = position;
    pos.y += sin(uTime * 0.32 + aPhase) * 0.28;
    pos.x += cos(uTime * 0.24 + aPhase * 1.3) * 0.22;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = aScale * uPixelRatio * (110.0 / -mvPosition.z);
    vAlpha = 0.14 + 0.14 * (0.5 + 0.5 * sin(uTime * 0.7 + aPhase * 2.0));
  }
`;

const BOKEH_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;
    // Soft optical bokeh disc with feathered rim and luminous core
    float softDisc = smoothstep(0.5, 0.08, d);
    float core = smoothstep(0.24, 0.0, d) * 0.45;
    vec3 col = mix(uColor, vec3(1.0), 0.55 + core);
    gl_FragColor = vec4(col, (softDisc * 0.75 + core) * vAlpha);
  }
`;

function OpticalBokehMotes({ accentMode }: { accentMode: TissueAccentMode }) {
  const matRef = useRef<THREE.ShaderMaterial>(null);
  const targetCol = useMemo(() => new THREE.Color(), []);

  const { geometry, uniforms } = useMemo(() => {
    const count = 36;
    const positions = new Float32Array(count * 3);
    const scales = new Float32Array(count);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      positions[i3] = (pseudoRand(i * 5 + 1) - 0.5) * 13.5;
      positions[i3 + 1] = (pseudoRand(i * 5 + 2) - 0.5) * 7.8;
      positions[i3 + 2] = -0.8 - pseudoRand(i * 5 + 3) * 2.2;
      scales[i] = 0.25 + pseudoRand(i * 5 + 4) * 0.65;
      phases[i] = pseudoRand(i * 5 + 5) * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("aScale", new THREE.BufferAttribute(scales, 1));
    geo.setAttribute("aPhase", new THREE.BufferAttribute(phases, 1));

    const u = {
      uTime: { value: 0 },
      uPixelRatio: {
        value: typeof window !== "undefined" ? Math.min(window.devicePixelRatio, 1.5) : 1,
      },
      uColor: { value: new THREE.Color(LUXURY_PALETTE.emerald.bokehColor) },
    };

    return { geometry: geo, uniforms: u };
  }, []);

  useFrame((_, rawDt) => {
    const mat = matRef.current;
    if (!mat) return;
    mat.uniforms.uTime.value += Math.min(rawDt, 0.05);
    targetCol.set(LUXURY_PALETTE[accentMode].bokehColor);
    mat.uniforms.uColor.value.lerp(targetCol, 0.05);
  });

  return (
    <points geometry={geometry}>
      <shaderMaterial
        ref={matRef}
        vertexShader={BOKEH_VERTEX}
        fragmentShader={BOKEH_FRAGMENT}
        uniforms={uniforms}
        transparent
        depthWrite={false}
      />
    </points>
  );
}

export default function TissueThreeCanvas({
  accentMode = "emerald",
  intensity = 1,
}: TissueThreeCanvasProps) {
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getServerReducedMotion
  );

  const pal = LUXURY_PALETTE[accentMode];

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
        overflow: "hidden",
        background:
          "linear-gradient(155deg, #fafcfe 0%, #f3f7fc 48%, #eff8f5 100%)",
      }}
    >
      {/* Fallback / subtle ambient silk wash */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: pal.cssAura,
          transition: "background 0.8s ease",
        }}
      />

      {!reducedMotion && (
        <Canvas
          camera={{ position: [0, 0, 7], fov: 40 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          eventSource={typeof document !== "undefined" ? document.body : undefined}
          eventPrefix="client"
          style={{ position: "absolute", inset: 0 }}
        >
          <ambientLight intensity={0.85} />
          <directionalLight position={[4, 6, 5]} intensity={1.35} color="#ffffff" />

          <LiquidSilkBackdrop accentMode={accentMode} intensity={intensity} />
          <NacreGlassSculpture accentMode={accentMode} intensity={intensity} />
          <ChampagnePearls accentMode={accentMode} />
          <OpticalBokehMotes accentMode={accentMode} />

          <Environment resolution={64} frames={1}>
            <Lightformer
              form="rect"
              intensity={4.2}
              position={[0, 5, 3]}
              scale={[12, 4, 1]}
              color="#ffffff"
            />
            <Lightformer
              form="rect"
              intensity={2.8}
              position={[-6, 1, 2]}
              rotation-y={Math.PI / 2}
              scale={[8, 4, 1]}
              color="#e6f7f1"
            />
            <Lightformer
              form="rect"
              intensity={2.6}
              position={[6, -1, 2]}
              rotation-y={-Math.PI / 2}
              scale={[8, 4, 1]}
              color="#e8f1fd"
            />
            <Lightformer
              form="ring"
              intensity={2.2}
              position={[0, -4, 3]}
              scale={4}
              color="#fdfaf2"
            />
            {/* Luminous pearl studio dome so glass reflections are never dark */}
            <mesh scale={32}>
              <sphereGeometry args={[1, 24, 24]} />
              <meshBasicMaterial color="#f4faf8" side={THREE.BackSide} />
            </mesh>
          </Environment>
        </Canvas>
      )}

      {/* Gossamer diagonal silk sheen & subtle top/bottom architectural framing */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background:
            "linear-gradient(125deg, rgba(255,255,255,0.55) 0%, transparent 38%, rgba(255,255,255,0.28) 68%, transparent 100%)",
        }}
      />
    </div>
  );
}
