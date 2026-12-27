/* The names of the entities of IFC4 and of their attributes, as ISO 16739-1 defines them, one entity a line, and what
   IFC2x3 and IFC4x3 have different. schema.ts reads it and says what the marks mean. It is data, made from the published
   schemas and never changed by hand. */
import { IFC4_FIRST } from './names-ifc4-first';
import { IFC4_SECOND } from './names-ifc4-second';

/** The entities of IFC4, each with the attributes of its own. */
export const IFC4 = `${IFC4_FIRST.trimEnd()}${IFC4_SECOND}`;

/** The basic kind the value types of IFC4 are made of, each with the names of the types. */
export const VALUE_TYPES = `
r AbsorbedDoseMeasure AccelerationMeasure AmountOfSubstanceMeasure AngularVelocityMeasure AreaDensityMeasure AreaMeasure ContextDependentMeasure CountMeasure CurvatureMeasure DoseEquivalentMeasure DynamicViscosityMeasure ElectricCapacitanceMeasure ElectricChargeMeasure ElectricConductanceMeasure ElectricCurrentMeasure ElectricResistanceMeasure ElectricVoltageMeasure EnergyMeasure ForceMeasure FrequencyMeasure HeatFluxDensityMeasure HeatingValueMeasure IlluminanceMeasure InductanceMeasure IonConcentrationMeasure IsothermalMoistureCapacityMeasure KinematicViscosityMeasure LengthMeasure LinearForceMeasure LinearMomentMeasure LinearStiffnessMeasure LinearVelocityMeasure LuminousFluxMeasure LuminousIntensityDistributionMeasure LuminousIntensityMeasure MagneticFluxDensityMeasure MagneticFluxMeasure MassDensityMeasure MassFlowRateMeasure MassMeasure MassPerLengthMeasure ModulusOfElasticityMeasure ModulusOfLinearSubgradeReactionMeasure ModulusOfRotationalSubgradeReactionMeasure ModulusOfSubgradeReactionMeasure MoistureDiffusivityMeasure MolecularWeightMeasure MomentOfInertiaMeasure MonetaryMeasure NonNegativeLengthMeasure NormalisedRatioMeasure NumericMeasure ParameterValue PHMeasure PlanarForceMeasure PlaneAngleMeasure PositiveLengthMeasure PositivePlaneAngleMeasure PositiveRatioMeasure PowerMeasure PressureMeasure RadioActivityMeasure RatioMeasure Real RotationalFrequencyMeasure RotationalMassMeasure RotationalStiffnessMeasure SectionalAreaIntegralMeasure SectionModulusMeasure ShearModulusMeasure SolidAngleMeasure SoundPowerLevelMeasure SoundPowerMeasure SoundPressureLevelMeasure SoundPressureMeasure SpecificHeatCapacityMeasure SpecularExponent SpecularRoughness TemperatureGradientMeasure TemperatureRateOfChangeMeasure ThermalAdmittanceMeasure ThermalConductivityMeasure ThermalExpansionCoefficientMeasure ThermalResistanceMeasure ThermalTransmittanceMeasure ThermodynamicTemperatureMeasure TimeMeasure TorqueMeasure VaporPermeabilityMeasure VolumeMeasure VolumetricFlowRateMeasure WarpingConstantMeasure WarpingMomentMeasure
i* ArcIndex CompoundPlaneAngleMeasure LineIndex
x Binary
b Boolean
s BoxAlignment Date DateTime DescriptiveMeasure Duration FontStyle FontVariant FontWeight GloballyUniqueId Identifier Label LanguageId PresentableText Text TextAlignment TextDecoration TextFontName TextTransformation Time URIReference
i CardinalPointReference DayInMonthNumber DayInWeekNumber DimensionCount Integer IntegerCountRateMeasure MonthInYearNumber PositiveInteger TimeStamp
r* ComplexNumber
l Logical
>PropertySetDefinition* PropertySetDefinitionSet
`;

