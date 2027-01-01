/* What OpenUSD's own schemas say of the prims a scene is made of, as far as this tool reads them: the types of prims
   by what they are for, and of each the attributes it has with the type each is written as and the words a token may
   be. The checks hold a layer to it (findings.ts), the Toolbox and the agent add prims of these types, and the
   Properties show these attributes. It is written after the schema pages of OpenUSD (UsdGeom, UsdLux, UsdShade,
   UsdPhysics, UsdSkel); a type or an attribute that is not here is not wrong, only not known here. */

export type PrimGroup = 'group' | 'geometry' | 'camera' | 'light' | 'shading' | 'skeleton' | 'physics' | 'other';
export interface Attribute {
  /* the type it is written as, as double or point3f[]; several where USD takes any of them */
  readonly types: readonly string[];
  /* the words a token may be */
  readonly among?: readonly string[];
  /* what it is where it is not written */
  readonly fallback?: number | string;
  readonly label?: string;
}
type Attributes = Readonly<Record<string, Attribute>>;

const REAL = ['double', 'float', 'half'];
const real = (label: string, fallback?: number): Attribute => ({
  types: REAL,
  label,
  ...(fallback === undefined ? {} : { fallback }),
});
const AXIS: Attribute = { types: ['token'], among: ['X', 'Y', 'Z'], fallback: 'Z', label: 'Axis' };

/* what every prim that can be drawn has */
export const IMAGEABLE: Attributes = {
  visibility: { types: ['token'], among: ['inherited', 'invisible'], fallback: 'inherited', label: 'Visibility' },
  purpose: { types: ['token'], among: ['default', 'render', 'proxy', 'guide'], fallback: 'default', label: 'Purpose' },
  xformOpOrder: { types: ['token[]'] },
};
const GPRIM: Attributes = {
  extent: { types: ['float3[]'] },
  doubleSided: { types: ['bool'] },
  orientation: { types: ['token'], among: ['rightHanded', 'leftHanded'] },
  'primvars:displayColor': { types: ['color3f[]', 'float3[]', 'color3f', 'color3d[]'] },
  'primvars:displayOpacity': { types: ['float[]', 'float'] },
};
const LIGHT: Attributes = {
  'inputs:intensity': real('Intensity', 1),
  'inputs:exposure': real('Exposure', 0),
  'inputs:color': { types: ['color3f'], label: 'Color' },
  'inputs:enableColorTemperature': { types: ['bool'] },
  'inputs:colorTemperature': real('Color temperature', 6500),
};

export interface PrimSchema {
  readonly group: PrimGroup;
  readonly label: string;
  readonly attributes: Attributes;
}
const geometry = (label: string, attributes: Attributes = {}): PrimSchema => ({
  group: 'geometry',
  label,
  attributes: { ...IMAGEABLE, ...GPRIM, ...attributes },
});
const light = (label: string, attributes: Attributes = {}): PrimSchema => ({
  group: 'light',
  label,
  attributes: { ...IMAGEABLE, ...LIGHT, ...attributes },
});
const physics = (label: string, attributes: Attributes = {}): PrimSchema => ({ group: 'physics', label, attributes });
const JOINT: Attributes = {
  'physics:localPos0': { types: ['point3f'] },
  'physics:localPos1': { types: ['point3f'] },
  'physics:localRot0': { types: ['quatf'] },
  'physics:localRot1': { types: ['quatf'] },
  'physics:jointEnabled': { types: ['bool'] },
  'physics:collisionEnabled': { types: ['bool'] },
  'physics:breakForce': real('Break force'),
  'physics:breakTorque': real('Break torque'),
};

