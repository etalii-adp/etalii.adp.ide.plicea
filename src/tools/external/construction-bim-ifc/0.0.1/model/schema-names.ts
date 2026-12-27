/* The names of the entities of IFC4 and of their attributes, as ISO 16739-1 defines them, one entity a line, and what
   IFC2x3 and IFC4x3 have different. schema.ts reads it and says what the marks mean. It is data, made from the published
   schemas and never changed by hand. */

/** The entities of IFC4, each with the attributes of its own. */
export const IFC4 = `
ActionRequest<Control PredefinedType:e? Status:s? LongDescription:s?
Actor<Object TheActor:m
ActorRole Role:e UserDefinedRole:s? Description:s?
Actuator<DistributionControlElement PredefinedType:e?
ActuatorType<DistributionControlElementType PredefinedType:e
-Address Purpose:e? Description:s? UserDefinedPurpose:s?
AdvancedBrep<ManifoldSolidBrep
AdvancedBrepWithVoids<AdvancedBrep Voids:>ClosedShell*
AdvancedFace<FaceSurface
AirTerminal<FlowTerminal PredefinedType:e?
AirTerminalBox<FlowController PredefinedType:e?
AirTerminalBoxType<FlowControllerType PredefinedType:e
AirTerminalType<FlowTerminalType PredefinedType:e
AirToAirHeatRecovery<EnergyConversionDevice PredefinedType:e?
AirToAirHeatRecoveryType<EnergyConversionDeviceType PredefinedType:e
Alarm<DistributionControlElement PredefinedType:e?
AlarmType<DistributionControlElementType PredefinedType:e
Annotation<Product
AnnotationFillArea<GeometricRepresentationItem OuterBoundary:>Curve InnerBoundaries:>Curve*?
Application ApplicationDeveloper:>Organization Version:s ApplicationFullName:s ApplicationIdentifier:s
AppliedValue Name:s? Description:s? AppliedValue:m? UnitBasis:>MeasureWithUnit? ApplicableDate:s? FixedUntilDate:s? Category:s? Condition:s? ArithmeticOperator:e? Components:>AppliedValue*?
Approval Identifier:s? Name:s? Description:s? TimeOfApproval:s? Status:s? Level:s? Qualifier:s? RequestingApproval:m? GivingApproval:m?
ApprovalRelationship<ResourceLevelRelationship RelatingApproval:>Approval RelatedApprovals:>Approval*
ArbitraryClosedProfileDef<ProfileDef OuterCurve:>Curve
ArbitraryOpenProfileDef<ProfileDef Curve:>BoundedCurve
ArbitraryProfileDefWithVoids<ArbitraryClosedProfileDef InnerCurves:>Curve*
Asset<Group Identification:s? OriginalValue:>CostValue? CurrentValue:>CostValue? TotalReplacementCost:>CostValue? Owner:m? User:m? ResponsiblePerson:>Person? IncorporationDate:s? DepreciatedValue:>CostValue?
AsymmetricIShapeProfileDef<ParameterizedProfileDef BottomFlangeWidth:r OverallDepth:r WebThickness:r BottomFlangeThickness:r BottomFlangeFilletRadius:r? TopFlangeWidth:r TopFlangeThickness:r? TopFlangeFilletRadius:r? BottomFlangeEdgeRadius:r? BottomFlangeSlope:r? TopFlangeEdgeRadius:r? TopFlangeSlope:r?
AudioVisualAppliance<FlowTerminal PredefinedType:e?
AudioVisualApplianceType<FlowTerminalType PredefinedType:e
Axis1Placement<Placement Axis:>Direction?
Axis2Placement2D<Placement RefDirection:>Direction?
Axis2Placement3D<Placement Axis:>Direction? RefDirection:>Direction?
Beam<BuildingElement PredefinedType:e?
BeamStandardCase<Beam
BeamType<BuildingElementType PredefinedType:e
BlobTexture<SurfaceTexture RasterFormat:s RasterCode:x
Block<CsgPrimitive3D XLength:r YLength:r ZLength:r
Boiler<EnergyConversionDevice PredefinedType:e?
BoilerType<EnergyConversionDeviceType PredefinedType:e
BooleanClippingResult<BooleanResult
BooleanResult<GeometricRepresentationItem Operator:e FirstOperand:m SecondOperand:m
-BoundaryCondition Name:s?
BoundaryCurve<CompositeCurveOnSurface
BoundaryEdgeCondition<BoundaryCondition TranslationalStiffnessByLengthX:v? TranslationalStiffnessByLengthY:v? TranslationalStiffnessByLengthZ:v? RotationalStiffnessByLengthX:v? RotationalStiffnessByLengthY:v? RotationalStiffnessByLengthZ:v?
BoundaryFaceCondition<BoundaryCondition TranslationalStiffnessByAreaX:v? TranslationalStiffnessByAreaY:v? TranslationalStiffnessByAreaZ:v?
BoundaryNodeCondition<BoundaryCondition TranslationalStiffnessX:v? TranslationalStiffnessY:v? TranslationalStiffnessZ:v? RotationalStiffnessX:v? RotationalStiffnessY:v? RotationalStiffnessZ:v?
BoundaryNodeConditionWarping<BoundaryNodeCondition WarpingStiffness:v?
-BoundedCurve<Curve
-BoundedSurface<Surface
BoundingBox<GeometricRepresentationItem Corner:>CartesianPoint XDim:r YDim:r ZDim:r
BoxedHalfSpace<HalfSpaceSolid Enclosure:>BoundingBox
-BSplineCurve<BoundedCurve Degree:i ControlPointsList:>CartesianPoint* CurveForm:e ClosedCurve:l SelfIntersect:l
BSplineCurveWithKnots<BSplineCurve KnotMultiplicities:i* Knots:r* KnotSpec:e
-BSplineSurface<BoundedSurface UDegree:i VDegree:i ControlPointsList:>CartesianPoint** SurfaceForm:e UClosed:l VClosed:l SelfIntersect:l
BSplineSurfaceWithKnots<BSplineSurface UMultiplicities:i* VMultiplicities:i* UKnots:r* VKnots:r* KnotSpec:e
Building<SpatialStructureElement ElevationOfRefHeight:r? ElevationOfTerrain:r? BuildingAddress:>PostalAddress?
-BuildingElement<Element
BuildingElementPart<ElementComponent PredefinedType:e?
BuildingElementPartType<ElementComponentType PredefinedType:e
BuildingElementProxy<BuildingElement PredefinedType:e?
BuildingElementProxyType<BuildingElementType PredefinedType:e
-BuildingElementType<ElementType
BuildingStorey<SpatialStructureElement Elevation:r?
BuildingSystem<System PredefinedType:e? LongName:s?
Burner<EnergyConversionDevice PredefinedType:e?
BurnerType<EnergyConversionDeviceType PredefinedType:e
CableCarrierFitting<FlowFitting PredefinedType:e?
CableCarrierFittingType<FlowFittingType PredefinedType:e
CableCarrierSegment<FlowSegment PredefinedType:e?
CableCarrierSegmentType<FlowSegmentType PredefinedType:e
CableFitting<FlowFitting PredefinedType:e?
CableFittingType<FlowFittingType PredefinedType:e
CableSegment<FlowSegment PredefinedType:e?
CableSegmentType<FlowSegmentType PredefinedType:e
CartesianPoint<Point Coordinates:r*
-CartesianPointList<GeometricRepresentationItem
CartesianPointList2D<CartesianPointList CoordList:r**
CartesianPointList3D<CartesianPointList CoordList:r**
-CartesianTransformationOperator<GeometricRepresentationItem Axis1:>Direction? Axis2:>Direction? LocalOrigin:>CartesianPoint Scale:r?
CartesianTransformationOperator2D<CartesianTransformationOperator
CartesianTransformationOperator2DnonUniform<CartesianTransformationOperator2D Scale2:r?
CartesianTransformationOperator3D<CartesianTransformationOperator Axis3:>Direction?
CartesianTransformationOperator3DnonUniform<CartesianTransformationOperator3D Scale2:r? Scale3:r?
CenterLineProfileDef<ArbitraryOpenProfileDef Thickness:r
Chiller<EnergyConversionDevice PredefinedType:e?
ChillerType<EnergyConversionDeviceType PredefinedType:e
Chimney<BuildingElement PredefinedType:e?
ChimneyType<BuildingElementType PredefinedType:e
Circle<Conic Radius:r
CircleHollowProfileDef<CircleProfileDef WallThickness:r
CircleProfileDef<ParameterizedProfileDef Radius:r
CivilElement<Element
CivilElementType<ElementType
Classification<ExternalInformation Source:s? Edition:s? EditionDate:s? Name:s Description:s? Location:s? ReferenceTokens:s*?
ClassificationReference<ExternalReference ReferencedSource:m? Description:s? Sort:s?
ClosedShell<ConnectedFaceSet
Coil<EnergyConversionDevice PredefinedType:e?
CoilType<EnergyConversionDeviceType PredefinedType:e
ColourRgb<ColourSpecification Red:r Green:r Blue:r
ColourRgbList<PresentationItem ColourList:r**
-ColourSpecification<PresentationItem Name:s?
Column<BuildingElement PredefinedType:e?
ColumnStandardCase<Column
ColumnType<BuildingElementType PredefinedType:e
CommunicationsAppliance<FlowTerminal PredefinedType:e?
CommunicationsApplianceType<FlowTerminalType PredefinedType:e
ComplexProperty<Property UsageName:s HasProperties:>Property*
ComplexPropertyTemplate<PropertyTemplate UsageName:s? TemplateType:e? HasPropertyTemplates:>PropertyTemplate*?
CompositeCurve<BoundedCurve Segments:>CompositeCurveSegment* SelfIntersect:l
CompositeCurveOnSurface<CompositeCurve
CompositeCurveSegment<GeometricRepresentationItem Transition:e SameSense:b ParentCurve:>Curve
CompositeProfileDef<ProfileDef Profiles:>ProfileDef* Label:s?
Compressor<FlowMovingDevice PredefinedType:e?
CompressorType<FlowMovingDeviceType PredefinedType:e
Condenser<EnergyConversionDevice PredefinedType:e?
CondenserType<EnergyConversionDeviceType PredefinedType:e
-Conic<Curve Position:m
ConnectedFaceSet<TopologicalRepresentationItem CfsFaces:>Face*
ConnectionCurveGeometry<ConnectionGeometry CurveOnRelatingElement:m CurveOnRelatedElement:m?
-ConnectionGeometry
ConnectionPointEccentricity<ConnectionPointGeometry EccentricityInX:r? EccentricityInY:r? EccentricityInZ:r?
ConnectionPointGeometry<ConnectionGeometry PointOnRelatingElement:m PointOnRelatedElement:m?
ConnectionSurfaceGeometry<ConnectionGeometry SurfaceOnRelatingElement:m SurfaceOnRelatedElement:m?
ConnectionVolumeGeometry<ConnectionGeometry VolumeOnRelatingElement:m VolumeOnRelatedElement:m?
-Constraint Name:s Description:s? ConstraintGrade:e ConstraintSource:s? CreatingActor:m? CreationTime:s? UserDefinedGrade:s?
ConstructionEquipmentResource<ConstructionResource PredefinedType:e?
ConstructionEquipmentResourceType<ConstructionResourceType PredefinedType:e
ConstructionMaterialResource<ConstructionResource PredefinedType:e?
ConstructionMaterialResourceType<ConstructionResourceType PredefinedType:e
ConstructionProductResource<ConstructionResource PredefinedType:e?
ConstructionProductResourceType<ConstructionResourceType PredefinedType:e
-ConstructionResource<Resource Usage:>ResourceTime? BaseCosts:>AppliedValue*? BaseQuantity:>PhysicalQuantity?
-ConstructionResourceType<TypeResource BaseCosts:>AppliedValue*? BaseQuantity:>PhysicalQuantity?
-Context<ObjectDefinition ObjectType:s? LongName:s? Phase:s? RepresentationContexts:>RepresentationContext*? UnitsInContext:>UnitAssignment?
ContextDependentUnit<NamedUnit Name:s
-Control<Object Identification:s?
Controller<DistributionControlElement PredefinedType:e?
ControllerType<DistributionControlElementType PredefinedType:e
ConversionBasedUnit<NamedUnit Name:s ConversionFactor:>MeasureWithUnit
ConversionBasedUnitWithOffset<ConversionBasedUnit ConversionOffset:r
CooledBeam<EnergyConversionDevice PredefinedType:e?
CooledBeamType<EnergyConversionDeviceType PredefinedType:e
CoolingTower<EnergyConversionDevice PredefinedType:e?
CoolingTowerType<EnergyConversionDeviceType PredefinedType:e
-CoordinateOperation SourceCRS:m TargetCRS:>CoordinateReferenceSystem
-CoordinateReferenceSystem Name:s Description:s? GeodeticDatum:s? VerticalDatum:s?
CostItem<Control PredefinedType:e? CostValues:>CostValue*? CostQuantities:>PhysicalQuantity*?
CostSchedule<Control PredefinedType:e? Status:s? SubmittedOn:s? UpdateDate:s?
CostValue<AppliedValue
Covering<BuildingElement PredefinedType:e?
CoveringType<BuildingElementType PredefinedType:e
CrewResource<ConstructionResource PredefinedType:e?
CrewResourceType<ConstructionResourceType PredefinedType:e
-CsgPrimitive3D<GeometricRepresentationItem Position:>Axis2Placement3D
CsgSolid<SolidModel TreeRootExpression:m
CShapeProfileDef<ParameterizedProfileDef Depth:r Width:r WallThickness:r Girth:r InternalFilletRadius:r?
CurrencyRelationship<ResourceLevelRelationship RelatingMonetaryUnit:>MonetaryUnit RelatedMonetaryUnit:>MonetaryUnit ExchangeRate:r RateDateTime:s? RateSource:>LibraryInformation?
CurtainWall<BuildingElement PredefinedType:e?
CurtainWallType<BuildingElementType PredefinedType:e
-Curve<GeometricRepresentationItem
CurveBoundedPlane<BoundedSurface BasisSurface:>Plane OuterBoundary:>Curve InnerBoundaries:>Curve*
CurveBoundedSurface<BoundedSurface BasisSurface:>Surface Boundaries:>BoundaryCurve* ImplicitOuter:b
CurveStyle<PresentationStyle CurveFont:m? CurveWidth:v? CurveColour:m? ModelOrDraughting:b?
CurveStyleFont<PresentationItem Name:s? PatternList:>CurveStyleFontPattern*
CurveStyleFontAndScaling<PresentationItem Name:s? CurveFont:m CurveFontScaling:r
CurveStyleFontPattern<PresentationItem VisibleSegmentLength:r InvisibleSegmentLength:r
CylindricalSurface<ElementarySurface Radius:r
Damper<FlowController PredefinedType:e?
DamperType<FlowControllerType PredefinedType:e
DerivedProfileDef<ProfileDef ParentProfile:>ProfileDef Operator:>CartesianTransformationOperator2D Label:s?
DerivedUnit Elements:>DerivedUnitElement* UnitType:e UserDefinedType:s?
DerivedUnitElement Unit:>NamedUnit Exponent:i
DimensionalExponents LengthExponent:i MassExponent:i TimeExponent:i ElectricCurrentExponent:i ThermodynamicTemperatureExponent:i AmountOfSubstanceExponent:i LuminousIntensityExponent:i
Direction<GeometricRepresentationItem DirectionRatios:r*
DiscreteAccessory<ElementComponent PredefinedType:e?
DiscreteAccessoryType<ElementComponentType PredefinedType:e
DistributionChamberElement<DistributionFlowElement PredefinedType:e?
DistributionChamberElementType<DistributionFlowElementType PredefinedType:e
DistributionCircuit<DistributionSystem
DistributionControlElement<DistributionElement
-DistributionControlElementType<DistributionElementType
DistributionElement<Element
DistributionElementType<ElementType
DistributionFlowElement<DistributionElement
-DistributionFlowElementType<DistributionElementType
DistributionPort<Port FlowDirection:e? PredefinedType:e? SystemType:e?
DistributionSystem<System LongName:s? PredefinedType:e?
DocumentInformation<ExternalInformation Identification:s Name:s Description:s? Location:s? Purpose:s? IntendedUse:s? Scope:s? Revision:s? DocumentOwner:m? Editors:m*? CreationTime:s? LastRevisionTime:s? ElectronicFormat:s? ValidFrom:s? ValidUntil:s? Confidentiality:e? Status:e?
DocumentInformationRelationship<ResourceLevelRelationship RelatingDocument:>DocumentInformation RelatedDocuments:>DocumentInformation* RelationshipType:s?
DocumentReference<ExternalReference Description:s? ReferencedDocument:>DocumentInformation?
Door<BuildingElement OverallHeight:r? OverallWidth:r? PredefinedType:e? OperationType:e? UserDefinedOperationType:s?
DoorLiningProperties<PreDefinedPropertySet LiningDepth:r? LiningThickness:r? ThresholdDepth:r? ThresholdThickness:r? TransomThickness:r? TransomOffset:r? LiningOffset:r? ThresholdOffset:r? CasingThickness:r? CasingDepth:r? ShapeAspectStyle:>ShapeAspect? LiningToPanelOffsetX:r? LiningToPanelOffsetY:r?
DoorPanelProperties<PreDefinedPropertySet PanelDepth:r? PanelOperation:e PanelWidth:r? PanelPosition:e ShapeAspectStyle:>ShapeAspect?
DoorStandardCase<Door
DoorStyle<TypeProduct OperationType:e ConstructionType:e ParameterTakesPrecedence:b Sizeable:b
DoorType<BuildingElementType PredefinedType:e OperationType:e ParameterTakesPrecedence:b? UserDefinedOperationType:s?
DraughtingPreDefinedColour<PreDefinedColour
DraughtingPreDefinedCurveFont<PreDefinedCurveFont
DuctFitting<FlowFitting PredefinedType:e?
DuctFittingType<FlowFittingType PredefinedType:e
DuctSegment<FlowSegment PredefinedType:e?
DuctSegmentType<FlowSegmentType PredefinedType:e
DuctSilencer<FlowTreatmentDevice PredefinedType:e?
DuctSilencerType<FlowTreatmentDeviceType PredefinedType:e
Edge<TopologicalRepresentationItem EdgeStart:>Vertex EdgeEnd:>Vertex
EdgeCurve<Edge EdgeGeometry:>Curve SameSense:b
EdgeLoop<Loop EdgeList:>OrientedEdge*
ElectricAppliance<FlowTerminal PredefinedType:e?
ElectricApplianceType<FlowTerminalType PredefinedType:e
ElectricDistributionBoard<FlowController PredefinedType:e?
ElectricDistributionBoardType<FlowControllerType PredefinedType:e
ElectricFlowStorageDevice<FlowStorageDevice PredefinedType:e?
ElectricFlowStorageDeviceType<FlowStorageDeviceType PredefinedType:e
ElectricGenerator<EnergyConversionDevice PredefinedType:e?
ElectricGeneratorType<EnergyConversionDeviceType PredefinedType:e
ElectricMotor<EnergyConversionDevice PredefinedType:e?
ElectricMotorType<EnergyConversionDeviceType PredefinedType:e
ElectricTimeControl<FlowController PredefinedType:e?
ElectricTimeControlType<FlowControllerType PredefinedType:e
-Element<Product Tag:s?
-ElementarySurface<Surface Position:>Axis2Placement3D
ElementAssembly<Element AssemblyPlace:e? PredefinedType:e?
ElementAssemblyType<ElementType PredefinedType:e
-ElementComponent<Element
-ElementComponentType<ElementType
ElementQuantity<QuantitySet MethodOfMeasurement:s? Quantities:>PhysicalQuantity*
-ElementType<TypeProduct ElementType:s?
Ellipse<Conic SemiAxis1:r SemiAxis2:r
EllipseProfileDef<ParameterizedProfileDef SemiAxis1:r SemiAxis2:r
EnergyConversionDevice<DistributionFlowElement
-EnergyConversionDeviceType<DistributionFlowElementType
Engine<EnergyConversionDevice PredefinedType:e?
EngineType<EnergyConversionDeviceType PredefinedType:e
EvaporativeCooler<EnergyConversionDevice PredefinedType:e?
EvaporativeCoolerType<EnergyConversionDeviceType PredefinedType:e
Evaporator<EnergyConversionDevice PredefinedType:e?
EvaporatorType<EnergyConversionDeviceType PredefinedType:e
Event<Process PredefinedType:e? EventTriggerType:e? UserDefinedEventTriggerType:s? EventOccurenceTime:>EventTime?
EventTime<SchedulingTime ActualDate:s? EarlyDate:s? LateDate:s? ScheduleDate:s?
EventType<TypeProcess PredefinedType:e EventTriggerType:e UserDefinedEventTriggerType:s?
-ExtendedProperties<PropertyAbstraction Name:s? Description:s? Properties:>Property*
-ExternalInformation
ExternallyDefinedHatchStyle<ExternalReference
ExternallyDefinedSurfaceStyle<ExternalReference
ExternallyDefinedTextFont<ExternalReference
-ExternalReference Location:s? Identification:s? Name:s?
ExternalReferenceRelationship<ResourceLevelRelationship RelatingReference:>ExternalReference RelatedResourceObjects:m*
ExternalSpatialElement<ExternalSpatialStructureElement PredefinedType:e?
-ExternalSpatialStructureElement<SpatialElement
ExtrudedAreaSolid<SweptAreaSolid ExtrudedDirection:>Direction Depth:r
ExtrudedAreaSolidTapered<ExtrudedAreaSolid EndSweptArea:>ProfileDef
Face<TopologicalRepresentationItem Bounds:>FaceBound*
FaceBasedSurfaceModel<GeometricRepresentationItem FbsmFaces:>ConnectedFaceSet*
FaceBound<TopologicalRepresentationItem Bound:>Loop Orientation:b
FaceOuterBound<FaceBound
FaceSurface<Face FaceSurface:>Surface SameSense:b
FacetedBrep<ManifoldSolidBrep
FacetedBrepWithVoids<FacetedBrep Voids:>ClosedShell*
FailureConnectionCondition<StructuralConnectionCondition TensionFailureX:r? TensionFailureY:r? TensionFailureZ:r? CompressionFailureX:r? CompressionFailureY:r? CompressionFailureZ:r?
Fan<FlowMovingDevice PredefinedType:e?
FanType<FlowMovingDeviceType PredefinedType:e
Fastener<ElementComponent PredefinedType:e?
FastenerType<ElementComponentType PredefinedType:e
-FeatureElement<Element
-FeatureElementAddition<FeatureElement
-FeatureElementSubtraction<FeatureElement
FillAreaStyle<PresentationStyle FillStyles:m* ModelorDraughting:b?
FillAreaStyleHatching<GeometricRepresentationItem HatchLineAppearance:>CurveStyle StartOfNextHatchLine:m PointOfReferenceHatchLine:>CartesianPoint? PatternStart:>CartesianPoint? HatchLineAngle:r
FillAreaStyleTiles<GeometricRepresentationItem TilingPattern:>Vector* Tiles:>StyledItem* TilingScale:r
Filter<FlowTreatmentDevice PredefinedType:e?
FilterType<FlowTreatmentDeviceType PredefinedType:e
FireSuppressionTerminal<FlowTerminal PredefinedType:e?
FireSuppressionTerminalType<FlowTerminalType PredefinedType:e
FixedReferenceSweptAreaSolid<SweptAreaSolid Directrix:>Curve StartParam:r? EndParam:r? FixedReference:>Direction
FlowController<DistributionFlowElement
-FlowControllerType<DistributionFlowElementType
FlowFitting<DistributionFlowElement
-FlowFittingType<DistributionFlowElementType
FlowInstrument<DistributionControlElement PredefinedType:e?
FlowInstrumentType<DistributionControlElementType PredefinedType:e
FlowMeter<FlowController PredefinedType:e?
FlowMeterType<FlowControllerType PredefinedType:e
FlowMovingDevice<DistributionFlowElement
-FlowMovingDeviceType<DistributionFlowElementType
FlowSegment<DistributionFlowElement
-FlowSegmentType<DistributionFlowElementType
FlowStorageDevice<DistributionFlowElement
-FlowStorageDeviceType<DistributionFlowElementType
FlowTerminal<DistributionFlowElement
-FlowTerminalType<DistributionFlowElementType
FlowTreatmentDevice<DistributionFlowElement
-FlowTreatmentDeviceType<DistributionFlowElementType
Footing<BuildingElement PredefinedType:e?
FootingType<BuildingElementType PredefinedType:e
FurnishingElement<Element
FurnishingElementType<ElementType
Furniture<FurnishingElement PredefinedType:e?
FurnitureType<FurnishingElementType AssemblyPlace:e PredefinedType:e?
GeographicElement<Element PredefinedType:e?
GeographicElementType<ElementType PredefinedType:e
GeometricCurveSet<GeometricSet
GeometricRepresentationContext<RepresentationContext CoordinateSpaceDimension:i Precision:r? WorldCoordinateSystem:m TrueNorth:>Direction?
-GeometricRepresentationItem<RepresentationItem
GeometricRepresentationSubContext<GeometricRepresentationContext ParentContext:>GeometricRepresentationContext TargetScale:r? TargetView:e UserDefinedTargetView:s? =CoordinateSpaceDimension,Precision,WorldCoordinateSystem,TrueNorth
GeometricSet<GeometricRepresentationItem Elements:m*
Grid<Product UAxes:>GridAxis* VAxes:>GridAxis* WAxes:>GridAxis*? PredefinedType:e?
GridAxis AxisTag:s? AxisCurve:>Curve SameSense:b
GridPlacement<ObjectPlacement PlacementLocation:>VirtualGridIntersection PlacementRefDirection:m?
Group<Object
HalfSpaceSolid<GeometricRepresentationItem BaseSurface:>Surface AgreementFlag:b
HeatExchanger<EnergyConversionDevice PredefinedType:e?
HeatExchangerType<EnergyConversionDeviceType PredefinedType:e
Humidifier<EnergyConversionDevice PredefinedType:e?
HumidifierType<EnergyConversionDeviceType PredefinedType:e
ImageTexture<SurfaceTexture URLReference:s
IndexedColourMap<PresentationItem MappedTo:>TessellatedFaceSet Opacity:r? Colours:>ColourRgbList ColourIndex:i*
IndexedPolyCurve<BoundedCurve Points:>CartesianPointList Segments:v*? SelfIntersect:b?
IndexedPolygonalFace<TessellatedItem CoordIndex:i*
IndexedPolygonalFaceWithVoids<IndexedPolygonalFace InnerCoordIndices:i**
-IndexedTextureMap<TextureCoordinate MappedTo:>TessellatedFaceSet TexCoords:>TextureVertexList
IndexedTriangleTextureMap<IndexedTextureMap TexCoordIndex:i**?
Interceptor<FlowTreatmentDevice PredefinedType:e?
InterceptorType<FlowTreatmentDeviceType PredefinedType:e
IntersectionCurve<SurfaceCurve
Inventory<Group PredefinedType:e? Jurisdiction:m? ResponsiblePersons:>Person*? LastUpdateDate:s? CurrentValue:>CostValue? OriginalValue:>CostValue?
IrregularTimeSeries<TimeSeries Values:>IrregularTimeSeriesValue*
IrregularTimeSeriesValue TimeStamp:s ListValues:v*
IShapeProfileDef<ParameterizedProfileDef OverallWidth:r OverallDepth:r WebThickness:r FlangeThickness:r FilletRadius:r? FlangeEdgeRadius:r? FlangeSlope:r?
JunctionBox<FlowFitting PredefinedType:e?
JunctionBoxType<FlowFittingType PredefinedType:e
LaborResource<ConstructionResource PredefinedType:e?
LaborResourceType<ConstructionResourceType PredefinedType:e
LagTime<SchedulingTime LagValue:v DurationType:e
Lamp<FlowTerminal PredefinedType:e?
LampType<FlowTerminalType PredefinedType:e
LibraryInformation<ExternalInformation Name:s Version:s? Publisher:m? VersionDate:s? Location:s? Description:s?
LibraryReference<ExternalReference Description:s? Language:s? ReferencedLibrary:>LibraryInformation?
LightDistributionData MainPlaneAngle:r SecondaryPlaneAngle:r* LuminousIntensity:r*
LightFixture<FlowTerminal PredefinedType:e?
LightFixtureType<FlowTerminalType PredefinedType:e
LightIntensityDistribution LightDistributionCurve:e DistributionData:>LightDistributionData*
-LightSource<GeometricRepresentationItem Name:s? LightColour:>ColourRgb AmbientIntensity:r? Intensity:r?
LightSourceAmbient<LightSource
LightSourceDirectional<LightSource Orientation:>Direction
LightSourceGoniometric<LightSource Position:>Axis2Placement3D ColourAppearance:>ColourRgb? ColourTemperature:r LuminousFlux:r LightEmissionSource:e LightDistributionDataSource:m
LightSourcePositional<LightSource Position:>CartesianPoint Radius:r ConstantAttenuation:r DistanceAttenuation:r QuadricAttenuation:r
LightSourceSpot<LightSourcePositional Orientation:>Direction ConcentrationExponent:r? SpreadAngle:r BeamWidthAngle:r
Line<Curve Pnt:>CartesianPoint Dir:>Vector
LocalPlacement<ObjectPlacement PlacementRelTo:>ObjectPlacement? RelativePlacement:m
Loop<TopologicalRepresentationItem
LShapeProfileDef<ParameterizedProfileDef Depth:r Width:r? Thickness:r FilletRadius:r? EdgeRadius:r? LegSlope:r?
-ManifoldSolidBrep<SolidModel Outer:>ClosedShell
MapConversion<CoordinateOperation Eastings:r Northings:r OrthogonalHeight:r XAxisAbscissa:r? XAxisOrdinate:r? Scale:r?
MappedItem<RepresentationItem MappingSource:>RepresentationMap MappingTarget:>CartesianTransformationOperator
Material<MaterialDefinition Name:s Description:s? Category:s?
MaterialClassificationRelationship MaterialClassifications:m* ClassifiedMaterial:>Material
MaterialConstituent<MaterialDefinition Name:s? Description:s? Material:>Material Fraction:r? Category:s?
MaterialConstituentSet<MaterialDefinition Name:s? Description:s? MaterialConstituents:>MaterialConstituent*?
-MaterialDefinition
MaterialDefinitionRepresentation<ProductRepresentation RepresentedMaterial:>Material
MaterialLayer<MaterialDefinition Material:>Material? LayerThickness:r IsVentilated:l? Name:s? Description:s? Category:s? Priority:i?
MaterialLayerSet<MaterialDefinition MaterialLayers:>MaterialLayer* LayerSetName:s? Description:s?
MaterialLayerSetUsage<MaterialUsageDefinition ForLayerSet:>MaterialLayerSet LayerSetDirection:e DirectionSense:e OffsetFromReferenceLine:r ReferenceExtent:r?
MaterialLayerWithOffsets<MaterialLayer OffsetDirection:e OffsetValues:r*
MaterialList Materials:>Material*
MaterialProfile<MaterialDefinition Name:s? Description:s? Material:>Material? Profile:>ProfileDef Priority:i? Category:s?
MaterialProfileSet<MaterialDefinition Name:s? Description:s? MaterialProfiles:>MaterialProfile* CompositeProfile:>CompositeProfileDef?
MaterialProfileSetUsage<MaterialUsageDefinition ForProfileSet:>MaterialProfileSet CardinalPoint:i? ReferenceExtent:r?
MaterialProfileSetUsageTapering<MaterialProfileSetUsage ForProfileEndSet:>MaterialProfileSet CardinalEndPoint:i?
MaterialProfileWithOffsets<MaterialProfile OffsetValues:r*
MaterialProperties<ExtendedProperties Material:>MaterialDefinition
MaterialRelationship<ResourceLevelRelationship RelatingMaterial:>Material RelatedMaterials:>Material* Expression:s?
-MaterialUsageDefinition
MeasureWithUnit ValueComponent:v UnitComponent:m
MechanicalFastener<ElementComponent NominalDiameter:r? NominalLength:r? PredefinedType:e?
MechanicalFastenerType<ElementComponentType PredefinedType:e NominalDiameter:r? NominalLength:r?
MedicalDevice<FlowTerminal PredefinedType:e?
MedicalDeviceType<FlowTerminalType PredefinedType:e
Member<BuildingElement PredefinedType:e?
MemberStandardCase<Member
MemberType<BuildingElementType PredefinedType:e
Metric<Constraint Benchmark:e ValueSource:s? DataValue:m? ReferencePath:>Reference?
MirroredProfileDef<DerivedProfileDef =Operator
MonetaryUnit Currency:s
MotorConnection<EnergyConversionDevice PredefinedType:e?
MotorConnectionType<EnergyConversionDeviceType PredefinedType:e
-NamedUnit Dimensions:>DimensionalExponents UnitType:e
-Object<ObjectDefinition ObjectType:s?
-ObjectDefinition<Root
Objective<Constraint BenchmarkValues:>Constraint*? LogicalAggregator:e? ObjectiveQualifier:e UserDefinedQualifier:s?
-ObjectPlacement
Occupant<Actor PredefinedType:e?
OffsetCurve2D<Curve BasisCurve:>Curve Distance:r SelfIntersect:l
OffsetCurve3D<Curve BasisCurve:>Curve Distance:r SelfIntersect:l RefDirection:>Direction
OpeningElement<FeatureElementSubtraction PredefinedType:e?
OpeningStandardCase<OpeningElement
OpenShell<ConnectedFaceSet
Organization Identification:s? Name:s Description:s? Roles:>ActorRole*? Addresses:>Address*?
OrganizationRelationship<ResourceLevelRelationship RelatingOrganization:>Organization RelatedOrganizations:>Organization*
OrientedEdge<Edge EdgeElement:>Edge Orientation:b =EdgeStart,EdgeEnd
OuterBoundaryCurve<BoundaryCurve
Outlet<FlowTerminal PredefinedType:e?
OutletType<FlowTerminalType PredefinedType:e
OwnerHistory OwningUser:>PersonAndOrganization OwningApplication:>Application State:e? ChangeAction:e? LastModifiedDate:i? LastModifyingUser:>PersonAndOrganization? LastModifyingApplication:>Application? CreationDate:i
-ParameterizedProfileDef<ProfileDef Position:>Axis2Placement2D?
Path<TopologicalRepresentationItem EdgeList:>OrientedEdge*
Pcurve<Curve BasisSurface:>Surface ReferenceCurve:>Curve
PerformanceHistory<Control LifeCyclePhase:s PredefinedType:e?
PermeableCoveringProperties<PreDefinedPropertySet OperationType:e PanelPosition:e FrameDepth:r? FrameThickness:r? ShapeAspectStyle:>ShapeAspect?
Permit<Control PredefinedType:e? Status:s? LongDescription:s?
Person Identification:s? FamilyName:s? GivenName:s? MiddleNames:s*? PrefixTitles:s*? SuffixTitles:s*? Roles:>ActorRole*? Addresses:>Address*?
PersonAndOrganization ThePerson:>Person TheOrganization:>Organization Roles:>ActorRole*?
PhysicalComplexQuantity<PhysicalQuantity HasQuantities:>PhysicalQuantity* Discrimination:s Quality:s? Usage:s?
-PhysicalQuantity Name:s Description:s?
-PhysicalSimpleQuantity<PhysicalQuantity Unit:>NamedUnit?
Pile<BuildingElement PredefinedType:e? ConstructionType:e?
PileType<BuildingElementType PredefinedType:e
PipeFitting<FlowFitting PredefinedType:e?
PipeFittingType<FlowFittingType PredefinedType:e
PipeSegment<FlowSegment PredefinedType:e?
PipeSegmentType<FlowSegmentType PredefinedType:e
PixelTexture<SurfaceTexture Width:i Height:i ColourComponents:i Pixel:x*
-Placement<GeometricRepresentationItem Location:>CartesianPoint
PlanarBox<PlanarExtent Placement:m
PlanarExtent<GeometricRepresentationItem SizeInX:r SizeInY:r
Plane<ElementarySurface
Plate<BuildingElement PredefinedType:e?
PlateStandardCase<Plate
PlateType<BuildingElementType PredefinedType:e
-Point<GeometricRepresentationItem
PointOnCurve<Point BasisCurve:>Curve PointParameter:r
PointOnSurface<Point BasisSurface:>Surface PointParameterU:r PointParameterV:r
PolygonalBoundedHalfSpace<HalfSpaceSolid Position:>Axis2Placement3D PolygonalBoundary:>BoundedCurve
PolygonalFaceSet<TessellatedFaceSet Closed:b? Faces:>IndexedPolygonalFace* PnIndex:i*?
Polyline<BoundedCurve Points:>CartesianPoint*
PolyLoop<Loop Polygon:>CartesianPoint*
-Port<Product
PostalAddress<Address InternalLocation:s? AddressLines:s*? PostalBox:s? Town:s? Region:s? PostalCode:s? Country:s?
-PreDefinedColour<PreDefinedItem
-PreDefinedCurveFont<PreDefinedItem
-PreDefinedItem<PresentationItem Name:s
-PreDefinedProperties<PropertyAbstraction
-PreDefinedPropertySet<PropertySetDefinition
-PreDefinedTextFont<PreDefinedItem
-PresentationItem
PresentationLayerAssignment Name:s Description:s? AssignedItems:m* Identifier:s?
PresentationLayerWithStyle<PresentationLayerAssignment LayerOn:l LayerFrozen:l LayerBlocked:l LayerStyles:>PresentationStyle*
-PresentationStyle Name:s?
PresentationStyleAssignment Styles:m*
Procedure<Process PredefinedType:e?
ProcedureType<TypeProcess PredefinedType:e
-Process<Object Identification:s? LongDescription:s?
-Product<Object ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation?
ProductDefinitionShape<ProductRepresentation
-ProductRepresentation Name:s? Description:s? Representations:>Representation*
ProfileDef ProfileType:e ProfileName:s?
ProfileProperties<ExtendedProperties ProfileDefinition:>ProfileDef
Project<Context
ProjectedCRS<CoordinateReferenceSystem MapProjection:s? MapZone:s? MapUnit:>NamedUnit?
ProjectionElement<FeatureElementAddition PredefinedType:e?
ProjectLibrary<Context
ProjectOrder<Control PredefinedType:e? Status:s? LongDescription:s?
-Property<PropertyAbstraction Name:s Description:s?
-PropertyAbstraction
PropertyBoundedValue<SimpleProperty UpperBoundValue:v? LowerBoundValue:v? Unit:m? SetPointValue:v?
-PropertyDefinition<Root
PropertyDependencyRelationship<ResourceLevelRelationship DependingProperty:>Property DependantProperty:>Property Expression:s?
PropertyEnumeratedValue<SimpleProperty EnumerationValues:v*? EnumerationReference:>PropertyEnumeration?
PropertyEnumeration<PropertyAbstraction Name:s EnumerationValues:v* Unit:m?
PropertyListValue<SimpleProperty ListValues:v*? Unit:m?
PropertyReferenceValue<SimpleProperty UsageName:s? PropertyReference:m?
PropertySet<PropertySetDefinition HasProperties:>Property*
-PropertySetDefinition<PropertyDefinition
PropertySetTemplate<PropertyTemplateDefinition TemplateType:e? ApplicableEntity:s? HasPropertyTemplates:>PropertyTemplate*
PropertySingleValue<SimpleProperty NominalValue:v? Unit:m?
PropertyTableValue<SimpleProperty DefiningValues:v*? DefinedValues:v*? Expression:s? DefiningUnit:m? DefinedUnit:m? CurveInterpolation:e?
-PropertyTemplate<PropertyTemplateDefinition
-PropertyTemplateDefinition<PropertyDefinition
ProtectiveDevice<FlowController PredefinedType:e?
ProtectiveDeviceTrippingUnit<DistributionControlElement PredefinedType:e?
ProtectiveDeviceTrippingUnitType<DistributionControlElementType PredefinedType:e
ProtectiveDeviceType<FlowControllerType PredefinedType:e
Proxy<Product ProxyType:e Tag:s?
Pump<FlowMovingDevice PredefinedType:e?
PumpType<FlowMovingDeviceType PredefinedType:e
QuantityArea<PhysicalSimpleQuantity AreaValue:r Formula:s?
QuantityCount<PhysicalSimpleQuantity CountValue:r Formula:s?
QuantityLength<PhysicalSimpleQuantity LengthValue:r Formula:s?
-QuantitySet<PropertySetDefinition
QuantityTime<PhysicalSimpleQuantity TimeValue:r Formula:s?
QuantityVolume<PhysicalSimpleQuantity VolumeValue:r Formula:s?
QuantityWeight<PhysicalSimpleQuantity WeightValue:r Formula:s?
Railing<BuildingElement PredefinedType:e?
RailingType<BuildingElementType PredefinedType:e
Ramp<BuildingElement PredefinedType:e?
RampFlight<BuildingElement PredefinedType:e?
RampFlightType<BuildingElementType PredefinedType:e
RampType<BuildingElementType PredefinedType:e
RationalBSplineCurveWithKnots<BSplineCurveWithKnots WeightsData:r*
RationalBSplineSurfaceWithKnots<BSplineSurfaceWithKnots WeightsData:r**
RectangleHollowProfileDef<RectangleProfileDef WallThickness:r InnerFilletRadius:r? OuterFilletRadius:r?
RectangleProfileDef<ParameterizedProfileDef XDim:r YDim:r
RectangularPyramid<CsgPrimitive3D XLength:r YLength:r Height:r
RectangularTrimmedSurface<BoundedSurface BasisSurface:>Surface U1:r V1:r U2:r V2:r Usense:b Vsense:b
RecurrencePattern RecurrenceType:e DayComponent:i*? WeekdayComponent:i*? MonthComponent:i*? Position:i? Interval:i? Occurrences:i? TimePeriods:>TimePeriod*?
Reference TypeIdentifier:s? AttributeIdentifier:s? InstanceName:s? ListPositions:i*? InnerReference:>Reference?
RegularTimeSeries<TimeSeries TimeStep:r Values:>TimeSeriesValue*
ReinforcementBarProperties<PreDefinedProperties TotalCrossSectionArea:r SteelGrade:s BarSurface:e? EffectiveDepth:r? NominalBarDiameter:r? BarCount:r?
ReinforcementDefinitionProperties<PreDefinedPropertySet DefinitionType:s? ReinforcementSectionDefinitions:>SectionReinforcementProperties*
ReinforcingBar<ReinforcingElement NominalDiameter:r? CrossSectionArea:r? BarLength:r? PredefinedType:e? BarSurface:e?
ReinforcingBarType<ReinforcingElementType PredefinedType:e NominalDiameter:r? CrossSectionArea:r? BarLength:r? BarSurface:e? BendingShapeCode:s? BendingParameters:v*?
-ReinforcingElement<ElementComponent SteelGrade:s?
-ReinforcingElementType<ElementComponentType
ReinforcingMesh<ReinforcingElement MeshLength:r? MeshWidth:r? LongitudinalBarNominalDiameter:r? TransverseBarNominalDiameter:r? LongitudinalBarCrossSectionArea:r? TransverseBarCrossSectionArea:r? LongitudinalBarSpacing:r? TransverseBarSpacing:r? PredefinedType:e?
ReinforcingMeshType<ReinforcingElementType PredefinedType:e MeshLength:r? MeshWidth:r? LongitudinalBarNominalDiameter:r? TransverseBarNominalDiameter:r? LongitudinalBarCrossSectionArea:r? TransverseBarCrossSectionArea:r? LongitudinalBarSpacing:r? TransverseBarSpacing:r? BendingShapeCode:s? BendingParameters:v*?
RelAggregates<RelDecomposes RelatingObject:>ObjectDefinition RelatedObjects:>ObjectDefinition*
-RelAssigns<Relationship RelatedObjects:>ObjectDefinition* RelatedObjectsType:e?
RelAssignsToActor<RelAssigns RelatingActor:>Actor ActingRole:>ActorRole?
RelAssignsToControl<RelAssigns RelatingControl:>Control
RelAssignsToGroup<RelAssigns RelatingGroup:>Group
RelAssignsToGroupByFactor<RelAssignsToGroup Factor:r
RelAssignsToProcess<RelAssigns RelatingProcess:m QuantityInProcess:>MeasureWithUnit?
RelAssignsToProduct<RelAssigns RelatingProduct:m
RelAssignsToResource<RelAssigns RelatingResource:m
-RelAssociates<Relationship RelatedObjects:m*
RelAssociatesApproval<RelAssociates RelatingApproval:>Approval
RelAssociatesClassification<RelAssociates RelatingClassification:m
RelAssociatesConstraint<RelAssociates Intent:s? RelatingConstraint:>Constraint
RelAssociatesDocument<RelAssociates RelatingDocument:m
RelAssociatesLibrary<RelAssociates RelatingLibrary:m
RelAssociatesMaterial<RelAssociates RelatingMaterial:m
-Relationship<Root
-RelConnects<Relationship
RelConnectsElements<RelConnects ConnectionGeometry:>ConnectionGeometry? RelatingElement:>Element RelatedElement:>Element
RelConnectsPathElements<RelConnectsElements RelatingPriorities:i* RelatedPriorities:i* RelatedConnectionType:e RelatingConnectionType:e
RelConnectsPorts<RelConnects RelatingPort:>Port RelatedPort:>Port RealizingElement:>Element?
RelConnectsPortToElement<RelConnects RelatingPort:>Port RelatedElement:>DistributionElement
RelConnectsStructuralActivity<RelConnects RelatingElement:m RelatedStructuralActivity:>StructuralActivity
RelConnectsStructuralMember<RelConnects RelatingStructuralMember:>StructuralMember RelatedStructuralConnection:>StructuralConnection AppliedCondition:>BoundaryCondition? AdditionalConditions:>StructuralConnectionCondition? SupportedLength:r? ConditionCoordinateSystem:>Axis2Placement3D?
RelConnectsWithEccentricity<RelConnectsStructuralMember ConnectionConstraint:>ConnectionGeometry
RelConnectsWithRealizingElements<RelConnectsElements RealizingElements:>Element* ConnectionType:s?
RelContainedInSpatialStructure<RelConnects RelatedElements:>Product* RelatingStructure:>SpatialElement
RelCoversBldgElements<RelConnects RelatingBuildingElement:>Element RelatedCoverings:>Covering*
RelCoversSpaces<RelConnects RelatingSpace:>Space RelatedCoverings:>Covering*
RelDeclares<Relationship RelatingContext:>Context RelatedDefinitions:m*
-RelDecomposes<Relationship
-RelDefines<Relationship
RelDefinesByObject<RelDefines RelatedObjects:>Object* RelatingObject:>Object
RelDefinesByProperties<RelDefines RelatedObjects:>ObjectDefinition* RelatingPropertyDefinition:m
RelDefinesByTemplate<RelDefines RelatedPropertySets:>PropertySetDefinition* RelatingTemplate:>PropertySetTemplate
RelDefinesByType<RelDefines RelatedObjects:>Object* RelatingType:>TypeObject
RelFillsElement<RelConnects RelatingOpeningElement:>OpeningElement RelatedBuildingElement:>Element
RelFlowControlElements<RelConnects RelatedControlElements:>DistributionControlElement* RelatingFlowElement:>DistributionFlowElement
RelInterferesElements<RelConnects RelatingElement:>Element RelatedElement:>Element InterferenceGeometry:>ConnectionGeometry? InterferenceType:s? ImpliedOrder:l
RelNests<RelDecomposes RelatingObject:>ObjectDefinition RelatedObjects:>ObjectDefinition*
RelProjectsElement<RelDecomposes RelatingElement:>Element RelatedFeatureElement:>FeatureElementAddition
RelReferencedInSpatialStructure<RelConnects RelatedElements:>Product* RelatingStructure:>SpatialElement
RelSequence<RelConnects RelatingProcess:>Process RelatedProcess:>Process TimeLag:>LagTime? SequenceType:e? UserDefinedSequenceType:s?
RelServicesBuildings<RelConnects RelatingSystem:>System RelatedBuildings:>SpatialElement*
RelSpaceBoundary<RelConnects RelatingSpace:m RelatedBuildingElement:>Element ConnectionGeometry:>ConnectionGeometry? PhysicalOrVirtualBoundary:e InternalOrExternalBoundary:e
RelSpaceBoundary1stLevel<RelSpaceBoundary ParentBoundary:>RelSpaceBoundary1stLevel?
RelSpaceBoundary2ndLevel<RelSpaceBoundary1stLevel CorrespondingBoundary:>RelSpaceBoundary2ndLevel?
RelVoidsElement<RelDecomposes RelatingBuildingElement:>Element RelatedOpeningElement:>FeatureElementSubtraction
ReparametrisedCompositeCurveSegment<CompositeCurveSegment ParamLength:r
-Representation ContextOfItems:>RepresentationContext RepresentationIdentifier:s? RepresentationType:s? Items:>RepresentationItem*
-RepresentationContext ContextIdentifier:s? ContextType:s?
-RepresentationItem
RepresentationMap MappingOrigin:m MappedRepresentation:>Representation
-Resource<Object Identification:s? LongDescription:s?
ResourceApprovalRelationship<ResourceLevelRelationship RelatedResourceObjects:m* RelatingApproval:>Approval
ResourceConstraintRelationship<ResourceLevelRelationship RelatingConstraint:>Constraint RelatedResourceObjects:m*
-ResourceLevelRelationship Name:s? Description:s?
ResourceTime<SchedulingTime ScheduleWork:s? ScheduleUsage:r? ScheduleStart:s? ScheduleFinish:s? ScheduleContour:s? LevelingDelay:s? IsOverAllocated:b? StatusTime:s? ActualWork:s? ActualUsage:r? ActualStart:s? ActualFinish:s? RemainingWork:s? RemainingUsage:r? Completion:r?
RevolvedAreaSolid<SweptAreaSolid Axis:>Axis1Placement Angle:r
RevolvedAreaSolidTapered<RevolvedAreaSolid EndSweptArea:>ProfileDef
RightCircularCone<CsgPrimitive3D Height:r BottomRadius:r
RightCircularCylinder<CsgPrimitive3D Height:r Radius:r
Roof<BuildingElement PredefinedType:e?
RoofType<BuildingElementType PredefinedType:e
-Root GlobalId:s OwnerHistory:>OwnerHistory? Name:s? Description:s?
RoundedRectangleProfileDef<RectangleProfileDef RoundingRadius:r
SanitaryTerminal<FlowTerminal PredefinedType:e?
SanitaryTerminalType<FlowTerminalType PredefinedType:e
-SchedulingTime Name:s? DataOrigin:e? UserDefinedDataOrigin:s?
SeamCurve<SurfaceCurve
SectionedSpine<GeometricRepresentationItem SpineCurve:>CompositeCurve CrossSections:>ProfileDef* CrossSectionPositions:>Axis2Placement3D*
SectionProperties<PreDefinedProperties SectionType:e StartProfile:>ProfileDef EndProfile:>ProfileDef?
SectionReinforcementProperties<PreDefinedProperties LongitudinalStartPosition:r LongitudinalEndPosition:r TransversePosition:r? ReinforcementRole:e SectionDefinition:>SectionProperties CrossSectionReinforcementDefinitions:>ReinforcementBarProperties*
Sensor<DistributionControlElement PredefinedType:e?
SensorType<DistributionControlElementType PredefinedType:e
ShadingDevice<BuildingElement PredefinedType:e?
ShadingDeviceType<BuildingElementType PredefinedType:e
ShapeAspect ShapeRepresentations:>ShapeModel* Name:s? Description:s? ProductDefinitional:l PartOfProductDefinitionShape:m?
-ShapeModel<Representation
ShapeRepresentation<ShapeModel
ShellBasedSurfaceModel<GeometricRepresentationItem SbsmBoundary:m*
-SimpleProperty<Property
SimplePropertyTemplate<PropertyTemplate TemplateType:e? PrimaryMeasureType:s? SecondaryMeasureType:s? Enumerators:>PropertyEnumeration? PrimaryUnit:m? SecondaryUnit:m? Expression:s? AccessState:e?
Site<SpatialStructureElement RefLatitude:i*? RefLongitude:i*? RefElevation:r? LandTitleNumber:s? SiteAddress:>PostalAddress?
SIUnit<NamedUnit Prefix:e? Name:e =Dimensions
Slab<BuildingElement PredefinedType:e?
SlabElementedCase<Slab
SlabStandardCase<Slab
SlabType<BuildingElementType PredefinedType:e
SlippageConnectionCondition<StructuralConnectionCondition SlippageX:r? SlippageY:r? SlippageZ:r?
SolarDevice<EnergyConversionDevice PredefinedType:e?
SolarDeviceType<EnergyConversionDeviceType PredefinedType:e
-SolidModel<GeometricRepresentationItem
Space<SpatialStructureElement PredefinedType:e? ElevationWithFlooring:r?
SpaceHeater<FlowTerminal PredefinedType:e?
SpaceHeaterType<FlowTerminalType PredefinedType:e
SpaceType<SpatialStructureElementType PredefinedType:e LongName:s?
-SpatialElement<Product LongName:s?
-SpatialElementType<TypeProduct ElementType:s?
-SpatialStructureElement<SpatialElement CompositionType:e?
-SpatialStructureElementType<SpatialElementType
SpatialZone<SpatialElement PredefinedType:e?
SpatialZoneType<SpatialElementType PredefinedType:e LongName:s?
Sphere<CsgPrimitive3D Radius:r
SphericalSurface<ElementarySurface Radius:r
StackTerminal<FlowTerminal PredefinedType:e?
StackTerminalType<FlowTerminalType PredefinedType:e
Stair<BuildingElement PredefinedType:e?
StairFlight<BuildingElement NumberOfRisers:i? NumberOfTreads:i? RiserHeight:r? TreadLength:r? PredefinedType:e?
StairFlightType<BuildingElementType PredefinedType:e
StairType<BuildingElementType PredefinedType:e
-StructuralAction<StructuralActivity DestabilizingLoad:b?
-StructuralActivity<Product AppliedLoad:>StructuralLoad GlobalOrLocal:e
StructuralAnalysisModel<System PredefinedType:e OrientationOf2DPlane:>Axis2Placement3D? LoadedBy:>StructuralLoadGroup*? HasResults:>StructuralResultGroup*? SharedPlacement:>ObjectPlacement?
-StructuralConnection<StructuralItem AppliedCondition:>BoundaryCondition?
-StructuralConnectionCondition Name:s?
StructuralCurveAction<StructuralAction ProjectedOrTrue:e? PredefinedType:e
StructuralCurveConnection<StructuralConnection Axis:>Direction
StructuralCurveMember<StructuralMember PredefinedType:e Axis:>Direction
StructuralCurveMemberVarying<StructuralCurveMember
StructuralCurveReaction<StructuralReaction PredefinedType:e
-StructuralItem<Product
StructuralLinearAction<StructuralCurveAction
-StructuralLoad Name:s?
StructuralLoadCase<StructuralLoadGroup SelfWeightCoefficients:r*?
StructuralLoadConfiguration<StructuralLoad Values:>StructuralLoadOrResult* Locations:r**?
StructuralLoadGroup<Group PredefinedType:e ActionType:e ActionSource:e Coefficient:r? Purpose:s?
StructuralLoadLinearForce<StructuralLoadStatic LinearForceX:r? LinearForceY:r? LinearForceZ:r? LinearMomentX:r? LinearMomentY:r? LinearMomentZ:r?
-StructuralLoadOrResult<StructuralLoad
StructuralLoadPlanarForce<StructuralLoadStatic PlanarForceX:r? PlanarForceY:r? PlanarForceZ:r?
StructuralLoadSingleDisplacement<StructuralLoadStatic DisplacementX:r? DisplacementY:r? DisplacementZ:r? RotationalDisplacementRX:r? RotationalDisplacementRY:r? RotationalDisplacementRZ:r?
StructuralLoadSingleDisplacementDistortion<StructuralLoadSingleDisplacement Distortion:r?
StructuralLoadSingleForce<StructuralLoadStatic ForceX:r? ForceY:r? ForceZ:r? MomentX:r? MomentY:r? MomentZ:r?
StructuralLoadSingleForceWarping<StructuralLoadSingleForce WarpingMoment:r?
-StructuralLoadStatic<StructuralLoadOrResult
StructuralLoadTemperature<StructuralLoadStatic DeltaTConstant:r? DeltaTY:r? DeltaTZ:r?
-StructuralMember<StructuralItem
StructuralPlanarAction<StructuralSurfaceAction
StructuralPointAction<StructuralAction
StructuralPointConnection<StructuralConnection ConditionCoordinateSystem:>Axis2Placement3D?
StructuralPointReaction<StructuralReaction
-StructuralReaction<StructuralActivity
StructuralResultGroup<Group TheoryType:e ResultForLoadGroup:>StructuralLoadGroup? IsLinear:b
StructuralSurfaceAction<StructuralAction ProjectedOrTrue:e? PredefinedType:e
StructuralSurfaceConnection<StructuralConnection
StructuralSurfaceMember<StructuralMember PredefinedType:e Thickness:r?
StructuralSurfaceMemberVarying<StructuralSurfaceMember
StructuralSurfaceReaction<StructuralReaction PredefinedType:e
StyledItem<RepresentationItem Item:>RepresentationItem? Styles:m* Name:s?
StyledRepresentation<StyleModel
-StyleModel<Representation
SubContractResource<ConstructionResource PredefinedType:e?
SubContractResourceType<ConstructionResourceType PredefinedType:e
Subedge<Edge ParentEdge:>Edge
-Surface<GeometricRepresentationItem
SurfaceCurve<Curve Curve3D:>Curve AssociatedGeometry:>Pcurve* MasterRepresentation:e
SurfaceCurveSweptAreaSolid<SweptAreaSolid Directrix:>Curve StartParam:r? EndParam:r? ReferenceSurface:>Surface
SurfaceFeature<FeatureElement PredefinedType:e?
SurfaceOfLinearExtrusion<SweptSurface ExtrudedDirection:>Direction Depth:r
SurfaceOfRevolution<SweptSurface AxisPosition:>Axis1Placement
SurfaceReinforcementArea<StructuralLoadOrResult SurfaceReinforcement1:r*? SurfaceReinforcement2:r*? ShearReinforcement:r?
SurfaceStyle<PresentationStyle Side:e Styles:m*
SurfaceStyleLighting<PresentationItem DiffuseTransmissionColour:>ColourRgb DiffuseReflectionColour:>ColourRgb TransmissionColour:>ColourRgb ReflectanceColour:>ColourRgb
SurfaceStyleRefraction<PresentationItem RefractionIndex:r? DispersionFactor:r?
SurfaceStyleRendering<SurfaceStyleShading DiffuseColour:m? TransmissionColour:m? DiffuseTransmissionColour:m? ReflectionColour:m? SpecularColour:m? SpecularHighlight:v? ReflectanceMethod:e
SurfaceStyleShading<PresentationItem SurfaceColour:>ColourRgb Transparency:r?
SurfaceStyleWithTextures<PresentationItem Textures:>SurfaceTexture*
-SurfaceTexture<PresentationItem RepeatS:b RepeatT:b Mode:s? TextureTransform:>CartesianTransformationOperator2D? Parameter:s*?
-SweptAreaSolid<SolidModel SweptArea:>ProfileDef Position:>Axis2Placement3D?
SweptDiskSolid<SolidModel Directrix:>Curve Radius:r InnerRadius:r? StartParam:r? EndParam:r?
SweptDiskSolidPolygonal<SweptDiskSolid FilletRadius:r?
-SweptSurface<Surface SweptCurve:>ProfileDef Position:>Axis2Placement3D?
SwitchingDevice<FlowController PredefinedType:e?
SwitchingDeviceType<FlowControllerType PredefinedType:e
System<Group
SystemFurnitureElement<FurnishingElement PredefinedType:e?
SystemFurnitureElementType<FurnishingElementType PredefinedType:e?
Table Name:s? Rows:>TableRow*? Columns:>TableColumn*?
TableColumn Identifier:s? Name:s? Description:s? Unit:m? ReferencePath:>Reference?
TableRow RowCells:v*? IsHeading:b?
Tank<FlowStorageDevice PredefinedType:e?
TankType<FlowStorageDeviceType PredefinedType:e
Task<Process Status:s? WorkMethod:s? IsMilestone:b Priority:i? TaskTime:>TaskTime? PredefinedType:e?
TaskTime<SchedulingTime DurationType:e? ScheduleDuration:s? ScheduleStart:s? ScheduleFinish:s? EarlyStart:s? EarlyFinish:s? LateStart:s? LateFinish:s? FreeFloat:s? TotalFloat:s? IsCritical:b? StatusTime:s? ActualDuration:s? ActualStart:s? ActualFinish:s? RemainingTime:s? Completion:r?
TaskTimeRecurring<TaskTime Recurrence:>RecurrencePattern
TaskType<TypeProcess PredefinedType:e WorkMethod:s?
TelecomAddress<Address TelephoneNumbers:s*? FacsimileNumbers:s*? PagerNumber:s? ElectronicMailAddresses:s*? WWWHomePageURL:s? MessagingIDs:s*?
Tendon<ReinforcingElement PredefinedType:e? NominalDiameter:r? CrossSectionArea:r? TensionForce:r? PreStress:r? FrictionCoefficient:r? AnchorageSlip:r? MinCurvatureRadius:r?
TendonAnchor<ReinforcingElement PredefinedType:e?
TendonAnchorType<ReinforcingElementType PredefinedType:e
TendonType<ReinforcingElementType PredefinedType:e NominalDiameter:r? CrossSectionArea:r? SheathDiameter:r?
-TessellatedFaceSet<TessellatedItem Coordinates:>CartesianPointList3D
-TessellatedItem<GeometricRepresentationItem
TextLiteral<GeometricRepresentationItem Literal:s Placement:m Path:e
TextLiteralWithExtent<TextLiteral Extent:>PlanarExtent BoxAlignment:s
TextStyle<PresentationStyle TextCharacterAppearance:>TextStyleForDefinedFont? TextStyle:>TextStyleTextModel? TextFontStyle:m ModelOrDraughting:b?
TextStyleFontModel<PreDefinedTextFont FontFamily:s* FontStyle:s? FontVariant:s? FontWeight:s? FontSize:v
TextStyleForDefinedFont<PresentationItem Colour:m BackgroundColour:m?
TextStyleTextModel<PresentationItem TextIndent:v? TextAlign:s? TextDecoration:s? LetterSpacing:v? WordSpacing:v? TextTransform:s? LineHeight:v?
-TextureCoordinate<PresentationItem Maps:>SurfaceTexture*
TextureCoordinateGenerator<TextureCoordinate Mode:s Parameter:r*?
TextureMap<TextureCoordinate Vertices:>TextureVertex* MappedTo:>Face
TextureVertex<PresentationItem Coordinates:r*
TextureVertexList<PresentationItem TexCoordsList:r**
TimePeriod StartTime:s EndTime:s
-TimeSeries Name:s Description:s? StartTime:s EndTime:s TimeSeriesDataType:e DataOrigin:e UserDefinedDataOrigin:s? Unit:m?
TimeSeriesValue ListValues:v*
-TopologicalRepresentationItem<RepresentationItem
TopologyRepresentation<ShapeModel
ToroidalSurface<ElementarySurface MajorRadius:r MinorRadius:r
Transformer<EnergyConversionDevice PredefinedType:e?
TransformerType<EnergyConversionDeviceType PredefinedType:e
TransportElement<Element PredefinedType:e?
TransportElementType<ElementType PredefinedType:e
TrapeziumProfileDef<ParameterizedProfileDef BottomXDim:r TopXDim:r YDim:r TopXOffset:r
TriangulatedFaceSet<TessellatedFaceSet Normals:r**? Closed:b? CoordIndex:i** PnIndex:i*?
TrimmedCurve<BoundedCurve BasisCurve:>Curve Trim1:m* Trim2:m* SenseAgreement:b MasterRepresentation:e
TShapeProfileDef<ParameterizedProfileDef Depth:r FlangeWidth:r WebThickness:r FlangeThickness:r FilletRadius:r? FlangeEdgeRadius:r? WebEdgeRadius:r? WebSlope:r? FlangeSlope:r?
TubeBundle<EnergyConversionDevice PredefinedType:e?
TubeBundleType<EnergyConversionDeviceType PredefinedType:e
TypeObject<ObjectDefinition ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*?
-TypeProcess<TypeObject Identification:s? LongDescription:s? ProcessType:s?
TypeProduct<TypeObject RepresentationMaps:>RepresentationMap*? Tag:s?
-TypeResource<TypeObject Identification:s? LongDescription:s? ResourceType:s?
UnitaryControlElement<DistributionControlElement PredefinedType:e?
UnitaryControlElementType<DistributionControlElementType PredefinedType:e
UnitaryEquipment<EnergyConversionDevice PredefinedType:e?
UnitaryEquipmentType<EnergyConversionDeviceType PredefinedType:e
UnitAssignment Units:m*
UShapeProfileDef<ParameterizedProfileDef Depth:r FlangeWidth:r WebThickness:r FlangeThickness:r FilletRadius:r? EdgeRadius:r? FlangeSlope:r?
Valve<FlowController PredefinedType:e?
ValveType<FlowControllerType PredefinedType:e
Vector<GeometricRepresentationItem Orientation:>Direction Magnitude:r
Vertex<TopologicalRepresentationItem
VertexLoop<Loop LoopVertex:>Vertex
VertexPoint<Vertex VertexGeometry:>Point
VibrationIsolator<ElementComponent PredefinedType:e?
VibrationIsolatorType<ElementComponentType PredefinedType:e
VirtualElement<Element
VirtualGridIntersection IntersectingAxes:>GridAxis* OffsetDistances:r*
VoidingFeature<FeatureElementSubtraction PredefinedType:e?
Wall<BuildingElement PredefinedType:e?
WallElementedCase<Wall
WallStandardCase<Wall
WallType<BuildingElementType PredefinedType:e
WasteTerminal<FlowTerminal PredefinedType:e?
WasteTerminalType<FlowTerminalType PredefinedType:e
Window<BuildingElement OverallHeight:r? OverallWidth:r? PredefinedType:e? PartitioningType:e? UserDefinedPartitioningType:s?
WindowLiningProperties<PreDefinedPropertySet LiningDepth:r? LiningThickness:r? TransomThickness:r? MullionThickness:r? FirstTransomOffset:r? SecondTransomOffset:r? FirstMullionOffset:r? SecondMullionOffset:r? ShapeAspectStyle:>ShapeAspect? LiningOffset:r? LiningToPanelOffsetX:r? LiningToPanelOffsetY:r?
WindowPanelProperties<PreDefinedPropertySet OperationType:e PanelPosition:e FrameDepth:r? FrameThickness:r? ShapeAspectStyle:>ShapeAspect?
WindowStandardCase<Window
WindowStyle<TypeProduct ConstructionType:e OperationType:e ParameterTakesPrecedence:b Sizeable:b
WindowType<BuildingElementType PredefinedType:e PartitioningType:e ParameterTakesPrecedence:b? UserDefinedPartitioningType:s?
WorkCalendar<Control WorkingTimes:>WorkTime*? ExceptionTimes:>WorkTime*? PredefinedType:e?
-WorkControl<Control CreationDate:s Creators:>Person*? Purpose:s? Duration:s? TotalFloat:s? StartTime:s FinishTime:s?
WorkPlan<WorkControl PredefinedType:e?
WorkSchedule<WorkControl PredefinedType:e?
WorkTime<SchedulingTime RecurrencePattern:>RecurrencePattern? Start:s? Finish:s?
Zone<System LongName:s?
ZShapeProfileDef<ParameterizedProfileDef Depth:r FlangeWidth:r WebThickness:r FlangeThickness:r FilletRadius:r? EdgeRadius:r?
`;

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

