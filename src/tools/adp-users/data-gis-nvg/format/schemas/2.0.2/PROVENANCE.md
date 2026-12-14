# NVG 2.0.2 schema files

The XML Schema files of NATO Vector Graphics 2.0.2, taken unchanged from [NCI-Agency/anet](https://github.com/NCI-Agency/anet) at commit `a548a7b`, folder `src/main/resources/nato/common/nvg20/`, under the MIT licence of that repository, copied beside them as `LICENSE`.

Only the files `nvg.2.0.xsd` includes, directly or through another, are kept: the STANAG 4774 and 4778 files of that folder are named by none of them.

| File | SHA-256 |
| --- | --- |
| `nvg.2.0.xsd` | `ccfc0fba6a0b04f3a25eb66d069607319dc93eb0a79a9075b6694a0c9fe2f657` |
| `nvg.capabilities.2.0.xsd` | `079a1d5b9d9fe722d904a42d1a0d27eef1a7524af757373e3abc9943f9fa6711` |
| `nvg.data.2.0.xsd` | `49fa90f45936413b546022923178ebcc41ea898ef7021f764f12e5762c10f243` |
| `nvg.filter.2.0.xsd` | `2ff1a7fa956c92504d92fdc73b05bc177f84ee581f0d04773cfc320afc25c6ea` |
| `nvg.types.2.0.xsd` | `6db22bb8f51db712ca1f2210494864f965ab2a49fa7d8084cdcbda2012657075` |

`files.ts` holds the same files as texts for the check of the service; `tests/schemas.test.ts` holds both to the hashes above.
