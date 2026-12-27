/* The names of the first half of the entities of IFC4, by the alphabet. Data, as schema-names.ts says of it. */

/** The entities of IFC4 up to NamedUnit. */
export const IFC4_FIRST = `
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
`;
