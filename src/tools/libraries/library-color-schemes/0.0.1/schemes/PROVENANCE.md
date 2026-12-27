# The color schemes of IntelliJ IDEA

`schemes.json` holds the color schemes that come with IntelliJ IDEA, as its sources have them, with the keys of the languages Plicea colors. `refresh.mjs` reads them from clones of the two repositories below and writes that file and this one; neither is changed by hand.

From [JetBrains/intellij-community](https://github.com/JetBrains/intellij-community) at commit `176b5e865d0ae52cf5d1a20b98674d1b54d1394f`, under the Apache License 2.0 (`LICENSE-intellij-community.txt`, with its `NOTICE-intellij-community.txt`):

| File | SHA-256 |
| --- | --- |
| `platform/platform-resources/src/DefaultColorSchemesManager.xml` | `cc749da2ebc9a6f98518dc6378e2863008597e97c4867e475694783e9992b54f` |
| `platform/platform-resources/src/themes/expUI/expUI_lightScheme.xml` | `60d49a90d0b565ced86aaec68520fa7eb26feb4699239daf1a78c06b0c2fd7e1` |
| `platform/platform-resources/src/themes/islands/IslandSchemeDark.xml` | `974eae87055975b3e779cfe0e5dbc2003c1eb210fd6e3c711c279ed704ef1982` |
| `platform/platform-resources/src/themes/expUI/expUI_darkScheme.xml` | `0bf6a770f2a45e28a5741b58f1a6202a3914fb1255f52bb32e0609e22d88b708` |
| `platform/platform-resources/src/themes/expUI/expUI_darculaContrastScheme.xml` | `45544fb5c1c4b2d564da689cd87696c6b23b8e1859f570de4db4722246aa6232` |
| `platform/platform-resources/src/themes/islands/highContrastScheme.xml` | `89d3c1f679aa2bcc6c26b93ece16d9b1cc0fa5cacbf6bbc984c126c3f81186d7` |
| `python/python-syntax/resources/colorSchemes/PythonDefault.xml` | `eade571e4814946e4bdb6d30f52242d6ccbab8b7ab79f96e9b47a807308ce42d` |
| `python/python-syntax/resources/colorSchemes/PythonDarcula.xml` | `4e11af5a252ab08cda94c1e54b99b49bc020ba96f761250878867cea01c72bd3` |
| `plugins/yaml/backend/resources/colorSchemes/YAMLDefault.xml` | `8bed8963c2c299cb1560c326673015a029cb032ea6a5fae84390843be5320978` |
| `plugins/yaml/backend/resources/colorSchemes/YAMLDarcula.xml` | `bbc46985ea7863909afd578d74ab8024becfb797162a937f4d0f866f215f0bc0` |
| `xml/xml-common/resources/colorSchemes/XmlIntelliJLight.xml` | `ab3b1533ab519edaa4ae47823dabf7274c94e3c4470b1502f910015b393d7cd7` |
| `xml/xml-common/resources/colorSchemes/XmlDarcula.xml` | `36c48b371ba393b03a0bf49015ee3f08f15877ac4d375ce345ad9c61408a9f84` |

From [intellij-rust/intellij-rust](https://github.com/intellij-rust/intellij-rust) at commit `c6657c02bb62075bf7b7ceb84d000f93dda34dc1`, under the MIT License (`LICENSE-intellij-rust.txt`), the colors its Rust support adds:

| File | SHA-256 |
| --- | --- |
| `src/main/resources/org/rust/ide/colors/RustDefault.xml` | `36f61bee21a3c3e892340db4978cfde6fb540a7985ef92473bd6a4f98d235144` |
| `src/main/resources/org/rust/ide/colors/RustDarcula.xml` | `b17221d6b4acc437b19771bd8b07cade306f30b972d3317b92b3a351c7079592` |

What the plugins of Python, YAML, XML and Rust add to a scheme is added to Default and Darcula, on which every other scheme builds, as IntelliJ IDEA does when it starts. The colors for people who see colors differently are left out.
