# Shared settings of this folder. Committed with the project.
id: ehxp1d7k61a6zegsi433vic9g
name: "Ferry"
kind: adp/code-net-solution@0.0.1
accepts: [adp/code-net-project, adp/code-net-packages]
tools: [adp/code-net-tests-xunit]
children:
  - { id: 3be3571et05kwmlb6x4jcljtg, file: Directory.Packages.props, name: "Packages", kind: adp/code-net-packages@0.0.1 }
  - { id: eh7deka6ymyd6cq6r8zr13tjq, folder: Ferry.Harbour }
  - { id: e67sj6kzjipcjq6w2tsu8d9ym, folder: Ferry.Timetable }
  - { id: 65d35hxfa5ok56egih8utzp2k, folder: Ferry.Tickets }
  - { id: 47yj9lz9cmqs9vl6skwis9gua, folder: Ferry.Service }
  - { id: 5fltmshrixwg6c3lgse269nbp, folder: Ferry.Tests }
