/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { 
  Box, RotateCw, Eye, Sparkles, Layers, 
  Maximize2, ChevronDown, ChevronUp, Palette, SunMedium, Compass
} from 'lucide-react';
import { useWindowChrome } from '../WindowFrame';
import { renderAppIcon } from '../Win11Icons';

interface ThreeDAppProps {
  isDark?: boolean;
  fpsBoost?: boolean;
}

type ModelType = 'bloom' | 'gyro' | 'crystal' | 'cyber';
type MaterialPreset = 'titanium' | 'gold' | 'sapphire' | 'obsidian' | 'emerald';

interface MaterialConfig {
  name: string;
  color: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
  clearcoatRoughness?: number;
  transmission?: number;
  ior?: number;
  thickness?: number;
  swatch: string;
}

const MATERIAL_PRESETS: Record<MaterialPreset, MaterialConfig> = {
  titanium: {
    name: 'Brushed Titanium',
    color: 0xd8e0e8,
    metalness: 0.95,
    roughness: 0.18,
    clearcoat: 0.4,
    swatch: 'bg-gradient-to-br from-slate-200 to-slate-400',
  },
  gold: {
    name: '24K Imperial Gold',
    color: 0xfacc15,
    metalness: 0.92,
    roughness: 0.22,
    clearcoat: 0.7,
    swatch: 'bg-gradient-to-br from-yellow-300 to-amber-500',
  },
  sapphire: {
    name: 'Prism Sapphire',
    color: 0x38bdf8,
    metalness: 0.1,
    roughness: 0.08,
    clearcoat: 1.0,
    transmission: 0.88,
    ior: 1.54,
    thickness: 1.2,
    swatch: 'bg-gradient-to-br from-cyan-300 to-blue-500',
  },
  obsidian: {
    name: 'Obsidian Stealth',
    color: 0x1e2024,
    metalness: 0.82,
    roughness: 0.28,
    clearcoat: 0.85,
    swatch: 'bg-gradient-to-br from-neutral-700 to-neutral-950',
  },
  emerald: {
    name: 'Cyber Emerald',
    color: 0x10b981,
    metalness: 0.88,
    roughness: 0.16,
    clearcoat: 0.6,
    swatch: 'bg-gradient-to-br from-emerald-300 to-teal-600',
  },
};

