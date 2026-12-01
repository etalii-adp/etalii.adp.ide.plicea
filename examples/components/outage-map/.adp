# Shared settings of this folder. Committed with the project.
id: 54b4cgm37u1fkws08es7pcxkq
name: "Live outage map"
kind: adp/component-tscript@0.0.1
view: files
accepts: [adp/source-tscript, adp/structure-group]
children:
  - { id: 7ryklmurr4tupnm38owkunbhy, folder: src }
  - { id: 8v9vx3g20f8sxxqmjhlca3kmk, folder: tests }
  - { id: 3e0bopj5i7yu06c5tmwf1cydi, folder: stories }
  - { id: bxenb2gl2gub8llifkk49mq1j, file: package.json, name: "package.json", kind: adp/structure-file@0.0.1 }
  - { id: ek786keewfn1648vfsryrabxg, file: tsconfig.json, name: "tsconfig.json", kind: adp/structure-file@0.0.1 }
  - { id: 5tkxt6c7pq12txsrfdwwaxt5e, file: vite.config.ts, name: "vite.config.ts", kind: adp/structure-file@0.0.1 }
  - { id: 8y5hztz91jxylx7kjymzlonxp, file: README.md, name: "README.md", kind: adp/structure-file@0.0.1 }
canvas:
  - { from: 8v9vx3g20f8sxxqmjhlca3kmk, to: 7ryklmurr4tupnm38owkunbhy }
  - { from: 3e0bopj5i7yu06c5tmwf1cydi, to: 7ryklmurr4tupnm38owkunbhy }
