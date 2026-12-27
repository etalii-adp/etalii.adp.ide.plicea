/* Files as other programs write them: an IFC2x3 file in millimetres whose shapes are of many forms, and an ifcXML file
   that nests its entities and turns its relations around. */
export const OTHER_STEP = `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('ViewDefinition [CoordinationView_V2.0]'),'2;1');
FILE_NAME('other.ifc','2020-01-01T00:00:00',('A'),('B'),'C','D','');
FILE_SCHEMA(('IFC2X3'));
ENDSEC;
DATA;
/* who made it */
#1=IFCPERSON($,'Doe',$,$,$,$,$,$);
#2=IFCORGANIZATION($,'O''Brien \\X2\\00E9\\X0\\',$,$,$);
#3=IFCPERSONANDORGANIZATION(#1,#2,$);
#4=IFCAPPLICATION(#2,'1.0','Other','other');
#5=IFCOWNERHISTORY(#3,#4,$,.ADDED.,$,$,$,1500000000);
#6=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);
#7=IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.);
#8=IFCMEASUREWITHUNIT(IFCPLANEANGLEMEASURE(0.0174532925199433),#7);
#9=IFCDIMENSIONALEXPONENTS(0,0,0,0,0,0,0);
#10=IFCCONVERSIONBASEDUNIT(#9,.PLANEANGLEUNIT.,'DEGREE',#8);
#11=IFCUNITASSIGNMENT((#6,#10));
#12=IFCCARTESIANPOINT((0.,0.,0.));
#13=IFCDIRECTION((0.,0.,1.));
#14=IFCDIRECTION((1.,0.,0.));
#15=IFCAXIS2PLACEMENT3D(#12,#13,#14);
#16=IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-05,#15,$);
#17=IFCPROJECT('2O2Fr$t4X7Zf8NOew3FLOH',#5,'Other',$,$,$,$,(#16),#11);
#18=IFCLOCALPLACEMENT($,#15);
#19=IFCSITE('2O2Fr$t4X7Zf8NOew3FLOI',#5,'Site',$,$,#18,$,$,.ELEMENT.,$,$,$,$,$);
#20=IFCBUILDING('2O2Fr$t4X7Zf8NOew3FLOJ',#5,'Building',$,$,#18,$,$,.ELEMENT.,$,$,$);
#21=IFCCARTESIANPOINT((0.,0.,3000.));
#22=IFCAXIS2PLACEMENT3D(#21,$,$);
#23=IFCLOCALPLACEMENT(#18,#22);
#24=IFCBUILDINGSTOREY('2O2Fr$t4X7Zf8NOew3FLOK',#5,'First',$,$,#23,$,$,.ELEMENT.,3000.);
#25=IFCRELAGGREGATES('2O2Fr$t4X7Zf8NOew3FLOL',#5,$,$,#17,(#19));
#26=IFCRELAGGREGATES('2O2Fr$t4X7Zf8NOew3FLOM',#5,$,$,#19,(#20));
#27=IFCRELAGGREGATES('2O2Fr$t4X7Zf8NOew3FLON',#5,$,$,#20,(#24));
/* a wall of 4 m, cut by a slope, that stands beside its line */
#30=IFCLOCALPLACEMENT(#23,#15);
#31=IFCCARTESIANPOINT((0.,0.));
#32=IFCCARTESIANPOINT((4000.,0.));
#33=IFCPOLYLINE((#31,#32));
#34=IFCSHAPEREPRESENTATION(#16,'Axis','Curve2D',(#33));
#35=IFCCARTESIANPOINT((2000.,100.));
#36=IFCAXIS2PLACEMENT2D(#35,$);
#37=IFCRECTANGLEPROFILEDEF(.AREA.,$,#36,4000.,200.);
#38=IFCEXTRUDEDAREASOLID(#37,#15,#13,2500.);
#39=IFCSHAPEREPRESENTATION(#16,'Body','SweptSolid',(#38));
#40=IFCPRODUCTDEFINITIONSHAPE($,$,(#34,#39));
#41=IFCWALLSTANDARDCASE('2O2Fr$t4X7Zf8NOew3FLOO',#5,'Plain wall',$,$,#30,#40,$);
#42=IFCCARTESIANPOINT((0.,0.,2000.));
#43=IFCDIRECTION((0.,-1.,1.));
#44=IFCAXIS2PLACEMENT3D(#42,#43,#14);
#45=IFCPLANE(#44);
#46=IFCHALFSPACESOLID(#45,.F.);
#47=IFCEXTRUDEDAREASOLID(#37,#15,#13,2500.);
#48=IFCBOOLEANCLIPPINGRESULT(.DIFFERENCE.,#47,#46);
#49=IFCSHAPEREPRESENTATION(#16,'Body','Clipping',(#48));
#50=IFCPRODUCTDEFINITIONSHAPE($,$,(#49));
#51=IFCCARTESIANPOINT((0.,5000.,0.));
#52=IFCAXIS2PLACEMENT3D(#51,$,$);
#53=IFCLOCALPLACEMENT(#23,#52);
#54=IFCWALL('2O2Fr$t4X7Zf8NOew3FLOP',#5,'Cut wall',$,$,#53,#50,$);
/* a steel column and a beam whose profile is an I, used by both */
#60=IFCAXIS2PLACEMENT2D(#31,$);
#61=IFCISHAPEPROFILEDEF(.AREA.,'I',#60,100.,200.,6.,10.,$);
#62=IFCEXTRUDEDAREASOLID(#61,#15,#13,3000.);
#63=IFCSHAPEREPRESENTATION(#16,'Body','SweptSolid',(#62));
#64=IFCPRODUCTDEFINITIONSHAPE($,$,(#63));
#65=IFCCARTESIANPOINT((1000.,1000.,0.));
#66=IFCAXIS2PLACEMENT3D(#65,$,$);
#67=IFCLOCALPLACEMENT(#23,#66);
#68=IFCCOLUMN('2O2Fr$t4X7Zf8NOew3FLOQ',#5,'Steel column',$,$,#67,#64,$);
/* a table drawn once and placed twice */
#70=IFCRECTANGLEPROFILEDEF(.AREA.,$,#60,1000.,500.);
#71=IFCEXTRUDEDAREASOLID(#70,#15,#13,700.);
#72=IFCSHAPEREPRESENTATION(#16,'Body','SweptSolid',(#71));
#73=IFCREPRESENTATIONMAP(#15,#72);
#74=IFCCARTESIANTRANSFORMATIONOPERATOR3D($,$,#12,1.,$);
#75=IFCMAPPEDITEM(#73,#74);
#76=IFCSHAPEREPRESENTATION(#16,'Body','MappedRepresentation',(#75));
#77=IFCPRODUCTDEFINITIONSHAPE($,$,(#76));
#78=IFCFURNISHINGELEMENT('2O2Fr$t4X7Zf8NOew3FLOR',#5,'Table',$,$,#67,#77,$);
#79=IFCCARTESIANTRANSFORMATIONOPERATOR3D($,$,#12,2.,$);
#80=IFCMAPPEDITEM(#73,#79);
#81=IFCSHAPEREPRESENTATION(#16,'Body','MappedRepresentation',(#80));
#82=IFCPRODUCTDEFINITIONSHAPE($,$,(#81));
#83=IFCFURNISHINGELEMENT('2O2Fr$t4X7Zf8NOew3FLOS',#5,'Large table',$,$,#53,#82,$);
/* a pyramid of faces */
#90=IFCCARTESIANPOINT((1000.,0.,0.));
#91=IFCCARTESIANPOINT((1000.,1000.,0.));
#92=IFCCARTESIANPOINT((0.,1000.,0.));
#93=IFCCARTESIANPOINT((500.,500.,1500.));
#94=IFCPOLYLOOP((#12,#92,#91,#90));
#95=IFCFACEOUTERBOUND(#94,.T.);
#96=IFCFACE((#95));
#97=IFCPOLYLOOP((#12,#90,#93));
#98=IFCFACEOUTERBOUND(#97,.T.);
#99=IFCFACE((#98));
#100=IFCPOLYLOOP((#90,#91,#93));
#101=IFCFACEOUTERBOUND(#100,.T.);
#102=IFCFACE((#101));
#103=IFCPOLYLOOP((#91,#92,#93));
#104=IFCFACEOUTERBOUND(#103,.T.);
#105=IFCFACE((#104));
#106=IFCPOLYLOOP((#92,#12,#93));
#107=IFCFACEOUTERBOUND(#106,.T.);
#108=IFCFACE((#107));
#109=IFCCLOSEDSHELL((#96,#99,#102,#105,#108));
#110=IFCFACETEDBREP(#109);
#111=IFCSHAPEREPRESENTATION(#16,'Body','Brep',(#110));
#112=IFCPRODUCTDEFINITIONSHAPE($,$,(#111));
#113=IFCBUILDINGELEMENTPROXY('2O2Fr$t4X7Zf8NOew3FLOT',#5,'Pyramid',$,$,#53,#112,$,$);
#120=IFCRELCONTAINEDINSPATIALSTRUCTURE('2O2Fr$t4X7Zf8NOew3FLOU',#5,$,$,(#41,#54,#68,#78,#83,#113),#24);
#121=IFCPROPERTYSINGLEVALUE('FireRating',$,IFCLABEL('F60'),$);
#122=IFCPROPERTYSET('2O2Fr$t4X7Zf8NOew3FLOV',#5,'Pset_WallCommon',$,(#121));
#123=IFCRELDEFINESBYPROPERTIES('2O2Fr$t4X7Zf8NOew3FLOW',#5,$,$,(#41,#54),#122);
ENDSEC;
END-ISO-10303-21;
`;

