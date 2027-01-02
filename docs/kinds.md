# Element tool types

Every element of a solution is of one tool type, which the files and the code of Plicea name its `kind`. The `.adp` file of an element names its tool type by its type: a media type, `adp/` and then the family of the tool type and what it is, with a semantic version after an `@`.

Kept as says how an element of the tool type is stored in the project, and Opens in what the document area shows it in. Takes names the tool types an element of the tool type can hold, where the tool type decides that; a container that names none takes what the element itself says, or else Group and SQL query and GraphQL query and SPARQL query and Cypher query and KQL query and PromQL query and Prompt queue and Claude project viewer and Markdown document and SVG drawing and Website bookmark and PDF document and Image and .NET solution and .NET project and .NET package management and Node.js solution and .NET C# project structure and Node.js project and Node.js project structure and Rust solution and Rust project and Rust project structure and Python solution and Python project and JSON file and YAML file and CSS file and Tool builder and REST API client and WebSocket client and gRPC client and TCP client and UDP client and SNMP devices and USD scene and glTF model and GLB model and USD scene (binary) and Scene story and BIM model and RDL report and JRXML report and Spec Kit.

In a real workspace, which is a project in a repository on a person's computer, an element opens in the tool of its tool type where that tool reads real files: Data source, Data pipeline, Schema, Ontology model, OWL ontology, Knowledge graph, Graph view, Graph query, GeoJSON data, NATO Vector Graphics data, Map view, AI model, Prompt queue, Claude project viewer, Agent, Evaluation set, Web page, Theme, Component, Release pipeline, Environment, Test suite, Validation procedure, Mind map, Timeline, Dependency graph, Cascading dependency graph, Tension graph, Calendar, Values compass, SDG evaluation, Path dependency graph, Target audience personas diagram, Kanban board, Socio-technical configuration, Knowledge table, Scribbles, Gartner technology radar, Gartner hype cycle graph, Wardley map, Causal loop diagram, Hierarchical requirement designer, Music engraving designer, Chemistry structural formula, Organization structure, Sankey diagram, MathML math notation designer, Markdown document, OpenMath designer, Jupyter notebook editor, Agent behavior modeling, SVG drawing, Website bookmark, PDF document, Image, .NET solution, HTML document, .NET project, .NET package management, Node.js solution, .NET C# project structure, Node.js project, Node.js project structure, Rust solution, Rust project, Rust project structure, Python solution, Python project, Tool builder, Data store, Message channel, REST API client, WebSocket client, gRPC client, TCP client, UDP client, SNMP devices, Platform service, USD scene, glTF model, GLB model, USD scene (binary), Scene story, BIM model, RDL report, JRXML report, Spec Kit, GitHub Actions. An element of any other tool type that has a tool opens as its text there. Of a Scribbles document the tool draws the strokes; a drawing that holds an object of another type (a shape, a connection line, a text) is not drawn in part: it is a row in the Problems and opens as text ([project-format.md](project-format.md), section 13). A web page is shown by its tool and not changed: what changes it is its `page.html` and its `page.css` as text ([project-format.md](project-format.md), section 12.8). Its `page.html` is a press away: it is what the page shows as Text, in the row of views beside its designer. Of a page the tool shows what section 12.5 lists, each section in a tree of its own: a rule of `page.css` whose selector names two sections at once matches nothing, and of a rule for `:root`, `html` or `body` a section gets the custom properties and what text inherits.

This file lists the 114 tool types of the catalogue (the `tool.ts` of each folder under `src/tools/adp-users/`), by family. It is written from the catalogue and a unit test holds it to it; after a change to the catalogue, `WRITE_KINDS=1 node test/unit/run.mjs tool types` writes it again.

## Structure

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Solution | `adp/structure-solution@0.0.1` | A folder | Canvas |  |
| Area | `adp/structure-area@0.0.1` | A folder | Canvas | Group, Data source, Data pipeline, Schema, Ontology model, Vocabulary, Knowledge graph, GeoJSON data, Map view, AI model, Prompt, Agent, Evaluation set, RDL report, JRXML report, SQL query, Jupyter notebook editor, Web page, Theme, Component, TypeScript component, Release pipeline, Environment, Test suite, Validation procedure, REST API client, WebSocket client, gRPC client, TCP client, UDP client, SNMP devices, Mind map, Timeline, Dependency graph, Cascading dependency graph, Tension graph, Calendar, Kanban board, Values compass, Path dependency graph, Socio-technical configuration, Target audience personas diagram, SDG evaluation, Organization structure, Sankey diagram, Agent behavior modeling, Knowledge table, Scribbles, Gartner technology radar, Gartner hype cycle graph, Wardley map, Causal loop diagram, Hierarchical requirement designer, Markdown document |
| Group | `adp/structure-group@0.0.1` | A folder | Canvas |  |
| Link | `adp/structure-link@0.0.1` | A folder | Canvas |  |
| File | `adp/structure-file@0.0.1` | Any file in the folder of an element | Editor |  |

