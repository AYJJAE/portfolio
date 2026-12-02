import * as THREE from 'three';
import type { PortalDefinition } from '../config/portals';
import {
  LENSING_HALO_FRAGMENT_SHADER,
  LENSING_HALO_VERTEX_SHADER,
  PORTAL_VORTEX_FRAGMENT_SHADER,
  PORTAL_VORTEX_VERTEX_SHADER,
} from './shaders';

export interface PortalInstance {
  def: PortalDefinition;
  group: THREE.Group;
  hitMesh: THREE.Mesh;
  vortexUniforms: {
    uTime: { value: number };
    uHover: { value: number };
    uActiveWarp: { value: number };
    uSeed: { value: number };
    uIsFuture: { value: number };
    uColorA: { value: THREE.Color };
    uColorB: { value: THREE.Color };
    uCoreColor: { value: THREE.Color };
  };
  lensingUniforms: {
    uTime: { value: number };
    uColor: { value: THREE.Color };
  };
  rings: { object: THREE.Object3D; speed: [number, number, number] }[];
  particles: THREE.Points;
  hoverCurrent: number;
  hoverTarget: number;
  basePosition: THREE.Vector3;
  baseScale: number;
}

/**
 * Constructs a genuinely unique 3D dimensional gateway for each portal definition.
 * Every portal has:
 *  - Custom GLSL space-time distorted vortex interior
 *  - Translucent Fresnel gravitational lensing shell
 *  - Archetype-specific counter-rotating 3D sculptural geometry
 *  - Orbiting spark/energy particle halo pulled by gravity
 */
