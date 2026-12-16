/* Small GLB 2.0 loader for the project's Blender-exported, untextured low-poly assets. */
(function (global) {
  "use strict";
  const TYPES = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
  const ITEMS = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

  function readChunks(buffer) {
    const view = new DataView(buffer);
    if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) throw new Error("Not a GLB 2.0 file");
    let offset = 12, json = null, binary = null;
    while (offset + 8 <= view.byteLength) {
      const length = view.getUint32(offset, true), type = view.getUint32(offset + 4, true), start = offset + 8, end = start + length;
      if (end > view.byteLength) throw new Error("GLB chunk exceeds file length");
      if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, start, length)).replace(/\u0000+\s*$/, "").trim());
      if (type === 0x004e4942) binary = buffer.slice(start, end);
      offset = end;
    }
    if (!json || !binary) throw new Error("GLB is missing a JSON or binary chunk");
    return { json, binary };
  }

  function loadBufferAttribute(json, binary, accessorIndex, THREE) {
    const accessor = json.accessors[accessorIndex], view = json.bufferViews[accessor.bufferView], Type = TYPES[accessor.componentType], size = ITEMS[accessor.type];
    if (!accessor || !view || !Type || !size || view.buffer !== 0 || view.byteStride) throw new Error("Unsupported GLB vertex layout");
    const byteOffset = (view.byteOffset || 0) + (accessor.byteOffset || 0), length = accessor.count * size;
    if (byteOffset % Type.BYTES_PER_ELEMENT || byteOffset + length * Type.BYTES_PER_ELEMENT > binary.byteLength) throw new Error("Invalid GLB accessor bounds");
    return new THREE.BufferAttribute(new Type(binary, byteOffset, length), size, Boolean(accessor.normalized));
  }

  function materialFor(json, index, THREE) {
    const source = json.materials?.[index] || {}, pbr = source.pbrMetallicRoughness || {}, rgb = pbr.baseColorFactor || [0.82, 0.82, 0.82, 1];
    const color = new THREE.Color().setRGB(rgb[0], rgb[1], rgb[2]);
    const material=new THREE.MeshStandardMaterial({ color, roughness: pbr.roughnessFactor ?? .82, metalness: pbr.metallicFactor ?? 0, transparent: rgb[3] < 1, opacity: rgb[3], side: source.doubleSided ? THREE.DoubleSide : THREE.FrontSide, flatShading: false });
    material.name=source.name||`GLB_Material_${index}`;
    return material;
  }

  function buildScene(json, binary, THREE, options = {}) {
    const root = new THREE.Group(), materials = (json.materials || []).map((_, i) => materialFor(json, i, THREE));
    root.name = json.scenes?.[json.scene || 0]?.name || "MoneyQuestGLB";
    const skip = options.excludeNames || [], only = options.includeNames || [];
    function buildNode(nodeIndex) {
      const node = json.nodes[nodeIndex];
      const holder = new THREE.Group(); holder.name = node.name || `node-${nodeIndex}`;
      if (node.matrix) { holder.matrix.fromArray(node.matrix); holder.matrixAutoUpdate = false; }
      else { if (node.translation) holder.position.fromArray(node.translation); if (node.rotation) holder.quaternion.fromArray(node.rotation); if (node.scale) holder.scale.fromArray(node.scale); }
      if (node.mesh != null) {
        const sourceMesh = json.meshes[node.mesh];
        for (const primitive of sourceMesh.primitives || []) {
          if ((primitive.mode ?? 4) !== 4) continue;
          const geometry = new THREE.BufferGeometry();
          for (const [semantic, accessor] of Object.entries(primitive.attributes || {})) {
            const key = semantic === "POSITION" ? "position" : semantic === "NORMAL" ? "normal" : semantic === "TEXCOORD_0" ? "uv" : null;
            if (key) geometry.setAttribute(key, loadBufferAttribute(json, binary, accessor, THREE));
          }
          if (!geometry.getAttribute("position")) continue;
          if (primitive.indices != null) geometry.setIndex(loadBufferAttribute(json, binary, primitive.indices, THREE));
          if (!geometry.getAttribute("normal")) geometry.computeVertexNormals();
          const mesh = new THREE.Mesh(geometry, materials[primitive.material] || materialFor({}, -1, THREE));
          mesh.name = sourceMesh.name || holder.name; mesh.castShadow = true; mesh.receiveShadow = true; holder.add(mesh);
        }
      }
      for(const childIndex of node.children||[])holder.add(buildNode(childIndex));
      return holder;
    }
    for (const nodeIndex of json.scenes?.[json.scene || 0]?.nodes || []) {
      const node=json.nodes[nodeIndex];
      if (skip.some(name => node.name?.startsWith(name))) continue;
      if (only.length && !only.some(name => node.name?.startsWith(name))) continue;
      root.add(buildNode(nodeIndex));
    }
    return root;
  }

  async function load(url, THREE, options = {}) {
    const response = await fetch(url, { credentials: "same-origin" });
    if (!response.ok) throw new Error(`Unable to load ${url} (${response.status})`);
    const { json, binary } = readChunks(await response.arrayBuffer());
    return buildScene(json, binary, THREE, options);
  }

  global.MoneyQuestGLB = { readChunks, buildScene, load };
})(window);
