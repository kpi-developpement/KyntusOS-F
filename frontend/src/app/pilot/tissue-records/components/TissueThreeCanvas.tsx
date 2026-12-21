"use client";

import React, { useMemo, useRef, useSyncExternalStore } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Float, Lightformer, MeshDistortMaterial } from "@react-three/drei";
import * as THREE from "three";

export type TissueAccentMode = "emerald" | "teal" | "danger" | "amber" | "violet";

interface TissueThreeCanvasProps {
  accentMode?: TissueAccentMode;
  intensity?: number;
}

const PALETTE: Record<
  TissueAccentMode,
  { core: string; wire: string; particle: string; halo: string; bgGlow: string }
> = {
  emerald: {
    core: "#6ee7b7",
    wire: "#059669",
    particle: "#10b981",
    halo: "rgba(16, 185, 129, 0.22)",
    bgGlow: "radial-gradient(62% 52% at 82% 18%, rgba(16, 185, 129, 0.16) 0%, transparent 72%)",
  },
  teal: {
    core: "#5eead4",
    wire: "#0d9488",
    particle: "#0ea5e9",
    halo: "rgba(20, 184, 166, 0.24)",
    bgGlow: "radial-gradient(62% 52% at 82% 18%, rgba(20, 184, 166, 0.18) 0%, transparent 72%)",
  },
  danger: {
    core: "#fda4af",
    wire: "#e11d48",
    particle: "#f43f5e",
    halo: "rgba(244, 63, 94, 0.22)",
    bgGlow: "radial-gradient(62% 52% at 82% 18%, rgba(244, 63, 94, 0.16) 0%, transparent 72%)",
  },
  amber: {
    core: "#fde68a",
    wire: "#d97706",
    particle: "#f59e0b",
    halo: "rgba(245, 158, 11, 0.24)",
    bgGlow: "radial-gradient(62% 52% at 82% 18%, rgba(245, 158, 11, 0.16) 0%, transparent 72%)",
  },
  violet: {
    core: "#d8b4fe",
    wire: "#7c3aed",
    particle: "#8b5cf6",
    halo: "rgba(168, 85, 247, 0.22)",
    bgGlow: "radial-gradient(62% 52% at 82% 18%, rgba(168, 85, 247, 0.16) 0%, transparent 72%)",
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

function BioCrystalCore({
  accentMode = "emerald",
  intensity = 1,
}: {
  accentMode: TissueAccentMode;
  intensity: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const wireRef = useRef<THREE.Mesh>(null);
  const matRef = useRef<
    THREE.MeshPhysicalMaterial & { distort: number; speed: number }
  >(null);
  const wireMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const targetColor = useMemo(() => new THREE.Color(), []);
  const targetWireColor = useMemo(() => new THREE.Color(), []);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const g = groupRef.current;
    const p = PALETTE[accentMode];
    targetColor.set(p.core);
    targetWireColor.set(p.wire);

    if (g) {
      g.rotation.y += dt * (0.18 + (intensity - 1) * 0.25);
      g.rotation.x = THREE.MathUtils.lerp(g.rotation.x, state.pointer.y * 0.28, 0.04);
      g.position.x = THREE.MathUtils.lerp(g.position.x, 2.75 + state.pointer.x * 0.45, 0.035);
      g.position.y = THREE.MathUtils.lerp(g.position.y, 1.35 + state.pointer.y * 0.35, 0.035);
    }

    if (wireRef.current) {
      wireRef.current.rotation.y -= dt * (0.3 + (intensity - 1) * 0.35);
      wireRef.current.rotation.z += dt * 0.14;
      const pulse = 1 + Math.sin(state.clock.elapsedTime * 1.4) * 0.035;
      wireRef.current.scale.setScalar(pulse * (intensity > 1 ? 1.07 : 1));
    }

    if (matRef.current) {
      matRef.current.color.lerp(targetColor, 0.06);
      matRef.current.distort = THREE.MathUtils.lerp(
        matRef.current.distort,
        intensity > 1 ? 0.56 : 0.36,
        0.05
      );
      matRef.current.speed = intensity > 1 ? 3.2 : 1.4;
    }

    if (wireMatRef.current) {
      wireMatRef.current.color.lerp(targetWireColor, 0.07);
      wireMatRef.current.opacity = THREE.MathUtils.lerp(
        wireMatRef.current.opacity,
        intensity > 1 ? 0.34 : 0.2,
        0.05
      );
    }
  });

  return (
    <group ref={groupRef} position={[2.75, 1.35, -0.5]}>
      <mesh scale={1.0}>
        <icosahedronGeometry args={[0.98, 16]} />
        <MeshDistortMaterial
          ref={matRef as never}
          color={PALETTE.emerald.core}
          roughness={0.12}
          metalness={0.18}
          clearcoat={1}
          clearcoatRoughness={0.08}
          iridescence={0.75}
          iridescenceIOR={1.35}
          distort={0.36}
          speed={1.4}
          transparent
          opacity={0.72}
        />
      </mesh>
      <mesh ref={wireRef}>
        <icosahedronGeometry args={[1.34, 2]} />
        <meshBasicMaterial
          ref={wireMatRef}
          color={PALETTE.emerald.wire}
          wireframe
          transparent
          opacity={0.2}
        />
      </mesh>
    </group>
  );
}

function FloatingGlassBeads({ accentMode }: { accentMode: TissueAccentMode }) {
  const beads = useMemo(
    () => [
      { pos: [-3.8, 1.9, -1.6] as [number, number, number], s: 0.28, color: "#d1fae5", speed: 1.3 },
      { pos: [-1.4, -2.0, -1.2] as [number, number, number], s: 0.22, color: "#ccfbf1", speed: 1.7 },
      { pos: [1.5, -1.8, -0.6] as [number, number, number], s: 0.18, color: "#e0f2fe", speed: 2.0 },
      { pos: [-4.4, -1.1, -2.2] as [number, number, number], s: 0.36, color: "#ecfdf5", speed: 1.1 },
    ],
    []
  );
  const tint = PALETTE[accentMode].core;
  return (
    <>
      {beads.map((b, i) => (
        <Float key={i} speed={b.speed} rotationIntensity={0.45} floatIntensity={1.1}>
          <mesh position={b.pos} scale={b.s}>
            <octahedronGeometry args={[1, 2]} />
            <meshPhysicalMaterial
              color={i === 0 ? tint : b.color}
              roughness={0.08}
              metalness={0.12}
              clearcoat={1}
              transparent
              opacity={0.52}
              iridescence={0.6}
            />
          </mesh>
        </Float>
      ))}
    </>
  );
}

function HexParticleField({ accentMode }: { accentMode: TissueAccentMode }) {
  const pointsRef = useRef<THREE.Points>(null);
  const matRef = useRef<THREE.PointsMaterial>(null);
  const targetColor = useMemo(() => new THREE.Color(), []);

  const { basePositions, geometry } = useMemo(() => {
    const count = 132;
    const base = new Float32Array(count * 3);
    const current = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const i3 = i * 3;
      const x = (pseudoRand(i * 3 + 1) - 0.5) * 14.5;
      const y = (pseudoRand(i * 3 + 2) - 0.5) * 8.4;
      const z = (pseudoRand(i * 3 + 3) - 0.5) * 4.5 - 1.5;
      base[i3] = x;
      base[i3 + 1] = y;
      base[i3 + 2] = z;
      current[i3] = x;
      current[i3 + 1] = y;
      current[i3 + 2] = z;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(current, 3));
    return { basePositions: base, geometry: geo };
  }, []);

  useFrame((state) => {
    const pts = pointsRef.current;
    if (!pts) return;
    const posAttr = geometry.getAttribute("position") as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    const t = state.clock.elapsedTime;
    const px = state.pointer.x * 5.8;
    const py = state.pointer.y * 3.2;

    for (let i = 0; i < arr.length; i += 3) {
      const bx = basePositions[i];
      const by = basePositions[i + 1];
      const bz = basePositions[i + 2];

      const waveY = Math.sin(t * 0.65 + bx * 0.5 + i * 0.03) * 0.18;
      const waveX = Math.cos(t * 0.45 + by * 0.45) * 0.1;

      const dx = bx - px;
      const dy = by - py;
      const distSq = dx * dx + dy * dy;
      const force = distSq < 5.5 ? (1 - distSq / 5.5) * 0.72 : 0;
      const invLen = distSq > 0.001 ? 1 / Math.sqrt(distSq) : 0;

      arr[i] = bx + waveX + dx * invLen * force;
      arr[i + 1] = by + waveY + dy * invLen * force;
      arr[i + 2] = bz + Math.sin(t * 0.5 + bx * 0.3) * 0.14;
    }
    posAttr.needsUpdate = true;

    if (matRef.current) {
      targetColor.set(PALETTE[accentMode].particle);
      matRef.current.color.lerp(targetColor, 0.06);
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry}>
      <pointsMaterial
        ref={matRef}
        color={PALETTE.emerald.particle}
        size={0.085}
        transparent
        opacity={0.55}
        sizeAttenuation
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

  const pal = PALETTE[accentMode];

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
          "linear-gradient(145deg, #f0fdf9 0%, #eef6ff 48%, #ecfeff 100%)",
      }}
    >
      {/* Dynamic soft ambient glow shifting with active accentMode */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          background: pal.bgGlow,
          transition: "background 0.6s ease",
        }}
      />
      <div
        style={{
          position: "absolute",
          inset: 0,
          backgroundImage:
            "radial-gradient(rgba(16, 185, 129, 0.11) 1px, transparent 1px)",
          backgroundSize: "34px 34px",
          maskImage: "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, transparent 90%)",
          WebkitMaskImage: "linear-gradient(180deg, rgba(0,0,0,0.45) 0%, transparent 90%)",
        }}
      />
      {!reducedMotion && (
        <Canvas
          camera={{ position: [0, 0, 7], fov: 42 }}
          dpr={[1, 1.5]}
          gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
          eventSource={typeof document !== "undefined" ? document.body : undefined}
          eventPrefix="client"
          style={{ position: "absolute", inset: 0 }}
        >
          <ambientLight intensity={0.75} />
          <directionalLight position={[4, 5, 4]} intensity={1.4} color="#ffffff" />
          <BioCrystalCore accentMode={accentMode} intensity={intensity} />
          <FloatingGlassBeads accentMode={accentMode} />
          <HexParticleField accentMode={accentMode} />
          <Environment resolution={64} frames={1}>
            <Lightformer
              form="rect"
              intensity={4}
              position={[0, 5, 2]}
              scale={[10, 3, 1]}
              color="#ffffff"
            />
            <Lightformer
              form="rect"
              intensity={3}
              position={[-5, 0, 1]}
              rotation-y={Math.PI / 2}
              scale={[8, 4, 1]}
              color="#a7f3d0"
            />
            <Lightformer
              form="rect"
              intensity={2.6}
              position={[5, -1, 1]}
              rotation-y={-Math.PI / 2}
              scale={[8, 4, 1]}
              color="#99f6e4"
            />
            <Lightformer
              form="ring"
              intensity={2}
              position={[0, -4, 3]}
              scale={3.5}
              color="#bae6fd"
            />
            <mesh scale={30}>
              <sphereGeometry args={[1, 24, 24]} />
              <meshBasicMaterial color="#ecfdf5" side={THREE.BackSide} />
            </mesh>
          </Environment>
        </Canvas>
      )}
    </div>
  );
}
