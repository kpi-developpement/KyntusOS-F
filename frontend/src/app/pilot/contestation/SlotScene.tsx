"use client";

/**
 * Scène 3D d'une carte « fichier source » (page Contestation).
 *
 * Perf :
 *  - frameloop="demand" : le canvas ne dessine QUE quand quelque chose bouge
 *    (intro, survol, glisser-déposer, fichier chargé, génération). Au repos : 0 image.
 *  - petit canvas (taille de la scène de la carte), matériaux simples,
 *    ombre factice (texture), aucun fichier HDR / modèle à télécharger.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { RoundedBox } from "@react-three/drei";
import * as THREE from "three";

export type SlotKind = "global" | "facture" | "ca" | "etatvf";

export interface SlotSceneProps {
  kind: SlotKind;
  color: string;
  hovered: boolean;
  dragging: boolean;
  filled: boolean;
  busy: boolean;
  onReady?: () => void;
}

const REST_YAW = -0.55;
const damp = (k: number, dt: number) => 1 - Math.exp(-k * dt);

/** Feuille de calcul : en-tête teinté + quadrillage (dessinée une fois). */
function useSheetTexture(color: string) {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 180;
    const g = c.getContext("2d")!;
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, 256, 180);
    g.fillStyle = color;
    g.globalAlpha = 0.28;
    g.fillRect(0, 0, 256, 30);
    g.globalAlpha = 1;
    g.strokeStyle = "#d6e2f5";
    g.lineWidth = 2;
    for (let y = 30; y < 180; y += 25) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
    for (let x = 0; x < 256; x += 52) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 180); g.stroke(); }
    g.fillStyle = color;
    g.globalAlpha = 0.55;
    for (let i = 0; i < 5; i++) g.fillRect(8 + i * 52, 10, 26 + ((i * 13) % 14), 8);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [color]);
}

/** Sol quadrillé qui s'efface sur les bords (dessiné une fois, dans la scène). */
function useFloorTexture(color: string) {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const g = c.getContext("2d")!;
    g.strokeStyle = color;
    g.globalAlpha = 0.28;
    g.lineWidth = 2;
    for (let i = 0; i <= 512; i += 32) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
      g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
    }
    // fondu radial : on efface les bords
    g.globalAlpha = 1;
    g.globalCompositeOperation = "destination-in";
    const fade = g.createRadialGradient(256, 256, 40, 256, 256, 256);
    fade.addColorStop(0, "rgba(0,0,0,1)");
    fade.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 512, 512);
    const t = new THREE.CanvasTexture(c);
    t.anisotropy = 4;
    return t;
  }, [color]);
}

/** Ombre douce factice (radial) : bien moins chère qu'une vraie ombre. */
function useShadowTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d")!;
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, "rgba(15,30,61,0.32)");
    grad.addColorStop(1, "rgba(15,30,61,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
}

/** Brillant mais léger : MeshStandard (pas de clearcoat, shader bien moins cher). */
function Glossy({ color, emissive = 0 }: { color: string; emissive?: number }) {
  return <meshStandardMaterial color={color} roughness={0.18} metalness={0.1} emissive={color} emissiveIntensity={emissive} />;
}