## Data

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Data source | `adp/data-source@0.0.1` | One file, `*.source.yaml` | Designer |  |
| Data pipeline | `adp/data-pipeline@0.0.1` | A folder with `pipeline.did`, `mapping.yaml`, `transform.sql` | Diagram |  |
| Schema | `adp/data-schema@0.0.1` | One file, `*.schema.json` | Designer |  |
| Ontology model | `adp/data-ontology@0.0.1` | A folder with `model.did`, `shapes.ttl` | Diagram |  |
| OWL ontology | `adp/data-ontology-owl@0.0.1` | One file, `*.ttl` | Designer |  |
| Vocabulary | `adp/data-vocabulary@0.0.1` | One file, `*.skos.ttl` | Editor |  |
| Knowledge graph | `adp/data-knowledge-graph@0.0.1` | A folder with `graph.adp` | Diagram | Graph view, Graph query |
| Graph view | `adp/data-graph-view@0.0.1` | One file, `*.gview` | Diagram |  |
| Graph query | `adp/data-graph-query@0.0.1` | One file, `*.gql` | Editor |  |
| SQL query | `adp/data-query-sql@0.0.1` | One file, `*.sql` | Editor |  |
| GraphQL query | `adp/data-query-graphql@0.0.1` | One file, `*.graphql` | Editor |  |
| SPARQL query | `adp/data-query-sparql@0.0.1` | One file, `*.rq` | Editor |  |
| Cypher query | `adp/data-query-cypher@0.0.1` | One file, `*.cypher` | Editor |  |
| KQL query | `adp/data-query-kql@0.0.1` | One file, `*.kql` | Editor |  |
| PromQL query | `adp/data-query-promql@0.0.1` | One file, `*.promql` | Editor |  |
| GeoJSON data | `adp/data-gis-geojson@0.0.1` | One file, `*.geojson` | Designer |  |
| NATO Vector Graphics data | `adp/data-gis-nvg@0.0.1` | One file, `*.nvg` | Designer |  |

## Analysis

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Map view | `adp/analysis-map@0.0.1` | One file, `*.gmap` | Designer |  |

## AI

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| AI model | `adp/ai-model@0.0.1` | A folder with `model.ded`, `evaluation.yaml` | Designer |  |
| Prompt | `adp/ai-prompt@0.0.1` | One file, `*.prompt.md` | Editor |  |
| Prompt queue | `adp/ai-prompt-queue@0.0.1` | One file, `*.prompts.md` | Designer |  |
| Claude project viewer | `adp/ai-anthropic-project@0.0.1` | One file, `*.claude-project.yaml` | Designer |  |
| Agent | `adp/ai-agent@0.0.1` | A folder with `agent.ded`, `instructions.md`, `tools.yaml` | Designer |  |
| Evaluation set | `adp/ai-evaluation-set@0.0.1` | One file, `*.eval.jsonl` | Designer |  |
| Agent behavior modeling | `adp/ai-agent-behavior-modelling@0.0.1` | One file, `*.behavior.md` | Diagram |  |

## Web

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Web page | `adp/web-page@0.0.1` | A folder with `page.html`, `page.css` | Designer |  |
| Theme | `adp/web-theme@0.0.1` | One file, `*.theme.json` | Designer |  |

## Component

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Component | `adp/component-web@0.0.1` | A folder with `component.ded`, `component.tsx`, `component.css` | Designer |  |
| TypeScript component | `adp/component-typescript@0.0.1` | A folder | Canvas | TypeScript file, Group |

## Source

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| TypeScript file | `adp/source-typescript@0.0.1` | One file, `*.ts` | Editor |  |
| C# file | `adp/source-csharp@0.0.1` | One file, `*.cs` | Editor |  |
| Python file | `adp/source-python@0.0.1` | One file, `*.py` | Editor |  |
| Rust file | `adp/source-rust@0.0.1` | One file, `*.rs` | Editor |  |
| Source file | `adp/source-file@0.0.1` | One file | Editor |  |
| JSON file | `adp/source-json@0.0.1` | One file, `*.json` | Editor |  |
| YAML file | `adp/source-yaml@0.0.1` | One file, `*.yaml` | Editor |  |
| CSS file | `adp/source-css@0.0.1` | One file, `*.css` | Editor |  |

## Deployment

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Release pipeline | `adp/deployment-release@0.0.1` | A folder with `pipeline.did`, `stages.yaml` | Diagram |  |
| Environment | `adp/deployment-environment@0.0.1` | One file, `*.env.yaml` | Designer |  |