export const NESTED_XML = `<?xml version="1.0" encoding="UTF-8"?>
<ifc:ifcXML xmlns:ifc="http://www.buildingsmart-tech.org/ifcXML/IFC4/Add2" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" id="ifcXML4">
  <ifc:header>
    <ifc:name>nested</ifc:name>
  </ifc:header>
  <!-- the project holds the building -->
  <ifc:IfcProject id="i1" GlobalId="0YvctVUKr0kugbFTf53O9L" Name="Nested &amp; turned">
    <ifc:UnitsInContext>
      <ifc:Units>
        <ifc:IfcSIUnit UnitType="lengthunit" Prefix="milli" Name="metre"/>
      </ifc:Units>
    </ifc:UnitsInContext>
    <ifc:RepresentationContexts>
      <ifc:IfcGeometricRepresentationContext id="i5" ContextType="Model" CoordinateSpaceDimension="3" Precision="1E-05">
        <ifc:WorldCoordinateSystem>
          <ifc:IfcAxis2Placement3D id="i6">
            <ifc:Location Coordinates="0 0 0"/>
          </ifc:IfcAxis2Placement3D>
        </ifc:WorldCoordinateSystem>
      </ifc:IfcGeometricRepresentationContext>
    </ifc:RepresentationContexts>
    <ifc:IsDecomposedBy>
      <ifc:IfcRelAggregates GlobalId="091a6ewbvCMQ2Vyiqspa7a">
        <ifc:RelatedObjects>
          <ifc:IfcBuildingStorey id="i10" GlobalId="0YvctVUKr0kugbFTf53O9M" Name="Ground" Elevation="0">
            <ifc:ObjectPlacement xsi:type="ifc:IfcLocalPlacement" id="i11">
              <ifc:RelativePlacement>
                <ifc:IfcAxis2Placement3D xsi:nil="true" ref="i6"/>
              </ifc:RelativePlacement>
            </ifc:ObjectPlacement>
            <ifc:ContainsElements>
              <ifc:IfcRelContainedInSpatialStructure GlobalId="091a6ewbvCMQ2Vyiqspa7b">
                <ifc:RelatedElements>
                  <ifc:IfcWall xsi:nil="true" ref="i20"/>
                </ifc:RelatedElements>
              </ifc:IfcRelContainedInSpatialStructure>
            </ifc:ContainsElements>
          </ifc:IfcBuildingStorey>
        </ifc:RelatedObjects>
      </ifc:IfcRelAggregates>
    </ifc:IsDecomposedBy>
  </ifc:IfcProject>
  <!-- the wall -->
  <ifc:IfcWall id="i20" GlobalId="0YvctVUKr0kugbFTf53O9N" Name="Wall">
    <ifc:IsDefinedBy>
      <ifc:IfcRelDefinesByProperties GlobalId="091a6ewbvCMQ2Vyiqspa7c">
        <ifc:RelatingPropertyDefinition>
          <ifc:IfcPropertySet GlobalId="091a6ewbvCMQ2Vyiqspa7d" Name="Pset_WallCommon">
            <ifc:HasProperties>
              <ifc:IfcPropertySingleValue Name="IsExternal">
                <ifc:NominalValue>
                  <ifc:IfcBoolean-wrapper>true</ifc:IfcBoolean-wrapper>
                </ifc:NominalValue>
              </ifc:IfcPropertySingleValue>
            </ifc:HasProperties>
          </ifc:IfcPropertySet>
        </ifc:RelatingPropertyDefinition>
      </ifc:IfcRelDefinesByProperties>
    </ifc:IsDefinedBy>
    <ifc:ObjectPlacement xsi:type="ifc:IfcLocalPlacement">
      <ifc:PlacementRelTo xsi:type="ifc:IfcLocalPlacement" xsi:nil="true" ref="i11"/>
      <ifc:RelativePlacement>
        <ifc:IfcAxis2Placement3D>
          <ifc:Location Coordinates="1000 2000 0"/>
        </ifc:IfcAxis2Placement3D>
      </ifc:RelativePlacement>
    </ifc:ObjectPlacement>
    <ifc:Representation xsi:type="ifc:IfcProductDefinitionShape">
      <ifc:Representations>
        <ifc:IfcShapeRepresentation RepresentationIdentifier="Body" RepresentationType="SweptSolid">
          <ifc:ContextOfItems xsi:type="ifc:IfcGeometricRepresentationContext" xsi:nil="true" ref="i5"/>
          <ifc:Items>
            <ifc:IfcExtrudedAreaSolid id="i30" Depth="2800">
              <ifc:SweptArea xsi:type="ifc:IfcArbitraryClosedProfileDef" ProfileType="area">
                <ifc:OuterCurve xsi:type="ifc:IfcIndexedPolyCurve">
                  <ifc:Points xsi:type="ifc:IfcCartesianPointList2D" CoordList="0 0 5000 0 5000 300 0 300 0 0"/>
                </ifc:OuterCurve>
              </ifc:SweptArea>
              <ifc:ExtrudedDirection DirectionRatios="0 0 1"/>
            </ifc:IfcExtrudedAreaSolid>
          </ifc:Items>
        </ifc:IfcShapeRepresentation>
      </ifc:Representations>
    </ifc:Representation>
  </ifc:IfcWall>
</ifc:ifcXML>
`;
