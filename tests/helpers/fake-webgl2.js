/**
 * Minimal WebGL2 stand-in for headless renderer tests. It implements only the
 * calls TWICE makes, records created/deleted objects, uploads, uniforms and
 * draws, and answers every unknown ALL_CAPS property with a stable numeric
 * constant. Nothing here touches a real GPU.
 */
export function createFakeWebGL2() {
  const constants = new Map();
  let nextConstant = 1;
  function constant(name) {
    if (!constants.has(name)) constants.set(name, nextConstant++);
    return constants.get(name);
  }

  let nextObjectId = 1;
  const state = {
    textures: new Set(),
    buffers: new Set(),
    programs: new Set(),
    shaders: new Set(),
    vertexArrays: new Set(),
    deletedTextures: [],
    deletedBuffers: [],
    deletedPrograms: [],
    deletedShaders: [],
    deletedVertexArrays: [],
    texUploads: [],
    uniformCalls: [],
    draws: [],
  };

  function makeObject(kind, collection) {
    const object = { kind, id: nextObjectId };
    nextObjectId += 1;
    collection.add(object);
    return object;
  }

  function removeObject(object, collection, deleted) {
    if (collection.delete(object)) deleted.push(object);
  }

  const attribLocations = new Map();
  function attribLocation(name) {
    if (!attribLocations.has(name)) attribLocations.set(name, attribLocations.size);
    return attribLocations.get(name);
  }

  const target = {
    NO_ERROR: 0,
    __state: state,
    createTexture() { return makeObject("texture", state.textures); },
    deleteTexture(texture) { removeObject(texture, state.textures, state.deletedTextures); },
    createBuffer() { return makeObject("buffer", state.buffers); },
    deleteBuffer(buffer) { removeObject(buffer, state.buffers, state.deletedBuffers); },
    createVertexArray() { return makeObject("vertexArray", state.vertexArrays); },
    deleteVertexArray(vao) { removeObject(vao, state.vertexArrays, state.deletedVertexArrays); },
    createProgram() { return makeObject("program", state.programs); },
    deleteProgram(program) { removeObject(program, state.programs, state.deletedPrograms); },
    createShader() { return makeObject("shader", state.shaders); },
    deleteShader(shader) { removeObject(shader, state.shaders, state.deletedShaders); },
    shaderSource() {},
    compileShader() {},
    getShaderParameter() { return true; },
    getShaderInfoLog() { return ""; },
    attachShader() {},
    linkProgram() {},
    getProgramParameter() { return true; },
    getProgramInfoLog() { return ""; },
    getAttribLocation(program, name) { return attribLocation(name); },
    getUniformLocation(program, name) { return { kind: "uniform", program, name }; },
    enableVertexAttribArray() {},
    vertexAttribPointer() {},
    bindVertexArray() {},
    bindBuffer() {},
    bindTexture() {},
    pixelStorei() {},
    texParameteri(target_, pname, value) { state.texUploads.push({ pname, value }); },
    texImage2D(...args) { state.texUploads.push(args); },
    texStorage2D() {},
    getError() { return 0; },
    activeTexture() {},
    useProgram() {},
    uniform1i(location, value) { state.uniformCalls.push({ name: location?.name ?? null, type: "1i", value }); },
    uniform4fv(location, value) { state.uniformCalls.push({ name: location?.name ?? null, type: "4fv", value: Array.from(value) }); },
    bufferData(target_, data) { state.bufferUploads.push(data); },
    viewport() {},
    disable() {},
    enable() {},
    depthMask() {},
    stencilMask() {},
    clearColor() {},
    clear() {},
    frontFace() {},
    colorMask() {},
    stencilFunc() {},
    stencilOp() {},
    stencilOpSeparate() {},
    blendFunc() {},
    drawArrays(...args) { state.draws.push({ kind: "arrays", args }); },
    drawElements(...args) { state.draws.push({ kind: "elements", args }); },
  };
  state.bufferUploads = [];

  return new Proxy(target, {
    get(object, property) {
      if (property in object) return object[property];
      if (typeof property === "string" && /^[A-Z][A-Z0-9_]*$/.test(property)) return constant(property);
      return undefined;
    },
  });
}