/** The entities IFC4x3 has beside those of IFC4, or with other attributes. */
export const IFC4X3 = `
Alignment<LinearPositioningElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? PredefinedType:e?
AlignmentCant<LinearElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? RailHeadDistance:r
AlignmentCantSegment<AlignmentParameterSegment StartTag:s? EndTag:s? StartDistAlong:r HorizontalLength:r StartCantLeft:r EndCantLeft:r? StartCantRight:r EndCantRight:r? PredefinedType:e
AlignmentHorizontal<LinearElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation?
AlignmentHorizontalSegment<AlignmentParameterSegment StartTag:s? EndTag:s? StartPoint:>CartesianPoint StartDirection:r StartRadiusOfCurvature:r EndRadiusOfCurvature:r SegmentLength:r GravityCenterLineHeight:r? PredefinedType:e
-AlignmentParameterSegment
AlignmentSegment<LinearElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? DesignParameters:>AlignmentParameterSegment
AlignmentVertical<LinearElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation?
AlignmentVerticalSegment<AlignmentParameterSegment StartTag:s? EndTag:s? StartDistAlong:r HorizontalLength:r StartHeight:r StartGradient:r EndGradient:r RadiusOfCurvature:r? PredefinedType:e
Annotation GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? PredefinedType:e?
Axis2PlacementLinear<Placement Location:>Point Axis:>Direction? RefDirection:>Direction?
Bearing<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
BearingType<BuiltElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
Borehole<GeotechnicalAssembly GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s?
Bridge<Facility GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e? PredefinedType:e?
BridgePart<FacilityPart GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e? UsageType:e PredefinedType:e?
BuiltElement<Element GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s?
BuiltElementType<ElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s?
BuiltSystem<System GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? PredefinedType:e? LongName:s?
CaissonFoundation<DeepFoundation GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
CaissonFoundationType<DeepFoundationType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
CartesianPointList2D CoordList:r** TagList:s*?
CartesianPointList3D CoordList:r** TagList:s*?
Classification Source:s? Edition:s? EditionDate:s? Name:s Description:s? Specification:s? ReferenceTokens:s*?
Clothoid<Spiral Position:m ClothoidConstant:r
ComplexProperty Name:s Specification:s? UsageName:s HasProperties:>Property*
ConveyorSegment<FlowSegment GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
ConveyorSegmentType<FlowSegmentType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
CosineSpiral<Spiral Position:m CosineTerm:r ConstantTerm:r?
Course<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
CourseType<BuiltElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
CurveSegment<Segment Transition:e Placement:>Placement SegmentStart:v SegmentLength:v ParentCurve:>Curve
CurveStyleFontAndScaling Name:s? CurveStyleFont:m CurveFontScaling:r
DeepFoundation<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s?
DeepFoundationType<BuiltElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s?
DerivedUnit Elements:>DerivedUnitElement* UnitType:e UserDefinedType:s? Name:s?
-DirectrixCurveSweptAreaSolid<SweptAreaSolid
DirectrixDerivedReferenceSweptAreaSolid<FixedReferenceSweptAreaSolid SweptArea:>ProfileDef Position:>Axis2Placement3D? Directrix:>Curve StartParam:v? EndParam:v? FixedReference:>Direction
DistributionBoard<FlowController GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
DistributionBoardType<FlowControllerType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
EarthworksCut<FeatureElementSubtraction GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
EarthworksElement<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s?
EarthworksFill<EarthworksElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
ElectricFlowTreatmentDevice<FlowTreatmentDevice GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
ElectricFlowTreatmentDeviceType<FlowTreatmentDeviceType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
Facility<SpatialStructureElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e?
-FacilityPart<SpatialStructureElement
FacilityPartCommon<FacilityPart GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e? UsageType:e PredefinedType:e?
FillAreaStyle Name:s? FillStyles:m* ModelOrDraughting:b?
GeographicCRS<CoordinateReferenceSystem Name:s? Description:s? GeodeticDatum:s? PrimeMeridian:s? AngleUnit:>NamedUnit? HeightUnit:>NamedUnit?
Geomodel<GeotechnicalAssembly GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s?
Geoslice<GeotechnicalAssembly GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s?
-GeotechnicalAssembly<GeotechnicalElement
-GeotechnicalElement<Element
GeotechnicalStratum<GeotechnicalElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
GradientCurve<CompositeCurve Segments:>Segment* SelfIntersect:l BaseCurve:>BoundedCurve EndPoint:>Placement?
GridPlacement PlacementRelTo:>ObjectPlacement? PlacementLocation:>VirtualGridIntersection PlacementRefDirection:m?
ImpactProtectionDevice<ElementComponent GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
ImpactProtectionDeviceType<ElementComponentType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
IndexedPolygonalTextureMap<IndexedTextureMap Maps:>SurfaceTexture* MappedTo:>TessellatedFaceSet TexCoords:>TextureVertexList TexCoordIndices:>TextureCoordinateIndices*
Kerb<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
KerbType<BuiltElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
LinearElement<Product GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation?
LinearPlacement<ObjectPlacement PlacementRelTo:>ObjectPlacement? RelativePlacement:>Axis2PlacementLinear CartesianPosition:>Axis2Placement3D?
LinearPositioningElement<PositioningElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation?
LiquidTerminal<FlowTerminal GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
LiquidTerminalType<FlowTerminalType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
MapConversionScaled<MapConversion SourceCRS:m TargetCRS:>CoordinateReferenceSystem Eastings:r Northings:r OrthogonalHeight:r XAxisAbscissa:r? XAxisOrdinate:r? Scale:r? FactorX:r FactorY:r FactorZ:r
MarineFacility<Facility GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e? PredefinedType:e?
MarinePart<FacilityPart GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e? UsageType:e PredefinedType:e?
MaterialRelationship Name:s? Description:s? RelatingMaterial:>Material RelatedMaterials:>Material* MaterialExpression:s?
MobileTelecommunicationsAppliance<FlowTerminal GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
MobileTelecommunicationsApplianceType<FlowTerminalType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
MooringDevice<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
MooringDeviceType<BuiltElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
NavigationElement<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
NavigationElementType<BuiltElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
-OffsetCurve<Curve
OffsetCurveByDistances<OffsetCurve BasisCurve:>Curve OffsetValues:>PointByDistanceExpression* Tag:s?
OpenCrossProfileDef<ProfileDef ProfileType:e ProfileName:s? HorizontalWidths:b Widths:r* Slopes:r* Tags:s*? OffsetPoint:>CartesianPoint?
Pavement<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
PavementType<BuiltElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
PointByDistanceExpression<Point DistanceAlong:v OffsetLateral:r? OffsetVertical:r? OffsetLongitudinal:r? BasisCurve:>Curve
PolynomialCurve<Curve Position:>Placement CoefficientsX:r*? CoefficientsY:r*? CoefficientsZ:r*?
-PositioningElement<Product
PropertyBoundedValue Name:s Specification:s? UpperBoundValue:v? LowerBoundValue:v? Unit:m? SetPointValue:v?
PropertyEnumeratedValue Name:s Specification:s? EnumerationValues:v*? EnumerationReference:>PropertyEnumeration?
PropertyListValue Name:s Specification:s? ListValues:v*? Unit:m?
PropertyReferenceValue Name:s Specification:s? UsageName:s? PropertyReference:m?
PropertySingleValue Name:s Specification:s? NominalValue:v? Unit:m?
PropertyTableValue Name:s Specification:s? DefiningValues:v*? DefinedValues:v*? Expression:s? DefiningUnit:m? DefinedUnit:m? CurveInterpolation:e?
QuantityNumber<PhysicalSimpleQuantity Name:s Description:s? Unit:>NamedUnit? NumberValue:r Formula:s?
Rail<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
RailType<BuiltElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
Railway<Facility GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e? PredefinedType:e?
RailwayPart<FacilityPart GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e? UsageType:e PredefinedType:e?
Referent<PositioningElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? PredefinedType:e?
ReinforcedSoil<EarthworksElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
RelAdheresToElement<RelDecomposes GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? RelatingElement:>Element RelatedSurfaceFeatures:>SurfaceFeature*
RelAssociatesProfileDef<RelAssociates GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? RelatedObjects:m* RelatingProfileDef:>ProfileDef
RelInterferesElements GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? RelatingElement:m RelatedElement:m InterferenceGeometry:>ConnectionGeometry? InterferenceType:s? ImpliedOrder:l InterferenceSpace:>SpatialZone?
RelPositions<RelConnects GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? RelatingPositioningElement:>PositioningElement RelatedProducts:>Product*
RigidOperation<CoordinateOperation SourceCRS:m TargetCRS:>CoordinateReferenceSystem FirstCoordinate:v SecondCoordinate:v Height:r?
Road<Facility GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e? PredefinedType:e?
RoadPart<FacilityPart GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e? UsageType:e PredefinedType:e?
SecondOrderPolynomialSpiral<Spiral Position:m QuadraticTerm:r LinearTerm:r? ConstantTerm:r?
-SectionedSolid<SolidModel
SectionedSolidHorizontal<SectionedSolid Directrix:>Curve CrossSections:>ProfileDef* CrossSectionPositions:>Axis2PlacementLinear*
SectionedSurface<Surface Directrix:>Curve CrossSectionPositions:>Axis2PlacementLinear* CrossSections:>ProfileDef*
-Segment<GeometricRepresentationItem
SegmentedReferenceCurve<CompositeCurve Segments:>Segment* SelfIntersect:l BaseCurve:>BoundedCurve EndPoint:>Placement?
SeventhOrderPolynomialSpiral<Spiral Position:m SepticTerm:r SexticTerm:r? QuinticTerm:r? QuarticTerm:r? CubicTerm:r? QuadraticTerm:r? LinearTerm:r? ConstantTerm:r?
Sign<ElementComponent GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
Signal<FlowTerminal GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
SignalType<FlowTerminalType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
SignType<ElementComponentType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
SineSpiral<Spiral Position:m SineTerm:r LinearTerm:r? ConstantTerm:r?
-Spiral<Curve
StructuralCurveConnection GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? AppliedCondition:>BoundaryCondition? AxisDirection:>Direction
TendonConduit<ReinforcingElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? SteelGrade:s? PredefinedType:e?
TendonConduitType<ReinforcingElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
TextureCoordinateIndices TexCoordIndex:i* TexCoordsOf:>IndexedPolygonalFace
TextureCoordinateIndicesWithVoids<TextureCoordinateIndices TexCoordIndex:i* TexCoordsOf:>IndexedPolygonalFace InnerTexCoordIndices:i**
ThirdOrderPolynomialSpiral<Spiral Position:m CubicTerm:r QuadraticTerm:r? LinearTerm:r? ConstantTerm:r?
TrackElement<BuiltElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
TrackElementType<BuiltElementType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
-TransportationDevice<Element
-TransportationDeviceType<ElementType
TriangulatedIrregularNetwork<TriangulatedFaceSet Coordinates:>CartesianPointList3D Normals:r**? Closed:b? CoordIndex:i** PnIndex:i*? Flags:i*
Vehicle<TransportationDevice GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
VehicleType<TransportationDeviceType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
VibrationDamper<ElementComponent GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
VibrationDamperType<ElementComponentType GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
VirtualElement GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? PredefinedType:e?
WellKnownText WellKnownText:s CoordinateReferenceSystem:>CoordinateReferenceSystem
WorkTime Name:s? DataOrigin:e? UserDefinedDataOrigin:s? RecurrencePattern:>RecurrencePattern? StartDate:s? FinishDate:s?
`;