## Quality

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Test suite | `adp/quality-test-suite@0.0.1` | A folder with `suite.yaml`, `cases.jsonl` | Designer |  |
| Validation procedure | `adp/quality-procedure@0.0.1` | One file, `*.procedure.ded` | Designer |  |

## Knowledge

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Mind map | `adp/knowledge-mind-map@0.0.1` | One file, `*.mm` | Diagram |  |
| Timeline | `adp/knowledge-timeline@0.0.1` | One file, `*.tml` | Diagram |  |
| Dependency graph | `adp/knowledge-dependency-graph@0.0.1` | One file, `*.dgr` | Diagram |  |
| Cascading dependency graph | `adp/knowledge-cascading-dependency-graph@0.0.1` | One file, `*.adp` | Diagram |  |
| Tension graph | `adp/knowledge-tension-graph@0.0.1` | One file, `*.adp` | Diagram |  |
| Calendar | `adp/knowledge-calendar@0.0.1` | One file, `*.xcl` | Designer |  |
| Values compass | `adp/knowledge-values-compass@0.0.1` | One file, `*.adp` | Diagram |  |
| SDG evaluation | `adp/knowledge-sdg-evaluation@0.0.1` | One file, `*.sdge.adp` | Diagram |  |
| Path dependency graph | `adp/knowledge-path-dependence@0.0.1` | One file, `*.adp` | Diagram |  |
| Target audience personas diagram | `adp/knowledge-target-audience-personas@0.0.1` | One file, `*.adp` | Diagram |  |
| Kanban board | `adp/knowledge-kanban-board@0.0.1` | One file, `*.adp` | Designer |  |
| Socio-technical configuration | `adp/knowledge-socio-technical-configuration@0.0.1` | One file, `*.adp` | Diagram |  |
| Knowledge table | `adp/knowledge-designer@0.0.1` | One file, `*.adp` | Designer |  |
| Scribbles | `adp/knowledge-scribbles@0.0.1` | One file, `*.adp` | Diagram |  |
| Wardley map | `adp/knowledge-wardley-map@0.0.1` | One file, `*.owm` | Diagram |  |
| Causal loop diagram | `adp/knowledge-causal-loop@0.0.1` | One file, `*.cld` | Diagram |  |
| Organization structure | `adp/knowledge-org-structure@0.0.1` | One file, `*.adp` | Diagram |  |

## Gartner

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Gartner technology radar | `adp/gartner-technology-radar@0.0.1` | One file, `*.radar` | Diagram |  |
| Gartner hype cycle graph | `adp/gartner-hype-cycle-graph@0.0.1` | One file, `*.ghg` | Diagram |  |

## Requirements

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Hierarchical requirement designer | `adp/requirements-hierarchical-designer@0.0.1` | One file, `*.requirements.md` | Designer |  |

## Arts

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Music engraving designer | `adp/arts-music-engraving@0.0.1` | One file, `*.ly` | Designer |  |

## Chemistry

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Chemistry structural formula | `adp/chemistry-structural-formulas@0.0.1` | One file, `*.cml` | Diagram |  |

## Process

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Sankey diagram | `adp/process-sankey@0.0.1` | One file, `*.adp` | Diagram |  |

## Science

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| MathML math notation designer | `adp/science-math-mathml@0.0.1` | One file, `*.mml` | Designer |  |
| OpenMath designer | `adp/science-math-openmath@0.0.1` | One file, `*.omt` | Designer |  |
| Jupyter notebook editor | `adp/science-computation-jupyter-notebook@0.0.1` | One file, `*.ipynb` | Editor |  |

## Document

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Markdown document | `adp/document-markdown@0.0.1` | One file, `*.md` | Editor |  |
| SVG drawing | `adp/document-svg@0.0.1` | One file, `*.svg` | Designer |  |
| PDF document | `adp/document-pdf@0.0.1` | One file, `*.adp` | Designer |  |
| Image | `adp/document-image@0.0.1` | One file, `*.png` | Designer |  |
| HTML document | `adp/document-html@0.0.1` | One file, `*.html` | Editor |  |

## Content

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Website bookmark | `adp/content-bookmark-website@0.0.1` | One file, `*.url` | Designer |  |

