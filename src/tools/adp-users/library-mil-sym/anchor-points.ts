/* What MIL-STD-2525D and E say of the anchor points of each draw rule of a tactical graphic: which place is which, and in
   what order they are clicked (as the main attack: point 1 the tip of the arrowhead, the last its back). Taken word for
   word from the documentation of DrawRules in mil-sym-ts-web 2.11.2 (C5Ren.d.mts, Apache-2.0, U.S. Army C5ISR Center);
   tests/anchor-points.test.ts holds it to the installed package. Shown while a graphic is drawn on a map (Peter,
   2026-12-15: "Does mil-sym-ts not provide any assistance or documented guidance on this?"). */
export const ANCHOR_POINTS: Readonly<Record<string, string>> = {
  AREA1:
    'This symbol requires at least three anchor points to define the boundary of the area. Add as many points as necessary to accurately reflect the area’s size and shape.',
  AREA2:
    'This symbol requires at least three anchor points to define the boundary of the area. Add as many points as necessary to accurately reflect the area’s size and shape. The LAA point symbol requires one anchor point and is connected to the area symbol with a straight line.',
  AREA3:
    'This symbol requires at least three anchor points to define the boundary of the area. Add as many points as necessary to accurately reflect the area’s size and shape.',
  AREA4:
    'This symbol requires at least three anchor points to define the boundary of the area. Add as many points as necessary to accurately reflect the area’s size and shape.',
  AREA5:
    "This symbol requires three anchor points. Points 1 and 2 define the endpoints of the semicircle's opening. Point 3 defines the end of the arrow.",
  AREA6:
    'This symbol requires two anchor points. Point 1 defines the center point of the symbol and point 2 defines the symbol’s start point and radius.',
  AREA7:
    'This symbol requires three anchor points. Point 1 is the tip of the arrowhead. Points 2 and 3 define the endpoints of the straight line on the back side of the symbol.',
  AREA8:
    'This symbol requires four anchor points. Points 1 and 2 define the endpoints of the straight line on the back side of the symbol. Points 3 and 4 define the tips of the arrowheads.',
  AREA9:
    'This symbol requires at least three anchor points to define the boundary of the area. Add as many points as necessary to accurately reflect the area’s size and shape.',
  AREA10:
    'This symbol requires a minimum of three (3) and a maximum of six (6) anchor points to define the boundary of the area. The anchor points shall be sequentially numbered, in increments of one (1), beginning with point one (1).',
  AREA11:
    'This symbol requires three anchor points. Points 1 and 2 define the endpoints of the symbol’s vertical line. Point 3 defines the endpoint of the symbol’s horizontal line.',
  AREA12:
    'This symbol requires three anchor points. Points 1 and 2 define the end points of the symbol’s vertical line. Point 3 defines the tip of the longest arrow.',
  AREA13: 'This symbol requires at least two anchor points. Points 1 and 2 define the corners of the symbol.',
  AREA14:
    'This symbol requires three anchor points. The center point defines the center of the symbol. Points 1 and 2 define the radii of circles 1 and 2.',
  AREA15:
    'This symbol requires two anchor points. Point 1 defines the center point of the symbol and point 2 defines the symbol’s start point and radius.',
  AREA16:
    'This symbol requires two anchor points. Point 1 defines the center point of the symbol and point 2 defines the symbol’s start point and radius.',
  AREA17:
    'This symbol requires three anchor points. Points 1 and 2 define the endpoints of the symbol’s vertical line. Point 3 defines the rear of the symbol.',
  AREA18:
    'This symbol requires four anchor points. Point 1 defines the tip of the first arrowhead. Point 2 defines the end of the straight line portion of the first arrow. Point 3 defines the tip of the second arrowhead. Point 4 defines the end of the second arrow.',
  AREA19:
    'This symbol requires two anchor points. Point 1 defines the center point of the symbol and point 2 defines the symbol’s start point and radius.',
  AREA20:
    'This symbol requires at least three anchor points to define the boundary of the area. Add as many points as necessary to accurately reflect the area’s size and shape.',
  AREA21:
    'This symbol requires three anchor points. Point 1 defines the vertex of the symbol. Points 2 and 3 define the tips of the arrowheads.',
  AREA22: 'This symbol requires one anchor point. The center point defines the center of the symbol.',
  AREA23: 'This symbol requires at least three anchor points to define the boundary of the area.',
  AREA24:
    'This symbol requires three anchor points. Points 1 and 2 define the endpoints of the symbol’s vertical line. Point 3 defines the endpoint of the symbol’s horizontal line.',
  AREA25:
    'This symbol requires three anchor points. Points 1 and 2 define the end points of the symbol’s vertical line. Point 3 defines the tip of the longest arrow.',
  AREA26:
    'This symbol requires a minimum of 6 anchor points. Add as many pairs of points as needed to accurately define the areas. The number of points shall always be an even number, with an equal number of points for both polygons. Points 1 through N/2 define the inner safe zone (zone 1). Points N/2 +1 though point N defines the outer zone (zone 2).',
  AREA27:
    'This symbol requires three anchor points. Point 1 defines the tip of the arrowhead. Point 2 defines the end of the straight-line portion of the symbol. Point 3 defines the diameter and orientation of the 180 degree circular arc.',
  POINT1: 'This symbol requires one anchor point. The anchor point defines/is the tip of the inverted cone.',
  POINT2: 'This symbol requires one anchor point. The center point defines/is the center of the symbol.',
  POINT3: 'This symbol requires one anchor point. The center point defines the center of the symbol.',
  POINT4:
    'This symbol requires one anchor point. The point defines the bottom of the central vertical line in the symbol where the curved and vertical lines meet.',
  POINT5: 'This symbol requires one anchor point. The point defines the point where all the lines meet.',
  POINT6:
    'This symbol requires one anchor point. The anchor point defines/is the center of the bottom of the control measure symbol as shown in the template and example.',
  POINT7: "This symbol requires one anchor point. The anchor point defines the midpoint of the symbol's base.",
  POINT8: 'This symbol requires one anchor point. The center point defines the center of the symbol.',
  POINT9: 'This symbol requires one anchor (center) point. The point defines the center of the symbol.',
  POINT10: 'This symbol requires one anchor point. The point defines the center of the circle. (Sonobuoy)',
  POINT11: 'This symbol requires one center point. The point defines the center of the symbol.',
  POINT12:
    'This symbol requires three anchor points. Points 1 and 2 define the tips of the arrowheads and point 3 defines the rear of the symbol.',
  POINT13: 'This symbol requires one anchor point. The center point defines the center of the circle.',
  POINT14: 'This symbol requires one anchor point. The center point defines the center of the symbol.',
  POINT15: 'This symbol requires one anchor point. The anchor point defines "nose" of the symbol.',
  POINT16: 'This symbol requires one anchor point; the point defines the circle at the base of the tower.',
  POINT17:
    'This symbol requires one anchor point. This anchor point represents the center of the rectangle and, therefore, the geographic location of that rectangle.',
  POINT18: 'This symbol requires one anchor point that defines the axis of angular rotation.',
  LINE1:
    'This symbol requires at least two anchor points, points 1 and 2, to define the line. Additional points can be defined to extend the line.',
  LINE2:
    'This symbol requires at least two anchor points, points 1 and 2, to define the line. Additional points can be defined to extend the line.',
  LINE3:
    'This symbol requires three anchor points. Point 1 defines the vertex of the symbol. Points 2 and 3 define the tips of the arrowheads.',
  LINE4: 'This symbol requires two anchor points. Points 1 and 2 define the corner points of the symbol.',
  LINE5: 'This symbol requires two anchor points. Points 1 and 2 define the endpoints of the symbol.',
  LINE6:
    'This symbol requires 3 anchor points. Point 1 defines the vertex of the symbol and points 2 and 3 define its endpoints.',
  LINE7:
    'This symbol requires at least two anchor points, points 1 and 2, to define the line. Additional points can be defined to extend the line.',
  LINE8:
    'This symbol requires a minimum of two (2) anchor points. Up to 298 additional points can be added to extend the line. The first point (point 1) defines the start point. The last point defines the endpoint. The points are numbered sequentially beginning with point one (1), in increments of one.',
  LINE9:
    'This symbol requires 2 anchor points. Point 1 defines the tip of the arrowhead and point 2 defines the rear of the symbol.',
  LINE10:
    'This symbol requires two anchor points. Point 1 defines the tip of the arrowhead and point 2 defines the rear of the symbol. Point 3 defines the 90 degree arc.',
  LINE11:
    'This symbol requires four points. Points 1 and 2 define one side of the gap and points 3 and 4 define the opposite side of the gap. Size/Shape. Determined by the anchor points.',
  LINE12:
    'This symbol requires three anchor points. Points 1 and 2 define the endpoints of the symbol and point 3 defines the location of one side of the symbol.',
  LINE13:
    'This symbol requires at least two anchor points, points 1 and 2, to define the line. Additional points can be defined to extend the line.',
  LINE14: 'This symbol requires two anchor points. Points 1 and 2 define the tips of the arrowheads.',
  LINE16:
    'This symbol requires four points. Points 1 and 2 define one side of the assault crossing site and points 3 and 4 define the opposite side of the assault crossing site.',
  LINE18: 'This symbol requires two anchor points. Points 1 and two define the tips of the arrowheads.',
  LINE19: 'This symbol requires two anchor points. Points 1 and two define the corners on the front of the symbol.',
  LINE20:
    'This graphic requires two anchor points. Point 1 defines the tip of the arrowhead, and point 2 defines the rear of the graphic.',
  LINE21:
    'This symbol requires at least two anchor points to define the line. Additional points can be defined to extend and shape the line.',
  LINE22:
    'This symbol requires three anchor points. Points 1 and 2 define the endpoints of the symbol’s opening and point 3 defines the rear of the symbol.',
  LINE23:
    'This symbol requires three anchor points. Points 1 and 2 define the endpoints of the symbol’s vertical line and point 3 defines the rear of the symbol.',
  LINE24:
    'This symbol requires three anchor points. Point 1 defines the tip of the arrowhead. Point 2 defines the end of the straight line portion of the symbol. Point 3 defines the diameter and orientation of the 180 degree circular arc.',
  LINE25:
    'This symbol requires exactly two anchor points. Point 1 defines the tip of the arrowhead and point 2 defines the rear of the symbol.',
  LINE26:
    'Where four points are available Point 1 and Point 2 define the ends of one arrow and Point 3 and Point 4 define the ends of the other arrow. Point 1 and Point 4 define the ends of their respective arrowheads. Where three points are available Point 1 defines the vertex of the symbol. Points 2 and 3 define the tips of the arrowheads.',
  LINE27:
    'Where four points are available Point 1 defines the center of the circle. Point 2 defines the radius of the circle. Point 3 defines the curvature of the arc. Point 4 defines the end of the arrow. Where three points are available Point 1 defines the center point of the circle. Point 2 defines the tip of the arrowhead. Point 3 defines the 90 degree arc.',
  LINE28:
    'This symbol requires 2 anchor points. Point 1 defines the tip of the arrowhead, and point 2 defines the rear of the symbol.',
  LINE29:
    'This symbol requires three anchor points. Point 1 is the tip of the arrowhead. Points 2 and 3 define the endpoints of the curved line on the back side of the symbol.',
  LINE30:
    'Point 1 defines the tip of the arrowhead. Point 2 defines the end of the symbol. Point 3’s distance from Point 2 defines the length of the four angled lines making up the arrowhead and dashed “tail”. Angles a are always drawn at 45 degrees. Angle b is always drawn at 90 degrees.',
  LINE31:
    'This graphic requires four anchor points. Point 1 defines the beginning of the straight line. Point 2 defines the end of the straight-line portion of the graphic. Point 3 defines the diameter. Point 4 defines the orientation of the 180 degree circular arc.',
  LINE32:
    'This graphic requires three anchor points. Point 1 defines the end of the straight-line portion of the graphic. Point 2 defines the center of the two 90 degree circular arcs. Point 3 defines the tip of the arrowhead.',
  LINE33:
    'This graphic requires three anchor points. Point 1 defines the beginning of the straight line. Point 2 defines the end of the straight line portion of the graphic. Point 3 defines the diameter and orientation of the 180 degree circular arc and the tip of the arrowhead.',
  CORRIDOR1:
    'This symbol may contain multiple segments. Each segment requires 2 anchor points. Point numbers that define the trace of the segment are sequential beginning with point 1, in increments of 1, up to a max of 99 points. Each anchor point defines the endpoint of a segment’s center line. The anchor points are Air Control Points (ACP), Communications Checkpoints (CCP) or both.',
  AXIS1:
    'The symbol requires N anchor points, where N is between 3 and 50. Point 1 defines the tip of the arrowhead. Point N-1 defines the rear of the symbol. Point N defines the back of the arrowhead. Anchor points are numbered sequentially beginning with point number one (1), in increments of one (1).',
  AXIS2:
    'The symbol requires N anchor points, where N is between 3 and 50. Point 1 defines the tip of the arrowhead. Point N-1 defines the rear of the symbol. Point N defines the back of the arrowhead. Anchor points are numbered sequentially beginning with point number one (1), in increments of one (1).',
  POLYLINE1:
    'This symbol requires three anchor points. Points 1 and 2 define the endpoints of the infiltration lane and point 3 defines the width on one side of the lane.',
  ELLIPSE1:
    'This symbol requires one anchor point. This anchor point represents the center of an ellipse and, therefore, the geographic location of that ellipse.',
  RECTANGULAR1:
    'This symbol requires two anchor points and a width, defined in meters, to define the boundary of the area. Points 1 and 2 will be located in the center of two opposing sides of the rectangle.',
  RECTANGULAR2: 'This symbol requires one (1) anchor point to define the center of the area.',
  RECTANGULAR3:
    'This symbol requires one anchor (center) point to define the center of the symbol. The target tactical symbol shall be centered upon the center of the area. The size and the orientation of the target symbol are fixed within the area.',
  CIRCULAR1: 'This symbol requires one (1) anchor point and a radius. Point 1 defines the center point of the symbol.',
  CIRCULAR2:
    'This symbol requires one anchor point that defines an object at a dynamic grid location. This coordinate, which pinpoints the current physical location of a specific unit, weapon or acquisition system, may change with the movement of the object. The symbol for that object is located at the anchor point.',
  ARC1: 'This graphic requires one anchor point that defines an object at a dynamic grid location. This coordinate, which pinpoints the current physical location of a specific unit, weapon or sensor system, may change with the movement of the object. The symbol for that object is located at the anchor point.',
};
