/* The names of the second half of the entities of IFC4, by the alphabet. Data, as schema-names.ts says of it. */

/** The entities of IFC4 from Object on. */
export const IFC4_SECOND = `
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
