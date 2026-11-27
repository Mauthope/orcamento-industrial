"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";

function createGlowTexture(): THREE.CanvasTexture | null {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    0,
    size / 2,
    size / 2,
    size / 2
  );
  grad.addColorStop(0, "rgba(255, 255, 255, 1)");
  grad.addColorStop(0.28, "rgba(125, 224, 255, 0.85)");
  grad.addColorStop(0.62, "rgba(37, 99, 235, 0.25)");
  grad.addColorStop(1, "rgba(37, 99, 235, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

/**
 * Fundo atmosférico Icy Daylight Executive + palco 3D sutil em Three.js
 * inspirado diretamente em C:\temp\apresentacao (AmbientStage3D + PresentationDeck).
 */
export function ExecutiveBackdrop() {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: "high-performance",
      });
    } catch {
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(
      45,
      container.clientWidth / Math.max(container.clientHeight, 1),
      0.1,
      160
    );
    camera.position.set(0.5, 0.2, 18.6);

    // Executive Studio Lighting
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x0a2463, 1.38);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.9);
    keyLight.position.set(8, 10, 12);
    scene.add(keyLight);

    const cyanLight = new THREE.PointLight(0x00d2ff, 44, 48);
    cyanLight.position.set(6, 4, 6);
    scene.add(cyanLight);

    const tealLight = new THREE.PointLight(0x2dd4bf, 36, 46);
    tealLight.position.set(-7, -4, 5);
    scene.add(tealLight);

    const cobaltLight = new THREE.PointLight(0x2563eb, 36, 48);
    cobaltLight.position.set(0, -6, 9);
    scene.add(cobaltLight);

    // Deterministic RNG (mesma constelação corporativa do modelo)
    let seed = 4219;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };

    const constellationGroup = new THREE.Group();
    scene.add(constellationGroup);

    const NODE_COUNT = 84;
    const basePositions = new Float32Array(NODE_COUNT * 3);
    const livePositions = new Float32Array(NODE_COUNT * 3);
    const nodeColors = new Float32Array(NODE_COUNT * 3);
    const nodePhases = new Float32Array(NODE_COUNT);

    const palette = [
      new THREE.Color("#00D2FF"),
      new THREE.Color("#38BDF8"),
      new THREE.Color("#60A5FA"),
      new THREE.Color("#2DD4BF"),
      new THREE.Color("#818CF8"),
    ];

    for (let i = 0; i < NODE_COUNT; i++) {
      const x = (rand() - 0.5) * 32;
      const y = (rand() - 0.5) * 19;
      const z = (rand() - 0.5) * 20 - 3;
      basePositions[i * 3] = x;
      basePositions[i * 3 + 1] = y;
      basePositions[i * 3 + 2] = z;

      livePositions[i * 3] = x;
      livePositions[i * 3 + 1] = y;
      livePositions[i * 3 + 2] = z;

      const c = palette[i % palette.length];
      nodeColors[i * 3] = c.r;
      nodeColors[i * 3 + 1] = c.g;
      nodeColors[i * 3 + 2] = c.b;
      nodePhases[i] = rand() * Math.PI * 2;
    }

    const pointsGeometry = new THREE.BufferGeometry();
    pointsGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(livePositions, 3)
    );
    pointsGeometry.setAttribute(
      "color",
      new THREE.BufferAttribute(nodeColors, 3)
    );

    const glowTexture = createGlowTexture();
    const pointsMaterial = new THREE.PointsMaterial({
      size: 0.52,
      map: glowTexture ?? undefined,
      vertexColors: true,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const pointsMesh = new THREE.Points(pointsGeometry, pointsMaterial);
    constellationGroup.add(pointsMesh);

    const edgePairs: Array<[number, number]> = [];
    const MAX_DIST = 5.4;
    for (let i = 0; i < NODE_COUNT; i++) {
      let connections = 0;
      for (let j = i + 1; j < NODE_COUNT; j++) {
        const dx = basePositions[i * 3] - basePositions[j * 3];
        const dy = basePositions[i * 3 + 1] - basePositions[j * 3 + 1];
        const dz = basePositions[i * 3 + 2] - basePositions[j * 3 + 2];
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist < MAX_DIST && connections < 3) {
          edgePairs.push([i, j]);
          connections++;
        }
      }
    }

    const linePositions = new Float32Array(edgePairs.length * 6);
    const lineGeometry = new THREE.BufferGeometry();
    lineGeometry.setAttribute(
      "position",
      new THREE.BufferAttribute(linePositions, 3)
    );
    const lineMaterial = new THREE.LineBasicMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const lineMesh = new THREE.LineSegments(lineGeometry, lineMaterial);
    constellationGroup.add(lineMesh);

    // Floating Frosted Glass Sculptures (Icy Daylight Executive)
    const sculptureGroup = new THREE.Group();
    scene.add(sculptureGroup);

    const frostedGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.14,
      metalness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.08,
      reflectivity: 0.9,
      transparent: true,
      opacity: 0.2,
    });

    const deepCobaltGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x2563eb,
      roughness: 0.18,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.1,
      transparent: true,
      opacity: 0.17,
    });

    const tealGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x2dd4bf,
      roughness: 0.16,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.12,
      transparent: true,
      opacity: 0.19,
    });

    const torusGeom = new THREE.TorusGeometry(2.35, 0.46, 32, 96);
    const torusMesh = new THREE.Mesh(torusGeom, frostedGlassMat);
    torusMesh.position.set(8.2, 3.4, -3.5);
    sculptureGroup.add(torusMesh);

    const icoGeom = new THREE.IcosahedronGeometry(1.6, 1);
    const icoMesh = new THREE.Mesh(icoGeom, deepCobaltGlassMat);
    icoMesh.position.set(-8.6, -0.5, -2.5);
    sculptureGroup.add(icoMesh);

    const wireGeom = new THREE.EdgesGeometry(icoGeom);
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x00d2ff,
      transparent: true,
      opacity: 0.28,
    });
    const icoWire = new THREE.LineSegments(wireGeom, wireMat);
    icoMesh.add(icoWire);

    const orbGeom = new THREE.SphereGeometry(1.75, 40, 40);
    const orbMesh = new THREE.Mesh(orbGeom, tealGlassMat);
    orbMesh.position.set(5.8, -3.6, -4.2);
    sculptureGroup.add(orbMesh);

    const haloGeom = new THREE.TorusGeometry(3.8, 0.032, 16, 120);
    const haloMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.26,
    });
    const haloMesh = new THREE.Mesh(haloGeom, haloMat);
    haloMesh.position.set(8.2, 3.4, -3.9);
    sculptureGroup.add(haloMesh);

    const pointer = { x: 0, y: 0, smoothX: 0, smoothY: 0 };
    const handlePointerMove = (e: PointerEvent) => {
      pointer.x = (e.clientX / Math.max(window.innerWidth, 1) - 0.5) * 2;
      pointer.y = -(e.clientY / Math.max(window.innerHeight, 1) - 0.5) * 2;
    };
    if (!prefersReducedMotion) {
      window.addEventListener("pointermove", handlePointerMove, { passive: true });
    }

    const resizeObserver = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    const updateScene = (t: number) => {
      pointer.smoothX += (pointer.x - pointer.smoothX) * 0.04;
      pointer.smoothY += (pointer.y - pointer.smoothY) * 0.04;

      const targetX = 0.5 + pointer.smoothX * 0.75;
      const targetY = 0.2 + pointer.smoothY * 0.45;
      camera.position.x += (targetX - camera.position.x) * 0.08;
      camera.position.y += (targetY - camera.position.y) * 0.08;
      camera.lookAt(pointer.smoothX * 0.2, pointer.smoothY * 0.12, -2);

      const posAttr = pointsGeometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute;
      for (let i = 0; i < NODE_COUNT; i++) {
        const phase = nodePhases[i];
        livePositions[i * 3] = basePositions[i * 3] + Math.sin(t * 0.4 + phase) * 0.22;
        livePositions[i * 3 + 1] =
          basePositions[i * 3 + 1] + Math.cos(t * 0.34 + phase) * 0.22;
        livePositions[i * 3 + 2] =
          basePositions[i * 3 + 2] + Math.sin(t * 0.28 + phase * 1.4) * 0.16;
      }
      posAttr.needsUpdate = true;

      const lineAttr = lineGeometry.getAttribute(
        "position"
      ) as THREE.BufferAttribute;
      for (let e = 0; e < edgePairs.length; e++) {
        const [a, b] = edgePairs[e];
        const idx = e * 6;
        linePositions[idx] = livePositions[a * 3];
        linePositions[idx + 1] = livePositions[a * 3 + 1];
        linePositions[idx + 2] = livePositions[a * 3 + 2];
        linePositions[idx + 3] = livePositions[b * 3];
        linePositions[idx + 4] = livePositions[b * 3 + 1];
        linePositions[idx + 5] = livePositions[b * 3 + 2];
      }
      lineAttr.needsUpdate = true;

      torusMesh.position.y = 3.4 + Math.sin(t * 0.55) * 0.35;
      torusMesh.rotation.x = t * 0.18 + 0.55;
      torusMesh.rotation.y = t * 0.22;

      haloMesh.position.copy(torusMesh.position);
      haloMesh.position.z -= 0.4;
      haloMesh.rotation.x = -t * 0.14 + 1.1;
      haloMesh.rotation.y = t * 0.16;

      icoMesh.position.y = -0.5 + Math.cos(t * 0.5) * 0.36;
      icoMesh.rotation.x = t * 0.15;
      icoMesh.rotation.y = -t * 0.2;

      orbMesh.position.y = -3.6 + Math.sin(t * 0.45 + 1.2) * 0.38;

      constellationGroup.rotation.y = pointer.smoothX * 0.05;
      constellationGroup.rotation.x = -pointer.smoothY * 0.035;

      renderer.render(scene, camera);
    };

    let animId = 0;
    const clock = new THREE.Clock();

    if (prefersReducedMotion) {
      updateScene(0);
    } else {
      const animate = () => {
        animId = window.requestAnimationFrame(animate);
        if (document.visibilityState === "hidden") return;
        updateScene(clock.getElapsedTime());
      };
      animate();
    }

    return () => {
      if (animId) window.cancelAnimationFrame(animId);
      window.removeEventListener("pointermove", handlePointerMove);
      resizeObserver.disconnect();

      pointsGeometry.dispose();
      pointsMaterial.dispose();
      glowTexture?.dispose();
      lineGeometry.dispose();
      lineMaterial.dispose();
      torusGeom.dispose();
      icoGeom.dispose();
      wireGeom.dispose();
      wireMat.dispose();
      orbGeom.dispose();
      haloGeom.dispose();
      haloMat.dispose();
      frostedGlassMat.dispose();
      deepCobaltGlassMat.dispose();
      tealGlassMat.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0"
        style={{
          background:
            "radial-gradient(circle at 14% 18%, rgba(56,189,248,0.22) 0%, transparent 42%), radial-gradient(circle at 86% 80%, rgba(45,212,191,0.22) 0%, transparent 44%), radial-gradient(circle at 52% 46%, #F8FBFF 0%, #E6EFFC 100%)",
        }}
      />
      <div
        ref={containerRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[1] overflow-hidden"
      />
    </>
  );
}
