/* The names of the entities of IFC2x3. Data, as schema-names.ts says of it. */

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