/** L'objet « héros » de chaque carte. */
function Hero({ kind, color, glow }: { kind: SlotKind; color: string; glow: number }) {
  const m = <Glossy color={color} emissive={glow} />;
  switch (kind) {
    case "global": // base de données : 3 disques empilés
      return (
        <group>
          {[0, 1, 2].map((i) => (
            <mesh key={i} position={[0, i * 0.24, 0]}>
              <cylinderGeometry args={[0.42, 0.42, 0.19, 48]} />
              {m}
            </mesh>
          ))}
          {[0, 1].map((i) => (
            <mesh key={`r${i}`} position={[0, i * 0.24 + 0.12, 0]}>
              <cylinderGeometry args={[0.39, 0.39, 0.05, 48]} />
              <meshStandardMaterial color="#ffffff" roughness={0.4} />
            </mesh>
          ))}
        </group>
      );
    case "facture": // pile de pièces + une pièce debout
      return (
        <group>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={i} position={[((i * 37) % 5) * 0.012 - 0.02, i * 0.1, 0]}>
              <cylinderGeometry args={[0.36, 0.36, 0.085, 40]} />
              <meshStandardMaterial color={color} metalness={0.2} roughness={0.24} emissive={color} emissiveIntensity={glow} />
            </mesh>
          ))}
          <mesh position={[0.62, 0.2, 0.1]} rotation={[Math.PI / 2, 0, 0.35]}>
            <cylinderGeometry args={[0.3, 0.3, 0.08, 40]} />
            <meshStandardMaterial color="#fbbf24" metalness={0.2} roughness={0.22} emissive="#f59e0b" emissiveIntensity={0.12} />
          </mesh>
        </group>
      );
    case "ca": // loupe
      return (
        <group rotation={[0.2, 0, 0.15]} position={[0, 0.25, 0]}>
          <mesh>
            <torusGeometry args={[0.36, 0.075, 20, 64]} />
            {m}
          </mesh>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.31, 0.31, 0.03, 40]} />
            <meshStandardMaterial color="#e0f2fe" transparent opacity={0.45} roughness={0.05} />
          </mesh>
          <RoundedBox args={[0.13, 0.52, 0.13]} radius={0.05} smoothness={3} position={[0.4, -0.42, 0]} rotation={[0, 0, 0.75]}>
            {m}
          </RoundedBox>
        </group>
      );
    case "etatvf": // badge OK
    default:
      return (
        <group position={[0, 0.32, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.44, 0.44, 0.14, 48]} />
            {m}
          </mesh>
          <RoundedBox args={[0.1, 0.25, 0.08]} radius={0.04} smoothness={3} position={[-0.11, -0.04, 0.09]} rotation={[0, 0, 0.8]}>
            <meshStandardMaterial color="#ffffff" roughness={0.3} />
          </RoundedBox>
          <RoundedBox args={[0.1, 0.46, 0.08]} radius={0.04} smoothness={3} position={[0.08, 0.04, 0.09]} rotation={[0, 0, -0.68]}>
            <meshStandardMaterial color="#ffffff" roughness={0.3} />
          </RoundedBox>
        </group>
      );
  }
}

/** WebGL émulé par le processeur (pas de GPU) : on évite toute animation continue. */
function isSoftwareRenderer(gl: THREE.WebGLRenderer) {
  try {
    const ctx = gl.getContext();
    const ext = ctx.getExtension("WEBGL_debug_renderer_info");
    const name = String(ext ? ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL) : ctx.getParameter(ctx.RENDERER));
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name);
  } catch {
    return false;
  }
}