/** The entities IFC2x3 has beside those of IFC4, or with other attributes. */
export const IFC2X3 = `
2DCompositeCurve<CompositeCurve Segments:>CompositeCurveSegment* SelfIntersect:l
ActionRequest GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? RequestID:s
AngularDimension<DimensionCurveDirectedCallout Contents:m*
AnnotationCurveOccurrence<AnnotationOccurrence Item:>RepresentationItem? Styles:>PresentationStyleAssignment* Name:s?
AnnotationFillAreaOccurrence<AnnotationOccurrence Item:>RepresentationItem? Styles:>PresentationStyleAssignment* Name:s? FillStyleTarget:>Point? GlobalOrLocal:e?
-AnnotationOccurrence<StyledItem
AnnotationSurface<GeometricRepresentationItem Item:>GeometricRepresentationItem TextureCoordinates:>TextureCoordinate?
AnnotationSurfaceOccurrence<AnnotationOccurrence Item:>RepresentationItem? Styles:>PresentationStyleAssignment* Name:s?
AnnotationSymbolOccurrence<AnnotationOccurrence Item:>RepresentationItem? Styles:>PresentationStyleAssignment* Name:s?
AnnotationTextOccurrence<AnnotationOccurrence Item:>RepresentationItem? Styles:>PresentationStyleAssignment* Name:s?
AppliedValueRelationship ComponentOfTotal:>AppliedValue Components:>AppliedValue* ArithmeticOperator:e Name:s? Description:s?
Approval Description:s? ApprovalDateTime:m ApprovalStatus:s? ApprovalLevel:s? ApprovalQualifier:s? Name:s Identifier:s
ApprovalActorRelationship Actor:m Approval:>Approval Role:>ActorRole
ApprovalPropertyRelationship ApprovedProperties:>Property* Approval:>Approval
ApprovalRelationship RelatedApproval:>Approval RelatingApproval:>Approval Description:s? Name:s
Asset GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? AssetID:s OriginalValue:>CostValue CurrentValue:>CostValue TotalReplacementCost:>CostValue Owner:m User:m ResponsiblePerson:>Person IncorporationDate:>CalendarDate DepreciatedValue:>CostValue
AsymmetricIShapeProfileDef ProfileType:e ProfileName:s? Position:>Axis2Placement2D OverallWidth:r OverallDepth:r WebThickness:r FlangeThickness:r FilletRadius:r? TopFlangeWidth:r TopFlangeThickness:r? TopFlangeFilletRadius:r? CentreOfGravityInY:r?
Beam /8
BezierCurve<BSplineCurve Degree:i ControlPointsList:>CartesianPoint* CurveForm:e ClosedCurve:l SelfIntersect:l
BlobTexture RepeatS:b RepeatT:b TextureType:e TextureTransform:>CartesianTransformationOperator2D? RasterFormat:s RasterCode:b
BoundaryEdgeCondition Name:s? LinearStiffnessByLengthX:r? LinearStiffnessByLengthY:r? LinearStiffnessByLengthZ:r? RotationalStiffnessByLengthX:r? RotationalStiffnessByLengthY:r? RotationalStiffnessByLengthZ:r?
BoundaryFaceCondition Name:s? LinearStiffnessByAreaX:r? LinearStiffnessByAreaY:r? LinearStiffnessByAreaZ:r?
BoundaryNodeCondition Name:s? LinearStiffnessX:r? LinearStiffnessY:r? LinearStiffnessZ:r? RotationalStiffnessX:r? RotationalStiffnessY:r? RotationalStiffnessZ:r?
BoundaryNodeConditionWarping Name:s? LinearStiffnessX:r? LinearStiffnessY:r? LinearStiffnessZ:r? RotationalStiffnessX:r? RotationalStiffnessY:r? RotationalStiffnessZ:r? WarpingStiffness:r?
-BuildingElementComponent<BuildingElement
BuildingElementPart /8
BuildingElementProxy GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? CompositionType:e?
CalendarDate DayComponent:i MonthComponent:i YearComponent:i
ChamferEdgeFeature<EdgeFeature GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? FeatureLength:r? Width:r? Height:r?
Classification /4
ClassificationItem Notation:>ClassificationNotationFacet ItemOf:>Classification? Title:s
ClassificationItemRelationship RelatingItem:>ClassificationItem RelatedItems:>ClassificationItem*
ClassificationNotation NotationFacets:>ClassificationNotationFacet*
ClassificationNotationFacet NotationValue:s
ClassificationReference Location:s? ItemReference:s? Name:s? ReferencedSource:>Classification?
Column /8
Condition<Group GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s?
ConditionCriterion<Control GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? Criterion:m CriterionDateTime:m
ConnectionPortGeometry<ConnectionGeometry LocationAtRelatingElement:m LocationAtRelatedElement:m? ProfileOfPort:>ProfileDef
ConstraintAggregationRelationship Name:s? Description:s? RelatingConstraint:>Constraint RelatedConstraints:>Constraint* LogicalAggregator:e
ConstraintClassificationRelationship ClassifiedConstraint:>Constraint RelatedClassifications:m*
ConstraintRelationship Name:s? Description:s? RelatingConstraint:>Constraint RelatedConstraints:>Constraint*
ConstructionEquipmentResource GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ResourceIdentifier:s? ResourceGroup:s? ResourceConsumption:e? BaseQuantity:>MeasureWithUnit?
ConstructionMaterialResource GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ResourceIdentifier:s? ResourceGroup:s? ResourceConsumption:e? BaseQuantity:>MeasureWithUnit? Suppliers:m*? UsageRatio:r?
ConstructionProductResource GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ResourceIdentifier:s? ResourceGroup:s? ResourceConsumption:e? BaseQuantity:>MeasureWithUnit?
CoordinatedUniversalTimeOffset HourOffset:i MinuteOffset:i? Sense:e
CostItem /5
CostSchedule GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? SubmittedBy:m? PreparedBy:m? SubmittedOn:m? Status:s? TargetUsers:m*? UpdateDate:m? ID:s PredefinedType:e
CostValue Name:s? Description:s? AppliedValue:m? UnitBasis:>MeasureWithUnit? ApplicableDate:m? FixedUntilDate:m? CostType:s Condition:s?
CraneRailAShapeProfileDef<ParameterizedProfileDef ProfileType:e ProfileName:s? Position:>Axis2Placement2D OverallHeight:r BaseWidth2:r Radius:r? HeadWidth:r HeadDepth2:r HeadDepth3:r WebThickness:r BaseWidth4:r BaseDepth1:r BaseDepth2:r BaseDepth3:r CentreOfGravityInY:r?
CraneRailFShapeProfileDef<ParameterizedProfileDef ProfileType:e ProfileName:s? Position:>Axis2Placement2D OverallHeight:r HeadWidth:r Radius:r? HeadDepth2:r HeadDepth3:r WebThickness:r BaseDepth1:r BaseDepth2:r CentreOfGravityInY:r?
CrewResource GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ResourceIdentifier:s? ResourceGroup:s? ResourceConsumption:e? BaseQuantity:>MeasureWithUnit?
CShapeProfileDef ProfileType:e ProfileName:s? Position:>Axis2Placement2D Depth:r Width:r WallThickness:r Girth:r InternalFilletRadius:r? CentreOfGravityInX:r?
CurrencyRelationship RelatingMonetaryUnit:>MonetaryUnit RelatedMonetaryUnit:>MonetaryUnit ExchangeRate:r RateDateTime:>DateAndTime RateSource:>LibraryInformation?
CurtainWall /8
CurveStyle /4
DateAndTime DateComponent:>CalendarDate TimeComponent:>LocalTime
DefinedSymbol<GeometricRepresentationItem Definition:m Target:>CartesianTransformationOperator2D
DiameterDimension<DimensionCurveDirectedCallout Contents:m*
DimensionCalloutRelationship<DraughtingCalloutRelationship Name:s? Description:s? RelatingDraughtingCallout:>DraughtingCallout RelatedDraughtingCallout:>DraughtingCallout
DimensionCurve<AnnotationCurveOccurrence Item:>RepresentationItem? Styles:>PresentationStyleAssignment* Name:s?
DimensionCurveDirectedCallout<DraughtingCallout Contents:m*
DimensionCurveTerminator<TerminatorSymbol Item:>RepresentationItem? Styles:>PresentationStyleAssignment* Name:s? AnnotatedCurve:>AnnotationCurveOccurrence Role:e
DimensionPair<DraughtingCalloutRelationship Name:s? Description:s? RelatingDraughtingCallout:>DraughtingCallout RelatedDraughtingCallout:>DraughtingCallout
DiscreteAccessory /8
DiscreteAccessoryType /9
DistributionChamberElement /8
DistributionControlElement GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? ControlElementId:s?
DistributionPort /8
DocumentElectronicFormat FileExtension:s? MimeContentType:s? MimeSubtype:s?
DocumentInformation DocumentId:s Name:s Description:s? DocumentReferences:>DocumentReference*? Purpose:s? IntendedUse:s? Scope:s? Revision:s? DocumentOwner:m? Editors:m*? CreationTime:>DateAndTime? LastRevisionTime:>DateAndTime? ElectronicFormat:>DocumentElectronicFormat? ValidFrom:>CalendarDate? ValidUntil:>CalendarDate? Confidentiality:e? Status:e?
DocumentInformationRelationship RelatingDocument:>DocumentInformation RelatedDocuments:>DocumentInformation* RelationshipType:s?
DocumentReference Location:s? ItemReference:s? Name:s?
Door /10
DoorLiningProperties /15
DraughtingCallout<GeometricRepresentationItem Contents:m*
DraughtingCalloutRelationship Name:s? Description:s? RelatingDraughtingCallout:>DraughtingCallout RelatedDraughtingCallout:>DraughtingCallout
DraughtingPreDefinedTextFont<PreDefinedTextFont Name:s
-EdgeFeature<FeatureElementSubtraction
ElectricalBaseProperties<EnergyProperties GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? EnergySequence:e? UserDefinedEnergySequence:s? ElectricCurrentType:e? InputVoltage:r InputFrequency:r FullLoadCurrent:r? MinimumCircuitCurrent:r? MaximumPowerInput:r? RatedPowerInput:r? InputPhase:i
ElectricalCircuit<System GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s?
ElectricalElement<Element GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s?
ElectricDistributionPoint<FlowController GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? DistributionPointFunction:e UserDefinedFunction:s?
ElectricHeaterType<FlowTerminalType GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
EnergyProperties<PropertySetDefinition GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? EnergySequence:e? UserDefinedEnergySequence:s?
EnvironmentalImpactValue<AppliedValue Name:s? Description:s? AppliedValue:m? UnitBasis:>MeasureWithUnit? ApplicableDate:m? FixedUntilDate:m? ImpactType:s Category:e UserDefinedCategory:s?
EquipmentElement<Element GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s?
EquipmentStandard<Control GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s?
ExtendedMaterialProperties<MaterialProperties Material:>Material ExtendedProperties:>Property* Description:s? Name:s
ExternallyDefinedHatchStyle Location:s? ItemReference:s? Name:s?
ExternallyDefinedSurfaceStyle Location:s? ItemReference:s? Name:s?
ExternallyDefinedSymbol<ExternalReference Location:s? ItemReference:s? Name:s?
ExternallyDefinedTextFont Location:s? ItemReference:s? Name:s?
Fastener /8
FastenerType /9
FillAreaStyle /2
FillAreaStyleTileSymbolWithStyle<GeometricRepresentationItem Symbol:>AnnotationSymbolOccurrence
FluidFlowProperties<PropertySetDefinition GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? PropertySource:e FlowConditionTimeSeries:>TimeSeries? VelocityTimeSeries:>TimeSeries? FlowrateTimeSeries:>TimeSeries? Fluid:>Material PressureTimeSeries:>TimeSeries? UserDefinedPropertySource:s? TemperatureSingleValue:r? WetBulbTemperatureSingleValue:r? WetBulbTemperatureTimeSeries:>TimeSeries? TemperatureTimeSeries:>TimeSeries? FlowrateSingleValue:v? FlowConditionSingleValue:r? VelocitySingleValue:r? PressureSingleValue:r?
FuelProperties<MaterialProperties Material:>Material CombustionTemperature:r? CarbonContent:r? LowerHeatingValue:r? HigherHeatingValue:r?
FurnitureStandard<Control GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s?
FurnitureType /10
GasTerminalType<FlowTerminalType GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ApplicableOccurrence:s? HasPropertySets:>PropertySetDefinition*? RepresentationMaps:>RepresentationMap*? Tag:s? ElementType:s? PredefinedType:e
GeneralMaterialProperties<MaterialProperties Material:>Material MolecularWeight:r? Porosity:r? MassDensity:r?
GeneralProfileProperties<ProfileProperties ProfileName:s? ProfileDefinition:>ProfileDef? PhysicalWeight:r? Perimeter:r? MinimumPlateThickness:r? MaximumPlateThickness:r? CrossSectionArea:r?
Grid /10
HygroscopicMaterialProperties<MaterialProperties Material:>Material UpperVaporResistanceFactor:r? LowerVaporResistanceFactor:r? IsothermalMoistureCapacity:r? VaporPermeability:r? MoistureDiffusivity:r?
ImageTexture RepeatS:b RepeatT:b TextureType:e TextureTransform:>CartesianTransformationOperator2D? UrlReference:s
Inventory GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? InventoryType:e Jurisdiction:m ResponsiblePersons:>Person* LastUpdateDate:>CalendarDate CurrentValue:>CostValue? OriginalValue:>CostValue?
IShapeProfileDef /8
LaborResource GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ResourceIdentifier:s? ResourceGroup:s? ResourceConsumption:e? BaseQuantity:>MeasureWithUnit? SkillSet:s?
LibraryInformation Name:s Version:s? Publisher:>Organization? VersionDate:>CalendarDate? LibraryReference:>LibraryReference*?
LibraryReference Location:s? ItemReference:s? Name:s?
LinearDimension<DimensionCurveDirectedCallout Contents:m*
LocalTime HourComponent:i MinuteComponent:i? SecondComponent:r? Zone:>CoordinatedUniversalTimeOffset? DaylightSavingOffset:i?
LShapeProfileDef ProfileType:e ProfileName:s? Position:>Axis2Placement2D Depth:r Width:r? Thickness:r FilletRadius:r? EdgeRadius:r? LegSlope:r? CentreOfGravityInX:r? CentreOfGravityInY:r?
Material /1
MaterialLayer /3
MaterialLayerSet /2
MaterialLayerSetUsage /4
MechanicalConcreteMaterialProperties<MechanicalMaterialProperties Material:>Material DynamicViscosity:r? YoungModulus:r? ShearModulus:r? PoissonRatio:r? ThermalExpansionCoefficient:r? CompressiveStrength:r? MaxAggregateSize:r? AdmixturesDescription:s? Workability:s? ProtectivePoreRatio:r? WaterImpermeability:s?
MechanicalFastener /10
MechanicalFastenerType /9
MechanicalMaterialProperties<MaterialProperties Material:>Material DynamicViscosity:r? YoungModulus:r? ShearModulus:r? PoissonRatio:r? ThermalExpansionCoefficient:r?
MechanicalSteelMaterialProperties<MechanicalMaterialProperties Material:>Material DynamicViscosity:r? YoungModulus:r? ShearModulus:r? PoissonRatio:r? ThermalExpansionCoefficient:r? YieldStress:r? UltimateStress:r? UltimateStrain:r? HardeningModule:r? ProportionalStress:r? PlasticStrain:r? Relaxations:>Relaxation*?
Member /8
Metric /10
Move<Task GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? TaskId:s Status:s? WorkMethod:s? IsMilestone:b Priority:i? MoveFrom:>SpatialStructureElement MoveTo:>SpatialStructureElement PunchList:s*?
Objective Name:s Description:s? ConstraintGrade:e ConstraintSource:s? CreatingActor:m? CreationTime:m? UserDefinedGrade:s? BenchmarkValues:>Metric? ResultValues:>Metric? ObjectiveQualifier:e UserDefinedQualifier:s?
OneDirectionRepeatFactor<GeometricRepresentationItem RepeatFactor:>Vector
OpeningElement /8
OpticalMaterialProperties<MaterialProperties Material:>Material VisibleTransmittance:r? SolarTransmittance:r? ThermalIrTransmittance:r? ThermalIrEmissivityBack:r? ThermalIrEmissivityFront:r? VisibleReflectanceBack:r? VisibleReflectanceFront:r? SolarReflectanceFront:r? SolarReflectanceBack:r?
OrderAction<Task GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? TaskId:s Status:s? WorkMethod:s? IsMilestone:b Priority:i? ActionID:s
Organization Id:s? Name:s Description:s? Roles:>ActorRole*? Addresses:>Address*?
PerformanceHistory GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? LifeCyclePhase:s
Permit GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? PermitID:s
Person Id:s? FamilyName:s? GivenName:s? MiddleNames:s*? PrefixTitles:s*? SuffixTitles:s*? Roles:>ActorRole*? Addresses:>Address*?
PixelTexture RepeatS:b RepeatT:b TextureType:e TextureTransform:>CartesianTransformationOperator2D? Width:i Height:i ColourComponents:i Pixel:x*
Plate /8
PreDefinedDimensionSymbol<PreDefinedSymbol Name:s
PreDefinedPointMarkerSymbol<PreDefinedSymbol Name:s
-PreDefinedSymbol<PreDefinedItem
PreDefinedTerminatorSymbol<PreDefinedSymbol Name:s
Procedure GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ProcedureID:s ProcedureType:e UserDefinedProcedureType:s?
ProductsOfCombustionProperties<MaterialProperties Material:>Material SpecificHeatCapacity:r? N20Content:r? COContent:r? CO2Content:r?
ProjectionCurve<AnnotationCurveOccurrence Item:>RepresentationItem? Styles:>PresentationStyleAssignment* Name:s?
ProjectionElement /8
ProjectOrder GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ID:s PredefinedType:e Status:s?
ProjectOrderRecord<Control GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? Records:>RelAssignsToProjectOrder* PredefinedType:e
PropertyBoundedValue /5
PropertyConstraintRelationship RelatingConstraint:>Constraint RelatedProperties:>Property* Name:s? Description:s?
PropertyDependencyRelationship DependingProperty:>Property DependantProperty:>Property Name:s? Description:s? Expression:s?
PropertyTableValue /7
QuantityArea /4
QuantityCount /4
QuantityLength /4
QuantityTime /4
QuantityVolume /4
QuantityWeight /4
RadiusDimension<DimensionCurveDirectedCallout Contents:m*
Ramp GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? ShapeType:e
RampFlight /8
RationalBezierCurve<BezierCurve Degree:i ControlPointsList:>CartesianPoint* CurveForm:e ClosedCurve:l SelfIntersect:l WeightsData:r*
ReferencesValueDocument ReferencedDocument:m ReferencingValues:>AppliedValue* Name:s? Description:s?
ReinforcingBar GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? SteelGrade:s? NominalDiameter:r CrossSectionArea:r BarLength:r? BarRole:e BarSurface:e?
ReinforcingMesh /17
RelAssignsTasks<RelAssignsToControl GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? RelatedObjects:>ObjectDefinition* RelatedObjectsType:e? RelatingControl:>Control TimeForTask:>ScheduleTimeControl?
RelAssignsToProjectOrder<RelAssignsToControl GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? RelatedObjects:>ObjectDefinition* RelatedObjectsType:e? RelatingControl:>Control
RelAssociatesAppliedValue<RelAssociates GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? RelatedObjects:>Root* RelatingAppliedValue:>AppliedValue
RelAssociatesProfileProperties<RelAssociates GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? RelatedObjects:>Root* RelatingProfileProperties:>ProfileProperties ProfileSectionLocation:>ShapeAspect? ProfileOrientation:m?
Relaxation RelaxationValue:r InitialStress:r
RelConnectsStructuralElement<RelConnects GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? RelatingElement:>Element RelatedStructuralMember:>StructuralMember
RelCoversSpaces GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? RelatedSpace:>Space RelatedCoverings:>Covering*
RelInteractionRequirements<RelConnects GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? DailyInteraction:r? ImportanceRating:r? LocationOfInteraction:>SpatialStructureElement? RelatedSpaceProgram:>SpaceProgram RelatingSpaceProgram:>SpaceProgram
RelOccupiesSpaces<RelAssignsToActor GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? RelatedObjects:>ObjectDefinition* RelatedObjectsType:e? RelatingActor:>Actor ActingRole:>ActorRole?
RelOverridesProperties<RelDefinesByProperties GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? RelatedObjects:>Object* RelatingPropertyDefinition:>PropertySetDefinition OverridingProperties:>Property*
RelSchedulesCostItems<RelAssignsToControl GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? RelatedObjects:>ObjectDefinition* RelatedObjectsType:e? RelatingControl:>Control
RelSequence /8
RibPlateProfileProperties<ProfileProperties ProfileName:s? ProfileDefinition:>ProfileDef? Thickness:r? RibHeight:r? RibWidth:r? RibSpacing:r? Direction:e
Roof GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? ShapeType:e
RoundedEdgeFeature<EdgeFeature GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? FeatureLength:r? Radius:r?
ScheduleTimeControl<Control GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ActualStart:m? EarlyStart:m? LateStart:m? ScheduleStart:m? ActualFinish:m? EarlyFinish:m? LateFinish:m? ScheduleFinish:m? ScheduleDuration:r? ActualDuration:r? RemainingTime:r? FreeFloat:r? TotalFloat:r? IsCritical:b? StatusTime:m? StartFloat:r? FinishFloat:r? Completion:r?
ServiceLife<Control GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ServiceLifeType:e ServiceLifeDuration:r
ServiceLifeFactor<PropertySetDefinition GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? PredefinedType:e UpperValue:v? MostUsedValue:v LowerValue:v?
SoundProperties<PropertySetDefinition GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? IsAttenuating:b SoundScale:e? SoundValues:>SoundValue*
SoundValue<PropertySetDefinition GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? SoundLevelTimeSeries:>TimeSeries? Frequency:r SoundLevelSingleValue:v?
Space GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? LongName:s? CompositionType:e InteriorOrExteriorSpace:e ElevationWithFlooring:r?
SpaceProgram<Control GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? SpaceProgramIdentifier:s MaxRequiredArea:r? MinRequiredArea:r? RequestedLocation:>SpatialStructureElement? StandardRequiredArea:r
SpaceThermalLoadProperties<PropertySetDefinition GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ApplicableValueRatio:r? ThermalLoadSource:e PropertySource:e SourceDescription:s? MaximumValue:r MinimumValue:r? ThermalLoadTimeSeriesValues:>TimeSeries? UserDefinedThermalLoadSource:s? UserDefinedPropertySource:s? ThermalLoadType:e
SpaceType /10
Stair GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? ShapeType:e
StairFlight GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? NumberOfRiser:i? NumberOfTreads:i? RiserHeight:r? TreadLength:r?
StructuralAnalysisModel /9
StructuralCurveConnection /8
StructuralCurveMember /8
StructuralCurveMemberVarying /8
StructuralLinearAction GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? AppliedLoad:>StructuralLoad GlobalOrLocal:e DestabilizingLoad:b CausedBy:>StructuralReaction? ProjectedOrTrue:e
StructuralLinearActionVarying<StructuralLinearAction GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? AppliedLoad:>StructuralLoad GlobalOrLocal:e DestabilizingLoad:b CausedBy:>StructuralReaction? ProjectedOrTrue:e VaryingAppliedLoadLocation:>ShapeAspect SubsequentAppliedLoads:>StructuralLoad*
StructuralLoadTemperature Name:s? DeltaT_Constant:r? DeltaT_Y:r? DeltaT_Z:r?
StructuralPlanarAction GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? AppliedLoad:>StructuralLoad GlobalOrLocal:e DestabilizingLoad:b CausedBy:>StructuralReaction? ProjectedOrTrue:e
StructuralPlanarActionVarying<StructuralPlanarAction GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? AppliedLoad:>StructuralLoad GlobalOrLocal:e DestabilizingLoad:b CausedBy:>StructuralReaction? ProjectedOrTrue:e VaryingAppliedLoadLocation:>ShapeAspect SubsequentAppliedLoads:>StructuralLoad*
StructuralPointAction GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? AppliedLoad:>StructuralLoad GlobalOrLocal:e DestabilizingLoad:b CausedBy:>StructuralReaction?
StructuralPointConnection /8
StructuralProfileProperties<GeneralProfileProperties ProfileName:s? ProfileDefinition:>ProfileDef? PhysicalWeight:r? Perimeter:r? MinimumPlateThickness:r? MaximumPlateThickness:r? CrossSectionArea:r? TorsionalConstantX:r? MomentOfInertiaYZ:r? MomentOfInertiaY:r? MomentOfInertiaZ:r? WarpingConstant:r? ShearCentreZ:r? ShearCentreY:r? ShearDeformationAreaZ:r? ShearDeformationAreaY:r? MaximumSectionModulusY:r? MinimumSectionModulusY:r? MaximumSectionModulusZ:r? MinimumSectionModulusZ:r? TorsionalSectionModulus:r? CentreOfGravityInX:r? CentreOfGravityInY:r?
StructuralSteelProfileProperties<StructuralProfileProperties ProfileName:s? ProfileDefinition:>ProfileDef? PhysicalWeight:r? Perimeter:r? MinimumPlateThickness:r? MaximumPlateThickness:r? CrossSectionArea:r? TorsionalConstantX:r? MomentOfInertiaYZ:r? MomentOfInertiaY:r? MomentOfInertiaZ:r? WarpingConstant:r? ShearCentreZ:r? ShearCentreY:r? ShearDeformationAreaZ:r? ShearDeformationAreaY:r? MaximumSectionModulusY:r? MinimumSectionModulusY:r? MaximumSectionModulusZ:r? MinimumSectionModulusZ:r? TorsionalSectionModulus:r? CentreOfGravityInX:r? CentreOfGravityInY:r? ShearAreaZ:r? ShearAreaY:r? PlasticShapeFactorY:r? PlasticShapeFactorZ:r?
StructuralSurfaceMemberVarying GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? PredefinedType:e Thickness:r? SubsequentThickness:r* VaryingThicknessLocation:>ShapeAspect
StructuredDimensionCallout<DraughtingCallout Contents:m*
SubContractResource GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ResourceIdentifier:s? ResourceGroup:s? ResourceConsumption:e? BaseQuantity:>MeasureWithUnit? SubContractor:m? JobDescription:s?
SurfaceStyleShading /1
SymbolStyle<PresentationStyle Name:s? StyleOfSymbol:m
SystemFurnitureElementType /9
Table /2
Task GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? TaskId:s Status:s? WorkMethod:s? IsMilestone:b Priority:i?
TelecomAddress /8
TendonAnchor /9
TerminatorSymbol<AnnotationSymbolOccurrence Item:>RepresentationItem? Styles:>PresentationStyleAssignment* Name:s? AnnotatedCurve:>AnnotationCurveOccurrence
TextStyle /4
TextStyleWithBoxCharacteristics BoxHeight:r? BoxWidth:r? BoxSlantAngle:r? BoxRotateAngle:r? CharacterSpacing:v?
TextureCoordinateGenerator Mode:s Parameter:v*
TextureMap TextureMaps:>VertexBasedTextureMap*
ThermalMaterialProperties<MaterialProperties Material:>Material SpecificHeatCapacity:r? BoilingPoint:r? FreezingPoint:r? ThermalConductivity:r?
TimeSeriesReferenceRelationship ReferencedTimeSeries:>TimeSeries TimeSeriesReferences:m*
TimeSeriesSchedule<Control GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ApplicableDates:m*? TimeSeriesScheduleType:e TimeSeries:>TimeSeries
TransportElement GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? ObjectPlacement:>ObjectPlacement? Representation:>ProductRepresentation? Tag:s? OperationType:e? CapacityByWeight:r? CapacityByNumber:r?
TShapeProfileDef ProfileType:e ProfileName:s? Position:>Axis2Placement2D Depth:r FlangeWidth:r WebThickness:r FlangeThickness:r FilletRadius:r? FlangeEdgeRadius:r? WebEdgeRadius:r? WebSlope:r? FlangeSlope:r? CentreOfGravityInY:r?
TwoDirectionRepeatFactor<OneDirectionRepeatFactor RepeatFactor:>Vector SecondRepeatFactor:>Vector
UShapeProfileDef ProfileType:e ProfileName:s? Position:>Axis2Placement2D Depth:r FlangeWidth:r WebThickness:r FlangeThickness:r FilletRadius:r? EdgeRadius:r? FlangeSlope:r? CentreOfGravityInX:r?
VertexBasedTextureMap TextureVertices:>TextureVertex* TexturePoints:>CartesianPoint*
Wall /8
WallStandardCase /8
WaterProperties<MaterialProperties Material:>Material IsPotable:b? Hardness:r? AlkalinityConcentration:r? AcidityConcentration:r? ImpuritiesContent:r? PHLevel:r? DissolvedSolidsContent:r?
Window /10
WindowLiningProperties /13
WorkPlan GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? Identifier:s CreationDate:m Creators:>Person*? Purpose:s? Duration:r? TotalFloat:r? StartTime:m FinishTime:m? WorkControlType:e? UserDefinedControlType:s?
WorkSchedule GlobalId:s OwnerHistory:>OwnerHistory Name:s? Description:s? ObjectType:s? Identifier:s CreationDate:m Creators:>Person*? Purpose:s? Duration:r? TotalFloat:r? StartTime:m FinishTime:m? WorkControlType:e? UserDefinedControlType:s?
Zone /5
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
