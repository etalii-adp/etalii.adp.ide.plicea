id: 8mc48xwqrs4nv7azyeai1lhlc
name: "Shared contract"
kind: adp/code-dotnet-project-structure@0.0.1
elements:
  - { id: 4zld8o65ur7kgvpmmnfeju5y5, x: -439, y: 3, is: type, type: Wheels.Shared.IWheels, form: interface, file: IWheels.cs, width: 200, height: 94 }
  - { id: dxk4z31z1wlzx9bywtcahlav9, x: 26, y: -236, is: type, type: Wheels.Shared.Bike, form: record, file: Bike.cs, width: 200, height: 128 }
  - { id: 1hjkjn162cj6oe3yci67icgkb, x: 48, y: 3, is: type, type: Wheels.Shared.BookingRequest, form: record, file: BookingRequest.cs, width: 200, height: 128 }
  - { id: 1win2lxms50o1i31h19yk4ymh, x: -18, y: 184, is: type, type: Wheels.Shared.BookingAnswer, form: record, file: BookingAnswer.cs, width: 200, height: 128 }
relations:
  - { id: 1fcikkoep94xmtpptmehn1mej, from: 4zld8o65ur7kgvpmmnfeju5y5, to: dxk4z31z1wlzx9bywtcahlav9, fromAnchor: right, toAnchor: left }
  - { id: 7a0awl7bkogkz58gwb8dedmb8, from: 4zld8o65ur7kgvpmmnfeju5y5, to: 1hjkjn162cj6oe3yci67icgkb, fromAnchor: right, toAnchor: left }
  - { id: ebv17yjx7gyzof1h98srrabq3, from: 4zld8o65ur7kgvpmmnfeju5y5, to: 1win2lxms50o1i31h19yk4ymh, fromAnchor: right, toAnchor: left }
