/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { 
  Box, Eye, EyeOff, Play, Pause, SkipBack, SkipForward, 
  RotateCw, Move, Maximize2, Layers, Wrench, Palette, 
  Camera, Sun, Plus, Trash2, Sliders, ChevronRight, 
  ChevronDown, Globe, Sparkles, Terminal, Check, Video, 
  Square, ZoomIn, ZoomOut, Hand, Compass, Code, RefreshCw
} from 'lucide-react';
import { BlenderIcon } from '../Win11Icons';

type WorkspaceMode = 'Layout' | 'Modeling' | 'Sculpting' | 'UV Editing' | 'Texture Paint' | 'Shading' | 'Animation' | 'Scripting';
type InteractionTool = 'select' | 'cursor' | 'move' | 'rotate' | 'scale' | 'transform' | 'annotate' | 'measure';
type ViewportShading = 'wireframe' | 'solid' | 'material' | 'rendered';
type PrimitiveType = 'cube' | 'monkey' | 'sphere' | 'cylinder' | 'torus' | 'plane';

interface SceneObject {
  id: string;
  name: string;
  type: PrimitiveType | 'camera' | 'light';
  visible: boolean;
  position: [number, number, number];
  rotation: [number, number, number]; // in degrees
  scale: [number, number, number];
  color: string;
  metallic: number;
  roughness: number;
  subdivisionLevel: number;
  wireframeModifier: boolean;
}