export const ThreeDApp: React.FC<ThreeDAppProps> = ({ isDark = false, fpsBoost = false }) => {
  const windowChrome = useWindowChrome();
  const mountRef = useRef<HTMLDivElement>(null);

  // User UI controls state
  const [activeModel, setActiveModel] = useState<ModelType>('bloom');
  const [activePreset, setActivePreset] = useState<MaterialPreset>('titanium');
  const [isAutoRotate, setIsAutoRotate] = useState<boolean>(true);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [explodedAmount, setExplodedAmount] = useState<number>(0);
  const [activeTab, setActiveTab] = useState<'models' | 'materials' | 'camera' | 'lighting'>('models');
  const [isControlsCollapsed, setIsControlsCollapsed] = useState<boolean>(false);
  const [statsInfo, setStatsInfo] = useState<{ triangles: number; parts: number }>({ triangles: 0, parts: 0 });

  // Refs for animation & mutable three context
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const keyLightRef = useRef<THREE.DirectionalLight | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const explodedPartsRef = useRef<{ mesh: THREE.Mesh | THREE.Group; originalPos: THREE.Vector3; explodeDir: THREE.Vector3 }[]>([]);
  const targetExplodeRef = useRef<number>(0);
  const currentExplodeRef = useRef<number>(0);
  const animFrameIdRef = useRef<number>(0);
  const isSoftwareGlRef = useRef<boolean>(false);
  const isAutoRotateRef = useRef<boolean>(isAutoRotate);
  isAutoRotateRef.current = isAutoRotate;
  const wireframeRef = useRef<boolean>(wireframe);
  wireframeRef.current = wireframe;
  const fpsBoostRef = useRef<boolean>(fpsBoost);
  fpsBoostRef.current = fpsBoost;
  const activeModelRef = useRef<ModelType>(activeModel);
  activeModelRef.current = activeModel;

  targetExplodeRef.current = explodedAmount;

  // Reusable materials cache
  const materialsRef = useRef<{ [key: string]: THREE.MeshStandardMaterial | THREE.MeshPhysicalMaterial }>({});

  const getOrCreateMaterial = useCallback((presetKey: MaterialPreset, roughnessOffset = 0, isAccent = false) => {
    const key = `${presetKey}_${roughnessOffset}_${isAccent}`;
    if (materialsRef.current[key]) return materialsRef.current[key];

    const conf = MATERIAL_PRESETS[presetKey];
    const isSoft = isSoftwareGlRef.current || fpsBoostRef.current;

    let color = conf.color;
    if (isAccent) {
      // Accent contrast variation
      color = presetKey === 'gold' ? 0xffffff : presetKey === 'obsidian' ? 0x0078d4 : 0x22d3ee;
    }

    const mat = isSoft
      ? new THREE.MeshStandardMaterial({
          color,
          metalness: conf.metalness,
          roughness: Math.max(0.04, Math.min(0.9, conf.roughness + roughnessOffset)),
          transparent: Boolean(conf.transmission),
          opacity: conf.transmission ? 0.45 : 1.0,
          wireframe: wireframeRef.current,
        })
      : new THREE.MeshPhysicalMaterial({
          color,
          metalness: conf.metalness,
          roughness: Math.max(0.04, Math.min(0.9, conf.roughness + roughnessOffset)),
          clearcoat: conf.clearcoat,
          clearcoatRoughness: 0.1,
          transmission: conf.transmission || 0,
          ior: conf.ior || 1.5,
          thickness: conf.thickness || 0.5,
          transparent: Boolean(conf.transmission),
          opacity: 1.0,
          wireframe: wireframeRef.current,
        });

    materialsRef.current[key] = mat;
    return mat;
  }, []);

  // Update wireframe property across materials
  useEffect(() => {
    Object.values(materialsRef.current).forEach((mat) => {
      mat.wireframe = wireframe;
    });
  }, [wireframe]);

  // Dynamically adjust Three.js quality settings when fpsBoost toggles
  useEffect(() => {
    const renderer = rendererRef.current;
    const controls = controlsRef.current;
    const keyLight = keyLightRef.current;
    if (!renderer) return;
    const isSoft = isSoftwareGlRef.current;
    const lowCost = isSoft || fpsBoost;

    renderer.setPixelRatio(lowCost ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !lowCost;
    if (keyLight) keyLight.castShadow = !lowCost;
    if (controls) controls.enableDamping = !lowCost;

    Object.entries(materialsRef.current).forEach(([key, mat]) => {
      const presetKey = key.split('_')[0] as MaterialPreset;
      const conf = MATERIAL_PRESETS[presetKey];
      if (conf?.transmission) {
        if (mat instanceof THREE.MeshPhysicalMaterial) {
          mat.transmission = lowCost ? 0 : conf.transmission;
        }
        mat.opacity = lowCost ? 0.45 : 1.0;
        mat.needsUpdate = true;
      }
    });
  }, [fpsBoost]);

  // Procedural Contact Shadow Texture
  const createContactShadowTexture = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d')!;
    const gradient = ctx.createRadialGradient(128, 128, 0, 128, 128, 120);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
    gradient.addColorStop(0.35, 'rgba(0, 0, 0, 0.35)');
    gradient.addColorStop(0.7, 'rgba(0, 0, 0, 0.1)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 256, 256);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  };

  // Build Procedural Composite Models (3-12 parts per Three.js Directive)
  const buildCurrentModel = useCallback((modelType: ModelType, preset: MaterialPreset) => {
    if (!sceneRef.current) return;

    if (modelGroupRef.current) {
      sceneRef.current.remove(modelGroupRef.current);
      // Dispose old children geometries
      modelGroupRef.current.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          mesh.geometry?.dispose();
        }
      });
    }

    const group = new THREE.Group();
    group.position.set(0, 0, 0);
    explodedPartsRef.current = [];

    const matMain = getOrCreateMaterial(preset, 0);
    const matRough = getOrCreateMaterial(preset, 0.28);
    const matAccent = getOrCreateMaterial(preset, -0.1, true);

    let triCount = 0;
    let partCount = 0;

    const registerPart = (mesh: THREE.Mesh | THREE.Group, explodeDir: THREE.Vector3) => {
      const orig = mesh.position.clone();
      explodedPartsRef.current.push({
        mesh,
        originalPos: orig,
        explodeDir: explodeDir.clone().normalize(),
      });
      group.add(mesh);
      partCount++;
      if ((mesh as THREE.Mesh).geometry) {
        triCount += ((mesh as THREE.Mesh).geometry.index ? (mesh as THREE.Mesh).geometry.index!.count / 3 : (mesh as THREE.Mesh).geometry.attributes.position.count / 3);
      }
    };

    if (modelType === 'bloom') {
      // 1. Windows 11 Iconic Bloom Sculpture (9 parts)
      // Part 1: Heavy Beveled Pedestal Base
      const baseGeo = new THREE.CylinderGeometry(1.6, 1.8, 0.25, 48);
      const baseMesh = new THREE.Mesh(baseGeo, matRough);
      baseMesh.position.set(0, 0.125, 0);
      baseMesh.castShadow = true;
      baseMesh.receiveShadow = true;
      registerPart(baseMesh, new THREE.Vector3(0, -1, 0));

      // Part 2: Inner Core Octahedron
      const coreGeo = new THREE.OctahedronGeometry(0.7, 2);
      const coreMesh = new THREE.Mesh(coreGeo, matAccent);
      coreMesh.position.set(0, 1.7, 0);
      coreMesh.castShadow = true;
      registerPart(coreMesh, new THREE.Vector3(0, 0, 0));

      // Part 3 to 8: 6 Organic Swirling Petals radiating outward
      const petalCount = 6;
      for (let i = 0; i < petalCount; i++) {
        const angle = (i / petalCount) * Math.PI * 2;
        const radius = 1.05;
        const petalGeo = new THREE.TorusGeometry(0.85, 0.22, 24, 48, Math.PI * 1.15);
        const petalMesh = new THREE.Mesh(petalGeo, i % 2 === 0 ? matMain : matRough);
        petalMesh.position.set(
          Math.cos(angle) * radius,
          1.5 + Math.sin(i * 1.5) * 0.3,
          Math.sin(angle) * radius
        );
        petalMesh.rotation.set(0.4 + i * 0.2, angle + Math.PI / 4, 0.35);
        petalMesh.scale.set(0.9, 1.25, 0.85);
        petalMesh.castShadow = true;
        petalMesh.receiveShadow = true;
        const dir = new THREE.Vector3(Math.cos(angle) * 1.6, 0.5, Math.sin(angle) * 1.6);
        registerPart(petalMesh, dir);
      }

      // Part 9: Floating Crown Ring
      const ringGeo = new THREE.TorusGeometry(0.5, 0.06, 16, 64);
      const ringMesh = new THREE.Mesh(ringGeo, matAccent);
      ringMesh.position.set(0, 2.7, 0);
      ringMesh.rotation.x = Math.PI / 2;
      registerPart(ringMesh, new THREE.Vector3(0, 1.8, 0));

    } else if (modelType === 'gyro') {
      // 2. High-Precision Mechanical Gyroscope / Horology Mechanism (8 parts)
      // Part 1: Circular Base Stand with 3 legs
      const baseGeo = new THREE.CylinderGeometry(1.5, 1.7, 0.2, 48);
      const baseMesh = new THREE.Mesh(baseGeo, matRough);
      baseMesh.position.set(0, 0.1, 0);
      baseMesh.castShadow = true;
      registerPart(baseMesh, new THREE.Vector3(0, -1, 0));

      // Part 2: Dual Vertical Arch Supports
      const archGeo = new THREE.TorusGeometry(1.4, 0.12, 16, 48, Math.PI);
      const archMesh = new THREE.Mesh(archGeo, matRough);
      archMesh.position.set(0, 1.5, 0);
      archMesh.rotation.z = -Math.PI / 2;
      registerPart(archMesh, new THREE.Vector3(0, 0, 0));

      // Part 3: Outer Gimbal Ring (Rotates on X)
      const outerRingGeo = new THREE.TorusGeometry(1.25, 0.09, 20, 64);
      const outerRingMesh = new THREE.Mesh(outerRingGeo, matMain);
      outerRingMesh.position.set(0, 1.5, 0);
      registerPart(outerRingMesh, new THREE.Vector3(-1.2, 0, 0));

      // Part 4: Middle Gimbal Ring (Rotates on Y)
      const midRingGeo = new THREE.TorusGeometry(1.02, 0.08, 20, 64);
      const midRingMesh = new THREE.Mesh(midRingGeo, matAccent);
      midRingMesh.position.set(0, 1.5, 0);
      midRingMesh.rotation.y = Math.PI / 3;
      registerPart(midRingMesh, new THREE.Vector3(1.2, 0, 0));

      // Part 5: Inner Rotor Flywheel Disc
      const flywheelGeo = new THREE.CylinderGeometry(0.78, 0.78, 0.18, 36);
      const flywheelMesh = new THREE.Mesh(flywheelGeo, matMain);
      flywheelMesh.position.set(0, 1.5, 0);
      flywheelMesh.rotation.x = Math.PI / 2;
      registerPart(flywheelMesh, new THREE.Vector3(0, 1.2, 0));

      // Part 6 & 7: 4 Spoke Cross Cutouts
      const spokeGeo1 = new THREE.BoxGeometry(1.4, 0.08, 0.08);
      const spokeMesh1 = new THREE.Mesh(spokeGeo1, matRough);
      spokeMesh1.position.set(0, 1.5, 0);
      registerPart(spokeMesh1, new THREE.Vector3(0, 0, 0.8));

      const spokeGeo2 = new THREE.BoxGeometry(0.08, 1.4, 0.08);
      const spokeMesh2 = new THREE.Mesh(spokeGeo2, matRough);
      spokeMesh2.position.set(0, 1.5, 0);
      registerPart(spokeMesh2, new THREE.Vector3(0, 0, -0.8));

      // Part 8: Central Sapphire Pivot Sphere
      const pivotGeo = new THREE.SphereGeometry(0.24, 24, 24);
      const pivotMesh = new THREE.Mesh(pivotGeo, matAccent);
      pivotMesh.position.set(0, 1.5, 0);
      registerPart(pivotMesh, new THREE.Vector3(0, 0, 0));

    } else if (modelType === 'crystal') {
      // 3. Quantum Prismatic Crystal Core (7 parts)
      // Part 1: Stepped Hexagonal Foundation
      const baseGeo = new THREE.CylinderGeometry(1.7, 1.9, 0.3, 6);
      const baseMesh = new THREE.Mesh(baseGeo, matRough);
      baseMesh.position.set(0, 0.15, 0);
      registerPart(baseMesh, new THREE.Vector3(0, -1.2, 0));

      // Part 2: Central Main Giant Crystal (Icosahedron)
      const crystalGeo = new THREE.IcosahedronGeometry(1.1, 0);
      const crystalMesh = new THREE.Mesh(crystalGeo, matMain);
      crystalMesh.position.set(0, 1.6, 0);
      crystalMesh.scale.set(0.9, 1.5, 0.9);
      registerPart(crystalMesh, new THREE.Vector3(0, 0, 0));

      // Part 3 to 6: 4 Orbiting Containment Energy Pylons
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const px = Math.cos(ang) * 1.55;
        const pz = Math.sin(ang) * 1.55;
        const pylonGeo = new THREE.CylinderGeometry(0.12, 0.22, 1.8, 6);
        const pylonMesh = new THREE.Mesh(pylonGeo, matRough);
        pylonMesh.position.set(px, 1.1, pz);
        pylonMesh.rotation.y = ang;
        const dir = new THREE.Vector3(px, 0.3, pz);
        registerPart(pylonMesh, dir);
      }

      // Part 7: Magnetic Levitation Ring
      const ringGeo = new THREE.TorusGeometry(1.3, 0.07, 16, 48);
      const ringMesh = new THREE.Mesh(ringGeo, matAccent);
      ringMesh.position.set(0, 2.3, 0);
      ringMesh.rotation.x = Math.PI / 2;
      registerPart(ringMesh, new THREE.Vector3(0, 1.4, 0));

    } else if (modelType === 'cyber') {
      // 4. Aerodynamic Futuristic Cyber Drone (10 parts)
      // Part 1: Main Aerodynamic Fuselage
      const fuselageGeo = new THREE.ConeGeometry(0.85, 2.8, 8);
      const fuselageMesh = new THREE.Mesh(fuselageGeo, matMain);
      fuselageMesh.position.set(0, 1.3, 0);
      fuselageMesh.rotation.x = Math.PI / 2;
      registerPart(fuselageMesh, new THREE.Vector3(0, 0, -0.6));

      // Part 2: Tinted Cockpit Visor
      const visorGeo = new THREE.SphereGeometry(0.42, 24, 16);
      const visorMesh = new THREE.Mesh(visorGeo, matAccent);
      visorMesh.position.set(0, 1.45, -0.3);
      visorMesh.scale.set(0.7, 0.6, 1.4);
      registerPart(visorMesh, new THREE.Vector3(0, 0.8, -0.4));

      // Part 3 & 4: Dual Swept-back Wings
      const wingGeoLeft = new THREE.BoxGeometry(1.6, 0.08, 0.7);
      const wingLeft = new THREE.Mesh(wingGeoLeft, matRough);
      wingLeft.position.set(-1.1, 1.25, 0.3);
      wingLeft.rotation.y = -0.3;
      registerPart(wingLeft, new THREE.Vector3(-1.3, 0, 0.3));

      const wingGeoRight = new THREE.BoxGeometry(1.6, 0.08, 0.7);
      const wingRight = new THREE.Mesh(wingGeoRight, matRough);
      wingRight.position.set(1.1, 1.25, 0.3);
      wingRight.rotation.y = 0.3;
      registerPart(wingRight, new THREE.Vector3(1.3, 0, 0.3));

      // Part 5 & 6: Twin Vertical Tail Fins
      const finGeo = new THREE.BoxGeometry(0.08, 0.75, 0.65);
      const finLeft = new THREE.Mesh(finGeo, matAccent);
      finLeft.position.set(-0.55, 1.7, 0.9);
      finLeft.rotation.z = -0.25;
      registerPart(finLeft, new THREE.Vector3(-0.6, 0.8, 0.8));

      const finRight = new THREE.Mesh(finGeo, matAccent);
      finRight.position.set(0.55, 1.7, 0.9);
      finRight.rotation.z = 0.25;
      registerPart(finRight, new THREE.Vector3(0.6, 0.8, 0.8));

      // Part 7 & 8: Dual Afterburner Engine Thrusters
      const engGeo = new THREE.CylinderGeometry(0.24, 0.3, 0.85, 24);
      const engLeft = new THREE.Mesh(engGeo, matRough);
      engLeft.position.set(-0.4, 1.2, 1.25);
      engLeft.rotation.x = Math.PI / 2;
      registerPart(engLeft, new THREE.Vector3(-0.4, 0, 1.2));

      const engRight = new THREE.Mesh(engGeo, matRough);
      engRight.position.set(0.4, 1.2, 1.25);
      engRight.rotation.x = Math.PI / 2;
      registerPart(engRight, new THREE.Vector3(0.4, 0, 1.2));

      // Part 9 & 10: Landing Skids
      const skidGeo = new THREE.BoxGeometry(0.08, 0.08, 1.8);
      const skidLeft = new THREE.Mesh(skidGeo, matRough);
      skidLeft.position.set(-0.65, 0.3, 0);
      registerPart(skidLeft, new THREE.Vector3(-0.8, -0.6, 0));

      const skidRight = new THREE.Mesh(skidGeo, matRough);
      skidRight.position.set(0.65, 0.3, 0);
      registerPart(skidRight, new THREE.Vector3(0.8, -0.6, 0));
    }

    sceneRef.current.add(group);
    modelGroupRef.current = group;
    setStatsInfo({ triangles: Math.round(triCount), parts: partCount });
  }, [getOrCreateMaterial]);

  // Update material preset without stale closure
  useEffect(() => {
    if (!modelGroupRef.current) return;
    buildCurrentModel(activeModelRef.current, activePreset);
  }, [activePreset, buildCurrentModel]);

  // Main Scene Setup
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Detect Software GL (SwiftShader, llvmpipe) as per directive
    const isSoft = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();
    isSoftwareGlRef.current = isSoft;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 500;

    // 2. Three.js Scene
    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.background = new THREE.Color(isDark ? 0x141619 : 0xf1f5f9);

    // Fog matching horizon
    scene.fog = new THREE.Fog(isDark ? 0x141619 : 0xf1f5f9, 9, 24);

    // 3. Perspective Camera
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(3.8, 2.6, 4.2);
    cameraRef.current = camera;

    // 4. WebGL Renderer
    const lowCost = isSoft || fpsBoostRef.current;
    const renderer = new THREE.WebGLRenderer({
      antialias: !lowCost,
      powerPreference: 'high-performance',
      alpha: false,
    });
    rendererRef.current = renderer;
    renderer.setSize(width, height);
    renderer.setPixelRatio(lowCost ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !lowCost;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);

    // 5. Studio Environment Map (skip heavy PMREM bake on software WebGL so window opens instantaneously)
    if (!isSoft) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    // 6. OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controlsRef.current = controls;
    controls.enableDamping = !lowCost;
    controls.dampingFactor = 0.05;
    controls.target.set(0, 1.4, 0);
    controls.minDistance = 1.8;
    controls.maxDistance = 12.0;
    controls.maxPolarAngle = Math.PI / 2 + 0.02; // prevent clipping beneath floor
    controls.update();

    // 7. Balanced 3-Point Studio Lighting Rig
    // Key Light (Warm Sun Softbox)
    const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.4);
    keyLight.position.set(4.5, 6.0, 4.0);
    keyLight.castShadow = !lowCost;
    keyLightRef.current = keyLight;
    if (!isSoft) {
      keyLight.shadow.mapSize.width = 1024;
      keyLight.shadow.mapSize.height = 1024;
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 16;
      keyLight.shadow.camera.left = -3;
      keyLight.shadow.camera.right = 3;
      keyLight.shadow.camera.top = 3;
      keyLight.shadow.camera.bottom = -3;
      keyLight.shadow.bias = -0.0004;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    // Fill Light (Cool Sky)
    const fillLight = new THREE.HemisphereLight(0xdbeafe, isDark ? 0x0f172a : 0xe2e8f0, 1.2);
    scene.add(fillLight);

    // Rim/Backlight (Cyan Accent)
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.4);
    rimLight.position.set(-4, 3.5, -4);
    scene.add(rimLight);

    // 8. Ground Contact Shadow Plane
    const shadowGeo = new THREE.PlaneGeometry(5.2, 5.2);
    const shadowTex = createContactShadowTexture();
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: isDark ? 0.65 : 0.45,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.005;
    scene.add(shadowPlane);

    // Subtle Studio Grid Floor
    const gridHelper = new THREE.GridHelper(12, 24, isDark ? 0x334155 : 0x94a3b8, isDark ? 0x1e293b : 0xe2e8f0);
    gridHelper.position.y = 0;
    scene.add(gridHelper);

    // 9. Initial Model Build
    buildCurrentModel(activeModel, activePreset);

    // 10. Animation Loop with Exponential Damping & Software-GL Pacing
    const clock = new THREE.Clock();
    let isDisposed = false;
    let softTimerId = 0;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (isDisposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          softTimerId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          softTimerId = window.setTimeout(cb, fpsBoostRef.current ? 120 : 60);
        }
      };
      softTimerId = window.setTimeout(poll, 8);
    };

    const animate = () => {
      if (isDisposed) return;

      const delta = Math.min(clock.getDelta(), 0.1);

      // Exponential damping on exploded view
      currentExplodeRef.current = THREE.MathUtils.damp(
        currentExplodeRef.current,
        targetExplodeRef.current,
        8.0,
        delta
      );

      // Apply exploded displacements to parts
      const exp = currentExplodeRef.current;
      explodedPartsRef.current.forEach((item) => {
        item.mesh.position.copy(item.originalPos).addScaledVector(item.explodeDir, exp * 1.5);
      });

      // Auto rotation (reads live ref so Orbit button toggles immediately)
      if (isAutoRotateRef.current && modelGroupRef.current) {
        modelGroupRef.current.rotation.y += delta * 0.45;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoft) {
        afterDraw(animate);
      } else {
        animFrameIdRef.current = requestAnimationFrame(animate);
      }
    };

    animate();

    // 11. Resize Observer
    const handleResize = () => {
      if (!container || !rendererRef.current || !cameraRef.current) return;
      const w = container.clientWidth || 800;
      const h = container.clientHeight || 500;
      cameraRef.current.aspect = w / h;
      cameraRef.current.updateProjectionMatrix();
      rendererRef.current.setSize(w, h);
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    // Cleanup
    return () => {
      isDisposed = true;
      cancelAnimationFrame(animFrameIdRef.current);
      clearTimeout(softTimerId);
      resizeObserver.disconnect();
      controls.dispose();
      if (modelGroupRef.current) {
        modelGroupRef.current.traverse((child) => {
          if ((child as THREE.Mesh).isMesh) {
            (child as THREE.Mesh).geometry?.dispose();
          }
        });
      }
      Object.values(materialsRef.current).forEach((m) => m.dispose());
      materialsRef.current = {};
      shadowGeo.dispose();
      shadowTex.dispose();
      shadowMat.dispose();
      gridHelper.geometry.dispose();
      if (Array.isArray(gridHelper.material)) {
        gridHelper.material.forEach((m) => m.dispose());
      } else {
        gridHelper.material.dispose();
      }
      scene.environment?.dispose();
      scene.clear();
      renderer.dispose();
      if (renderer.domElement && container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update background when theme toggles
  useEffect(() => {
    if (sceneRef.current) {
      sceneRef.current.background = new THREE.Color(isDark ? 0x141619 : 0xf1f5f9);
      sceneRef.current.fog = new THREE.Fog(isDark ? 0x141619 : 0xf1f5f9, 9, 24);
    }
  }, [isDark]);

  // Handle Model Change
  const handleModelChange = (model: ModelType) => {
    setActiveModel(model);
    buildCurrentModel(model, activePreset);
  };

  // Camera Presets
  const setCameraView = (view: 'iso' | 'front' | 'top') => {
    if (!cameraRef.current || !controlsRef.current) return;
    if (view === 'iso') {
      cameraRef.current.position.set(3.8, 2.6, 4.2);
    } else if (view === 'front') {
      cameraRef.current.position.set(0, 1.5, 5.0);
    } else if (view === 'top') {
      cameraRef.current.position.set(0, 5.5, 0.1);
    }
    controlsRef.current.target.set(0, 1.4, 0);
    controlsRef.current.update();
  };

  return (
    <div
      data-testid="win11-3d-studio-app"
      className={`relative w-full h-full flex flex-col overflow-hidden select-none font-sans ${
        isDark ? 'bg-[#202020] text-neutral-100' : 'bg-[#f3f3f3] text-neutral-900'
      }`}
    >
      {/* Windows 11 24H2 Seamless Titlebar & Quick Studio Controls */}
      <div
        onPointerDown={(e) => windowChrome?.startWindowDrag(e)}
        onDoubleClick={() => windowChrome?.toggleMaximize()}
        className={`h-[38px] pl-3.5 pr-[142px] flex items-center justify-between gap-2 shrink-0 border-b cursor-default ${
          isDark ? 'bg-[#202020] border-[#383838]' : 'bg-[#f3f3f3] border-[#e5e5e5]'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          {renderAppIcon('three3d', 16, 'shrink-0')}
          <span className="text-[12.5px] font-medium truncate">3D Studio</span>
          <span
            className={`hidden sm:inline text-[11px] tabular-nums pl-2 border-l ${
              isDark ? 'text-neutral-400 border-[#383838]' : 'text-neutral-500 border-[#dcdcdc]'
            }`}
          >
            {statsInfo.parts} parts · {statsInfo.triangles.toLocaleString()} polys
          </span>
        </div>

        <div
          className="flex items-center gap-1.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setIsAutoRotate(!isAutoRotate)}
            style={isAutoRotate ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' } : undefined}
            className={`px-2.5 py-1 rounded-[4px] border text-[11.5px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
              isAutoRotate
                ? 'text-white'
                : isDark
                ? 'bg-[#2b2b2b] text-neutral-200 border-[#3d3d3d] hover:bg-[#333333]'
                : 'bg-white text-neutral-800 border-[#dcdcdc] hover:bg-[#fafafa]'
            }`}
            title="Toggle Auto-Rotation"
          >
            <RotateCw size={12} className={isAutoRotate ? 'animate-spin' : ''} style={{ animationDuration: '6s' }} />
            <span className="hidden sm:inline">Orbit</span>
          </button>

          <button
            type="button"
            onClick={() => setWireframe(!wireframe)}
            style={wireframe ? { backgroundColor: 'var(--win-accent)', borderColor: 'var(--win-accent)' } : undefined}
            className={`px-2.5 py-1 rounded-[4px] border text-[11.5px] font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
              wireframe
                ? 'text-white'
                : isDark
                ? 'bg-[#2b2b2b] text-neutral-200 border-[#3d3d3d] hover:bg-[#333333]'
                : 'bg-white text-neutral-800 border-[#dcdcdc] hover:bg-[#fafafa]'
            }`}
            title="Toggle Wireframe Mesh"
          >
            <Layers size={12} />
            <span className="hidden sm:inline">Wireframe</span>
          </button>
        </div>
      </div>

      {/* 3D WebGL Viewport Container */}
      <div className="relative flex-1 min-h-0 overflow-hidden">
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Collapsible Windows 11 Fluent 2 Bottom Studio Dock */}
        <div
          className={`absolute bottom-3 left-1/2 -translate-x-1/2 w-[94%] max-w-[740px] z-20 flex flex-col items-center transition-all duration-200 ease-out ${
            isControlsCollapsed ? 'translate-y-[calc(100%-28px)]' : 'translate-y-0'
          }`}
        >
          {/* Collapse/Expand Toggle Tab */}
          <button
            type="button"
            onClick={() => setIsControlsCollapsed(!isControlsCollapsed)}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-t-[6px] border-t border-x text-[11px] font-medium shadow-sm transition-colors cursor-pointer ${
              isDark
                ? 'bg-[#242424] border-[#383838] text-neutral-300 hover:text-white'
                : 'bg-[#f3f3f3] border-[#dcdcdc] text-neutral-700 hover:text-neutral-900'
            }`}
          >
            {isControlsCollapsed ? (
              <>
                <ChevronUp size={13} />
                <span>Show Studio Dock</span>
              </>
            ) : (
              <>
                <ChevronDown size={13} />
                <span>Hide Controls</span>
              </>
            )}
          </button>

          {/* Dock Body */}
          <div
            className={`w-full p-2.5 rounded-[8px] border shadow-[0_14px_34px_rgba(0,0,0,0.22)] flex flex-col gap-2 ${
              isDark
                ? 'bg-[#242424] border-[#383838] text-neutral-100'
                : 'bg-[#f3f3f3] border-[#dcdcdc] text-neutral-900'
            }`}
          >
            {/* Category Tabs & Explode Slider */}
            <div
              className={`flex items-center justify-between gap-2 pb-2 px-0.5 border-b ${
                isDark ? 'border-[#383838]' : 'border-[#e5e5e5]'
              }`}
            >
              <div className="flex gap-1">
                {(['models', 'materials', 'camera'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    style={activeTab === tab ? { backgroundColor: 'var(--win-accent)' } : undefined}
                    className={`px-2.5 py-1 rounded-[4px] text-xs font-medium capitalize transition-colors cursor-pointer ${
                      activeTab === tab
                        ? 'text-white shadow-2xs'
                        : isDark
                        ? 'text-neutral-300 hover:bg-white/[0.06]'
                        : 'text-neutral-600 hover:bg-black/[0.05]'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {/* Exploded View Slider */}
              <div className="flex items-center gap-2 text-xs">
                <span className={`text-[11px] font-medium whitespace-nowrap ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                  Explode:
                </span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.01"
                  value={explodedAmount}
                  onChange={(e) => setExplodedAmount(parseFloat(e.target.value))}
                  aria-label="Explode view amount"
                  className="w-24 sm:w-32 h-1.5 rounded-lg cursor-pointer"
                  style={{ accentColor: 'var(--win-accent)' }}
                />
                <span className={`text-[10.5px] tabular-nums w-8 text-right ${isDark ? 'text-neutral-400' : 'text-neutral-600'}`}>
                  {Math.round(explodedAmount * 100)}%
                </span>
              </div>
            </div>

            {/* Tab Content Panes */}
            {activeTab === 'models' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {[
                  { id: 'bloom', label: 'Win 11 Bloom', icon: Sparkles },
                  { id: 'gyro', label: 'Horology Gyro', icon: RotateCw },
                  { id: 'crystal', label: 'Prism Core', icon: Box },
                  { id: 'cyber', label: 'Cyber Drone', icon: Compass },
                ].map((m) => {
                  const Icon = m.icon;
                  const isSel = activeModel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleModelChange(m.id as ModelType)}
                      style={isSel ? { borderColor: 'var(--win-accent)' } : undefined}
                      className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-[6px] border text-xs font-medium transition-colors cursor-pointer ${
                        isSel
                          ? isDark
                            ? 'bg-[#323232] text-white'
                            : 'bg-white text-neutral-900 shadow-2xs'
                          : isDark
                          ? 'bg-[#2b2b2b] border-[#3a3a3a] text-neutral-300 hover:bg-[#323232]'
                          : 'bg-white border-[#e5e5e5] text-neutral-700 hover:bg-[#fafafa]'
                      }`}
                    >
                      <Icon size={14} style={isSel ? { color: 'var(--win-accent)' } : undefined} className={isSel ? '' : 'opacity-65'} />
                      <span className="truncate">{m.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'materials' && (
              <div className="grid grid-cols-5 gap-1.5">
                {(Object.keys(MATERIAL_PRESETS) as MaterialPreset[]).map((key) => {
                  const preset = MATERIAL_PRESETS[key];
                  const isSel = activePreset === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActivePreset(key)}
                      style={isSel ? { borderColor: 'var(--win-accent)' } : undefined}
                      className={`flex flex-col items-center gap-1 p-1.5 rounded-[6px] border transition-colors cursor-pointer ${
                        isSel
                          ? isDark
                            ? 'bg-[#323232]'
                            : 'bg-white shadow-2xs'
                          : isDark
                          ? 'bg-[#2b2b2b] border-[#3a3a3a] hover:bg-[#323232]'
                          : 'bg-white border-[#e5e5e5] hover:bg-[#fafafa]'
                      }`}
                    >
                      <div className={`w-5 h-5 rounded-full ${preset.swatch} shadow-inner border border-black/15 dark:border-white/20`} />
                      <span className="text-[10.5px] truncate leading-none">{preset.name.split(' ')[0]}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {activeTab === 'camera' && (
              <div className="grid grid-cols-3 gap-1.5">
                {[
                  { id: 'iso' as const, label: 'Isometric' },
                  { id: 'front' as const, label: 'Front Elevation' },
                  { id: 'top' as const, label: 'Top Plan' },
                ].map((cam) => (
                  <button
                    key={cam.id}
                    type="button"
                    onClick={() => setCameraView(cam.id)}
                    className={`py-1.5 rounded-[6px] border text-xs font-medium transition-colors cursor-pointer ${
                      isDark
                        ? 'bg-[#2b2b2b] border-[#3a3a3a] text-neutral-200 hover:bg-[#333333]'
                        : 'bg-white border-[#e5e5e5] text-neutral-800 hover:bg-[#fafafa]'
                    }`}
                  >
                    {cam.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
