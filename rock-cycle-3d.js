
import * as THREE from './three.module.js';

(() => {
  const mount = document.getElementById('rockcycle-3d-stage');
  if (!mount) return;

  const fallback = document.getElementById('rockcycle-3d-fallback');
  const fallbackSvg = document.getElementById('rockcycle-2d-fallback');
  const reducedMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stageData = [
    { short:'ALTÉRATION', title:'Altération et érosion', tag:'ROCHE SOURCE', caption:'La roche affleure, se fissure et libère des fragments', text:'L’eau, le gel, l’air et les réactions chimiques désagrègent les roches. Les fragments et les grains minéraux peuvent ensuite être emportés.' },
    { short:'TRANSPORT', title:'Transport des sédiments', tag:'LES GRAINS VOYAGENT', caption:'L’eau et le vent transportent les particules', text:'Les rivières, les glaciers, le vent ou la gravité déplacent les débris. Les particules sont triées selon leur taille et l’énergie du transport.' },
    { short:'SÉDIMENTATION', title:'Dépôt et accumulation', tag:'DÉPÔT EN COUCHES', caption:'Les sédiments s’accumulent dans un bassin', text:'Quand le transport ralentit, les particules se déposent dans un lac, une mer ou un bassin. Des dépôts successifs forment des couches.' },
    { short:'DIAGENÈSE', title:'Enfouissement et diagenèse', tag:'ROCHE SÉDIMENTAIRE', caption:'Les grains se compactent et se cimentent', text:'Avec l’enfouissement, le poids des couches compacte les sédiments. Des minéraux précipitent entre les grains et les cimentent : le dépôt devient une roche sédimentaire.' },
    { short:'MÉTAMORPHISME', title:'Transformation à l’état solide', tag:'ROCHE MÉTAMORPHIQUE', caption:'Pression et température transforment les minéraux sans fusion', text:'En profondeur, l’augmentation de la pression et de la température réorganise les minéraux. La roche reste solide : elle peut devenir un schiste ou un gneiss.' },
    { short:'FUSION', title:'Formation du magma', tag:'MATIÈRE EN FUSION', caption:'Une partie de la roche fond et produit du magma', text:'Si les conditions de température et de pression le permettent, une partie des roches fond. Le magma, moins dense que les roches voisines, peut remonter.' },
    { short:'CRISTALLISATION', title:'Refroidissement et cristallisation', tag:'ROCHE MAGMATIQUE', caption:'Le magma refroidit et les cristaux se forment', text:'En profondeur, le refroidissement lent donne le temps aux cristaux de grandir (granite, gabbro). En surface, le refroidissement rapide produit de petits cristaux (basalte).' },
    { short:'SOULÈVEMENT', title:'Soulèvement et nouvelle érosion', tag:'RECYCLAGE GÉOLOGIQUE', caption:'Les mouvements tectoniques ramènent certaines roches à l’affleurement', text:'Les mouvements tectoniques peuvent soulever les roches. L’érosion les expose à nouveau : elles peuvent alors être altérées. Toutes les roches ne suivent pas le même parcours.' }
  ];

  const ui = {
    play: document.getElementById('rockcycle-play'),
    reset: document.getElementById('rockcycle-reset-view'),
    timeline: document.getElementById('rockcycle-timeline'),
    number: document.getElementById('rockcycle-stage-number'),
    live: document.getElementById('rockcycle-live-status'),
    caption: document.getElementById('rockcycle-scene-caption'),
    progress: document.getElementById('rockcycle-progress-label'),
    process: document.getElementById('rockcycle-process-label'),
    index: document.getElementById('rockcycle-explanation-index'),
    title: document.getElementById('rockcycle-explanation-title'),
    text: document.getElementById('rockcycle-explanation-text'),
    tag: document.getElementById('rockcycle-explanation-tag'),
    buttons: Array.from(document.querySelectorAll('.rockcycle-stage-button'))
  };

  let renderer;
  let scene;
  let camera;
  let animationId = 0;
  let playing = !reducedMotion;
  let currentStage = 0;
  let stageProgress = 0;
  let stageElapsed = 0;
  let elapsed = 0;
  let dragging = false;
  let pointerX = 0;
  let pointerY = 0;
  let theta = 0.64;
  let phi = 1.13;
  let radius = 35;
  const defaultCamera = { theta: 0.64, phi: 1.13, radius: 35 };
  const target = new THREE.Vector3(0, 0.4, 0);
  const stageDuration = 7.2;
  const clock = new THREE.Clock();

  function noiseTexture() {
    const size = 128;
    const data = new Uint8Array(size * size * 4);
    let seed = 1729;
    for (let i = 0; i < size * size; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const n = 115 + (seed % 105);
      const p = i * 4;
      data[p] = n;
      data[p + 1] = n;
      data[p + 2] = n;
      data[p + 3] = 255;
    }
    const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3, 2);
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  const grainTexture = noiseTexture();

  function standard(color, roughness, extra) {
    return new THREE.MeshStandardMaterial(Object.assign({
      color: color,
      roughness: roughness,
      bumpMap: grainTexture,
      bumpScale: 0.055
    }, extra || {}));
  }

  const materials = {
    deepRock: standard(0x4c5550, 0.98),
    mountain: standard(0x7d7a70, 0.97),
    mountainLight: standard(0x969184, 0.98),
    mountainDark: standard(0x535953, 1),
    snow: standard(0xd8ded5, 0.88, { bumpScale: 0.018 }),
    topsoil: standard(0x5c4230, 1),
    topsoilLight: standard(0x856347, 1),
    sand: standard(0xc8aa79, 0.94),
    gravel: standard(0xa58a67, 1),
    green: standard(0x557657, 0.96, { bumpScale: 0.015 }),
    river: new THREE.MeshPhysicalMaterial({ color: 0x57b8c5, roughness: 0.2, metalness: 0.02, clearcoat: 0.8, transparent: true, opacity: 0.92 }),
    water: new THREE.MeshPhysicalMaterial({ color: 0x57b8c5, roughness: 0.16, metalness: 0.05, clearcoat: 0.8, transparent: true, opacity: 0.38, depthWrite: false }),
    pebble: standard(0xd7bd91, 0.92),
    cement: standard(0xe4d4ab, 0.56, { metalness: 0.04, bumpScale: 0.012 })
  };

  function addMesh(geometry, material, parent, x, y, z) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x || 0, y || 0, z || 0);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    (parent || scene).add(mesh);
    return mesh;
  }

  function extrudedPolygon(points, material, depth, z, parent) {
    const shape = new THREE.Shape();
    shape.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) shape.lineTo(points[i][0], points[i][1]);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, { depth: depth, bevelEnabled: false, curveSegments: 3, steps: 1 });
    geometry.computeVertexNormals();
    const mesh = addMesh(geometry, material, parent, 0, 0, z);
    return mesh;
  }

  function line(points, color, opacity, parent, width) {
    const geometry = new THREE.BufferGeometry().setFromPoints(points.map(function (p) {
      return new THREE.Vector3(p[0], p[1], p[2]);
    }));
    const material = new THREE.LineBasicMaterial({ color: color, transparent: opacity < 1, opacity: opacity, linewidth: width || 1 });
    const object = new THREE.Line(geometry, material);
    (parent || scene).add(object);
    return object;
  }

  function addConifer(x, y, z, scale) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035 * scale, 0.06 * scale, 0.42 * scale, 6), standard(0x654a35, 1));
    trunk.position.y = 0.21 * scale;
    group.add(trunk);
    const leavesMat = standard(0x315e4a, 0.98, { bumpScale: 0.01 });
    const lower = new THREE.Mesh(new THREE.ConeGeometry(0.34 * scale, 0.78 * scale, 7), leavesMat);
    lower.position.y = 0.68 * scale;
    lower.castShadow = true;
    group.add(lower);
    const upper = new THREE.Mesh(new THREE.ConeGeometry(0.25 * scale, 0.64 * scale, 7), standard(0x477354, 0.98, { bumpScale: 0.01 }));
    upper.position.y = 1.12 * scale;
    upper.castShadow = true;
    group.add(upper);
    scene.add(group);
  }

  function arrowGroup(direction, positions, color, length) {
    const group = new THREE.Group();
    positions.forEach(function (p) {
      const arrow = new THREE.ArrowHelper(direction, new THREE.Vector3(p[0], p[1], p[2]), length, color, 0.34, 0.2);
      arrow.line.material.transparent = true;
      arrow.line.material.opacity = 0.82;
      arrow.cone.material.transparent = true;
      arrow.cone.material.opacity = 0.9;
      group.add(arrow);
    });
    group.visible = false;
    scene.add(group);
    return group;
  }

  function initialiseScene() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xa8c6c9);
    scene.fog = new THREE.Fog(0xa8c6c9, 29, 66);

    camera = new THREE.PerspectiveCamera(36, 1, 0.1, 120);
    camera.position.set(24, 17, 29);

    const hemi = new THREE.HemisphereLight(0xe6f4f0, 0x5d4a39, 2.05);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xffedcf, 3.1);
    sun.position.set(-11, 17, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -22;
    sun.shadow.camera.right = 22;
    sun.shadow.camera.top = 18;
    sun.shadow.camera.bottom = -18;
    sun.shadow.bias = -0.00015;
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xa6d7dc, 1.1);
    fill.position.set(12, 8, -9);
    scene.add(fill);
    const warm = new THREE.PointLight(0xffb77d, 60, 28, 2);
    warm.position.set(7, -3.4, 5);
    scene.add(warm);

    const ground = addMesh(new THREE.PlaneGeometry(120, 120), standard(0x526557, 1), scene, 0, -6.85, 0);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;

    const distantA = extrudedPolygon([
      [-19, -1.8], [-16, 1.5], [-13, 0.2], [-10, 2.0], [-7, -0.4], [-4, 1.0], [-1, -1.8], [-1, -7], [-19, -7]
    ], standard(0x78918a, 1, { bumpScale: 0.01 }), 0.18, -8.5, scene);
    distantA.castShadow = false;
    const distantB = extrudedPolygon([
      [2, -1.3], [5, 1.2], [8, -0.2], [11, 1.7], [15, -0.4], [18, 0.9], [20, -1.5], [20, -7], [2, -7]
    ], standard(0x8b9b8e, 1, { bumpScale: 0.01 }), 0.18, -9.0, scene);
    distantB.castShadow = false;

    const block = addMesh(new THREE.BoxGeometry(24.5, 8.2, 4.2), materials.deepRock, scene, 0, -2.55, 0);
    block.castShadow = true;

    extrudedPolygon([
      [-12.2, 1.55], [-10.7, 2.05], [-9.55, 4.55], [-8.75, 6.8], [-8.25, 7.85],
      [-7.75, 6.15], [-6.65, 3.85], [-5.25, 2.7], [-3.9, 2.15], [-2.7, 1.55],
      [-2.7, -6.72], [-12.2, -6.72]
    ], materials.mountain, 4.18, -2.08, scene);

    extrudedPolygon([
      [-9.35, 4.1], [-8.76, 6.65], [-8.25, 7.8], [-7.78, 6.15], [-7.3, 5.0],
      [-8.0, 5.55], [-8.48, 5.42], [-8.92, 4.75]
    ], materials.snow, 4.20, -2.07, scene);

    extrudedPolygon([
      [-12, 1.52], [-10.4, 1.94], [-9.7, 3.45], [-9.1, 4.3], [-8.75, 5.1],
      [-8.0, 4.45], [-7.15, 2.75], [-5.7, 2.25], [-3.9, 1.95], [-2.7, 1.55],
      [-2.7, -6.7], [-12, -6.7]
    ], materials.mountainDark, 0.045, 2.115, scene);

    extrudedPolygon([
      [-8.95, 4.45], [-8.6, 5.8], [-8.25, 6.62], [-7.95, 5.25], [-7.48, 4.35],
      [-8.12, 4.72], [-8.48, 4.6]
    ], materials.mountainLight, 0.05, 2.17, scene);

    extrudedPolygon([
      [-3.05, 1.62], [-2.3, 1.58], [-1.4, 1.48], [-0.3, 1.4], [1.0, 1.48], [2.4, 1.5],
      [2.4, -6.65], [-3.05, -6.65]
    ], materials.topsoil, 4.12, -2.05, scene);

    extrudedPolygon([
      [-3.05, 1.67], [-2.1, 1.65], [-1.1, 1.58], [0.2, 1.56], [1.1, 1.6], [2.4, 1.57],
      [2.4, 1.34], [-3.05, 1.4]
    ], materials.green, 4.15, -2.05, scene);

    const layersGroup = new THREE.Group();
    scene.add(layersGroup);
    const layerColors = [0xcdb184, 0xb58a63, 0xa97759, 0x91644f, 0x79564a, 0x624b45];
    const layerMaterials = layerColors.map(function (color, i) {
      return standard(color, 0.94, { bumpScale: 0.035 + i * 0.003, side: THREE.DoubleSide });
    });

    for (let i = 0; i < layerColors.length; i++) {
      const top = 1.47 - i * 0.59;
      const bottom = top - 0.55;
      const points = [];
      for (let x = 1.5; x <= 12.02; x += 0.32) {
        points.push([x, top + Math.sin(x * 0.82 + i * 0.72) * 0.055 + Math.sin(x * 1.8) * 0.018]);
      }
      for (let x = 12.02; x >= 1.48; x -= 0.32) {
        points.push([x, bottom + Math.sin(x * 0.78 + i * 0.81) * 0.05 + Math.sin(x * 1.55) * 0.018]);
      }
      const layer = extrudedPolygon(points, layerMaterials[i], 0.19, 2.045 + i * 0.002, layersGroup);
      layer.castShadow = false;
      layer.receiveShadow = true;
    }

    const beach = extrudedPolygon([
      [1.9, 1.54], [2.8, 1.62], [3.7, 1.56], [4.25, 1.42], [4.25, 1.18],
      [3.3, 1.2], [2.5, 1.28], [1.9, 1.31]
    ], materials.sand, 0.1, 2.245, scene);
    beach.castShadow = false;

    const seaGeometry = new THREE.BoxGeometry(9.8, 0.55, 3.9);
    const sea = addMesh(seaGeometry, materials.water, scene, 7.0, 1.93, 0.15);
    sea.castShadow = false;
    const seaSurfaceMat = new THREE.MeshStandardMaterial({ color: 0xa4d9d4, roughness: 0.26, transparent: true, opacity: 0.62, metalness: 0.04 });
    for (let i = 0; i < 4; i++) {
      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(3.0 + i * 0.18, 2.24 + i * 0.055, 2.2),
        new THREE.Vector3(5.5, 2.24 + i * 0.055, 2.2),
        new THREE.Vector3(8.2, 2.24 + i * 0.055, 2.2),
        new THREE.Vector3(11.9, 2.24 + i * 0.055, 2.2)
      ]);
      addMesh(new THREE.TubeGeometry(curve, 32, 0.012, 5, false), seaSurfaceMat, scene, 0, 0, 0).castShadow = false;
    }

    const riverCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5.35, 2.6, 2.28),
      new THREE.Vector3(-4.2, 2.0, 2.29),
      new THREE.Vector3(-2.95, 1.72, 2.31),
      new THREE.Vector3(-1.3, 1.77, 2.32),
      new THREE.Vector3(0.1, 1.91, 2.32),
      new THREE.Vector3(1.7, 2.05, 2.32),
      new THREE.Vector3(3.3, 2.11, 2.28)
    ]);
    const riverMesh = addMesh(new THREE.TubeGeometry(riverCurve, 120, 0.105, 10, false), materials.river, scene, 0, 0, 0);
    riverMesh.castShadow = false;

    const riverHighlight = new THREE.MeshStandardMaterial({ color: 0xc3eeeb, roughness: 0.24, transparent: true, opacity: 0.78 });
    const riverHighlightCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-5.1, 2.64, 2.39),
      new THREE.Vector3(-4.1, 2.05, 2.4),
      new THREE.Vector3(-2.8, 1.8, 2.42),
      new THREE.Vector3(-1.1, 1.84, 2.43),
      new THREE.Vector3(0.25, 1.98, 2.43),
      new THREE.Vector3(1.8, 2.12, 2.43),
      new THREE.Vector3(3.15, 2.17, 2.39)
    ]);
    addMesh(new THREE.TubeGeometry(riverHighlightCurve, 100, 0.018, 6, false), riverHighlight, scene, 0, 0, 0).castShadow = false;

    const riverPebbles = [];
    const pebbleMaterials = [
      standard(0xd7c29e, 0.85),
      standard(0x8e8678, 0.96),
      standard(0xc6a47b, 0.92),
      standard(0x6d736d, 0.96)
    ];
    for (let i = 0; i < 24; i++) {
      const geometry = new THREE.IcosahedronGeometry(0.075 + (i % 5) * 0.018, 1);
      const pebble = addMesh(geometry, pebbleMaterials[i % pebbleMaterials.length], scene, 0, 0, 0);
      pebble.userData.offset = i / 24;
      pebble.userData.speed = 0.035 + (i % 5) * 0.004;
      pebble.rotation.set(i * 0.7, i * 0.4, i * 0.3);
      riverPebbles.push(pebble);
    }

    const mountainDebris = [];
    for (let i = 0; i < 30; i++) {
      const size = 0.07 + (i % 4) * 0.035;
      const piece = addMesh(new THREE.DodecahedronGeometry(size, 0), i % 2 ? materials.mountainLight : materials.gravel, scene,
        -3.2 + ((i * 13) % 17) / 17 * 2.3,
        1.65 + ((i * 11) % 23) / 23 * 1.5,
        2.28 + ((i % 4) * 0.035));
      piece.rotation.set(i * 0.4, i * 0.3, i * 0.17);
      piece.userData.baseY = piece.position.y;
      piece.userData.baseX = piece.position.x;
      mountainDebris.push(piece);
    }

    const sedimentGroup = new THREE.Group();
    scene.add(sedimentGroup);
    let seed = 48271;
    function random() {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    }
    for (let i = 0; i < 110; i++) {
      const layerIndex = i % 6;
      const x = 1.8 + random() * 9.8;
      const y = 1.37 - layerIndex * 0.59 - random() * 0.42;
      const size = 0.022 + random() * 0.045;
      const grain = addMesh(new THREE.IcosahedronGeometry(size, 0), pebbleMaterials[i % pebbleMaterials.length], sedimentGroup, x, y, 2.27 + random() * 0.05);
      grain.rotation.set(random() * 2, random() * 2, random() * 2);
      grain.userData.baseY = y;
      grain.userData.offset = random();
    }

    const crystalGroup = new THREE.Group();
    scene.add(crystalGroup);
    for (let i = 0; i < 26; i++) {
      const x = 2.1 + random() * 9.4;
      const y = -0.2 - random() * 2.7;
      const crystal = addMesh(new THREE.OctahedronGeometry(0.075 + random() * 0.045, 0), materials.cement, crystalGroup, x, y, 2.31);
      crystal.rotation.set(random(), random(), random());
    }
    crystalGroup.visible = false;

    const pressureArrows = arrowGroup(new THREE.Vector3(0, -1, 0), [
      [4.4, 3.0, 2.55], [6.8, 3.0, 2.55], [9.4, 3.0, 2.55]
    ], 0xf2da9c, 1.2);
    const upliftArrows = arrowGroup(new THREE.Vector3(0, 1, 0), [
      [8.6, -0.55, 2.62], [10.3, -0.55, 2.62]
    ], 0x9de0c5, 1.25);

    const faultLine = line([
      [8.1, -2.6, 2.42], [8.45, -1.7, 2.42], [8.65, -0.7, 2.42],
      [8.92, 0.2, 2.42], [9.05, 1.2, 2.42]
    ], 0x53463e, 0.95, scene, 2);

    for (let i = 0; i < 12; i++) {
      const x = -2.55 + i * 0.35;
      const y = 1.57 + Math.sin(i * 0.45) * 0.025;
      addConifer(x, y, 2.38, 0.42 + (i % 3) * 0.07);
    }

    const roots = new THREE.Group();
    scene.add(roots);
    for (let i = 0; i < 5; i++) {
      const x = -1.9 + i * 0.75;
      const base = new THREE.Vector3(x, 1.37, 2.27);
      const rootPoints = [
        base,
        new THREE.Vector3(x - 0.08, 0.76, 2.28),
        new THREE.Vector3(x + 0.1, 0.18, 2.28),
        new THREE.Vector3(x - 0.14, -0.35, 2.28)
      ];
      line(rootPoints.map(function (p) { return [p.x, p.y, p.z]; }), 0xc5a77d, 0.72, roots, 1);
    }

    const rainPositions = new Float32Array(140 * 6);
    const rainGeometry = new THREE.BufferGeometry();
    rainGeometry.setAttribute('position', new THREE.BufferAttribute(rainPositions, 3));
    const rainMaterial = new THREE.LineBasicMaterial({ color: 0x9bdbe7, transparent: true, opacity: 0.66 });
    const rain = new THREE.LineSegments(rainGeometry, rainMaterial);
    rain.frustumCulled = false;
    scene.add(rain);

    function updateRain(time, intensity) {
      const attribute = rain.geometry.attributes.position;
      for (let i = 0; i < 140; i++) {
        const x = -12 + (i * 37 % 240) / 10;
        const y = 3 + ((i * 61 / 140 + time * 0.75) % 6) * 0.72;
        const z = 2.9 + (i % 4) * 0.04;
        const p = i * 6;
        attribute.array[p] = x;
        attribute.array[p + 1] = y;
        attribute.array[p + 2] = z;
        attribute.array[p + 3] = x - 0.1;
        attribute.array[p + 4] = y - 0.34;
        attribute.array[p + 5] = z;
      }
      attribute.needsUpdate = true;
      rain.visible = intensity > 0.01;
      rain.material.opacity = 0.62 * intensity;
    }

    function amountFor(index) {
      if (currentStage > index) return 1;
      if (currentStage === index) return stageProgress;
      return 0;
    }

    function updateScene(time) {
      const weathering = amountFor(0);
      const transport = amountFor(1);
      const deposition = amountFor(2);
      const compaction = amountFor(3);
      const metamorphism = amountFor(4);\n      const melting = amountFor(5);\n      const crystallisation = amountFor(6);\n      const exhumation = amountFor(7);

      updateRain(time, currentStage === 0 ? 0.22 + weathering * 0.78 : 0);
      mountainDebris.forEach(function (piece, i) {
        const drift = currentStage === 0 ? weathering : 1;
        piece.position.x = piece.userData.baseX + Math.sin(time * 1.3 + i) * 0.025 * drift;
        piece.position.y = piece.userData.baseY - Math.max(0, weathering - 0.35) * ((i % 5) * 0.045) + Math.sin(time * 1.7 + i) * 0.018;
        piece.rotation.y += 0.0015 * (currentStage === 0 ? 1 : 0.25);
        piece.visible = currentStage === 0 || currentStage === 1;
      });

      riverPebbles.forEach(function (pebble) {
        const progress = (time * pebble.userData.speed + pebble.userData.offset) % 1;
        const point = riverCurve.getPointAt(progress);
        pebble.position.copy(point);
        pebble.position.y += 0.045 * Math.sin(time * 2 + pebble.userData.offset * 8);
        pebble.visible = currentStage >= 1 && currentStage <= 2;
      });

      sedimentGroup.visible = deposition > 0.035;
      sedimentGroup.children.forEach(function (grain, i) {
        grain.position.y = grain.userData.baseY - deposition * (0.16 + grain.userData.offset * 0.13);
      });

      layersGroup.scale.y = 1 - compaction * 0.065;
      layersGroup.rotation.z = exhumation * 0.105;
      layersGroup.position.y = -compaction * 0.12 + exhumation * 0.5;

      sea.material.opacity = 0.38 * (1 - exhumation * 0.76);
      sea.visible = exhumation < 0.99;
      seaSurfaceMat.opacity = 0.62 * (1 - exhumation * 0.8);
      pressureArrows.visible = currentStage === 3;
      upliftArrows.visible = currentStage === 4;
      pressureArrows.children.forEach(function (arrow) {
        arrow.line.material.opacity = 0.28 + compaction * 0.65;
        arrow.cone.material.opacity = 0.35 + compaction * 0.58;
      });
      upliftArrows.children.forEach(function (arrow) {
        arrow.line.material.opacity = 0.25 + exhumation * 0.7;
        arrow.cone.material.opacity = 0.3 + exhumation * 0.65;
      });
      crystalGroup.visible = compaction > 0.25;
      crystalGroup.children.forEach(function (crystal, i) {
        crystal.scale.setScalar(0.2 + compaction * 0.8 + Math.sin(time * 1.5 + i) * 0.035);
      });
      faultLine.material.opacity = 0.35 + exhumation * 0.6;\n      if (metamorphicBand) { metamorphicBand.visible = currentStage >= 4; metamorphicBand.material.opacity = 0.25 + metamorphism * 0.7; }\n      if (magmaBody) { magmaBody.visible = currentStage >= 5; magmaBody.material.opacity = 0.15 + melting * 0.82; magmaBody.scale.set(1 + Math.sin(time * 1.8) * 0.025 * melting, 1 + Math.sin(time * 1.8) * 0.025 * melting, 1); }\n      if (igneousDike) { igneousDike.visible = currentStage >= 6; igneousDike.material.opacity = 0.2 + crystallisation * 0.75; }
    }

    function updateCamera() {
      const x = target.x + radius * Math.sin(phi) * Math.sin(theta);
      const y = target.y + radius * Math.cos(phi);
      const z = target.z + radius * Math.sin(phi) * Math.cos(theta);
      camera.position.set(x, y, z);
      camera.lookAt(target);
    }

    function renderUI() {
      const data = stageData[currentStage];
      const index = String(currentStage + 1).padStart(2, '0');
      ui.number.textContent = index + ' / 08 — ' + data.short;
      ui.progress.textContent = 'ÉTAPE ' + (currentStage + 1) + ' SUR 8';
      ui.process.textContent = data.title;
      ui.caption.textContent = data.caption;
      ui.index.textContent = index;
      ui.title.textContent = data.title;
      ui.text.textContent = data.text;
      ui.tag.textContent = data.tag;
      ui.live.innerHTML = '<i></i> ' + (playing ? 'ANIMATION EN COURS' : 'ANIMATION EN PAUSE');
      ui.play.textContent = playing ? 'Ⅱ Pause' : (currentStage === 7 && stageProgress >= 1 ? '↻ Recommencer' : '▶ Reprendre');
      ui.timeline.value = String(currentStage + stageProgress);
      ui.buttons.forEach(function (button, i) {
        const active = i === currentStage;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    function setStage(index, shouldPlay) {
      currentStage = Math.max(0, Math.min(7, Math.round(index)));
      stageElapsed = 0;
      stageProgress = 0;
      playing = Boolean(shouldPlay);
      renderUI();
      updateScene(elapsed);
    }

    function onPlay() {
      if (currentStage === 7 && stageProgress >= 1) {
        currentStage = 0;
        stageElapsed = 0;
        stageProgress = 0;
        playing = true;
      } else {
        playing = !playing;
      }
      renderUI();
    }

    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.8));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.setAttribute('aria-hidden', 'true');
      mount.insertBefore(renderer.domElement, mount.firstChild);
      initialiseScene();
    } catch (error) {
      if (renderer && renderer.domElement) renderer.domElement.style.display = 'none';
      if (fallbackSvg) fallbackSvg.hidden = false;
      if (fallback) fallback.hidden = false;
      if (ui.live) ui.live.textContent = 'MODE TEXTE';
      return;
    }

    function resize() {
      const width = Math.max(280, mount.clientWidth);
      const height = Math.max(320, mount.clientHeight);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
    }

    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null;
    if (resizeObserver) resizeObserver.observe(mount);
    window.addEventListener('resize', resize, { passive: true });
    resize();

    mount.addEventListener('pointerdown', function (event) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      dragging = true;
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (mount.setPointerCapture) mount.setPointerCapture(event.pointerId);
    });
    mount.addEventListener('pointermove', function (event) {
      if (!dragging) return;
      const dx = event.clientX - pointerX;
      const dy = event.clientY - pointerY;
      pointerX = event.clientX;
      pointerY = event.clientY;
      theta -= dx * 0.006;
      phi = Math.max(0.52, Math.min(1.42, phi - dy * 0.0045));
      updateCamera();
    });
    function stopDrag() { dragging = false; }
    mount.addEventListener('pointerup', stopDrag);
    mount.addEventListener('pointercancel', stopDrag);
    mount.addEventListener('lostpointercapture', stopDrag);
    mount.addEventListener('wheel', function (event) {
      event.preventDefault();
      radius = Math.max(25, Math.min(48, radius + event.deltaY * 0.018));
      updateCamera();
    }, { passive: false });

    ui.buttons.forEach(function (button) {
      button.addEventListener('click', function () {
        setStage(Number(button.dataset.stage), false);
      });
    });
    ui.timeline.addEventListener('input', function () {
      const value = Number(ui.timeline.value);
      setStage(Math.round(value), false);
    });
    ui.play.addEventListener('click', onPlay);
    ui.reset.addEventListener('click', function () {
      theta = defaultCamera.theta;
      phi = defaultCamera.phi;
      radius = defaultCamera.radius;
      updateCamera();
    });

    updateCamera();
    renderUI();
    updateScene(0);

    function animate() {
      animationId = requestAnimationFrame(animate);
      const delta = Math.min(clock.getDelta(), 0.045);
      elapsed += delta;
      if (playing) {
        stageElapsed += delta;
        stageProgress = Math.min(1, stageElapsed / stageDuration);
        if (stageElapsed >= stageDuration) {
          if (currentStage < 7) {
            currentStage += 1;
            stageElapsed = 0;
            stageProgress = 0;
          } else {
            stageElapsed = stageDuration;
            stageProgress = 1;
            playing = false;
          }
        }
        renderUI();
      }
      if (!dragging && !reducedMotion) {
        theta += delta * 0.009;
        updateCamera();
      }
      updateScene(elapsed);
      renderer.render(scene, camera);
      if (fallbackSvg && !fallbackSvg.hidden) fallbackSvg.hidden = true;
    }

    animate();

    window.addEventListener('pagehide', function () {
      if (animationId) cancelAnimationFrame(animationId);
      if (resizeObserver) resizeObserver.disconnect();
      renderer.dispose();
    }, { once: true });
  }
})();
    const metamorphicBand = addMesh(new THREE.BoxGeometry(5.4, 0.48, 0.16), standard(0x9a6f75, 0.9, { transparent:true, opacity:0.85 }), scene, -4.7, -4.9, 2.5);
    metamorphicBand.rotation.z = -0.12;
    metamorphicBand.visible = false;
    const magmaBody = addMesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshPhysicalMaterial({ color:0xf06a32, emissive:0xc43b12, emissiveIntensity:1.1, roughness:0.34, transparent:true, opacity:0.9 }), scene, -3.1, -5.3, 2.35);
    magmaBody.scale.set(2.5, 0.85, 0.42);
    magmaBody.visible = false;
    const igneousDike = addMesh(new THREE.BoxGeometry(0.42, 3.2, 0.22), new THREE.MeshStandardMaterial({ color:0x9d5540, emissive:0x612313, emissiveIntensity:0.45, transparent:true, opacity:0.9 }), scene, -3.3, -2.4, 2.55);
    igneousDike.rotation.z = -0.12;
    igneousDike.visible = false;

