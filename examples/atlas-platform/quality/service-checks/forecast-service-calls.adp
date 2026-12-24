id: 8ugfzs1kpfh4nh03jhqig3klf
name: "Forecast service calls"
kind: adp/network-client-grpc@0.0.1
client: 1
variables:
  - { id: 1r1hhhvcc4iko6d0fsmm1229b, name: service, value: "grpcb.in:9001" }
requests:
  - { id: 3so2md4b47wb8jyps6i921w04, name: "Say hello", description: "grpcb.in is a public service for trying gRPC. It says itself what its methods are.", address: "{{service}}", method: hello.HelloService/SayHello, messages: [{ value: "{ \"greeting\": \"Atlas Platform\" }" }], checks: [{ id: 955g5tcyfzvz2vu1gqqp1goe6, of: status, is: equals, value: OK }, { id: 88rzu2mv31zcxhdb41ey1ypy9, of: json, at: reply, is: contains, value: "Atlas Platform" }] }
  - { id: 7de3g19b839q3p0duczcb0hct, name: "Hear a stream of replies", description: "One message that is answered by a stream of them.", address: "{{service}}", method: hello.HelloService/LotsOfReplies, messages: [{ value: "{ \"greeting\": \"Atlas Platform\" }" }], checks: [{ id: 90pj2799nupck3x7lgv2o4vyn, of: status, is: equals, value: OK }, { id: akqrrtm4qk4fzdpuxh55ypb0c, of: count, is: above, value: "1" }] }
  - { id: 9ki1dq34qnxpeliqdon9txdju, name: "Add two loads", description: "With the .proto of the service, as for one that has no server reflection.", address: "{{service}}", method: addsvc.Add/Sum, messages: [{ value: "{ \"a\": 420, \"b\": 180 }" }], proto: "syntax = \"proto3\";\npackage addsvc;\n\nservice Add {\n  rpc Sum (SumRequest) returns (SumReply) {}\n}\nmessage SumRequest {\n  int64 a = 1;\n  int64 b = 2;\n}\nmessage SumReply {\n  int64 v = 1;\n  string err = 2;\n}\n", checks: [{ id: 6nrizqgcje2vwmd3ljzlwv8ws, of: json, at: v, is: equals, value: "600" }] }
