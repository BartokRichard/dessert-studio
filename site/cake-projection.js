import * as THREE from "./vendor/three.module.js";

// The original photograph is registered onto volumetric surfaces, including its decoration.
// Only the faces hidden in the photograph need reconstructed material.
const instances = new Map(),
  sources = new Map();
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = THREE.MathUtils.clamp,
  mix = THREE.MathUtils.lerp,
  SIZE = 4;
const recipes = {
  chocolate: {
    guides: [
      [
        [0, 0.322],
        [0.07, 0.326],
        [0.25, 0.353],
        [0.5, 0.401],
        [0.75, 0.466],
        [0.95, 0.541],
        [1, 0.562],
      ],
      [
        [0, 0.335],
        [0.07, 0.342],
        [0.25, 0.368],
        [0.5, 0.417],
        [0.75, 0.482],
        [0.95, 0.558],
        [1, 0.577],
      ],
      [
        [0, 0.403],
        [0.07, 0.419],
        [0.25, 0.461],
        [0.5, 0.521],
        [0.75, 0.593],
        [0.95, 0.651],
        [1, 0.67],
      ],
      [
        [0, 0.508],
        [0.07, 0.522],
        [0.25, 0.572],
        [0.5, 0.634],
        [0.75, 0.695],
        [0.95, 0.747],
        [1, 0.765],
      ],
      // Calibrated mousse/crumb seam. The sponge's dark pores are not layer edges.
      [
        [0, 0.598],
        [0.07, 0.603],
        [0.15, 0.632],
        [0.25, 0.649],
        [0.4, 0.677],
        [0.5, 0.684],
        [0.6, 0.699],
        [0.75, 0.732],
        [0.85, 0.751],
        [0.93, 0.776],
        [1, 0.8],
      ],
    ],
    edges: [0, 1, -1, -1, 0],
    roughness: [0.3, 0.82, 0.86, 0.9, 0.98],
    crumb: [false, false, false, false, true],
  },
  pistachio: {
    guides: [
      [
        [0, 0.278],
        [0.25, 0.317],
        [0.5, 0.376],
        [0.75, 0.444],
        [1, 0.513],
      ],
      [
        [0, 0.36],
        [0.07, 0.376],
        [0.1, 0.387],
        [0.25, 0.408],
        [0.5, 0.468],
        [0.75, 0.552],
        [0.9, 0.615],
        [1, 0.65],
      ],
      [
        [0, 0.52],
        [0.07, 0.576],
        [0.1, 0.549],
        [0.25, 0.55],
        [0.5, 0.665],
        [0.75, 0.713],
        [0.9, 0.774],
        [1, 0.81],
      ],
      [
        [0, 0.63],
        [0.1, 0.636],
        [0.25, 0.662],
        [0.5, 0.719],
        [0.75, 0.786],
        [0.9, 0.831],
        [1, 0.855],
      ],
    ],
    edges: [0, -1, 1, -1],
    roughness: [0.82, 0.96, 0.83, 0.98],
    crumb: [false, true, false, true],
  },
  raspberry: {
    guides: [
      [
        [0, 0.38],
        [0.25, 0.431],
        [0.5, 0.484],
        [0.75, 0.536],
        [1, 0.582],
      ],
      [
        [0, 0.408],
        [0.07, 0.418],
        [0.25, 0.439],
        [0.5, 0.489],
        [0.75, 0.545],
        [0.95, 0.592],
        [1, 0.605],
      ],
      [
        [0, 0.581],
        [0.07, 0.596],
        [0.25, 0.638],
        [0.5, 0.71],
        [0.75, 0.774],
        [0.95, 0.79],
        [1, 0.8],
      ],
    ],
    edges: [0, 1, -1],
    roughness: [0.3, 0.85, 0.98],
    crumb: [false, false, true],
  },
};
function interpolate(points, x) {
  let i = 1;
  while (i < points.length - 1 && x > points[i][0]) i++;
  const [ax, ay] = points[i - 1],
    [bx, by] = points[i];
  return mix(ay, by, clamp((x - ax) / (bx - ax), 0, 1));
}
function atColumn(values, source, x) {
  const column = clamp(x * source.w, 0, source.w - 1),
    lo = Math.floor(column);
  return mix(values[lo], values[Math.min(lo + 1, source.w - 1)], column - lo);
}
// Track local cream/sponge boundaries; continuity prevents a crumb attracting the seam.
function traceBoundary(source, guide, direction) {
  const { w, h, data } = source,
    step = 4,
    band = 20,
    states = band * 2 + 1,
    columns = Math.ceil(w / step);
  const history = new Int16Array(columns * states),
    result = new Float32Array(w);
  let previous = new Float32Array(states),
    next = new Float32Array(states);
  const luminance = (x, y) => {
    let sum = 0;
    for (const dx of [-3, 0, 3])
      for (const dy of [-1, 0, 1]) {
        const offset =
          (clamp(y + dy, 0, h - 1) * w + clamp(x + dx, 0, w - 1)) * 4;
        sum +=
          data[offset] * 0.2126 +
          data[offset + 1] * 0.7152 +
          data[offset + 2] * 0.0722;
      }
    return sum / 9;
  };
  for (let col = 0; col < columns; col++) {
    const x = Math.min(w - 1, col * step),
      base = Math.round(interpolate(guide, x / w) * h);
    for (let s = 0; s < states; s++) {
      const offset = s - band,
        y = base + offset;
      const edge = direction
        ? direction * (luminance(x, y + 4) - luminance(x, y - 4))
        : 0;
      const local =
        -Math.min(65, Math.max(-20, edge)) * 0.45 + offset * offset * 0.025;
      let best = Infinity,
        from = s;
      for (let delta = -2; delta <= 2; delta++) {
        const p = s + delta;
        if (p < 0 || p >= states) continue;
        const cost = previous[p] + delta * delta * 0.9;
        if (cost < best) {
          best = cost;
          from = p;
        }
      }
      next[s] = local + (col ? best : 0);
      history[col * states + s] = from;
    }
    [previous, next] = [next, previous];
  }
  let state = 0;
  for (let s = 1; s < states; s++) if (previous[s] < previous[state]) state = s;
  const offsets = new Float32Array(columns);
  for (let col = columns - 1; col >= 0; col--) {
    offsets[col] = state - band;
    state = history[col * states + state];
  }
  for (let x = 0; x < w; x++) {
    const c = x / step,
      lo = Math.min(columns - 1, Math.floor(c));
    const offset = mix(
      offsets[lo],
      offsets[Math.min(lo + 1, columns - 1)],
      c - Math.floor(c),
    );
    result[x] = interpolate(guide, x / w) + (direction ? offset / h : 0);
  }
  return result;
}
await Promise.all(
  Object.keys(recipes).map(async (key) => {
    const texture = await new THREE.TextureLoader().loadAsync(
      `./assets/slice-${key}.webp`,
    );
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const canvas = document.createElement("canvas");
    canvas.width = texture.image.width;
    canvas.height = texture.image.height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(texture.image, 0, 0);
    const { width: w, height: h } = canvas,
      data = ctx.getImageData(0, 0, w, h).data;
    const tops = new Float32Array(w),
      bottoms = new Float32Array(w);
    let left = w,
      right = 0;
    for (let x = 0; x < w; x++) {
      let top = -1,
        bottom = -1,
        run = 0;
      for (let y = 0; y < h; y++) {
        if (data[(y * w + x) * 4 + 3] > 110) {
          run++;
          if (run >= 6) {
            if (top < 0) top = y - run + 1;
            bottom = y;
          }
        } else run = 0;
      }
      if (bottom - top < 28) {
        top = -1;
        bottom = -1;
      }
      tops[x] = top < 0 ? 0.5 : top / h;
      bottoms[x] = bottom < 0 ? 0.5 : (bottom + 1) / h;
      if (top >= 0) {
        left = Math.min(left, x);
        right = Math.max(right, x);
      }
    }
    const source = {
      key,
      texture,
      canvas,
      data,
      w,
      h,
      left: left / w,
      right: right / w,
      tops,
      bottoms,
      recipe: recipes[key],
      boundaries: [],
    };
    source.boundaries = source.recipe.guides.map((guide, index) =>
      traceBoundary(source, guide, source.recipe.edges[index]),
    );
    sources.set(key, source);
  }),
);
function boundary(source, index, x) {
  return index < source.boundaries.length
    ? atColumn(source.boundaries[index], source, x)
    : atColumn(source.bottoms, source, x);
}
function frontDepth(source, x, y) {
  return 0.48 - 0.55 * x + (boundary(source, 0, x) - y) * 2.4;
}
function rim(source, x) {
  return atColumn(source.tops, source, x);
}
function faceEdge(source, index, x) {
  return clamp(
    boundary(source, index, x),
    rim(source, x),
    atColumn(source.bottoms, source, x),
  );
}
function relief(source, x, y) {
  const offset =
    (clamp(Math.round(y * source.h), 0, source.h - 1) * source.w +
      clamp(Math.round(x * source.w), 0, source.w - 1)) *
    4;
  const r = source.data[offset],
    g = source.data[offset + 1],
    b = source.data[offset + 2];
  if (source.key === "pistachio") {
    const curl =
      x > 0.17 &&
      x < 0.49 &&
      y > 0.14 &&
      y < 0.31 &&
      r < 155 &&
      g < 115 &&
      b < 95;
    return curl ? 0.22 : clamp((g - b - 25) / 160, 0, 1) * 0.045;
  }
  if (source.key === "chocolate")
    return x > 0.2 && x < 0.37 && y > 0.18 && y < 0.29
      ? 0.13
      : clamp((r + g + b - 175) / 650, 0, 0.05);
  return clamp(r - g - 65, 0, 120) / 4500;
}
function point(source, x, y, topIndex, depthFraction = 0, photo = false) {
  const top = faceEdge(source, topIndex, x),
    front = frontDepth(source, x, top);
  const depth = Math.max(0, boundary(source, 0, x) - rim(source, x));
  const z =
    depthFraction > 0
      ? front - depth * 6.5 * depthFraction
      : frontDepth(source, x, y);
  return [
    (x - 0.5) * SIZE,
    (0.5 - y) * SIZE,
    z +
      (photo && depthFraction > 0
        ? relief(source, x, y) * Math.sin(depthFraction * Math.PI)
        : 0),
  ];
}
function gridGeometry(cols, rows, sample) {
  const positions = [],
    uvs = [],
    indices = [];
  for (let row = 0; row <= rows; row++)
    for (let col = 0; col <= cols; col++) {
      const vertex = sample(col / cols, row / rows);
      positions.push(...vertex.position);
      uvs.push(...vertex.uv);
    }
  for (let row = 0; row < rows; row++)
    for (let col = 0; col < cols; col++) {
      const a = row * (cols + 1) + col,
        b = a + 1,
        c = a + cols + 1,
        d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(positions, 3),
  );
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
function photoMaterial(source) {
  return new THREE.MeshBasicMaterial({
    map: source.texture,
    side: THREE.DoubleSide,
    alphaTest: 0.12,
    alphaToCoverage: true,
    toneMapped: false,
  });
}
// Newly exposed cuts quilt overlapping patches from the same photographed layer.
// Feathering avoids stretched rows and repeating bands in the crumb.
function cutTexture(source, index) {
  if (source.cutCanvases?.[index]) {
    return cutMap(source.cutCanvases[index]);
  }
  const size = 384,
    canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d"),
    pixels = ctx.createImageData(size, size),
    { w, h, data } = source;
  const accumulated = new Float32Array(size * size * 4),
    patch = 64,
    stride = 48;
  let seed = source.key.charCodeAt(0) * 977 + index * 131;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let ty = -stride; ty < size; ty += stride)
    for (let tx = -stride; tx < size; tx += stride) {
      const cx = 0.14 + random() * 0.64,
        fraction = 0.34 + random() * 0.32;
      const thickness =
          faceEdge(source, index + 1, cx) - faceEdge(source, index, cx),
        scale = Math.min(1, (thickness * h * 0.45) / patch);
      const flip = random() > 0.5 ? -1 : 1;
      for (let py = 0; py < patch; py++)
        for (let px = 0; px < patch; px++) {
          const x = tx + px,
            y = ty + py;
          if (x < 0 || y < 0 || x >= size || y >= size) continue;
          const sx = cx + ((px - patch / 2) * scale * flip) / w;
          const sy =
            mix(
              faceEdge(source, index, sx),
              faceEdge(source, index + 1, sx),
              fraction,
            ) +
            ((py - patch / 2) * scale) / h;
          const from =
              (clamp(Math.round(sy * h), 0, h - 1) * w +
                clamp(Math.round(sx * w), 0, w - 1)) *
              4,
            to = (y * size + x) * 4;
          const weight =
            Math.min(1, (px + 1) / 16, (patch - px) / 16) *
            Math.min(1, (py + 1) / 16, (patch - py) / 16);
          for (let c = 0; c < 3; c++)
            accumulated[to + c] += data[from + c] * weight;
          accumulated[to + 3] += weight;
        }
    }
  for (let i = 0; i < size * size; i++) {
    const offset = i * 4,
      weight = accumulated[offset + 3];
    for (let c = 0; c < 3; c++)
      pixels.data[offset + c] = accumulated[offset + c] / weight;
    pixels.data[offset + 3] = 255;
  }
  ctx.putImageData(pixels, 0, 0);
  source.cutCanvases ||= [];
  source.cutCanvases[index] = canvas;
  return cutMap(canvas);
}
function cutMap(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  map.wrapS = THREE.MirroredRepeatWrapping;
  map.wrapT = THREE.MirroredRepeatWrapping;
  return map;
}
function createLayer(source, index) {
  const layer = new THREE.Group(),
    { recipe } = source,
    cols = 160,
    rows = recipe.crumb[index] ? 18 : 12;
  let left = source.right,
    right = source.left;
  for (
    let column = Math.ceil(source.left * source.w);
    column <= Math.floor(source.right * source.w);
    column++
  ) {
    const x = column / source.w;
    if (faceEdge(source, index + 1, x) - faceEdge(source, index, x) > 0.003) {
      left = Math.min(left, x);
      right = Math.max(right, x);
    }
  }
  const original = photoMaterial(source),
    cutMap = cutTexture(source, index),
    bump = cutMap.clone();
  bump.colorSpace = THREE.NoColorSpace;
  bump.needsUpdate = true;
  const cut = new THREE.MeshStandardMaterial({
    map: cutMap,
    bumpMap: bump,
    bumpScale: recipe.crumb[index] ? 0.035 : 0.016,
    roughness: recipe.roughness[index],
    metalness: 0,
    side: THREE.DoubleSide,
    emissiveMap: cutMap,
    emissive: 0xffffff,
    emissiveIntensity: 0.17,
  });
  cut.userData.ownedMaps = [cutMap, bump];
  const add = (geometry, material, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    layer.add(mesh);
    return mesh;
  };
  add(
    gridGeometry(cols, rows, (u, v) => {
      const x = mix(left, right, u),
        y = mix(faceEdge(source, index, x), faceEdge(source, index + 1, x), v);
      return { position: point(source, x, y, index), uv: [x, 1 - y] };
    }),
    original,
    false,
  );
  for (const lower of [false, true]) {
    const edge = index + (lower ? 1 : 0),
      isPhoto = index === 0 && !lower;
    add(
      gridGeometry(cols, isPhoto ? 64 : 28, (u, v) => {
        const x = mix(left, right, u),
          front = faceEdge(source, edge, x),
          depth = Math.max(0, boundary(source, 0, x) - rim(source, x)),
          y = front - depth * v;
        return {
          position: point(source, x, y, edge, v, isPhoto),
          uv: isPhoto ? [x, 1 - y] : [u * 2.2, v],
        };
      }),
      isPhoto ? original : cut,
      !isPhoto,
    );
  }
  // The rear wall joins both caps: the layers have closed cross sections and real depth.
  add(
    gridGeometry(cols, rows, (u, v) => {
      const x = mix(left, right, u),
        a = faceEdge(source, index, x),
        b = faceEdge(source, index + 1, x),
        depth = Math.max(0, boundary(source, 0, x) - rim(source, x));
      const pa = point(source, x, a - depth, index, 1),
        pb = point(source, x, b - depth, index + 1, 1);
      return {
        position: [pa[0], mix(pa[1], pb[1], v), mix(pa[2], pb[2], v)],
        uv: [u, v],
      };
    }),
    cut,
  );
  for (const x of [left, right])
    add(
      gridGeometry(28, rows, (u, v) => {
        const a = faceEdge(source, index, x),
          b = faceEdge(source, index + 1, x),
          depth = Math.max(0, boundary(source, 0, x) - rim(source, x));
        const pa = point(source, x, a - depth * u, index, u),
          pb = point(source, x, b - depth * u, index + 1, u);
        return {
          position: [pa[0], mix(pa[1], pb[1], v), mix(pa[2], pb[2], v)],
          uv: [u, v],
        };
      }),
      cut,
    );
  layer.userData = { index, projectedPhoto: true };
  return layer;
}
function disposeGroup(group) {
  const maps = new Set(),
    materials = new Set(),
    geometries = new Set();
  group.traverse((o) => {
    if (o.geometry) geometries.add(o.geometry);
    for (const material of o.material
      ? Array.isArray(o.material)
        ? o.material
        : [o.material]
      : []) {
      materials.add(material);
      for (const map of material.userData.ownedMaps || []) maps.add(map);
    }
  });
  geometries.forEach((g) => g.dispose());
  materials.forEach((m) => m.dispose());
  maps.forEach((t) => t.dispose());
  group.clear();
}
class CakeVolume {
  constructor(target, kind) {
    this.target = target;
    this.kind = kind;
    this.progress = 0;
    this.destination = 0;
    this.visible = false;
    this.yaw = 0;
    this.pitch = 0;
    this.focusIndex = -1;
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: "low-power",
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.6));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const canvas = this.renderer.domElement;
    canvas.className = "cake-volume-canvas";
    canvas.setAttribute("aria-hidden", "true");
    this.host = target.querySelector(".cake-volume-host");
    this.host.appendChild(canvas);
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 40);
    this.camera.position.set(0, 0, 10);
    this.camera.lookAt(0, 0, 0);
    this.scene.add(new THREE.HemisphereLight(0xfffaf0, 0x806655, 1.0));
    const key = new THREE.DirectionalLight(0xfff8eb, 1.6);
    key.position.set(-2, 6, 7);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    Object.assign(key.shadow.camera, {
      left: -4,
      right: 4,
      top: 4,
      bottom: -4,
      near: 0.5,
      far: 18,
    });
    key.shadow.bias = -0.0003;
    key.shadow.normalBias = 0.015;
    key.shadow.radius = 3;
    this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(5, 1, 3);
    this.scene.add(fill);
    this.root = new THREE.Group();
    this.scene.add(this.root);
    this.layers = [];
    this.resizeObserver = new ResizeObserver(() => {
      this.resize();
      this.wake();
    });
    this.resizeObserver.observe(target);
    this.intersectionObserver = new IntersectionObserver(
      (entries) => {
        this.visible = entries[0].isIntersecting;
        if (this.visible) this.wake();
        else {
          cancelAnimationFrame(this.frame);
          this.frame = null;
        }
      },
      { rootMargin: "100px" },
    );
    this.intersectionObserver.observe(target);
    this.bindPointer();
    this.resize();
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.host.style.opacity = "0";
      target.querySelector(".intact-slice").style.opacity = "1";
      target.classList.add("volume-fallback");
    });
    canvas.addEventListener("webglcontextrestored", () => {
      target.classList.remove("volume-fallback");
      this.wake();
    });
  }
  resize() {
    const size = Math.max(1, Math.round(this.target.clientWidth));
    this.renderer.setSize(size, size, false);
  }
  setFlavor(key) {
    if (this.key === key) return;
    this.key = key;
    disposeGroup(this.root);
    this.layers = [];
    this.focusIndex = -1;
    const source = sources.get(key);
    for (let index = 0; index < source.recipe.roughness.length; index++) {
      const layer = createLayer(source, index);
      this.root.add(layer);
      this.layers.push(layer);
    }
    let error = 0,
      minDepth = Infinity,
      maxDepth = -Infinity;
    this.root.traverse((object) => {
      if (!object.geometry) return;
      const positions = object.geometry.attributes.position,
        uvs = object.geometry.attributes.uv;
      for (let i = 0; i < positions.count; i++) {
        minDepth = Math.min(minDepth, positions.getZ(i));
        maxDepth = Math.max(maxDepth, positions.getZ(i));
        if (object.material.map === source.texture)
          error = Math.max(
            error,
            Math.abs(positions.getX(i) / SIZE + 0.5 - uvs.getX(i)),
            Math.abs(positions.getY(i) / SIZE + 0.5 - uvs.getY(i)),
          );
      }
    });
    this.progress = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.target.dataset.volumeLayers = String(this.layers.length);
    this.target.dataset.volumeRenderer = "photo-projected-solids";
    this.target.dataset.photoUvError = error.toFixed(8);
    this.target.dataset.volumeDepth = (maxDepth - minDepth).toFixed(3);
    this.target.dataset.volumeFaces = "6";
    this.wake();
  }
  setProgress(value) {
    this.destination = clamp(value / 100, 0, 1);
    if (reducedMotion || this.target.classList.contains("scrubbing"))
      this.progress = this.destination;
    this.wake();
  }
  focus(index) {
    this.focusIndex = index;
    this.wake();
  }
  bindPointer() {
    let drag = null,
      suppressClick = false;
    this.target.addEventListener("pointerdown", (e) => {
      if (this.progress < 0.1 || this.kind === "hero") return;
      drag = { x: e.clientX, y: e.clientY, yaw: this.yaw };
      suppressClick = false;
      this.target.setPointerCapture(e.pointerId);
    });
    this.target.addEventListener("pointermove", (e) => {
      if (this.progress < 0.1) return;
      const rect = this.target.getBoundingClientRect();
      if (drag) {
        const dx = e.clientX - drag.x;
        if (Math.abs(dx) > 7) suppressClick = true;
        this.yaw = clamp(drag.yaw + dx * 0.003, -0.28, 0.28);
      } else if (e.pointerType === "mouse")
        this.yaw = ((e.clientX - rect.left) / rect.width - 0.5) * 0.2;
      this.pitch = clamp(
        ((e.clientY - rect.top) / rect.height - 0.5) * 0.08,
        -0.04,
        0.04,
      );
      this.wake();
    });
    this.target.addEventListener("pointerup", () => {
      drag = null;
    });
    this.target.addEventListener("pointercancel", () => {
      drag = null;
    });
    this.target.addEventListener("pointerleave", () => {
      if (!drag) {
        this.pitch = 0;
        this.yaw = 0;
        this.wake();
      }
    });
    this.target.addEventListener(
      "click",
      (e) => {
        if (suppressClick) {
          e.stopImmediatePropagation();
          suppressClick = false;
        }
      },
      true,
    );
  }
  wake() {
    if (this.frame == null && this.visible)
      this.frame = requestAnimationFrame((time) => this.draw(time));
  }
  draw() {
    this.frame = null;
    if (!this.visible || !this.layers.length) return;
    const difference = this.destination - this.progress;
    this.progress =
      Math.abs(difference) < 0.001
        ? this.destination
        : this.progress + difference * 0.085;
    const p = this.progress,
      eased = p * p * (3 - 2 * p),
      mid = (this.layers.length - 1) / 2,
      gap = this.kind === "hero" ? 0.37 : 0.41;
    this.layers.forEach((layer, index) => {
      const focused = this.focusIndex === index && p > 0.5;
      layer.position.set(
        (index % 2 ? -0.018 : 0.018) * eased + (focused ? 0.035 : 0),
        (mid - index) * gap * eased,
        (focused ? 0.1 : 0) * eased,
      );
      layer.rotation.y = (index - mid) * 0.006 * eased;
      layer.scale.setScalar(focused ? 1.008 : 1);
    });
    this.root.rotation.y = this.yaw * eased;
    this.root.rotation.x = (0.035 + this.pitch) * eased;
    this.target.dataset.volumeYaw = this.root.rotation.y.toFixed(3);
    this.root.scale.setScalar(
      1 - (this.layers.length === 5 ? 0.2 : 0.15) * eased,
    );
    this.root.position.y = 0.06 * eased;
    // Before separation the 3D projection and original photo share the same pixel coordinates.
    const blend = THREE.MathUtils.smoothstep(p, 0, 0.055);
    this.host.style.opacity = String(blend);
    this.target.querySelector(".intact-slice").style.opacity = String(
      1 - blend,
    );
    this.host.style.pointerEvents = p > 0.12 ? "auto" : "none";
    this.target.classList.toggle("volume-open", p > 0.18);
    this.renderer.render(this.scene, this.camera);
    if (Math.abs(this.destination - this.progress) > 0.0001) this.wake();
  }
  dispose() {
    cancelAnimationFrame(this.frame);
    this.resizeObserver.disconnect();
    this.intersectionObserver.disconnect();
    disposeGroup(this.root);
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
const manager = {
  mount(target, key, value = 0, kind = "anatomy") {
    try {
      let instance = instances.get(target);
      if (!instance) {
        instance = new CakeVolume(target, kind);
        instances.set(target, instance);
      }
      instance.setFlavor(key);
      instance.setProgress(value);
      return instance;
    } catch (error) {
      target.classList.add("volume-fallback");
      let note = target.querySelector(".volume-fallback-note");
      if (!note) {
        note = document.createElement("span");
        note.className = "volume-fallback-note";
        note.textContent = "A térbeli nézet ezen az eszközön nem érhető el.";
        target.appendChild(note);
      }
      console.warn("Cake volume renderer unavailable:", error.message);
      return null;
    }
  },
  progress(target, value) {
    instances.get(target)?.setProgress(value);
  },
  focus(target, index) {
    instances.get(target)?.focus(index);
  },
};
window.DessertCakeVolumes = manager;
document
  .querySelectorAll(".photo-slice[data-flavor]")
  .forEach((target) =>
    manager.mount(
      target,
      target.dataset.flavor,
      Number(target.dataset.volumeProgress || 0),
      target.dataset.volumeKind || "anatomy",
    ),
  );
document.dispatchEvent(new Event("dessert:volumes-ready"));
window.addEventListener("pagehide", () => {
  instances.forEach((instance) => instance.dispose());
  instances.clear();
  sources.forEach((source) => source.texture.dispose());
});
