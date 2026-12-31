id: ch891h12y9fmpbu5iidp42qdy
name: "Frontend interactions"
kind: adp/code-dotnet-project-structure@0.0.1
elements:
  - { id: e2ym6fpal3u4f10fpicbaj1jo, x: 400, y: 40, is: type, type: Wheels.Frontend.BookingForm, form: class, file: BookingForm.cs, width: 200, height: 77 }
  - { id: el46l9op49clmtizm6na9ujdy, x: 400, y: 360, is: type, type: Wheels.Frontend.IShelf, form: interface, file: IShelf.cs, width: 200, height: 77 }
  - { id: 5lut5jnrpg59oakkv0yp8h9sf, x: 400, y: 640, is: type, type: Wheels.Frontend.INotices, form: interface, file: INotices.cs, width: 200, height: 94 }
  - { id: 7dnctlas0d8xg7rz83xtn2wd7, x: 820, y: 300, is: type, type: Wheels.Frontend.CachedShelf, form: class, file: CachedShelf.cs, width: 200, height: 77 }
  - { id: 2pjtvnl9ed2gv340i1hi8hzck, x: 820, y: 470, is: type, type: Wheels.Frontend.LiveShelf, form: class, file: LiveShelf.cs, width: 200, height: 77 }
  - { id: 8x8tcto458qfd48ubst9lcnds, x: 820, y: 620, is: type, type: Wheels.Frontend.PageNotices, form: class, file: PageNotices.cs, width: 200, height: 94 }
  - { id: 6h77sagv7nkg6w9mk78u9811v, x: 820, y: 740, is: type, type: Wheels.Frontend.QuietNotices, form: class, file: QuietNotices.cs, width: 200, height: 94 }
  - { id: 0spz211d6p155ratysy2sg82n, x: 1640, y: 40, is: type, type: Wheels.Frontend.RestWheels, form: class, file: RestWheels.cs, width: 200, height: 94 }
  - { id: 8tbz3hal6fe1solwkhpe4bdcs, x: 1640, y: 220, is: type, type: Wheels.Frontend.GrpcWheels, form: class, file: GrpcWheels.cs, width: 200, height: 94 }
  - { id: 4qgraf24mjgru5w39693rdjoz, x: 1640, y: 400, is: type, type: Wheels.Frontend.DemoWheels, form: class, file: DemoWheels.cs, width: 200, height: 94 }
  - { id: brrb8u7vk5z7eios0s9sj3r9b, x: 0, y: 300, is: figure, figure: uml/component, label: "Home page", width: 130, height: 70 }
  - { id: 1m9ox90109pyy2e3e34ovl4cn, x: 1240, y: 200, is: figure, figure: uml/interface, label: IWheels, width: 190, height: 110 }
relations:
  - { id: 7gluxto98jjgzytqzt99015d7, from: brrb8u7vk5z7eios0s9sj3r9b, to: e2ym6fpal3u4f10fpicbaj1jo, label: "books with" }
  - { id: 7w07rfu8bx4q527g4vtchb9rq, from: brrb8u7vk5z7eios0s9sj3r9b, to: el46l9op49clmtizm6na9ujdy, label: shows }
  - { id: 283xppb0fd7pryqaranoy6n5z, from: brrb8u7vk5z7eios0s9sj3r9b, to: 5lut5jnrpg59oakkv0yp8h9sf, label: says }
  - { id: 4omvluer0mjpb070oxfk0jp46, from: e2ym6fpal3u4f10fpicbaj1jo, to: 1m9ox90109pyy2e3e34ovl4cn, label: asks }
  - { id: cxgwtd11vi7rrns820n6gvrpq, from: 7dnctlas0d8xg7rz83xtn2wd7, to: el46l9op49clmtizm6na9ujdy }
  - { id: eg73kzo16tgnllfb2xwlqic52, from: 2pjtvnl9ed2gv340i1hi8hzck, to: el46l9op49clmtizm6na9ujdy }
  - { id: 1iz29g5y3izod0cb5mn803359, from: 7dnctlas0d8xg7rz83xtn2wd7, to: 1m9ox90109pyy2e3e34ovl4cn, label: "asks once a minute" }
  - { id: bcgc6juamkh9c53fata737jwr, from: 2pjtvnl9ed2gv340i1hi8hzck, to: 1m9ox90109pyy2e3e34ovl4cn, label: asks }
  - { id: 6giilhpsdublahl4hoqt3x82l, from: 8x8tcto458qfd48ubst9lcnds, to: 5lut5jnrpg59oakkv0yp8h9sf }
  - { id: 904zefjtomoasxtbrqctf5cph, from: 6h77sagv7nkg6w9mk78u9811v, to: 5lut5jnrpg59oakkv0yp8h9sf }
  - { id: 0jedvl6pcoawb7lemwoumtcv9, from: 0spz211d6p155ratysy2sg82n, to: 1m9ox90109pyy2e3e34ovl4cn }
  - { id: ar8optbdm8l9uzcrd6mihoih8, from: 8tbz3hal6fe1solwkhpe4bdcs, to: 1m9ox90109pyy2e3e34ovl4cn }
  - { id: aelgvwm02itilqem2js38wvdd, from: 4qgraf24mjgru5w39693rdjoz, to: 1m9ox90109pyy2e3e34ovl4cn }