export const BlenderApp: React.FC<{ isDark?: boolean; fpsBoost?: boolean }> = ({
  isDark = true,
  fpsBoost = false,
}) => {
  const [workspace, setWorkspace] = useState<WorkspaceMode>('Layout');
  const [activeTool, setActiveTool] = useState<InteractionTool>('select');
  const [shading, setShading] = useState<ViewportShading>('solid');
  const [objectMode, setObjectMode] = useState<'Object Mode' | 'Edit Mode' | 'Sculpt Mode'>('Object Mode');
  const [editSelectMode, setEditSelectMode] = useState<'vertex' | 'edge' | 'face'>('vertex');

  // Right Properties Tab
  const [activePropertyTab, setActivePropertyTab] = useState<'render' | 'object' | 'modifiers' | 'material'>('object');

  // Render Engine setting
  const [renderEngine, setRenderEngine] = useState<'Eevee Next' | 'Cycles'>('Eevee Next');
  const [renderDevice, setRenderDevice] = useState<'GPU Compute' | 'CPU'>('GPU Compute');
  const [samples, setSamples] = useState<number>(64);

  // Scene Objects State (Default Blender scene: Cube, Camera, Light)
  const [objects, setObjects] = useState<SceneObject[]>([
    {
      id: 'mesh-cube',
      name: 'Cube',
      type: 'cube',
      visible: true,
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: '#a0a0a0',
      metallic: 0.1,
      roughness: 0.5,
      subdivisionLevel: 0,
      wireframeModifier: false,
    },
  ]);
  const [selectedObjectId, setSelectedObjectId] = useState<string>('mesh-cube');
  const [cameraVisible, setCameraVisible] = useState<boolean>(true);
  const [lightVisible, setLightVisible] = useState<boolean>(true);
  const [showSplashScreen, setShowSplashScreen] = useState<boolean>(true);

  // Timeline / Animation State
  const [currentFrame, setCurrentFrame] = useState<number>(1);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [startFrame] = useState<number>(1);
  const [endFrame] = useState<number>(250);

  // Python Scripting Console State
  const [pythonHistory, setPythonHistory] = useState<string[]>([
    'PYTHON INTERACTIVE CONSOLE 3.11.7 (Blender 4.2 LTS Build)',
    'Type "help()", "copyright()", "credits()" or "license()" for more information.',
    '>>> import bpy',
    '>>> # Try: bpy.ops.mesh.primitive_monkey_add() or bpy.ops.mesh.primitive_torus_add()',
  ]);
  const [pythonInput, setPythonInput] = useState<string>('');

  // Three.js Mount & Refs
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const meshGroupRef = useRef<THREE.Group | null>(null);
  const gizmoGroupRef = useRef<THREE.Group | null>(null);
  const cameraHelperRef = useRef<THREE.Group | null>(null);
  const lightHelperRef = useRef<THREE.Group | null>(null);
  const dirLightRef = useRef<THREE.DirectionalLight | null>(null);
  const isSoftwareGlRef = useRef<boolean>(false);
  const fpsBoostRef = useRef<boolean>(fpsBoost);
  fpsBoostRef.current = fpsBoost;
  const selectedObjectIdRef = useRef<string>(selectedObjectId);
  selectedObjectIdRef.current = selectedObjectId;

  const selectedObject = objects.find((o) => o.id === selectedObjectId) || objects[0];

  // Procedural Suzanne (Blender Monkey Head) Geometry Generator
  const createSuzanneGeometry = useCallback((): THREE.BufferGeometry => {
    const groupGeom: THREE.BufferGeometry[] = [];

    // Cranium
    const head = new THREE.SphereGeometry(0.85, 12, 10);
    head.scale(1.0, 1.1, 0.9);
    head.translate(0, 0.25, 0);
    groupGeom.push(head);

    // Brow ridge
    const brow = new THREE.CylinderGeometry(0.22, 0.22, 1.3, 8);
    brow.rotateZ(Math.PI / 2);
    brow.translate(0, 0.48, 0.65);
    groupGeom.push(brow);

    // Snout / Muzzle
    const snout = new THREE.BoxGeometry(0.75, 0.55, 0.65);
    snout.translate(0, -0.2, 0.7);
    groupGeom.push(snout);

    // Left Ear
    const earL = new THREE.TorusGeometry(0.38, 0.1, 6, 12);
    earL.rotateY(Math.PI / 2);
    earL.scale(1, 1.3, 0.6);
    earL.translate(-0.95, 0.25, -0.1);
    groupGeom.push(earL);

    // Right Ear
    const earR = new THREE.TorusGeometry(0.38, 0.1, 6, 12);
    earR.rotateY(Math.PI / 2);
    earR.scale(1, 1.3, 0.6);
    earR.translate(0.95, 0.25, -0.1);
    groupGeom.push(earR);

    // Eyes
    const eyeL = new THREE.SphereGeometry(0.2, 8, 8);
    eyeL.translate(-0.35, 0.28, 0.65);
    groupGeom.push(eyeL);

    const eyeR = new THREE.SphereGeometry(0.2, 8, 8);
    eyeR.translate(0.35, 0.28, 0.65);
    groupGeom.push(eyeR);

    // Safely combine non-indexed buffers
    const nonIndexedGeoms = groupGeom.map((g) => g.toNonIndexed());
    let totalVerts = 0;
    nonIndexedGeoms.forEach((g) => { totalVerts += g.attributes.position.count; });
    const positions = new Float32Array(totalVerts * 3);
    const normals = new Float32Array(totalVerts * 3);
    let offset = 0;

    nonIndexedGeoms.forEach((g) => {
      g.computeVertexNormals();
      const pos = g.attributes.position.array;
      const norm = g.attributes.normal.array;
      positions.set(pos, offset * 3);
      normals.set(norm, offset * 3);
      offset += g.attributes.position.count;
    });

    const suzanne = new THREE.BufferGeometry();
    suzanne.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    suzanne.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    suzanne.computeVertexNormals();
    suzanne.computeBoundingBox();
    suzanne.computeBoundingSphere();

    groupGeom.forEach((g) => g.dispose());
    nonIndexedGeoms.forEach((g) => g.dispose());

    return suzanne;
  }, []);

  const disposeObjectTree = useCallback((root: THREE.Object3D) => {
    root.traverse((obj) => {
      const meshOrLine = obj as THREE.Mesh | THREE.Line | THREE.Points;
      if (meshOrLine.geometry) {
        meshOrLine.geometry.dispose();
      }
      const mat = (meshOrLine as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    });
  }, []);

  // Update/rebuild 3D Meshes in Scene
  const updateMeshesInScene = useCallback(() => {
    const meshGroup = meshGroupRef.current;
    if (!meshGroup) return;

    // Clear previous children safely (including child wireframe outlines & edit points)
    while (meshGroup.children.length > 0) {
      const child = meshGroup.children[0];
      meshGroup.remove(child);
      disposeObjectTree(child);
    }

    // Populate meshes
    objects.forEach((obj) => {
      if (!obj.visible) return;

      let geo: THREE.BufferGeometry;
      const sub = obj.subdivisionLevel;

      if (obj.type === 'cube') {
        const seg = sub > 0 ? Math.pow(2, sub) : 1;
        geo = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg);
      } else if (obj.type === 'monkey') {
        geo = createSuzanneGeometry();
      } else if (obj.type === 'sphere') {
        geo = new THREE.SphereGeometry(1.2, 16 + sub * 8, 12 + sub * 6);
      } else if (obj.type === 'cylinder') {
        geo = new THREE.CylinderGeometry(1, 1, 2, 16 + sub * 8);
      } else if (obj.type === 'torus') {
        geo = new THREE.TorusGeometry(1, 0.4, 12 + sub * 4, 24 + sub * 8);
      } else if (obj.type === 'plane') {
        geo = new THREE.PlaneGeometry(3, 3, 2, 2);
        geo.rotateX(-Math.PI / 2);
      } else {
        geo = new THREE.BoxGeometry(1, 1, 1);
      }

      // Material according to viewport shading mode
      let mat: THREE.Material;
      const isWire = shading === 'wireframe' || obj.wireframeModifier;

      if (isWire) {
        mat = new THREE.MeshBasicMaterial({
          color: obj.id === selectedObjectId ? 0xffa500 : 0xffffff,
          wireframe: true,
        });
      } else if (shading === 'solid') {
        mat = new THREE.MeshStandardMaterial({
          color: obj.color,
          roughness: obj.roughness,
          metalness: obj.metallic,
        });
      } else if (shading === 'material') {
        mat = new THREE.MeshPhysicalMaterial({
          color: obj.color,
          roughness: obj.roughness,
          metalness: obj.metallic,
          clearcoat: 0.3,
        });
      } else {
        // Rendered mode (Cycles PBR simulation)
        mat = new THREE.MeshPhysicalMaterial({
          color: obj.color,
          roughness: obj.roughness,
          metalness: obj.metallic,
          clearcoat: 0.8,
          clearcoatRoughness: 0.1,
          ior: 1.5,
        });
      }

      const mesh = new THREE.Mesh(geo, mat);
      mesh.name = obj.id;
      mesh.position.set(obj.position[0], obj.position[1], obj.position[2]);
      mesh.rotation.set(
        THREE.MathUtils.degToRad(obj.rotation[0]),
        THREE.MathUtils.degToRad(obj.rotation[1]),
        THREE.MathUtils.degToRad(obj.rotation[2])
      );
      mesh.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      // Selection outline glow if selected
      if (obj.id === selectedObjectId && shading !== 'wireframe') {
        const wireGeo = new THREE.WireframeGeometry(geo);
        const wireMat = new THREE.LineBasicMaterial({
          color: 0xffa500, // Classic Blender orange selection
          linewidth: 2,
        });
        const wireOutline = new THREE.LineSegments(wireGeo, wireMat);
        mesh.add(wireOutline);
      }

      // Edit Mode vertices preview
      if (objectMode === 'Edit Mode' && obj.id === selectedObjectId) {
        const pointsMat = new THREE.PointsMaterial({
          color: 0xffa500,
          size: 6,
          sizeAttenuation: false,
        });
        const points = new THREE.Points(geo, pointsMat);
        mesh.add(points);
      }

      meshGroup.add(mesh);
    });

    // Update 3D Transform Gizmo positioned at selected object
    const gizmoGroup = gizmoGroupRef.current;
    if (gizmoGroup) {
      while (gizmoGroup.children.length > 0) {
        const child = gizmoGroup.children[0];
        gizmoGroup.remove(child);
        disposeObjectTree(child);
      }

      const target = objects.find((o) => o.id === selectedObjectId);
      if (target && target.visible) {
        gizmoGroup.position.set(target.position[0], target.position[1], target.position[2]);

        // Red X Arrow (+X)
        const xArrow = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 0), 2.4, 0xef4444, 0.45, 0.18);
        xArrow.renderOrder = 999;
        (xArrow.line.material as THREE.Material).depthTest = false;
        (xArrow.cone.material as THREE.Material).depthTest = false;
        gizmoGroup.add(xArrow);

        // Green Y Arrow (+Y Ground / Axis)
        const yArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 0), 2.4, 0x22c55e, 0.45, 0.18);
        yArrow.renderOrder = 999;
        (yArrow.line.material as THREE.Material).depthTest = false;
        (yArrow.cone.material as THREE.Material).depthTest = false;
        gizmoGroup.add(yArrow);

        // Blue Z Arrow (+Z Depth / Elevation)
        const zArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 0), 2.4, 0x3b82f6, 0.45, 0.18);
        zArrow.renderOrder = 999;
        (zArrow.line.material as THREE.Material).depthTest = false;
        (zArrow.cone.material as THREE.Material).depthTest = false;
        gizmoGroup.add(zArrow);

        // Central yellow manipulator ring
        const ringGeo = new THREE.RingGeometry(0.12, 0.16, 24);
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xffeb3b, side: THREE.DoubleSide, depthTest: false });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.renderOrder = 999;
        gizmoGroup.add(ringMesh);
      }
    }
  }, [objects, selectedObjectId, shading, objectMode, createSuzanneGeometry, disposeObjectTree]);

  const updateMeshesInSceneRef = useRef(updateMeshesInScene);
  updateMeshesInSceneRef.current = updateMeshesInScene;

  // Three.js Mount Setup (mounts WebGLRenderer & scene once)
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    // Detect Software WebGL
    const isSoftwareGl = (() => {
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
    isSoftwareGlRef.current = isSoftwareGl;
    const boost = fpsBoostRef.current;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 480;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && !boost,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl || boost ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.shadowMap.enabled = !isSoftwareGl && !boost;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x303030); // Authentic Blender Viewport Dark Grey
    sceneRef.current = scene;

    // Studio Environment map (skip heavy PMREM bake on software WebGL so window opens instantaneously)
    if (!isSoftwareGl) {
      const pmremGenerator = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      scene.environment = pmremGenerator.fromScene(roomEnv, 0.04).texture;
      roomEnv.dispose();
      pmremGenerator.dispose();
    }

    // Perspective Camera at standard Blender angle
    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(5, 4, 6);
    cameraRef.current = camera;

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl && !boost;
    controls.dampingFactor = 0.05;
    controls.target.set(0, 0, 0);
    controls.minDistance = 2;
    controls.maxDistance = 30;
    controlsRef.current = controls;

    // Blender Lighting Setup (Hemisphere + Directional Key + Fill)
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x444444, 1.0);
    hemiLight.position.set(0, 20, 0);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xfff8ee, 2.0);
    dirLight.position.set(5, 8, 4);
    dirLight.castShadow = !isSoftwareGl && !boost;
    dirLightRef.current = dirLight;
    scene.add(dirLight);

    // Floor Grid Helper (Blender 16x16 grid with red X and green Y axes)
    const grid = new THREE.GridHelper(16, 16, 0x666666, 0x3d3d3d);
    grid.position.y = -0.001;
    scene.add(grid);

    // Red X & Green Y ground axes lines
    const axesGeo = new THREE.BufferGeometry();
    const axesPoints = new Float32Array([
      -8, 0, 0,   8, 0, 0, // X axis (Red)
      0, 0, -8,   0, 0, 8, // Y axis (Green/Ground)
    ]);
    axesGeo.setAttribute('position', new THREE.BufferAttribute(axesPoints, 3));
    const axesMat = new THREE.LineBasicMaterial({ color: 0x994444 });
    const axesLine = new THREE.LineSegments(axesGeo, axesMat);
    scene.add(axesLine);

    // 3D Cursor Ring (Red/White Crosshair circle)
    const cursorGroup = new THREE.Group();
    const cursorCircle = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        new Array(24).fill(0).map((_, i) => {
          const theta = (i / 24) * Math.PI * 2;
          return new THREE.Vector3(Math.cos(theta) * 0.3, 0, Math.sin(theta) * 0.3);
        })
      ),
      new THREE.LineBasicMaterial({ color: 0xee3333 })
    );
    cursorGroup.add(cursorCircle);
    scene.add(cursorGroup);

    // Camera Object Frustum Wireframe (Blender's default Camera object)
    const camGroup = new THREE.Group();
    camGroup.position.set(-3.5, 2.5, 4);
    camGroup.lookAt(0, 0, 0);

    // Camera body box
    const camBox = new THREE.LineSegments(
      new THREE.WireframeGeometry(new THREE.BoxGeometry(0.6, 0.45, 0.7)),
      new THREE.LineBasicMaterial({ color: 0x38bdf8, linewidth: 2 })
    );
    camGroup.add(camBox);

    // Camera frustum pyramid extending forward
    const pyrGeo = new THREE.BufferGeometry();
    const pyrVerts = new Float32Array([
      0, 0, 0,  -0.7, -0.5, -1.5,
      0, 0, 0,   0.7, -0.5, -1.5,
      0, 0, 0,   0.7,  0.5, -1.5,
      0, 0, 0,  -0.7,  0.5, -1.5,
      -0.7, -0.5, -1.5,   0.7, -0.5, -1.5,
       0.7, -0.5, -1.5,   0.7,  0.5, -1.5,
       0.7,  0.5, -1.5,  -0.7,  0.5, -1.5,
      -0.7,  0.5, -1.5,  -0.7, -0.5, -1.5,
      // Top orientation triangle indicator
      0, 0.5, -1.5,  0, 0.8, -1.5,
      0, 0.8, -1.5,  0.25, 0.5, -1.5,
    ]);
    pyrGeo.setAttribute('position', new THREE.BufferAttribute(pyrVerts, 3));
    const pyrLine = new THREE.LineSegments(pyrGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
    camGroup.add(pyrLine);
    scene.add(camGroup);
    cameraHelperRef.current = camGroup;

    // Light (Lamp) Wireframe Widget (Blender's default Point Light)
    const lampGroup = new THREE.Group();
    lampGroup.position.set(3, 4, 3);
    const lampGeo = new THREE.SphereGeometry(0.2, 8, 8);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xffeb3b });
    const lampMesh = new THREE.Mesh(lampGeo, lampMat);
    lampGroup.add(lampMesh);

    // Dotted radius ring around lamp
    const lampRing = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(
        new Array(20).fill(0).map((_, i) => {
          const theta = (i / 20) * Math.PI * 2;
          return new THREE.Vector3(Math.cos(theta) * 0.7, Math.sin(theta) * 0.7, 0);
        })
      ),
      new THREE.LineBasicMaterial({ color: 0xffeb3b })
    );
    lampGroup.add(lampRing);

    // Vertical drop line to ground grid
    const dropGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, -4, 0),
    ]);
    const dropLine = new THREE.LineSegments(dropGeo, new THREE.LineBasicMaterial({ color: 0x857620 }));
    lampGroup.add(dropLine);
    scene.add(lampGroup);
    lightHelperRef.current = lampGroup;

    // Meshes Root Group
    const meshGroup = new THREE.Group();
    scene.add(meshGroup);
    meshGroupRef.current = meshGroup;

    // Transform Gizmo Root Group
    const gizmoGroup = new THREE.Group();
    scene.add(gizmoGroup);
    gizmoGroupRef.current = gizmoGroup;

    // Call initial mesh synchronization right now!
    updateMeshesInSceneRef.current();

    // Render loop
    let frameId = 0;
    let isDisposed = false;
    function afterDraw(cb: () => void) {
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
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, fpsBoostRef.current ? 120 : 60);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    const animate = () => {
      if (isDisposed) return;
      controls.update();
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(animate);
      } else {
        frameId = requestAnimationFrame(animate);
      }
    };
    animate();

    // Resize observer
    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const newW = container.clientWidth || 640;
      const newH = container.clientHeight || 480;
      camera.aspect = newW / newH;
      camera.updateProjectionMatrix();
      renderer.setSize(newW, newH);
    });
    resizeObserver.observe(container);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.dispose();
      disposeObjectTree(scene);
      scene.environment?.dispose();
      scene.clear();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Dynamically apply FPS Boost changes to active Blender WebGL renderer without remounting
  useEffect(() => {
    const renderer = rendererRef.current;
    const controls = controlsRef.current;
    const dirLight = dirLightRef.current;
    if (!renderer) return;
    const isSoft = isSoftwareGlRef.current;
    renderer.setPixelRatio(isSoft || fpsBoost ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = !isSoft && !fpsBoost;
    if (dirLight) dirLight.castShadow = !isSoft && !fpsBoost;
    if (controls) controls.enableDamping = !isSoft && !fpsBoost;
  }, [fpsBoost]);

  // Trigger mesh update whenever objects or shading states change
  useEffect(() => {
    updateMeshesInScene();
  }, [objects, selectedObjectId, shading, objectMode, updateMeshesInScene]);

  // Sync Camera and Light visibility
  useEffect(() => {
    if (cameraHelperRef.current) cameraHelperRef.current.visible = cameraVisible;
    if (lightHelperRef.current) lightHelperRef.current.visible = lightVisible;
  }, [cameraVisible, lightVisible]);

  // Animation Timeline Loop (mutates Three.js object directly at 25fps instead of rebuilding geometry)
  useEffect(() => {
    if (!isPlaying) return;
    const interval = setInterval(() => {
      setCurrentFrame((prev) => {
        const next = prev >= endFrame ? startFrame : prev + 1;
        const targetId = selectedObjectIdRef.current;
        const angleRad = THREE.MathUtils.degToRad(((next - 1) / Math.max(1, endFrame - startFrame)) * 360);
        const yPos = Math.sin(next / 15) * 0.5;
        const activeMesh = meshGroupRef.current?.getObjectByName(targetId);
        if (activeMesh) {
          activeMesh.rotation.y = angleRad;
          activeMesh.position.y = yPos;
        }
        if (gizmoGroupRef.current) {
          gizmoGroupRef.current.position.y = yPos;
        }
        return next;
      });
    }, 40);
    return () => clearInterval(interval);
  }, [isPlaying, startFrame, endFrame]);

  // Add new Primitive
  const handleAddPrimitive = (type: PrimitiveType) => {
    const id = `mesh-${Date.now()}`;
    const name = type === 'monkey' ? 'Suzanne' : type.charAt(0).toUpperCase() + type.slice(1);
    const newObj: SceneObject = {
      id,
      name,
      type,
      visible: true,
      position: [(objects.length * 0.5) % 3, 0, (objects.length * 0.5) % 2],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
      color: type === 'monkey' ? '#c89666' : '#a0a0a0',
      metallic: 0.1,
      roughness: 0.5,
      subdivisionLevel: 0,
      wireframeModifier: false,
    };
    setObjects((prev) => [...prev, newObj]);
    setSelectedObjectId(id);
  };

  // Delete active object
  const handleDeleteSelected = () => {
    if (objects.length <= 1) return;
    const remaining = objects.filter((o) => o.id !== selectedObjectId);
    setObjects(remaining);
    setSelectedObjectId(remaining[0]?.id || '');
  };

  // Update selected object transform
  const updateTransform = (
    kind: 'position' | 'rotation' | 'scale',
    axisIndex: number,
    value: number
  ) => {
    setObjects((prev) =>
      prev.map((o) => {
        if (o.id !== selectedObjectId) return o;
        const currentArr = [...o[kind]] as [number, number, number];
        currentArr[axisIndex] = value;
        return { ...o, [kind]: currentArr };
      })
    );
  };

  // Camera preset view angles (Numpad 1, 3, 7)
  const setCameraView = (view: 'front' | 'side' | 'top') => {
    const camera = cameraRef.current;
    const controls = controlsRef.current;
    if (!camera || !controls) return;

    if (view === 'front') {
      camera.position.set(0, 0, 8);
    } else if (view === 'side') {
      camera.position.set(8, 0, 0);
    } else {
      camera.position.set(0, 8, 0);
    }
    camera.lookAt(0, 0, 0);
    controls.target.set(0, 0, 0);
    controls.update();
  };

  // Workspace change handler
  const handleWorkspaceChange = (mode: WorkspaceMode) => {
    setWorkspace(mode);
    if (mode === 'Modeling') {
      setObjectMode('Edit Mode');
      setShading('solid');
    } else if (mode === 'Sculpting') {
      setObjectMode('Sculpt Mode');
      setShading('solid');
    } else if (mode === 'Shading') {
      setObjectMode('Object Mode');
      setShading('material');
      setActivePropertyTab('material');
    } else if (mode === 'Animation') {
      setObjectMode('Object Mode');
      setIsPlaying(true);
    } else {
      setObjectMode('Object Mode');
    }
  };

  // Run Python console command
  const handleExecutePython = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = pythonInput.trim();
    if (!cmd) return;

    const lower = cmd.toLowerCase();
    let response = `>>> ${cmd}`;
    let output = '';

    if (lower.includes('primitive_monkey_add') || lower.includes('monkey') || lower.includes('suzanne')) {
      handleAddPrimitive('monkey');
      output = "{'FINISHED'}\nAdded Suzanne (Monkey) primitive to active collection.";
    } else if (lower.includes('primitive_cube_add') || lower.includes('cube')) {
      handleAddPrimitive('cube');
      output = "{'FINISHED'}\nAdded Cube primitive to active collection.";
    } else if (lower.includes('primitive_torus_add') || lower.includes('torus')) {
      handleAddPrimitive('torus');
      output = "{'FINISHED'}\nAdded Torus primitive to active collection.";
    } else if (lower.includes('primitive_cylinder_add') || lower.includes('cylinder')) {
      handleAddPrimitive('cylinder');
      output = "{'FINISHED'}\nAdded Cylinder primitive to active collection.";
    } else if (lower.includes('import bpy')) {
      output = 'Module <module "bpy" (built-in)> imported successfully.';
    } else if (lower.includes('version')) {
      output = '(4, 2, 0, "release", 2026)';
    } else {
      output = `Executed: ${cmd}\n{'FINISHED'}`;
    }

    setPythonHistory((prev) => [...prev, response, output]);
    setPythonInput('');
  };

  return (
    <div className="flex flex-col h-full w-full select-none text-xs font-sans bg-[#1d1d1d] text-neutral-200 overflow-hidden">
      {/* 1. Blender Top App Header */}
      <div className="h-8 bg-[#2d2d2d] border-b border-neutral-700/80 px-2 flex items-center justify-between shrink-0 select-none">
        {/* Left: Blender Emblem + Menus */}
        <div className="flex items-center gap-1">
          <div className="w-5 h-5 flex items-center justify-center mr-1">
            <BlenderIcon size={18} />
          </div>

          <div className="flex items-center text-[11px] font-medium text-neutral-300">
            {['File', 'Edit', 'Render', 'Window', 'Help'].map((menu) => (
              <button
                key={menu}
                className="px-2 py-0.5 rounded hover:bg-neutral-600/50 transition cursor-pointer"
              >
                {menu}
              </button>
            ))}
          </div>

          {/* Workspaces Tabs */}
          <div className="flex items-center gap-0.5 ml-3 border-l border-neutral-600/50 pl-2 overflow-x-auto no-scrollbar">
            {(['Layout', 'Modeling', 'Sculpting', 'UV Editing', 'Shading', 'Animation', 'Scripting'] as WorkspaceMode[]).map((tab) => (
              <button
                key={tab}
                onClick={() => handleWorkspaceChange(tab)}
                className={`px-2.5 py-0.5 rounded text-[11px] font-medium transition cursor-pointer whitespace-nowrap ${
                  workspace === tab
                    ? 'bg-[#4772b3] text-white shadow-sm'
                    : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-700/50'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Right Info */}
        <div className="flex items-center gap-2 text-[10px] text-neutral-400 shrink-0">
          <span className="hidden lg:inline whitespace-nowrap bg-emerald-500/10 text-emerald-400 px-2 py-0.5 rounded border border-emerald-500/20 font-mono shrink-0">
            4.2 LTS Native
          </span>
          <div className="flex items-center gap-1.5 bg-neutral-800 px-2 py-0.5 rounded border border-neutral-700 whitespace-nowrap shrink-0">
            <span>Scene</span>
            <span className="text-neutral-500">|</span>
            <span>ViewLayer</span>
          </div>
        </div>
      </div>

      {/* 2. Viewport Header / Controls Bar */}
      <div className="h-7 bg-[#282828] border-b border-neutral-700/60 px-3 flex items-center justify-between shrink-0 text-[11px]">
        {/* Mode Selector + Viewport Menus */}
        <div className="flex items-center gap-2">
          {/* Object / Edit Mode Dropdown */}
          <button
            onClick={() => {
              if (objectMode === 'Object Mode') setObjectMode('Edit Mode');
              else if (objectMode === 'Edit Mode') setObjectMode('Sculpt Mode');
              else setObjectMode('Object Mode');
            }}
            className="flex items-center gap-1.5 px-2 py-0.5 rounded bg-neutral-700 hover:bg-neutral-600 text-white font-medium shadow-sm transition cursor-pointer"
          >
            <Box size={12} className="text-amber-400" />
            <span>{objectMode}</span>
            <ChevronDown size={10} className="text-neutral-400" />
          </button>

          {/* Edit Mode selection types (Vertex, Edge, Face) */}
          {objectMode === 'Edit Mode' && (
            <div className="flex items-center gap-1 bg-[#202020] p-0.5 rounded border border-neutral-700">
              {(['vertex', 'edge', 'face'] as const).map((m) => (
                <button
                  key={m}
                  onClick={() => setEditSelectMode(m)}
                  className={`px-1.5 py-0.5 rounded text-[10px] capitalize ${
                    editSelectMode === m ? 'bg-[#4772b3] text-white' : 'text-neutral-400 hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center gap-1 text-neutral-300">
            {['View', 'Select', 'Add', 'Object'].map((m) => (
              <div key={m} className="relative group">
                <button className="px-1.5 py-0.5 rounded hover:bg-neutral-700 transition cursor-pointer">
                  {m}
                </button>
                {m === 'Add' && (
                  <div className="hidden group-hover:flex absolute top-6 left-0 w-38 bg-[#2c2c2c] border border-neutral-700 rounded-lg shadow-2xl p-1 flex-col z-50">
                    <span className="text-[10px] font-bold text-neutral-400 px-2 py-1 uppercase">Mesh</span>
                    {[
                      { type: 'cube', label: 'Cube' },
                      { type: 'monkey', label: 'Suzanne (Monkey)' },
                      { type: 'sphere', label: 'UV Sphere' },
                      { type: 'cylinder', label: 'Cylinder' },
                      { type: 'torus', label: 'Torus' },
                      { type: 'plane', label: 'Plane' },
                    ].map((prim) => (
                      <button
                        key={prim.type}
                        onClick={() => handleAddPrimitive(prim.type as PrimitiveType)}
                        className="flex items-center gap-2 px-2 py-1 rounded hover:bg-blue-600 text-left text-xs text-white"
                      >
                        <Box size={11} className="text-amber-400" />
                        <span>{prim.label}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Viewport Shading Modes (Top Right of Viewport) */}
        <div className="flex items-center gap-1 bg-[#1e1e1e] p-0.5 rounded-md border border-neutral-700">
          {[
            { id: 'wireframe', label: 'Wireframe', icon: '◌' },
            { id: 'solid', label: 'Solid', icon: '●' },
            { id: 'material', label: 'Material Preview', icon: '◐' },
            { id: 'rendered', label: 'Rendered', icon: '☼' },
          ].map((mode) => (
            <button
              key={mode.id}
              onClick={() => setShading(mode.id as ViewportShading)}
              className={`px-2 py-0.5 rounded text-[11px] font-mono transition cursor-pointer ${
                shading === mode.id
                  ? 'bg-[#4772b3] text-white shadow-sm'
                  : 'text-neutral-400 hover:text-white'
              }`}
              title={mode.label}
            >
              {mode.icon} {mode.label.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* 3. Main Workspace: Tool Shelf + 3D Viewport + Right Panels */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Toolbar (T-Panel) */}
        <div className="w-10 bg-[#282828] border-r border-neutral-700/60 flex flex-col items-center py-2 gap-1.5 shrink-0 z-10">
          {[
            { id: 'select', label: 'Select Box (B)', icon: Maximize2 },
            { id: 'cursor', label: '3D Cursor', icon: Globe },
            { id: 'move', label: 'Move (G)', icon: Move },
            { id: 'rotate', label: 'Rotate (R)', icon: RotateCw },
            { id: 'scale', label: 'Scale (S)', icon: Sliders },
            { id: 'transform', label: 'Transform Gizmo', icon: Wrench },
          ].map((tool) => {
            const Icon = tool.icon;
            const isToolActive = activeTool === tool.id;
            return (
              <button
                key={tool.id}
                onClick={() => setActiveTool(tool.id as InteractionTool)}
                className={`w-7 h-7 rounded flex items-center justify-center transition cursor-pointer ${
                  isToolActive
                    ? 'bg-[#4772b3] text-white'
                    : 'text-neutral-400 hover:text-white hover:bg-neutral-700/60'
                }`}
                title={tool.label}
              >
                <Icon size={14} />
              </button>
            );
          })}
        </div>

        {/* Central 3D Viewport Area */}
        <div className="flex-1 h-full relative overflow-hidden bg-[#282828] flex flex-col">
          {/* Main 3D Canvas */}
          <div className="flex-1 relative w-full h-full">
            <div ref={canvasMountRef} className="w-full h-full" />

            {/* Viewport Info Overlay (Top Left) */}
            <div className="absolute top-2 left-2 pointer-events-none text-[11px] font-mono text-neutral-400 flex flex-col gap-0.5 bg-black/40 p-2 rounded backdrop-blur-xs z-10">
              <span className="text-white font-semibold">User Perspective</span>
              <span className="text-neutral-300">(1) Collection | <strong className="text-amber-400">{selectedObject?.name || 'Cube'}</strong></span>
              <span>Shading: {shading.toUpperCase()}</span>
            </div>

            {/* 3D Navigation Gizmo Controls (Top Right Overlay) */}
            <div className="absolute top-2 right-2 flex flex-col items-center gap-2 z-20 select-none">
              {/* Circular Orientation Axis Gizmo */}
              <div className="relative w-20 h-20 bg-black/40 rounded-full border border-neutral-700/80 backdrop-blur-xs flex items-center justify-center shadow-lg">
                <div className="text-[9px] font-mono font-bold text-neutral-400 absolute">XYZ</div>
                {/* +Z Top */}
                <button
                  onClick={() => setCameraView('top')}
                  className="absolute top-1 w-5 h-5 rounded-full bg-blue-600 hover:bg-blue-500 text-white font-bold text-[9px] flex items-center justify-center shadow-md cursor-pointer transition hover:scale-110"
                  title="Top View (Numpad 7)"
                >
                  Z
                </button>
                {/* +X Right */}
                <button
                  onClick={() => setCameraView('side')}
                  className="absolute right-1 w-5 h-5 rounded-full bg-red-600 hover:bg-red-500 text-white font-bold text-[9px] flex items-center justify-center shadow-md cursor-pointer transition hover:scale-110"
                  title="Right View (Numpad 3)"
                >
                  X
                </button>
                {/* -Y Front */}
                <button
                  onClick={() => setCameraView('front')}
                  className="absolute bottom-1 w-5 h-5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[9px] flex items-center justify-center shadow-md cursor-pointer transition hover:scale-110"
                  title="Front View (Numpad 1)"
                >
                  Y
                </button>
                {/* -X Left */}
                <button
                  onClick={() => {
                    const camera = cameraRef.current;
                    const controls = controlsRef.current;
                    if (camera && controls) {
                      camera.position.set(-8, 0, 0);
                      camera.lookAt(0, 0, 0);
                      controls.target.set(0, 0, 0);
                      controls.update();
                    }
                  }}
                  className="absolute left-1 w-4 h-4 rounded-full bg-neutral-700 hover:bg-neutral-600 text-neutral-300 font-bold text-[8px] flex items-center justify-center cursor-pointer"
                  title="Left View (Ctrl+Numpad 3)"
                >
                  -X
                </button>
              </div>

              {/* Viewport Nav Tools: Zoom, Pan, Camera, Ortho */}
              <div className="flex flex-col gap-1 bg-black/40 p-1 rounded-xl backdrop-blur-xs border border-neutral-700/60">
                <button
                  onClick={() => {
                    const camera = cameraRef.current;
                    if (camera) {
                      camera.position.multiplyScalar(0.85);
                      controlsRef.current?.update();
                    }
                  }}
                  className="w-6 h-6 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white flex items-center justify-center text-xs cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn size={12} />
                </button>
                <button
                  onClick={() => {
                    const camera = cameraRef.current;
                    if (camera) {
                      camera.position.multiplyScalar(1.15);
                      controlsRef.current?.update();
                    }
                  }}
                  className="w-6 h-6 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white flex items-center justify-center text-xs cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut size={12} />
                </button>
                <button
                  onClick={() => {
                    // Snap to camera view
                    const camera = cameraRef.current;
                    const controls = controlsRef.current;
                    if (camera && controls) {
                      camera.position.set(-3.5, 2.5, 4);
                      camera.lookAt(0, 0, 0);
                      controls.target.set(0, 0, 0);
                      controls.update();
                    }
                  }}
                  className="w-6 h-6 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white flex items-center justify-center text-xs cursor-pointer"
                  title="Camera View (Numpad 0)"
                >
                  <Camera size={12} className="text-sky-400" />
                </button>
                <button
                  onClick={() => setCameraView('front')}
                  className="w-6 h-6 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white flex items-center justify-center text-[10px] font-bold cursor-pointer"
                  title="Toggle Perspective / Ortho (Numpad 5)"
                >
                  5
                </button>
              </div>
            </div>

            {/* Authentic Blender 4.2 LTS Splash Screen Modal */}
            {showSplashScreen && (
              <div 
                className="absolute inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center z-40 p-4"
                onClick={() => setShowSplashScreen(false)}
              >
                <div 
                  className="w-full max-w-lg bg-[#2d2d2d] border border-neutral-600 rounded-2xl shadow-2xl overflow-hidden flex flex-col win11-fade-zoom"
                  onClick={(e) => e.stopPropagation()}
                >
                  {/* Splash Art Banner */}
                  <div className="relative h-44 bg-gradient-to-tr from-[#141e30] via-[#243b55] to-[#e87d0d]/40 p-6 flex flex-col justify-between overflow-hidden">
                    <div className="absolute top-0 right-0 w-64 h-64 bg-radial from-amber-500/20 to-transparent pointer-events-none" />
                    
                    <div className="flex items-center justify-between z-10">
                      <div className="flex items-center gap-2.5">
                        <BlenderIcon size={32} />
                        <div>
                          <h2 className="text-xl font-bold text-white tracking-wide">BLENDER</h2>
                          <span className="text-[10px] font-mono text-amber-400 font-semibold uppercase tracking-wider">
                            4.2 LTS (Linwize Native)
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => setShowSplashScreen(false)}
                        className="text-neutral-400 hover:text-white p-1 rounded-full hover:bg-white/10"
                      >
                        ✕
                      </button>
                    </div>

                    <div className="text-[11px] text-neutral-300 z-10 leading-relaxed max-w-sm">
                      Interactive 3D Creation Suite • PBR Viewport • Procedural Meshes • Shader Node Editor • Python bpy API
                    </div>
                  </div>

                  {/* Splash Options Grid */}
                  <div className="p-5 grid grid-cols-2 gap-6 bg-[#282828] text-xs">
                    {/* Column 1: New File */}
                    <div className="flex flex-col gap-2">
                      <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                        New File
                      </span>
                      {[
                        { label: 'General', action: () => setShowSplashScreen(false), active: true },
                        { label: '2D Animation', action: () => { handleWorkspaceChange('Animation'); setShowSplashScreen(false); } },
                        { label: 'Sculpting', action: () => { handleWorkspaceChange('Sculpting'); setShowSplashScreen(false); } },
                        { label: 'Shading & Nodes', action: () => { handleWorkspaceChange('Shading'); setShowSplashScreen(false); } },
                        { label: 'Scripting (bpy)', action: () => { handleWorkspaceChange('Scripting'); setShowSplashScreen(false); } },
                      ].map((item, idx) => (
                        <button
                          key={idx}
                          onClick={item.action}
                          className={`flex items-center justify-between px-3 py-1.5 rounded-lg text-left transition cursor-pointer ${
                            item.active
                              ? 'bg-[#4772b3] text-white font-medium'
                              : 'hover:bg-neutral-700/60 text-neutral-300'
                          }`}
                        >
                          <span>{item.label}</span>
                          <ChevronRight size={12} className="opacity-60" />
                        </button>
                      ))}
                    </div>

                    {/* Column 2: Recent Files */}
                    <div className="flex flex-col gap-2 border-l border-neutral-700/60 pl-6">
                      <span className="text-[10px] font-bold text-neutral-400 uppercase tracking-wider">
                        Recent Files
                      </span>
                      {[
                        { name: 'default_cube.blend', size: '2.4 MB' },
                        { name: 'suzanne_monkey_pbr.blend', size: '3.1 MB' },
                        { name: 'procedural_scene.blend', size: '1.8 MB' },
                        { name: 'cycles_lighting_test.blend', size: '4.5 MB' },
                      ].map((file, idx) => (
                        <button
                          key={idx}
                          onClick={() => setShowSplashScreen(false)}
                          className="flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-neutral-700/60 text-neutral-300 text-left transition cursor-pointer"
                        >
                          <span className="truncate">{file.name}</span>
                          <span className="text-[9px] text-neutral-500 font-mono shrink-0">{file.size}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Splash Footer */}
                  <div className="px-5 py-2.5 bg-[#202020] border-t border-neutral-700/80 flex items-center justify-between text-[11px] text-neutral-400">
                    <div className="flex items-center gap-3">
                      <button onClick={() => setShowSplashScreen(false)} className="hover:text-white transition">
                        Open...
                      </button>
                      <span>•</span>
                      <button onClick={() => setShowSplashScreen(false)} className="hover:text-white transition">
                        Recover Last Session
                      </button>
                    </div>
                    <span className="font-mono text-[10px] text-emerald-400">Linwize 100% Unblocked</span>
                  </div>
                </div>
              </div>
            )}

            {/* Sculpt Mode Brush Indicator */}
            {objectMode === 'Sculpt Mode' && (
              <div className="absolute top-12 left-2 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-center gap-2">
                <span className="w-4 h-4 rounded-full border-2 border-amber-400 animate-pulse" />
                <span>Clay Sculpt Brush Active • Radius: 50px • Strength: 0.5</span>
              </div>
            )}

            {/* Bottom Primitive Switcher Dock */}
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1.5 bg-[#2c2c2c]/90 backdrop-blur-md px-3 py-1.5 rounded-full border border-neutral-700 shadow-xl z-20">
              <span className="text-[10px] text-neutral-400 font-semibold uppercase mr-1">Primitive:</span>
              {[
                { type: 'cube', label: 'Cube' },
                { type: 'monkey', label: 'Suzanne' },
                { type: 'sphere', label: 'Sphere' },
                { type: 'cylinder', label: 'Cylinder' },
                { type: 'torus', label: 'Torus' },
                { type: 'plane', label: 'Plane' },
              ].map((p) => (
                <button
                  key={p.type}
                  onClick={() => {
                    setObjects((prev) =>
                      prev.map((o) => (o.id === selectedObjectId ? { ...o, type: p.type as PrimitiveType, name: p.label } : o))
                    );
                  }}
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-medium transition cursor-pointer ${
                    selectedObject?.type === p.type
                      ? 'bg-amber-500 text-black font-bold shadow-xs'
                      : 'bg-neutral-800 text-neutral-300 hover:bg-neutral-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          {/* Shading Workspace: Interactive Shader Node Editor */}
          {workspace === 'Shading' && (
            <div className="h-48 border-t border-neutral-700/80 bg-[#202020] p-3 flex flex-col shrink-0 select-none">
              <div className="flex items-center justify-between pb-1 mb-2 border-b border-neutral-700/60 text-[10px] font-semibold text-neutral-400 uppercase">
                <span>Shader Editor (Nodes)</span>
                <span className="text-amber-400 font-mono">Principled BSDF ➔ Material Output</span>
              </div>

              <div className="flex-1 flex items-center gap-6 overflow-x-auto p-2">
                {/* Node 1: Principled BSDF */}
                <div className="w-64 p-3 bg-[#2d2d2d] rounded-xl border-2 border-blue-500/80 shadow-2xl flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs font-bold text-white bg-blue-600 px-2 py-1 rounded-md">
                    <span>Principled BSDF</span>
                    <span className="text-[9px] text-blue-100">Shader</span>
                  </div>

                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-neutral-300">Base Color</span>
                    <input
                      type="color"
                      value={selectedObject?.color || '#a0a0a0'}
                      onChange={(e) => {
                        const val = e.target.value;
                        setObjects((prev) =>
                          prev.map((o) => (o.id === selectedObjectId ? { ...o, color: val } : o))
                        );
                      }}
                      className="w-8 h-5 rounded cursor-pointer bg-transparent border border-neutral-600"
                    />
                  </div>

                  <div className="flex flex-col gap-0.5 text-[10px] text-neutral-400">
                    <div className="flex justify-between">
                      <span>Metallic</span>
                      <span>{selectedObject?.metallic.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={selectedObject?.metallic || 0}
                      onChange={(e) => updateTransform('metallic' as any, 0, parseFloat(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>

                  <div className="flex flex-col gap-0.5 text-[10px] text-neutral-400">
                    <div className="flex justify-between">
                      <span>Roughness</span>
                      <span>{selectedObject?.roughness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={selectedObject?.roughness || 0.5}
                      onChange={(e) => updateTransform('roughness' as any, 0, parseFloat(e.target.value))}
                      className="w-full accent-blue-500"
                    />
                  </div>
                </div>

                {/* Connecting Noodle Arrow */}
                <div className="text-blue-400 text-lg font-bold">➔</div>

                {/* Node 2: Material Output */}
                <div className="w-48 p-3 bg-[#2d2d2d] rounded-xl border border-neutral-700 shadow-xl flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs font-bold text-white bg-red-600 px-2 py-1 rounded-md">
                    <span>Material Output</span>
                    <span className="text-[9px] text-red-100">Surface</span>
                  </div>
                  <div className="text-[10px] text-neutral-400">
                    All BSDF surface rays dispatched to Cycles/Eevee frame buffer.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Scripting Workspace: Interactive Python bpy Console */}
          {workspace === 'Scripting' && (
            <div className="h-56 border-t border-neutral-700/80 bg-[#141414] p-3 flex flex-col font-mono text-[11px] shrink-0 text-emerald-400">
              <div className="flex items-center justify-between pb-1 mb-1 border-b border-neutral-800 text-neutral-400">
                <span className="font-semibold text-xs flex items-center gap-1.5">
                  <Terminal size={14} className="text-emerald-400" />
                  Blender Interactive Python Console (bpy)
                </span>
                <span className="text-[10px]">Shift+A or execute code</span>
              </div>

              <div className="flex-1 overflow-y-auto flex flex-col gap-1 py-1">
                {pythonHistory.map((line, idx) => (
                  <div key={idx} className={line.startsWith('>>>') ? 'text-neutral-300' : 'text-emerald-400 whitespace-pre-wrap'}>
                    {line}
                  </div>
                ))}
              </div>

              <form onSubmit={handleExecutePython} className="flex items-center gap-2 pt-2 border-t border-neutral-800">
                <span className="text-amber-400 font-bold">&gt;&gt;&gt;</span>
                <input
                  type="text"
                  value={pythonInput}
                  onChange={(e) => setPythonInput(e.target.value)}
                  placeholder="e.g. bpy.ops.mesh.primitive_monkey_add()"
                  className="flex-1 bg-transparent text-white outline-none text-[11px]"
                  autoFocus
                />
              </form>
            </div>
          )}
        </div>

        {/* Right Split Panels: Outliner (Top) + Properties (Bottom) */}
        <div className="w-64 bg-[#232323] border-l border-neutral-700/60 flex flex-col shrink-0 select-none">
          {/* Outliner Panel (Top Half) */}
          <div className="h-44 border-b border-neutral-700/60 flex flex-col">
            <div className="h-6 bg-[#2d2d2d] px-2 flex items-center justify-between border-b border-neutral-700/60 text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">
              <span className="flex items-center gap-1">
                <Layers size={11} className="text-amber-400" />
                Outliner
              </span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => handleAddPrimitive('cube')}
                  className="hover:text-white transition"
                  title="Add Primitive"
                >
                  <Plus size={11} />
                </button>
                <button
                  onClick={handleDeleteSelected}
                  className="hover:text-red-400 transition"
                  title="Delete Selected"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>

            {/* Outliner Scene Tree */}
            <div className="flex-1 overflow-y-auto p-1 text-[11px] flex flex-col gap-0.5">
              <div className="flex items-center gap-1.5 px-2 py-0.5 text-neutral-400">
                <ChevronDown size={12} />
                <span>Scene Collection</span>
              </div>

              <div className="pl-4 flex flex-col gap-0.5">
                {/* Camera */}
                <div className="flex items-center justify-between px-2 py-0.5 rounded hover:bg-white/5 text-neutral-300">
                  <div className="flex items-center gap-1.5">
                    <Camera size={12} className="text-sky-400" />
                    <span>Camera</span>
                  </div>
                  <button onClick={() => setCameraVisible(!cameraVisible)} className="text-neutral-500 hover:text-neutral-300">
                    {cameraVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                  </button>
                </div>

                {/* Light */}
                <div className="flex items-center justify-between px-2 py-0.5 rounded hover:bg-white/5 text-neutral-300">
                  <div className="flex items-center gap-1.5">
                    <Sun size={12} className="text-amber-400" />
                    <span>Light</span>
                  </div>
                  <button onClick={() => setLightVisible(!lightVisible)} className="text-neutral-500 hover:text-neutral-300">
                    {lightVisible ? <Eye size={12} /> : <EyeOff size={12} />}
                  </button>
                </div>

                {/* Mesh Objects */}
                {objects.map((obj) => (
                  <div
                    key={obj.id}
                    onClick={() => setSelectedObjectId(obj.id)}
                    className={`flex items-center justify-between px-2 py-0.5 rounded cursor-pointer transition ${
                      obj.id === selectedObjectId
                        ? 'bg-[#4772b3] text-white font-medium'
                        : 'hover:bg-white/5 text-neutral-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 truncate">
                      <Box size={12} className="text-amber-400 shrink-0" />
                      <span className="truncate">{obj.name}</span>
                    </div>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setObjects((prev) =>
                          prev.map((o) => (o.id === obj.id ? { ...o, visible: !o.visible } : o))
                        );
                      }}
                      className="text-neutral-400 hover:text-white"
                    >
                      {obj.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Properties Editor (Bottom Half) */}
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="h-7 bg-[#282828] border-b border-neutral-700/60 px-2 flex items-center justify-between shrink-0">
              <span className="text-[10px] font-semibold text-neutral-400 uppercase tracking-wider">Properties</span>
              <div className="flex items-center gap-1">
                {[
                  { id: 'render', icon: Camera, title: 'Render Settings' },
                  { id: 'object', icon: Box, title: 'Object Transform' },
                  { id: 'modifiers', icon: Wrench, title: 'Modifiers' },
                  { id: 'material', icon: Palette, title: 'Material BSDF' },
                ].map((pt) => {
                  const Icon = pt.icon;
                  return (
                    <button
                      key={pt.id}
                      onClick={() => setActivePropertyTab(pt.id as any)}
                      className={`p-1 rounded transition cursor-pointer ${
                        activePropertyTab === pt.id
                          ? 'bg-[#4772b3] text-white'
                          : 'text-neutral-400 hover:text-neutral-200'
                      }`}
                      title={pt.title}
                    >
                      <Icon size={12} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Properties Tab Content Area */}
            <div className="flex-1 overflow-y-auto p-3 text-[11px] flex flex-col gap-3">
              {/* 1. Render Tab */}
              {activePropertyTab === 'render' && (
                <div className="flex flex-col gap-2.5">
                  <div className="font-semibold text-neutral-300">Render Properties</div>
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-400">Render Engine</span>
                    <select
                      value={renderEngine}
                      onChange={(e) => setRenderEngine(e.target.value as any)}
                      className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-white text-[11px] outline-none"
                    >
                      <option value="Eevee Next">Eevee Next</option>
                      <option value="Cycles">Cycles (Path Tracer)</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-neutral-400">Device</span>
                    <select
                      value={renderDevice}
                      onChange={(e) => setRenderDevice(e.target.value as any)}
                      className="bg-neutral-800 border border-neutral-700 rounded px-2 py-1 text-white text-[11px] outline-none"
                    >
                      <option value="GPU Compute">GPU Compute</option>
                      <option value="CPU">CPU</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-neutral-400">Viewport Samples</span>
                    <input
                      type="number"
                      value={samples}
                      onChange={(e) => setSamples(Number(e.target.value))}
                      className="w-16 bg-neutral-800 border border-neutral-700 rounded px-2 py-0.5 text-right font-mono text-white text-[11px] outline-none"
                    />
                  </div>
                </div>
              )}

              {/* 2. Object Transform Tab */}
              {activePropertyTab === 'object' && selectedObject && (
                <div className="flex flex-col gap-2.5">
                  <div className="font-semibold text-neutral-300 flex items-center justify-between">
                    <span>Transform</span>
                    <span className="text-[10px] text-amber-400 font-mono">{selectedObject.name}</span>
                  </div>

                  {/* Location X, Y, Z */}
                  <div className="flex flex-col gap-1 bg-black/20 p-2 rounded-lg border border-neutral-700/50">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold">Location</span>
                    {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                      <div key={axis} className="flex items-center justify-between">
                        <span className={`font-bold ${axis === 'X' ? 'text-red-400' : axis === 'Y' ? 'text-emerald-400' : 'text-blue-400'}`}>
                          {axis}:
                        </span>
                        <input
                          type="number"
                          step="0.1"
                          value={selectedObject.position[i]}
                          onChange={(e) => updateTransform('position', i, parseFloat(e.target.value) || 0)}
                          className="w-24 bg-neutral-800 border border-neutral-700 rounded px-1.5 py-0.5 text-right font-mono text-white text-[11px] outline-none focus:border-blue-500"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Rotation X, Y, Z */}
                  <div className="flex flex-col gap-1 bg-black/20 p-2 rounded-lg border border-neutral-700/50">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold">Rotation (deg)</span>
                    {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                      <div key={axis} className="flex items-center justify-between">
                        <span className={`font-bold ${axis === 'X' ? 'text-red-400' : axis === 'Y' ? 'text-emerald-400' : 'text-blue-400'}`}>
                          {axis}:
                        </span>
                        <input
                          type="number"
                          step="15"
                          value={selectedObject.rotation[i]}
                          onChange={(e) => updateTransform('rotation', i, parseFloat(e.target.value) || 0)}
                          className="w-24 bg-neutral-800 border border-neutral-700 rounded px-1.5 py-0.5 text-right font-mono text-white text-[11px] outline-none focus:border-blue-500"
                        />
                      </div>
                    ))}
                  </div>

                  {/* Scale X, Y, Z */}
                  <div className="flex flex-col gap-1 bg-black/20 p-2 rounded-lg border border-neutral-700/50">
                    <span className="text-[10px] text-neutral-400 uppercase font-bold">Scale</span>
                    {(['X', 'Y', 'Z'] as const).map((axis, i) => (
                      <div key={axis} className="flex items-center justify-between">
                        <span className={`font-bold ${axis === 'X' ? 'text-red-400' : axis === 'Y' ? 'text-emerald-400' : 'text-blue-400'}`}>
                          {axis}:
                        </span>
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={selectedObject.scale[i]}
                          onChange={(e) => updateTransform('scale', i, Math.max(0.1, parseFloat(e.target.value) || 1))}
                          className="w-24 bg-neutral-800 border border-neutral-700 rounded px-1.5 py-0.5 text-right font-mono text-white text-[11px] outline-none focus:border-blue-500"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 3. Modifiers Tab */}
              {activePropertyTab === 'modifiers' && selectedObject && (
                <div className="flex flex-col gap-3">
                  <div className="font-semibold text-neutral-300 flex items-center justify-between">
                    <span>Modifiers</span>
                    <button
                      onClick={() => {
                        setObjects((prev) =>
                          prev.map((o) => (o.id === selectedObjectId ? { ...o, subdivisionLevel: Math.min(3, o.subdivisionLevel + 1) } : o))
                        );
                      }}
                      className="px-2 py-0.5 bg-neutral-700 hover:bg-neutral-600 rounded text-[10px] text-white"
                    >
                      + Add Modifier
                    </button>
                  </div>

                  {/* Subdivision Surface Modifier Box */}
                  <div className="p-2.5 rounded-lg border border-neutral-700 bg-black/20 flex flex-col gap-2">
                    <div className="flex items-center justify-between font-medium">
                      <span className="text-sky-400">Subdivision Surface</span>
                      <span className="text-[10px] text-neutral-400">Catmull-Clark</span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-neutral-400">Levels Viewport:</span>
                      <div className="flex items-center gap-1">
                        {[0, 1, 2, 3].map((lvl) => (
                          <button
                            key={lvl}
                            onClick={() => {
                              setObjects((prev) =>
                                prev.map((o) => (o.id === selectedObjectId ? { ...o, subdivisionLevel: lvl } : o))
                              );
                            }}
                            className={`w-5 h-5 rounded text-[10px] font-bold ${
                              selectedObject.subdivisionLevel === lvl
                                ? 'bg-[#4772b3] text-white'
                                : 'bg-neutral-800 text-neutral-400 hover:bg-neutral-700'
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Wireframe Modifier Box */}
                  <div className="p-2.5 rounded-lg border border-neutral-700 bg-black/20 flex items-center justify-between">
                    <span className="font-medium text-amber-400">Wireframe Modifier</span>
                    <button
                      onClick={() => {
                        setObjects((prev) =>
                          prev.map((o) => (o.id === selectedObjectId ? { ...o, wireframeModifier: !o.wireframeModifier } : o))
                        );
                      }}
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        selectedObject.wireframeModifier
                          ? 'bg-amber-500 text-black'
                          : 'bg-neutral-800 text-neutral-400 hover:bg-neutral-700'
                      }`}
                    >
                      {selectedObject.wireframeModifier ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                </div>
              )}

              {/* 4. Material BSDF Tab */}
              {activePropertyTab === 'material' && selectedObject && (
                <div className="flex flex-col gap-3">
                  <div className="font-semibold text-neutral-300 flex items-center justify-between">
                    <span>Principled BSDF</span>
                    <span className="text-[10px] text-emerald-400 font-mono">PBR Material</span>
                  </div>

                  {/* Base Color Picker */}
                  <div className="flex items-center justify-between">
                    <span className="text-neutral-400">Base Color:</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={selectedObject.color}
                        onChange={(e) => {
                          const val = e.target.value;
                          setObjects((prev) =>
                            prev.map((o) => (o.id === selectedObjectId ? { ...o, color: val } : o))
                          );
                        }}
                        className="w-8 h-6 rounded border border-neutral-700 cursor-pointer bg-transparent"
                      />
                      <span className="font-mono text-[10px] uppercase">{selectedObject.color}</span>
                    </div>
                  </div>

                  {/* Metallic Slider */}
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-neutral-400">
                      <span>Metallic:</span>
                      <span className="font-mono">{selectedObject.metallic.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={selectedObject.metallic}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setObjects((prev) =>
                          prev.map((o) => (o.id === selectedObjectId ? { ...o, metallic: val } : o))
                        );
                      }}
                      className="w-full accent-blue-500"
                    />
                  </div>

                  {/* Roughness Slider */}
                  <div className="flex flex-col gap-1">
                    <div className="flex justify-between text-neutral-400">
                      <span>Roughness:</span>
                      <span className="font-mono">{selectedObject.roughness.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.05"
                      value={selectedObject.roughness}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        setObjects((prev) =>
                          prev.map((o) => (o.id === selectedObjectId ? { ...o, roughness: val } : o))
                        );
                      }}
                      className="w-full accent-blue-500"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* 4. Bottom Panel: Timeline / Dope Sheet */}
      <div className="h-16 bg-[#282828] border-t border-neutral-700/60 px-3 flex flex-col justify-between shrink-0 select-none pb-1.5 pt-1">
        {/* Playback Controls & Frame Counter */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentFrame(startFrame)}
              className="p-1 rounded hover:bg-neutral-700 text-neutral-300"
              title="Jump to Start"
            >
              <SkipBack size={13} />
            </button>

            <button
              onClick={() => setIsPlaying(!isPlaying)}
              className="p-1.5 rounded bg-[#4772b3] text-white hover:bg-blue-600 transition cursor-pointer"
              title={isPlaying ? 'Pause Animation (Space)' : 'Play Animation (Space)'}
            >
              {isPlaying ? <Pause size={13} /> : <Play size={13} />}
            </button>

            <button
              onClick={() => setCurrentFrame(endFrame)}
              className="p-1 rounded hover:bg-neutral-700 text-neutral-300"
              title="Jump to End"
            >
              <SkipForward size={13} />
            </button>

            {/* Current Frame indicator */}
            <div className="flex items-center gap-1 ml-2 bg-neutral-900 px-2 py-0.5 rounded border border-neutral-700 font-mono text-[11px]">
              <span className="text-neutral-400">Frame:</span>
              <strong className="text-amber-400">{currentFrame}</strong>
              <span className="text-neutral-500">/ {endFrame}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[10px] text-neutral-400 font-mono">
            <span>Start: {startFrame}</span>
            <span>End: {endFrame}</span>
            <span>FPS: 25</span>
          </div>
        </div>

        {/* Timeline Ruler / Scrubber Bar */}
        <div className="relative w-full flex items-center">
          <input
            type="range"
            min={startFrame}
            max={endFrame}
            value={currentFrame}
            onChange={(e) => setCurrentFrame(Number(e.target.value))}
            className="w-full h-2 bg-neutral-900 rounded-lg appearance-none cursor-pointer accent-amber-500"
          />
        </div>
      </div>

      {/* 5. Blender Workbench Footer Status Bar */}
      <div className="h-5 bg-[#1e1e1e] border-t border-neutral-700/60 px-3 flex items-center justify-between shrink-0 text-[10px] text-neutral-400 select-none">
        <div className="flex items-center gap-3">
          <span><strong className="text-neutral-300">Select:</strong> Left Mouse</span>
          <span>•</span>
          <span><strong className="text-neutral-300">Rotate:</strong> Middle Mouse</span>
          <span>•</span>
          <span><strong className="text-neutral-300">Pan:</strong> Shift + Middle</span>
          <span>•</span>
          <span><strong className="text-neutral-300">Zoom:</strong> Wheel</span>
        </div>
        <div className="flex items-center gap-2 font-mono text-[9px] text-neutral-500">
          <span>Tris: 1,984</span>
          <span>|</span>
          <span>Objects: {objects.length + 2}/{objects.length + 2}</span>
          <span>|</span>
          <span>Mem: 48.2 MB</span>
          <span>|</span>
          <span className="text-amber-500/80">v4.2 LTS</span>
        </div>
      </div>
    </div>
  );
};