## Code

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| .NET solution | `adp/code-dotnet-solution@0.0.1` | A folder with `*.slnx` | Designer | .NET project, .NET package management |
| .NET project | `adp/code-dotnet-project@0.0.1` | A folder with `*.csproj` | Designer | C# file, .NET C# project structure |
| .NET package management | `adp/code-dotnet-packages@0.0.1` | One file, `Directory.Packages.props` | Designer |  |
| Node.js solution | `adp/code-nodejs-solution@0.0.1` | One file, `package.json` | Designer |  |
| .NET C# project structure | `adp/code-dotnet-project-structure@0.0.1` | One file, `*.structure.adp` | Diagram |  |
| Node.js project | `adp/code-nodejs-project@0.0.1` | A folder with `./package.json` | Designer | TypeScript file, Node.js project structure |
| Node.js project structure | `adp/code-nodejs-project-structure@0.0.1` | One file, `*.structure.adp` | Diagram |  |
| Rust solution | `adp/code-rust-solution@0.0.1` | One file, `Cargo.toml` | Designer |  |
| Rust project | `adp/code-rust-project@0.0.1` | A folder with `./Cargo.toml` | Designer | Rust file, Rust project structure |
| Rust project structure | `adp/code-rust-project-structure@0.0.1` | One file, `*.structure.adp` | Diagram |  |
| Python solution | `adp/code-python-solution@0.0.1` | A folder with `./pyproject.toml` | Designer | Python project, Python file |
| Python project | `adp/code-python-project@0.0.1` | A folder with `./pyproject.toml` | Designer | Python file |
| Tool builder | `adp/code-tool-builder@0.0.1` | One file, `*.adpt` | Designer |  |

## Application

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Web application | `adp/application-web@0.0.1` | A folder | Canvas | Group, Web page, Component, TypeScript component, Theme |
| Mobile app | `adp/application-mobile@0.0.1` | A folder | Canvas | Group, Web page, Component, TypeScript component, Theme |
| Service | `adp/application-service@0.0.1` | A folder | Canvas | Group, Source project, Schema |
| Source project | `adp/application-project@0.0.1` | A folder | Canvas | Source file, Group |

## Platform

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Data store | `adp/platform-data-store@0.0.1` | One file, `*.store.yaml` | Designer |  |
| Message channel | `adp/platform-channel@0.0.1` | One file, `*.channel.yaml` | Designer |  |
| Platform service | `adp/platform-service@0.0.1` | One file, `*.service.yaml` | Designer |  |

## Network

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| REST API client | `adp/network-client-rest@0.0.1` | One file, `*.adp` | Designer |  |
| WebSocket client | `adp/network-client-websockets@0.0.1` | One file, `*.adp` | Designer |  |
| gRPC client | `adp/network-client-grpc@0.0.1` | One file, `*.adp` | Designer |  |
| TCP client | `adp/network-client-tcp@0.0.1` | One file, `*.adp` | Designer |  |
| UDP client | `adp/network-client-udp@0.0.1` | One file, `*.adp` | Designer |  |
| SNMP devices | `adp/network-snmp@0.0.1` | One file, `*.adp` | Designer |  |

## Scene

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| USD scene | `adp/scene-usd@0.0.1` | One file, `*.usda` | Designer |  |
| glTF model | `adp/scene-gltf@0.0.1` | One file, `*.gltf` | Designer |  |
| GLB model | `adp/scene-glb@0.0.1` | One file, `*.glb` | Designer |  |
| USD scene (binary) | `adp/scene-usd-binary@0.0.1` | One file, `*.usdz` | Designer |  |
| Scene story | `adp/scene-story@0.0.1` | One file, `*.adp` | Designer |  |

## Construction

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| BIM model | `adp/construction-bim-ifc@0.0.1` | One file, `*.ifc` | Designer |  |

## Reporting

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| RDL report | `adp/reporting-rdl@0.0.1` | One file, `*.rdl` | Designer |  |
| JRXML report | `adp/reporting-jrxml@0.0.1` | One file, `*.jrxml` | Designer |  |

## Github

| Tool type | Type | Kept as | Opens in | Takes |
| --- | --- | --- | --- | --- |
| Spec Kit | `adp/github-spec-kit@0.0.1` | One file, `*.speckit.yaml` | Designer |  |
| GitHub Actions | `adp/github-actions@0.0.1` | One file, `*.yml` | Diagram |  |

## The administration portal

The administration portal has a catalogue of its own, of 5 tool types (the `tool.ts` of each folder under `src/tools/adp-admin/`): what a data folder is made of ([project-format.md](project-format.md), section 14). No project of the user portal holds an element of these tool types, and a data folder holds no other.

| Tool type | Type | Kept as | Takes |
| --- | --- | --- | --- |
| Administration | `adp/admin-portal@0.0.1` | A folder | Users |
| Users | `adp/admin-users@0.0.1` | A folder | User |
| User | `adp/admin-user@0.0.1` | A folder | Workspace |
| Workspace | `adp/admin-workspace@0.0.1` | A folder | Repository |
| Repository | `adp/admin-repository@0.0.1` | One file, `*.adp` |  |
