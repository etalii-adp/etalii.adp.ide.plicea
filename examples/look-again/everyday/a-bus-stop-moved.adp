id: 0t4ukbf15kvkhb48gqnyeqj90
name: "A bus stop moved"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: 082ocfvevix5iunmqtmcpb0ed, name: "The bus stop", x: 250, y: 0, knockout: 25 }
  - { id: 0d8sv3q7cgw16r779ttbkf8jn, name: "A short walk", x: 60, y: 170, knockout: 25 }
  - { id: 0u0b6bvlh2e92dde1peeos8sm, name: "A quiet street", x: 60, y: 340, knockout: 25 }
  - { id: 0wb9kit87e4jhh5m1ydixf7ui, name: "A bus on time", x: 60, y: 510, knockout: 25 }
  - { id: 0nozv8rgx7secffix60ari26q, name: "Morning customers", x: 440, y: 170, knockout: 25 }
  - { id: 0kp7hohebf6s4aaz88mpsta63, name: "The bakery", x: 440, y: 340, knockout: 25 }
  - { id: 0vimxrjxagpttazz3t0mspfgq, name: "A place to go", x: 440, y: 510, knockout: 25 }
  - { id: 08pv3p3mcflumw8vy344vtx8s, name: "The bus line", x: 250, y: 680, knockout: 25 }
dependencies:
  - { id: 0luv9o5a9t8dd9zeh4fhhlute, from: 082ocfvevix5iunmqtmcpb0ed, to: 0d8sv3q7cgw16r779ttbkf8jn }
  - { id: 0bpmivwmcqmmcupcusj0zw6qh, from: 0d8sv3q7cgw16r779ttbkf8jn, to: 0u0b6bvlh2e92dde1peeos8sm }
  - { id: 0w5zh8ksvu97y0vzkhpnvjo4a, from: 0u0b6bvlh2e92dde1peeos8sm, to: 0wb9kit87e4jhh5m1ydixf7ui }
  - { id: 0cec9dcz9wbughuktu6uz49hp, from: 0wb9kit87e4jhh5m1ydixf7ui, to: 08pv3p3mcflumw8vy344vtx8s }
  - { id: 09qlg31boyfm3afuoqabuc8i2, from: 082ocfvevix5iunmqtmcpb0ed, to: 0nozv8rgx7secffix60ari26q }
  - { id: 00d04wfefiiwzng312tdblng0, from: 0nozv8rgx7secffix60ari26q, to: 0kp7hohebf6s4aaz88mpsta63 }
  - { id: 03svl36vx8rty5d8c94pvimwv, from: 0kp7hohebf6s4aaz88mpsta63, to: 0vimxrjxagpttazz3t0mspfgq }
  - { id: 0qxyhmjrp7wqgek0xvuxg8bmx, from: 0vimxrjxagpttazz3t0mspfgq, to: 08pv3p3mcflumw8vy344vtx8s }