function Rig({ kind, color, hovered, dragging, filled, busy, lite }: Omit<SlotSceneProps, "onReady"> & { lite: boolean }) {
  const hero = useRef<THREE.Group>(null);
  const sheets = useRef<THREE.Group>(null);
  const shadow = useRef<THREE.Mesh>(null);
  const invalidate = useThree((s) => s.invalidate);
  const sheetTex = useSheetTexture(color);
  const shadowTex = useShadowTexture();
  const floorTex = useFloorTexture(color);
  const prefersReduced = useMemo(() => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  // mode léger : poses atteintes en une seule image (aucune boucle d'animation)
  const reduced = prefersReduced || lite;

  // état animé (hors React : aucun re-render pendant l'animation)
  const st = useRef({ born: -1, lift: 0, fan: 0, scale: 1, popAt: -10, glow: 0 });
  const wasFilled = useRef(filled);

  useEffect(() => {
    if (filled && !wasFilled.current) st.current.popAt = -1; // déclenché à la prochaine image
    wasFilled.current = filled;
    invalidate();
  }, [filled, hovered, dragging, busy, invalidate]);

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.05);
    const t = state.clock.elapsedTime;
    const s = st.current;
    const h = hero.current;
    const sh = sheets.current;
    if (!h || !sh) return;
    if (s.born < 0) s.born = t;
    if (s.popAt === -1) s.popAt = t;

    // intro : le héros tombe en rebondissant, les feuilles se posent
    const intro = reduced ? 1 : Math.min(1, (t - s.born) / 1.1);
    const introEase = 1 - Math.pow(1 - intro, 3);
    const bounce = reduced ? 0 : Math.sin(intro * Math.PI * 2.2) * (1 - intro) * 0.35;

    const tLift = dragging ? 0.34 : hovered ? 0.18 : 0;
    const tFan = dragging ? 1 : hovered ? 0.65 : filled ? 0.2 : 0;
    const tScale = dragging ? 1.14 : hovered ? 1.06 : 1;
    const tGlow = filled ? 0.18 : hovered ? 0.08 : 0;
    const k = reduced ? 1 : damp(9, dt);
    s.lift += (tLift - s.lift) * k;
    s.fan += (tFan - s.fan) * k;
    s.scale += (tScale - s.scale) * k;
    s.glow += (tGlow - s.glow) * k;

    // « pop » quand un fichier vient d'être chargé : saut + tour complet
    const popT = reduced ? 1 : Math.min(1, (t - s.popAt) / 0.9);
    const popping = popT < 1;
    const popScale = popping ? Math.sin(popT * Math.PI) * 0.22 : 0;

    h.position.y = 0.42 + s.lift + (1 - introEase) * 1.4 + bounce + (popping ? Math.sin(popT * Math.PI) * 0.35 : 0);
    h.scale.setScalar((0.6 + introEase * 0.4) * (s.scale + popScale));

    const spinning = (hovered || dragging || busy) && !reduced;
    if (spinning) {
      h.rotation.y += dt * (busy ? 3.2 : dragging ? 2.2 : 1.1);
    } else if (popping) {
      h.rotation.y = REST_YAW + popT * Math.PI * 2;
    } else {
      // retour doux à la pose de repos la plus proche
      const turns = Math.round((h.rotation.y - REST_YAW) / (Math.PI * 2));
      const rest = REST_YAW + turns * Math.PI * 2;
      h.rotation.y += (rest - h.rotation.y) * k;
    }
    h.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mat && "emissiveIntensity" in mat && mat.emissive && mat.emissive.getHex() !== 0) mat.emissiveIntensity = s.glow;
    });

    // feuilles : éventail au survol / glisser
    sh.children.forEach((c, i) => {
      const off = i - 1;
      c.position.x = off * 0.16 * s.fan;
      c.position.y = i * 0.075 + (1 - introEase) * (0.3 + i * 0.2) + s.fan * i * 0.05;
      c.rotation.y = off * 0.22 * s.fan;
    });
    if (shadow.current) {
      const sc = 1 - s.lift * 0.6;
      shadow.current.scale.set(sc, sc, 1);
      (shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.9 - s.lift;
    }

    const settled =
      intro >= 1 && !popping && !spinning &&
      Math.abs(tLift - s.lift) < 0.002 && Math.abs(tFan - s.fan) < 0.002 &&
      Math.abs(tScale - s.scale) < 0.002 && Math.abs(tGlow - s.glow) < 0.002 &&
      Math.abs(h.rotation.y - (REST_YAW + Math.round((h.rotation.y - REST_YAW) / (Math.PI * 2)) * Math.PI * 2)) < 0.003;
    if (!settled) state.invalidate();
  });

  const topSheet = filled ? new THREE.Color(color).lerp(new THREE.Color("#ffffff"), 0.78).getStyle() : "#ffffff";

  return (
    <group position={[0, -0.35, 0]}>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}>
        <planeGeometry args={[7, 5]} />
        <meshBasicMaterial map={floorTex} transparent depthWrite={false} />
      </mesh>
      <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.03, 0]}>
        <planeGeometry args={[2.8, 2.1]} />
        <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
      </mesh>
      <group ref={sheets} rotation={[0, -0.35, 0]}>
        {[0, 1, 2].map((i) => (
          <RoundedBox key={i} args={[1.7, 0.05, 1.2]} radius={0.022} smoothness={2} position={[0, i * 0.075, 0]}>
            {i === 2 ? (
              <meshStandardMaterial map={sheetTex} color={topSheet} roughness={0.5} emissive="#ffffff" emissiveIntensity={0.12} />
            ) : (
              <meshStandardMaterial color={i === 1 ? "#f7faff" : "#eef3fc"} roughness={0.55} emissive="#ffffff" emissiveIntensity={0.1} />
            )}
          </RoundedBox>
        ))}
      </group>
      <group ref={hero} rotation={[0, REST_YAW, 0]}>
        <Hero kind={kind} color={color} glow={0} />
      </group>
    </group>
  );
}

export default function SlotScene(props: SlotSceneProps) {
  const { onReady, ...rig } = props;
  const [lite, setLite] = useState(false);
  return (
    <Canvas
      frameloop="demand"
      // pas de re-mesure au scroll : la carte défile avec la page, rien à redessiner
      resize={{ scroll: false, debounce: { scroll: 0, resize: 120 } }}
      dpr={[1, 2]}
      camera={{ position: [0, 1.55, 4.3], fov: 27 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
      onCreated={({ camera, gl }) => {
        camera.lookAt(0, 0.15, 0);
        if (isSoftwareRenderer(gl)) setLite(true);
        onReady?.();
      }}
    >
      <hemisphereLight args={["#ffffff", "#d6e2f5", 1.35]} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.6} />
      <directionalLight position={[0, 1.2, 4]} intensity={0.7} />
      <directionalLight position={[-3, 1.5, -2]} intensity={0.45} color="#bfdbfe" />
      <Rig {...rig} lite={lite} />
    </Canvas>
  );
}