export function createPortalInstance(def: PortalDefinition): PortalInstance {
  const group = new THREE.Group();
  group.position.set(...def.position);
  group.rotation.set(...def.rotation);
  group.scale.setScalar(def.scale);
  group.userData.portalId = def.id;

  const colorA = new THREE.Color(def.primaryColor);
  const colorB = new THREE.Color(def.secondaryColor);
  const coreColor = new THREE.Color(def.coreColor);

  // 1. Custom GLSL Dimensional Vortex Interior
  const vortexUniforms = {
    uTime: { value: 0 },
    uHover: { value: 0 },
    uActiveWarp: { value: 0 },
    uSeed: { value: def.seed },
    uIsFuture: { value: def.status === 'future' ? 1.0 : 0.0 },
    uColorA: { value: colorA.clone() },
    uColorB: { value: colorB.clone() },
    uCoreColor: { value: coreColor.clone() },
  };

  const vortexGeo = new THREE.CircleGeometry(2.35, 64);
  const vortexMat = new THREE.ShaderMaterial({
    vertexShader: PORTAL_VORTEX_VERTEX_SHADER,
    fragmentShader: PORTAL_VORTEX_FRAGMENT_SHADER,
    uniforms: vortexUniforms,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const vortexMesh = new THREE.Mesh(vortexGeo, vortexMat);
  group.add(vortexMesh);

  // Subtle dark event-horizon backing disc so bright stars behind don't flatten portal contrast
  const backDiscGeo = new THREE.CircleGeometry(2.08, 48);
  const backDiscMat = new THREE.MeshBasicMaterial({
    color: coreColor,
    transparent: true,
    opacity: def.status === 'future' ? 0.58 : 0.78,
    side: THREE.DoubleSide,
  });
  const backDisc = new THREE.Mesh(backDiscGeo, backDiscMat);
  backDisc.position.z = -0.05;
  group.add(backDisc);

  // 2. Gravitational Lensing Fresnel Shell
  const lensingUniforms = {
    uTime: { value: 0 },
    uColor: { value: colorA.clone() },
  };
  const lensGeo = new THREE.TorusGeometry(2.42, 0.16, 20, 72);
  const lensMat = new THREE.ShaderMaterial({
    vertexShader: LENSING_HALO_VERTEX_SHADER,
    fragmentShader: LENSING_HALO_FRAGMENT_SHADER,
    uniforms: lensingUniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const lensRing = new THREE.Mesh(lensGeo, lensMat);
  group.add(lensRing);

  // Shared high-luminance emissive materials for sculptural rings
  const primaryMat = new THREE.MeshStandardMaterial({
    color: colorA,
    emissive: colorA,
    emissiveIntensity: def.status === 'future' ? 0.9 : 1.65,
    metalness: 0.75,
    roughness: 0.2,
    transparent: true,
    opacity: def.status === 'future' ? 0.72 : 0.92,
  });

  const secondaryMat = new THREE.MeshStandardMaterial({
    color: colorB,
    emissive: colorB,
    emissiveIntensity: def.status === 'future' ? 0.75 : 1.35,
    metalness: 0.85,
    roughness: 0.18,
    transparent: true,
    opacity: 0.82,
  });

  const wireMat = new THREE.MeshBasicMaterial({
    color: colorA,
    wireframe: true,
    transparent: true,
    opacity: 0.42,
    blending: THREE.AdditiveBlending,
  });

  const rings: { object: THREE.Object3D; speed: [number, number, number] }[] = [];

  // 3. Unique Archetype-Specific 3D Architectural Structures
  switch (def.archetype) {
    case 'memory': {
      // Distinctive About Me Memory Gateway: warm golden astrolabe rings + glimpse inside
      // + 6 orbiting 3D photographic memory fragments of Aarya's real photographs!
      const texLoader = new THREE.TextureLoader();
      const texNight = texLoader.load('/pfp.jpeg');
      texNight.colorSpace = THREE.SRGBColorSpace;
      const texFormal = texLoader.load('/profilecard.jpeg');
      texFormal.colorSpace = THREE.SRGBColorSpace;

      // Soft warm glimpse of the destination inside the portal aperture
      const glimpseGeo = new THREE.CircleGeometry(1.96, 48);
      const glimpseMat = new THREE.MeshBasicMaterial({
        map: texNight,
        color: new THREE.Color('#ffdfb0'),
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
      });
      const glimpseMesh = new THREE.Mesh(glimpseGeo, glimpseMat);
      glimpseMesh.position.z = -0.02;
      group.add(glimpseMesh);

      // Warm brushed-gold armillary rings
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.68, 0.048, 14, 96), primaryMat);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(2.98, 0.032, 12, 96), secondaryMat);
      r2.rotation.x = Math.PI * 0.2;
      const r3 = new THREE.Mesh(new THREE.TorusGeometry(3.26, 0.022, 12, 96), primaryMat);
      r3.rotation.y = Math.PI * 0.28;

      // Orbiting 3D photographic memory fragments around the portal rim
      const fragmentGroup = new THREE.Group();
      const frameBorderMat = new THREE.MeshBasicMaterial({
        color: '#fde68a',
        transparent: true,
        opacity: 0.55,
      });

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const radius = 3.12 + (i % 2) * 0.34;
        const shardHolder = new THREE.Group();
        shardHolder.position.set(
          Math.cos(a) * radius,
          Math.sin(a) * radius,
          (i % 2 === 0 ? 1 : -1) * 0.38
        );
        shardHolder.rotation.set(
          (i % 3 - 1) * 0.16,
          (i % 2 === 0 ? -0.25 : 0.25),
          a * 0.15
        );

        const isSquare = i % 2 === 0;
        const w = isSquare ? 0.62 : 0.74;
        const h = isSquare ? 0.62 : 0.54;

        const border = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.06, h + 0.06), frameBorderMat);
        border.position.z = -0.01;
        const photoPlane = new THREE.Mesh(
          new THREE.PlaneGeometry(w, h),
          new THREE.MeshBasicMaterial({
            map: isSquare ? texNight : texFormal,
            transparent: true,
            opacity: 0.9,
            side: THREE.DoubleSide,
          })
        );
        shardHolder.add(border, photoPlane);
        fragmentGroup.add(shardHolder);
      }

      group.add(r1, r2, r3, fragmentGroup);
      rings.push(
        { object: r1, speed: [0, 0, 0.28] },
        { object: r2, speed: [0.22, 0.32, -0.14] },
        { object: r3, speed: [-0.16, 0.22, 0.3] },
        { object: fragmentGroup, speed: [0.06, -0.08, 0.24] }
      );
      break;
    }

    case 'vault': {
      // Monumental Mechanical Achievements Gateway: black-titanium chassis,
      // brushed-silver locking calipers, segmented champagne-gold gear chevrons & precision octahedra!
      const titaniumMat = new THREE.MeshStandardMaterial({
        color: '#1b1f27',
        emissive: '#0c0e13',
        emissiveIntensity: 0.4,
        metalness: 0.94,
        roughness: 0.22,
      });
      const champagneMat = new THREE.MeshStandardMaterial({
        color: '#e5c158',
        emissive: '#d4af37',
        emissiveIntensity: 1.45,
        metalness: 0.9,
        roughness: 0.16,
      });
      const silverMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        emissive: '#94a3b8',
        emissiveIntensity: 0.75,
        metalness: 0.92,
        roughness: 0.18,
      });

      // Heavy machined octagonal titanium outer housing
      const housing = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.11, 10, 8), titaniumMat);
      // Precision brushed-silver inner aperture ring
      const silverAperture = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.04, 14, 72), silverMat);

      // Segmented champagne-gold mechanical vault lock arcs (8 interlocking calipers)
      const lockRingA = new THREE.Group();
      const lockRingB = new THREE.Group();
      const lugGeo = new THREE.BoxGeometry(0.32, 0.12, 0.14);

      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(3.04, 0.048, 8, 20, Math.PI * 0.16),
          i % 2 === 0 ? champagneMat : silverMat
        );
        arc.rotation.z = a;
        lockRingA.add(arc);

        const lug = new THREE.Mesh(lugGeo, champagneMat);
        lug.position.set(Math.cos(a) * 3.32, Math.sin(a) * 3.32, 0);
        lug.rotation.z = a;
        lockRingB.add(lug);
      }

      // Tilted outer golden astrolabe stabilizer ring
      const gyroRing = new THREE.Mesh(new THREE.TorusGeometry(3.48, 0.024, 10, 84), champagneMat);
      gyroRing.rotation.x = 0.28;

      group.add(housing, silverAperture, lockRingA, lockRingB, gyroRing);
      rings.push(
        { object: housing, speed: [0, 0, 0.14] },
        { object: silverAperture, speed: [0, 0, -0.32] },
        { object: lockRingA, speed: [0, 0, 0.44] },
        { object: lockRingB, speed: [0, 0, -0.52] },
        { object: gyroRing, speed: [0.16, -0.22, 0.26] }
      );
      break;
    }

    case 'neural': {
      // Digital Neural Gateway (Skills): rotating circuit rings, metallic silicon housing,
      // interconnected geometric lattice, glowing synapse nodes & crackling electrical arcs!
      const siliconMat = new THREE.MeshStandardMaterial({
        color: '#0e1726',
        emissive: '#061529',
        emissiveIntensity: 0.45,
        metalness: 0.92,
        roughness: 0.2,
      });
      const cyanMat = new THREE.MeshStandardMaterial({
        color: '#00e5ff',
        emissive: '#00e5ff',
        emissiveIntensity: 1.75,
        metalness: 0.8,
        roughness: 0.16,
        transparent: true,
        opacity: 0.94,
      });
      const electricBlueMat = new THREE.MeshStandardMaterial({
        color: '#3b82f6',
        emissive: '#3b82f6',
        emissiveIntensity: 1.45,
        metalness: 0.85,
        roughness: 0.18,
        transparent: true,
        opacity: 0.88,
      });
      const silverTraceMat = new THREE.MeshStandardMaterial({
        color: '#dbeafe',
        emissive: '#38bdf8',
        emissiveIntensity: 0.9,
        metalness: 0.92,
        roughness: 0.15,
      });

      // Outer deep-black metallic silicon octagon frame
      const outerHousing = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.085, 8, 8), siliconMat);

      // Segmented rotating circuit-trace ring with 12 synapse node contacts
      const circuitRing = new THREE.Group();
      const nodeGeo = new THREE.OctahedronGeometry(0.11, 0);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        if (i % 2 === 0) {
          const traceArc = new THREE.Mesh(
            new THREE.TorusGeometry(2.96, 0.036, 8, 18, Math.PI * 0.12),
            cyanMat
          );
          traceArc.rotation.z = a;
          circuitRing.add(traceArc);
        }
        const pin = new THREE.Mesh(nodeGeo, i % 3 === 0 ? silverTraceMat : cyanMat);
        pin.position.set(Math.cos(a) * 3.16, Math.sin(a) * 3.16, (i % 2 === 0 ? 1 : -1) * 0.14);
        pin.rotation.z = a;
        circuitRing.add(pin);
      }

      // Counter-rotating neural data bus + electrical arc web
      const arcGroup = new THREE.Group();
      const busRing = new THREE.Mesh(new THREE.TorusGeometry(3.38, 0.022, 10, 64), electricBlueMat);
      busRing.rotation.x = 0.24;
      arcGroup.add(busRing);

      // Procedural jagged electrical arcs connecting perimeter nodes inward
      const arcVerts: number[] = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        const rStart = 2.48;
        const rEnd = 3.24;
        const segs = 4;
        for (let s = 0; s < segs; s++) {
          const u0 = s / segs;
          const u1 = (s + 1) / segs;
          const r0 = THREE.MathUtils.lerp(rStart, rEnd, u0);
          const r1 = THREE.MathUtils.lerp(rStart, rEnd, u1);
          const jitter0 = s === 0 ? 0 : Math.sin(i * 5.1 + s * 3.7) * 0.09;
          const jitter1 = s === segs - 1 ? 0 : Math.sin(i * 5.1 + (s + 1) * 3.7) * 0.09;
          arcVerts.push(
            Math.cos(a + jitter0) * r0,
            Math.sin(a + jitter0) * r0,
            Math.cos(i * 2.3 + s) * 0.12,
            Math.cos(a + jitter1) * r1,
            Math.sin(a + jitter1) * r1,
            Math.cos(i * 2.3 + s + 1) * 0.12
          );
        }
      }
      const arcGeo = new THREE.BufferGeometry();
      arcGeo.setAttribute('position', new THREE.Float32BufferAttribute(arcVerts, 3));
      const arcLines = new THREE.LineSegments(
        arcGeo,
        new THREE.LineBasicMaterial({
          color: '#7dd3fc',
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      arcGroup.add(arcLines);

      // Translucent geometric neural lattice cage
      const neuralCage = new THREE.Mesh(new THREE.IcosahedronGeometry(3.04, 1), wireMat);

      group.add(outerHousing, circuitRing, arcGroup, neuralCage);
      rings.push(
        { object: outerHousing, speed: [0, 0, -0.22] },
        { object: circuitRing, speed: [0, 0, 0.56] },
        { object: arcGroup, speed: [0.16, -0.2, -0.68] },
        { object: neuralCage, speed: [0.14, 0.24, 0.12] }
      );
      break;
    }

    case 'temporal': {
      // Fourth-Dimensional Temporal Gateway (Journey: The Temporal Continuum):
      // Concentric rotating chronometer rings, fractured mirror-dimension shards,
      // deep-violet & warm-amber temporal filaments, and iridescent white gravity halo!
      const voidVioletMat = new THREE.MeshStandardMaterial({
        color: '#1b0d33',
        emissive: '#3b0764',
        emissiveIntensity: 0.55,
        metalness: 0.92,
        roughness: 0.18,
      });
      const violetTimeMat = new THREE.MeshStandardMaterial({
        color: '#8b5cf6',
        emissive: '#8b5cf6',
        emissiveIntensity: 1.7,
        metalness: 0.8,
        roughness: 0.16,
        transparent: true,
        opacity: 0.94,
      });
      const amberTimeMat = new THREE.MeshStandardMaterial({
        color: '#f59e0b',
        emissive: '#f59e0b',
        emissiveIntensity: 1.55,
        metalness: 0.82,
        roughness: 0.16,
        transparent: true,
        opacity: 0.9,
      });
      const iridescentMat = new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#e9d5ff',
        emissiveIntensity: 1.15,
        metalness: 0.95,
        roughness: 0.12,
      });

      // Concentric chronometer rings with counter-rotating tilts
      const chronoOuter = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.085, 12, 72), voidVioletMat);
      const chronoMid = new THREE.Mesh(new THREE.TorusGeometry(2.54, 0.036, 12, 72), violetTimeMat);
      const chronoAmber = new THREE.Mesh(new THREE.TorusGeometry(3.02, 0.028, 12, 72), amberTimeMat);
      chronoAmber.rotation.x = 0.24;

      // Fractured Mirror-Dimension Geometric Shards (12 rotating tetrahedral / diamond facets)
      const shardRing = new THREE.Group();
      const shardGeo = new THREE.OctahedronGeometry(0.19, 0);
      const tickGeo = new THREE.BoxGeometry(0.32, 0.04, 0.05);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const r = 3.16 + (i % 2) * 0.24;
        const shard = new THREE.Mesh(
          shardGeo,
          i % 3 === 0 ? iridescentMat : i % 2 === 0 ? violetTimeMat : amberTimeMat
        );
        shard.position.set(Math.cos(a) * r, Math.sin(a) * r, (i % 2 === 0 ? 1 : -1) * 0.28);
        shard.rotation.set(a * 0.6, a, a * 0.4);
        shard.scale.set(1.25, 0.72, 0.65);
        shardRing.add(shard);

        if (i % 2 === 0) {
          const tick = new THREE.Mesh(tickGeo, iridescentMat);
          tick.position.set(Math.cos(a) * 2.86, Math.sin(a) * 2.86, 0.08);
          tick.rotation.z = a;
          shardRing.add(tick);
        }
      }

      // Outer 4D Tesseract Wireframe Stabilizer Ring
      const tesseractCage = new THREE.Mesh(new THREE.TorusGeometry(3.48, 0.02, 8, 8), iridescentMat);
      tesseractCage.rotation.y = 0.3;

      group.add(chronoOuter, chronoMid, chronoAmber, shardRing, tesseractCage);
      rings.push(
        { object: chronoOuter, speed: [0, 0, 0.2] },
        { object: chronoMid, speed: [0, 0, -0.54] },
        { object: chronoAmber, speed: [0.2, -0.26, 0.42] },
        { object: shardRing, speed: [-0.12, 0.16, -0.48] },
        { object: tesseractCage, speed: [0.18, 0.24, 0.3] }
      );
      break;
    }

    case 'arena': {
      // Futuristic Tournament Arena Gateway (Competitions):
      // Rotating black-titanium hexagonal frame, crimson energy fields, 6 mechanical lock pistons
      // and animated bright-white / crimson light strips!
      const titaniumMat = new THREE.MeshStandardMaterial({
        color: '#14171f',
        emissive: '#1f050a',
        emissiveIntensity: 0.45,
        metalness: 0.94,
        roughness: 0.2,
      });
      const crimsonMat = new THREE.MeshStandardMaterial({
        color: '#ff1e3c',
        emissive: '#ff1e3c',
        emissiveIntensity: 1.85,
        metalness: 0.78,
        roughness: 0.15,
      });
      const silverMat = new THREE.MeshStandardMaterial({
        color: '#f1f5f9',
        emissive: '#e2e8f0',
        emissiveIntensity: 0.85,
        metalness: 0.92,
        roughness: 0.16,
      });

      const outerHex = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.1, 8, 6), titaniumMat);
      const innerHexCrimson = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.044, 8, 6), crimsonMat);
      innerHexCrimson.rotation.z = Math.PI / 6;

      // 6 Mechanical Championship Lock Pistons + Animated Light Strips
      const lockAssembly = new THREE.Group();
      const pistonGeo = new THREE.BoxGeometry(0.42, 0.14, 0.16);
      const stripGeo = new THREE.BoxGeometry(0.68, 0.036, 0.04);

      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const piston = new THREE.Mesh(pistonGeo, i % 2 === 0 ? silverMat : titaniumMat);
        piston.position.set(Math.cos(a) * 3.16, Math.sin(a) * 3.16, 0);
        piston.rotation.z = a;
        lockAssembly.add(piston);

        const strip = new THREE.Mesh(stripGeo, crimsonMat);
        strip.position.set(Math.cos(a + Math.PI / 6) * 3.04, Math.sin(a + Math.PI / 6) * 3.04, 0.14);
        strip.rotation.z = a + Math.PI / 6 + Math.PI / 2;
        lockAssembly.add(strip);
      }

      const stadiumRing = new THREE.Mesh(new THREE.TorusGeometry(3.42, 0.025, 10, 72), silverMat);
      stadiumRing.rotation.x = 0.24;

      group.add(outerHex, innerHexCrimson, lockAssembly, stadiumRing);
      rings.push(
        { object: outerHex, speed: [0, 0, 0.24] },
        { object: innerHexCrimson, speed: [0, 0, -0.62] },
        { object: lockAssembly, speed: [0, 0, 0.48] },
        { object: stadiumRing, speed: [0.22, -0.26, -0.35] }
      );
      break;
    }

    case 'commArray': {
      // Interstellar Communication Gateway (Contact: The Communication Array):
      // Deep-obsidian & brushed-silver parabolic ring, emerald radio-wave arcs,
      // warm-white telemetry beacons, and 3 orbiting micro-satellites with solar wings!
      const obsidianMat = new THREE.MeshStandardMaterial({
        color: '#0c1514',
        emissive: '#031c15',
        emissiveIntensity: 0.45,
        metalness: 0.92,
        roughness: 0.22,
      });
      const emeraldMat = new THREE.MeshStandardMaterial({
        color: '#10b981',
        emissive: '#10b981',
        emissiveIntensity: 1.75,
        metalness: 0.78,
        roughness: 0.16,
        transparent: true,
        opacity: 0.94,
      });
      const silverDishMat = new THREE.MeshStandardMaterial({
        color: '#e2e8f0',
        emissive: '#94a3b8',
        emissiveIntensity: 0.72,
        metalness: 0.94,
        roughness: 0.16,
      });
      const warmWhiteMat = new THREE.MeshStandardMaterial({
        color: '#fffbeb',
        emissive: '#fef3c7',
        emissiveIntensity: 1.4,
        metalness: 0.65,
        roughness: 0.2,
      });

      // Outer brushed-silver parabolic dish aperture & obsidian collar
      const outerCollar = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.09, 12, 72), obsidianMat);
      const innerSilverRim = new THREE.Mesh(new THREE.TorusGeometry(2.52, 0.036, 12, 72), silverDishMat);

      // Emerald radio-frequency segmented transmission arcs + 6 radial receiver struts
      const signalRing = new THREE.Group();
      const strutGeo = new THREE.BoxGeometry(0.44, 0.05, 0.06);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(3.04, 0.038, 8, 22, Math.PI * 0.2),
          i % 2 === 0 ? emeraldMat : warmWhiteMat
        );
        arc.rotation.z = a;
        signalRing.add(arc);

        const strut = new THREE.Mesh(strutGeo, silverDishMat);
        strut.position.set(Math.cos(a) * 2.84, Math.sin(a) * 2.84, 0);
        strut.rotation.z = a;
        signalRing.add(strut);
      }

      // Orbiting 3 micro-satellite relay constellation with metallic solar wings
      const satOrbitGroup = new THREE.Group();
      const satRing = new THREE.Mesh(new THREE.TorusGeometry(3.42, 0.018, 10, 84), emeraldMat);
      satOrbitGroup.add(satRing);

      const satBodyGeo = new THREE.OctahedronGeometry(0.14, 0);
      const satWingGeo = new THREE.BoxGeometry(0.56, 0.12, 0.02);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const sat = new THREE.Group();
        sat.position.set(Math.cos(a) * 3.42, Math.sin(a) * 3.42, (i % 2 === 0 ? 1 : -1) * 0.2);
        sat.rotation.z = a + Math.PI / 2;

        const body = new THREE.Mesh(satBodyGeo, warmWhiteMat);
        const wings = new THREE.Mesh(satWingGeo, silverDishMat);
        sat.add(body, wings);
        satOrbitGroup.add(sat);
      }
      satOrbitGroup.rotation.x = 0.28;

      group.add(outerCollar, innerSilverRim, signalRing, satOrbitGroup);
      rings.push(
        { object: outerCollar, speed: [0, 0, 0.16] },
        { object: innerSilverRim, speed: [0, 0, -0.34] },
        { object: signalRing, speed: [0, 0, 0.44] },
        { object: satOrbitGroup, speed: [0.14, -0.2, 0.56] }
      );
      break;
    }

    case 'astrolabe': {
      // Nested celestial armillary gyroscope rings (About Me)
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.65, 0.045, 14, 96), primaryMat);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.032, 12, 96), secondaryMat);
      r2.rotation.x = Math.PI * 0.22;
      const r3 = new THREE.Mesh(new THREE.TorusGeometry(3.22, 0.024, 12, 96), primaryMat);
      r3.rotation.y = Math.PI * 0.35;
      group.add(r1, r2, r3);
      rings.push(
        { object: r1, speed: [0, 0, 0.35] },
        { object: r2, speed: [0.32, 0.48, -0.18] },
        { object: r3, speed: [-0.22, 0.26, 0.42] }
      );
      break;
    }

    case 'eldritch': {
      // Doctor Strange inspired molten spark mandalas & rotating geometric seals (Projects)
      const outer = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.06, 12, 84), primaryMat);
      const innerHex = new THREE.Mesh(new THREE.TorusGeometry(2.48, 0.035, 8, 6), secondaryMat);
      const innerHex2 = new THREE.Mesh(new THREE.TorusGeometry(2.48, 0.035, 8, 6), primaryMat);
      innerHex2.rotation.z = Math.PI / 6;

      // Segmented orbiting spark arcs
      const arcGroup = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(3.08, 0.04, 10, 24, Math.PI * 0.22),
          i % 2 === 0 ? primaryMat : secondaryMat
        );
        arc.rotation.z = (i * Math.PI * 2) / 6;
        arcGroup.add(arc);
      }

      group.add(outer, innerHex, innerHex2, arcGroup);
      rings.push(
        { object: outer, speed: [0, 0, -0.55] },
        { object: innerHex, speed: [0, 0, 0.72] },
        { object: innerHex2, speed: [0, 0, -0.68] },
        { object: arcGroup, speed: [0.18, -0.14, 0.95] }
      );
      break;
    }

    case 'lattice': {
      // Interlocking neural wireframe dodecahedron + precision tori (Skills)
      const cage = new THREE.Mesh(new THREE.IcosahedronGeometry(3.05, 1), wireMat);
      const t1 = new THREE.Mesh(new THREE.TorusGeometry(2.68, 0.042, 12, 64), primaryMat);
      const t2 = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.026, 12, 64), secondaryMat);
      t2.rotation.x = Math.PI / 3;
      group.add(cage, t1, t2);
      rings.push(
        { object: cage, speed: [0.16, 0.28, 0.1] },
        { object: t1, speed: [0, 0, -0.45] },
        { object: t2, speed: [0.38, -0.3, 0.2] }
      );
      break;
    }

    case 'crown': {
      // Solar astrolabe crown with crystalline diamond satellites (Certifications)
      const crownRing = new THREE.Mesh(new THREE.TorusGeometry(2.68, 0.05, 14, 72), primaryMat);
      const satelliteGroup = new THREE.Group();
      const octGeo = new THREE.OctahedronGeometry(0.18, 0);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const gem = new THREE.Mesh(octGeo, i % 2 === 0 ? primaryMat : secondaryMat);
        gem.position.set(Math.cos(a) * 3.02, Math.sin(a) * 3.02, 0);
        gem.rotation.z = a;
        satelliteGroup.add(gem);
      }
      const thinHalo = new THREE.Mesh(new THREE.TorusGeometry(3.02, 0.018, 10, 84), secondaryMat);
      group.add(crownRing, satelliteGroup, thinHalo);
      rings.push(
        { object: crownRing, speed: [0, 0, 0.3] },
        { object: satelliteGroup, speed: [0.12, 0.14, -0.58] },
        { object: thinHalo, speed: [-0.2, 0.25, 0.35] }
      );
      break;
    }

    case 'helix': {
      // Twisted torus knot orbital helix (Journey)
      const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(2.62, 0.036, 110, 10, 2, 3), primaryMat);
      const outerRing = new THREE.Mesh(new THREE.TorusGeometry(3.04, 0.028, 12, 84), secondaryMat);
      group.add(knot, outerRing);
      rings.push(
        { object: knot, speed: [0.14, 0.18, 0.48] },
        { object: outerRing, speed: [-0.22, 0.12, -0.34] }
      );
      break;
    }

    case 'prism': {
      // Faceted hexagonal apex prism with counter-rotating triangular chevrons (Competitions)
      const hexFrame = new THREE.Mesh(new THREE.TorusGeometry(2.68, 0.065, 6, 6), primaryMat);
      const tri1 = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.038, 6, 3), secondaryMat);
      const tri2 = new THREE.Mesh(new THREE.TorusGeometry(3.05, 0.038, 6, 3), primaryMat);
      tri2.rotation.z = Math.PI;
      group.add(hexFrame, tri1, tri2);
      rings.push(
        { object: hexFrame, speed: [0, 0, 0.42] },
        { object: tri1, speed: [0.16, 0.1, -0.62] },
        { object: tri2, speed: [-0.16, -0.1, 0.62] }
      );
      break;
    }

    case 'horizon': {
      // Relativistic tilted accretion halo + twin orbital singularities (Upcoming)
      const disc = new THREE.Mesh(new THREE.TorusGeometry(2.74, 0.055, 16, 96), primaryMat);
      const tiltedHalo = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.032, 12, 96), secondaryMat);
      tiltedHalo.rotation.x = Math.PI * 0.38;

      const orbGroup = new THREE.Group();
      const sGeo = new THREE.SphereGeometry(0.16, 16, 16);
      const s1 = new THREE.Mesh(sGeo, secondaryMat);
      const s2 = new THREE.Mesh(sGeo, primaryMat);
      s1.position.set(3.15, 0, 0);
      s2.position.set(-3.15, 0, 0);
      orbGroup.add(s1, s2);
      orbGroup.rotation.x = Math.PI * 0.38;

      group.add(disc, tiltedHalo, orbGroup);
      rings.push(
        { object: disc, speed: [0, 0, 0.36] },
        { object: tiltedHalo, speed: [0.1, 0.25, -0.45] },
        { object: orbGroup, speed: [0.1, 0.25, 0.92] }
      );
      break;
    }

    case 'beacon': {
      // Segmented quantum signal communication gate (Connect)
      const ringA = new THREE.Group();
      const ringB = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const segA = new THREE.Mesh(
          new THREE.TorusGeometry(2.65, 0.05, 10, 28, Math.PI * 0.36),
          primaryMat
        );
        segA.rotation.z = (i * Math.PI) / 2;
        ringA.add(segA);

        const segB = new THREE.Mesh(
          new THREE.TorusGeometry(3.04, 0.032, 10, 24, Math.PI * 0.28),
          secondaryMat
        );
        segB.rotation.z = (i * Math.PI) / 2 + Math.PI / 4;
        ringB.add(segB);
      }
      group.add(ringA, ringB);
      rings.push(
        { object: ringA, speed: [0, 0, 0.52] },
        { object: ringB, speed: [0.15, -0.22, -0.68] }
      );
      break;
    }

    case 'rift': {
      // Jagged asymmetric multiverse rift rings (Informal)
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.66, 0.065, 10, 72), primaryMat);
      r1.scale.set(1.08, 0.94, 1);
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(2.96, 0.042, 8, 9), secondaryMat);
      const r3 = new THREE.Mesh(new THREE.TorusGeometry(3.24, 0.025, 8, 5), primaryMat);
      r2.rotation.x = 0.3;
      r3.rotation.y = -0.35;
      group.add(r1, r2, r3);
      rings.push(
        { object: r1, speed: [0, 0, -0.64] },
        { object: r2, speed: [0.28, -0.35, 0.78] },
        { object: r3, speed: [-0.22, 0.32, -0.52] }
      );
      break;
    }

    case 'tesseract': {
      // Rotating nested wireframe hypercube containment frame (Playground — Future)
      const outerCube = new THREE.Mesh(new THREE.BoxGeometry(3.9, 3.9, 3.9), wireMat);
      const innerOct = new THREE.Mesh(new THREE.OctahedronGeometry(2.9, 0), wireMat);
      const softRing = new THREE.Mesh(new THREE.TorusGeometry(2.58, 0.03, 12, 72), primaryMat);
      group.add(outerCube, innerOct, softRing);
      rings.push(
        { object: outerCube, speed: [0.18, 0.24, 0.14] },
        { object: innerOct, speed: [-0.26, 0.19, -0.22] },
        { object: softRing, speed: [0, 0, 0.28] }
      );
      break;
    }
  }

  // 4. Gravitational Orbiting Energy Sparks / Particle Halo
  const particleCount = def.status === 'future' ? 90 : 150;
  const positions = new Float32Array(particleCount * 3);
  const colors = new Float32Array(particleCount * 3);

  for (let i = 0; i < particleCount; i++) {
    const angle = (i / particleCount) * Math.PI * 2 + Math.random() * 0.5;
    const radius = 2.45 + Math.random() * 1.45;
    const zSpread = (Math.random() - 0.5) * 1.1;

    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = Math.sin(angle) * radius;
    positions[i * 3 + 2] = zSpread;

    const c = Math.random() > 0.45 ? colorA : colorB;
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
  }

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const pMat = new THREE.PointsMaterial({
    size: 0.11,
    vertexColors: true,
    transparent: true,
    opacity: def.status === 'future' ? 0.55 : 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const particles = new THREE.Points(pGeo, pMat);
  group.add(particles);

  // 5. Invisible forgiving Raycast Hit Sphere
  const hitGeo = new THREE.SphereGeometry(3.2, 16, 16);
  const hitMat = new THREE.MeshBasicMaterial({
    visible: false,
  });
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.userData.portalId = def.id;
  group.add(hitMesh);

  return {
    def,
    group,
    hitMesh,
    vortexUniforms,
    lensingUniforms,
    rings,
    particles,
    hoverCurrent: 0,
    hoverTarget: 0,
    basePosition: new THREE.Vector3(...def.position),
    baseScale: def.scale,
  };
}