export const PRIM_TYPES: Readonly<Record<string, PrimSchema>> = {
  Xform: { group: 'group', label: 'Group', attributes: IMAGEABLE },
  Scope: { group: 'group', label: 'Scope', attributes: IMAGEABLE },
  Mesh: geometry('Mesh', {
    points: { types: ['point3f[]', 'float3[]', 'point3d[]'] },
    faceVertexCounts: { types: ['int[]'] },
    faceVertexIndices: { types: ['int[]'] },
    normals: { types: ['normal3f[]', 'float3[]'] },
    subdivisionScheme: { types: ['token'], among: ['catmullClark', 'loop', 'bilinear', 'none'] },
    'primvars:st': { types: ['texCoord2f[]', 'float2[]'] },
  }),
  Cube: geometry('Cube', { size: real('Size', 2) }),
  Sphere: geometry('Sphere', { radius: real('Radius', 1) }),
  Cylinder: geometry('Cylinder', { radius: real('Radius', 1), height: real('Height', 2), axis: AXIS }),
  Cone: geometry('Cone', { radius: real('Radius', 1), height: real('Height', 2), axis: AXIS }),
  Capsule: geometry('Capsule', { radius: real('Radius', 0.5), height: real('Height', 1), axis: AXIS }),
  Plane: geometry('Plane', { width: real('Width', 2), length: real('Length', 2), axis: AXIS }),
  Points: geometry('Points', { points: { types: ['point3f[]', 'float3[]'] }, widths: { types: ['float[]'] } }),
  BasisCurves: geometry('Curves', {
    points: { types: ['point3f[]', 'float3[]'] },
    curveVertexCounts: { types: ['int[]'] },
    type: { types: ['token'], among: ['linear', 'cubic'] },
    basis: { types: ['token'], among: ['bezier', 'bspline', 'catmullRom'] },
    wrap: { types: ['token'], among: ['nonperiodic', 'periodic', 'pinned'] },
    widths: { types: ['float[]'] },
  }),
  NurbsCurves: geometry('NURBS curves'),
  NurbsPatch: geometry('NURBS patch'),
  PointInstancer: { group: 'geometry', label: 'Point instancer', attributes: IMAGEABLE },
  GeomSubset: { group: 'other', label: 'Part of a mesh', attributes: {} },
  Camera: {
    group: 'camera',
    label: 'Camera',
    attributes: {
      ...IMAGEABLE,
      projection: {
        types: ['token'],
        among: ['perspective', 'orthographic'],
        fallback: 'perspective',
        label: 'Projection',
      },
      focalLength: real('Focal length', 50),
      horizontalAperture: real('Horizontal aperture', 20.955),
      verticalAperture: real('Vertical aperture', 15.2908),
      clippingRange: { types: ['float2'] },
      focusDistance: real('Focus distance', 0),
      fStop: real('F-stop', 0),
    },
  },
  DistantLight: light('Distant light', { 'inputs:angle': real('Angle', 0.53) }),
  SphereLight: light('Sphere light', { 'inputs:radius': real('Radius', 0.5), treatAsPoint: { types: ['bool'] } }),
  RectLight: light('Rectangle light', { 'inputs:width': real('Width', 1), 'inputs:height': real('Height', 1) }),
  DiskLight: light('Disk light', { 'inputs:radius': real('Radius', 0.5) }),
  CylinderLight: light('Cylinder light', { 'inputs:radius': real('Radius', 0.5), 'inputs:length': real('Length', 1) }),
  DomeLight: light('Dome light', { 'inputs:texture:file': { types: ['asset'] } }),
  Material: { group: 'shading', label: 'Material', attributes: {} },
  Shader: { group: 'shading', label: 'Shader', attributes: { 'info:id': { types: ['token'] } } },
  NodeGraph: { group: 'shading', label: 'Node graph', attributes: {} },
  SkelRoot: { group: 'skeleton', label: 'Skeleton root', attributes: IMAGEABLE },
  Skeleton: { group: 'skeleton', label: 'Skeleton', attributes: IMAGEABLE },
  SkelAnimation: { group: 'skeleton', label: 'Skeleton animation', attributes: {} },
  BlendShape: { group: 'skeleton', label: 'Blend shape', attributes: {} },
  PhysicsScene: physics('Physics scene', {
    'physics:gravityDirection': { types: ['vector3f'] },
    'physics:gravityMagnitude': real('Gravity'),
  }),
  PhysicsCollisionGroup: physics('Collision group'),
  PhysicsJoint: physics('Joint', JOINT),
  PhysicsFixedJoint: physics('Fixed joint', JOINT),
  PhysicsRevoluteJoint: physics('Hinge', {
    ...JOINT,
    'physics:axis': AXIS,
    'physics:lowerLimit': real('Lower limit'),
    'physics:upperLimit': real('Upper limit'),
  }),
  PhysicsPrismaticJoint: physics('Slider', {
    ...JOINT,
    'physics:axis': AXIS,
    'physics:lowerLimit': real('Lower limit'),
    'physics:upperLimit': real('Upper limit'),
  }),
  PhysicsSphericalJoint: physics('Ball joint', { ...JOINT, 'physics:axis': AXIS }),
  PhysicsDistanceJoint: physics('Distance joint', {
    ...JOINT,
    'physics:minDistance': real('Least distance'),
    'physics:maxDistance': real('Most distance'),
  }),
  Volume: { group: 'other', label: 'Volume', attributes: IMAGEABLE },
  SpatialAudio: { group: 'other', label: 'Sound', attributes: IMAGEABLE },
  RenderSettings: { group: 'other', label: 'Render settings', attributes: {} },
  RenderProduct: { group: 'other', label: 'Render product', attributes: {} },
  RenderVar: { group: 'other', label: 'Render variable', attributes: {} },
};

/* the attributes an applied schema adds to a prim (apiSchemas), by the name of the schema */
export const API_SCHEMAS: Readonly<Record<string, Attributes>> = {
  PhysicsRigidBodyAPI: {
    'physics:rigidBodyEnabled': { types: ['bool'] },
    'physics:kinematicEnabled': { types: ['bool'] },
    'physics:startsAsleep': { types: ['bool'] },
    'physics:velocity': { types: ['vector3f'] },
    'physics:angularVelocity': { types: ['vector3f'] },
  },
  PhysicsMassAPI: {
    'physics:mass': real('Mass'),
    'physics:density': real('Density'),
    'physics:centerOfMass': { types: ['point3f'] },
    'physics:diagonalInertia': { types: ['float3'] },
    'physics:principalAxes': { types: ['quatf'] },
  },
  PhysicsCollisionAPI: { 'physics:collisionEnabled': { types: ['bool'] } },
  PhysicsMeshCollisionAPI: {
    'physics:approximation': {
      types: ['token'],
      among: ['none', 'convexDecomposition', 'convexHull', 'boundingSphere', 'boundingCube', 'meshSimplification'],
    },
  },
  PhysicsMaterialAPI: {
    'physics:dynamicFriction': real('Dynamic friction'),
    'physics:staticFriction': real('Static friction'),
    'physics:restitution': real('Restitution'),
    'physics:density': real('Density'),
  },
  PhysicsArticulationRootAPI: {},
  PhysicsFilteredPairsAPI: {},
  MaterialBindingAPI: {},
  SkelBindingAPI: {},
  ShadowAPI: {},
  ShapingAPI: {},
  LightAPI: LIGHT,
  CollectionAPI: {},
  GeomModelAPI: {},
  MotionAPI: {},
  PrimvarsAPI: {},
  VisibilityAPI: {},
  XformCommonAPI: {},
};

/* the words the metadata of a layer may be */
export const UP_AXES = ['Y', 'Z'] as const;
export const KINDS = ['model', 'group', 'assembly', 'component', 'subcomponent'] as const;
/* the endings of the files a reference or a payload may lead to that are read here: USD as text, and glTF */
export const READ_ENDINGS = ['.usda', '.gltf', '.glb'] as const;
/* those of USD that are not read here: the binary forms */
export const BINARY_ENDINGS = ['.usd', '.usdc', '.usdz'] as const;

/* the types a property is written as: USD's value types, each also as a list with [], and rel, which leads to prims */
const VALUE_TYPE = new RegExp(
  `^(?:(?:custom|uniform|varying) )*(?:rel|(?:${[
    'bool|uchar|int|uint|int64|uint64|half|float|double|timecode|string|token|asset|opaque|group|pathExpression',
    '(?:int|half|float|double)[234]',
    'matrix[234]d|frame4d|quat[hfd]',
    '(?:point|vector|normal|color)3[hfd]|color4[hfd]|texCoord[23][hfd]',
  ].join('|')})(?:\\[\\])?)$`,
);
export const isValueType = (type: string): boolean => VALUE_TYPE.test(type);

export const groupOf = (type: string): PrimGroup => PRIM_TYPES[type]?.group ?? (type ? 'other' : 'group');
export const labelOf = (type: string): string => PRIM_TYPES[type]?.label ?? (type || 'Prim');
