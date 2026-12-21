# Lint rules and the TypeScript guiding principles

Each rule of `.oxlintrc.json`, the rule of etalii.adp's [TypeScript guiding principles](https://github.com/etalii-adp/etalii.adp/blob/develop/docs/typescript-guiding-principles.md) it holds, and how it is held. An error is a rule Plicea keeps; a warning is a rule it does not keep yet, and the findings counted on 21 December 2026 say how far it is. When a warning's findings are all fixed, it becomes an error in `.oxlintrc.json` and here. `npm run lint:warnings` lists them.

| Guide rule | Lint rule | Held as | Findings |
| --- | --- | --- | --- |
| (Plicea's own) | `no-console` | error |  |
| ADP-API-006 | `typescript/method-signature-style` | warn | 654 |
| ADP-ASYNC-002 | `typescript/no-floating-promises` | error |  |
| ADP-ASYNC-003 | `typescript/no-misused-promises` | error |  |
| ADP-ASYNC-004 | `typescript/await-thenable` | error |  |
| ADP-ASYNC-004 | `typescript/require-await` | warn | 79 |
| ADP-ASYNC-005 | `typescript/return-await` | warn | 3 |
| ADP-CLASS-002 | `typescript/prefer-readonly` | warn | 6 |
| ADP-CLASS-003 | `typescript/explicit-member-accessibility` | error |  |
| ADP-CLASS-005 | `typescript/parameter-properties` | warn | 134 |
| ADP-CLASS-006 | `no-useless-constructor` | error |  |
| ADP-CLASS-009 | `typescript/class-literal-property-style` | error |  |
| ADP-COLLECTION-001 | `guard-for-in` | error |  |
| ADP-COLLECTION-001 | `typescript/no-for-in-array` | error |  |
| ADP-COLLECTION-003 | `typescript/prefer-for-of` | warn | 9 |
| ADP-COLLECTION-004 | `typescript/no-array-delete` | error |  |
| ADP-COLLECTION-004 | `typescript/no-dynamic-delete` | warn | 42 |
| ADP-COLLECTION-006 | `typescript/no-misused-spread` | warn | 12 |
| ADP-COLLECTION-007 | `typescript/prefer-includes` | warn | 48 |
| ADP-COLLECTION-007 | `typescript/prefer-string-starts-ends-with` | warn | 27 |
| ADP-COLLECTION-008 | `typescript/prefer-reduce-type-parameter` | error |  |
| ADP-ENUM-001 | `typescript/no-namespace` | error |  |
| ADP-ENUM-003 | `typescript/no-duplicate-enum-values` | error |  |
| ADP-ENUM-003 | `typescript/no-mixed-enums` | error |  |
| ADP-ENUM-003 | `typescript/prefer-literal-enum-member` | error |  |
| ADP-ENUM-004 | `typescript/no-unsafe-enum-comparison` | warn | 4 |
| ADP-ERROR-001 | `no-throw-literal` | error |  |
| ADP-ERROR-001 | `typescript/only-throw-error` | warn | 1 |
| ADP-ERROR-002 | `typescript/prefer-promise-reject-errors` | warn | 4 |
| ADP-ERROR-003 | `typescript/use-unknown-in-catch-callback-variable` | warn | 14 |
| ADP-ERROR-004 | `no-empty` | error |  |
| ADP-ERROR-005 | `preserve-caught-error` | warn | 3 |
| ADP-FLOW-001 | `eqeqeq` | error |  |
| ADP-FLOW-002 | `curly` | warn | 11376 |
| ADP-FLOW-003 | `typescript/switch-exhaustiveness-check` | error |  |
| ADP-FLOW-004 | `no-fallthrough` | error |  |
| ADP-FLOW-005 | `typescript/no-unnecessary-condition` | warn | 779 |
| ADP-FLOW-006 | `no-debugger` | error |  |
| ADP-FLOW-006 | `no-labels` | error |  |
| ADP-FLOW-006 | `no-sequences` | warn | 27 |
| ADP-FLOW-006 | `no-with` | error |  |
| ADP-FLOW-007 | `no-cond-assign` | warn | 3 |
| ADP-FUNC-002 | `prefer-arrow-callback` | error |  |
| ADP-FUNC-003 | `typescript/no-this-alias` | error |  |
| ADP-FUNC-008 | `typescript/unified-signatures` | error |  |
| ADP-FUNC-009 | `typescript/adjacent-overload-signatures` | error |  |
| ADP-FUNC-014 | `typescript/no-invalid-void-type` | warn | 44 |
| ADP-FUNC-015 | `typescript/no-confusing-void-expression` | warn | 2109 |
| ADP-FUNC-016 | `no-empty-function` | warn | 25 |
| ADP-GENERIC-001 | `typescript/no-unnecessary-type-constraint` | error |  |
| ADP-GENERIC-002 | `typescript/no-unnecessary-type-parameters` | warn | 8 |
| ADP-MODULE-001 | `import/no-commonjs` | warn | 20 |
| ADP-MODULE-001 | `typescript/no-require-imports` | warn | 14 |
| ADP-MODULE-001 | `typescript/triple-slash-reference` | warn | 1 |
| ADP-MODULE-002 | `import/no-default-export` | warn | 10 |
| ADP-MODULE-003 | `typescript/consistent-type-imports` | warn | 23 |
| ADP-MODULE-003 | `typescript/no-import-type-side-effects` | warn | 113 |
| ADP-MODULE-004 | `import/no-mutable-exports` | warn | 7 |
| ADP-MODULE-006 | `typescript/no-extraneous-class` | error |  |
| ADP-MODULE-007 | `no-extend-native` | error |  |
| ADP-MODULE-007 | `no-implicit-globals` | error |  |
| ADP-MODULE-009 | `import/no-cycle` | error |  |
| ADP-NAMING-007 | `no-underscore-dangle` | warn | 4 |
| ADP-NULL-008 | `typescript/prefer-nullish-coalescing` | warn | 185 |
| ADP-NULL-008 | `typescript/prefer-optional-chain` | warn | 53 |
| ADP-SAFETY-001 | `typescript/no-explicit-any` | warn | 18 |
| ADP-SAFETY-006 | `typescript/no-extra-non-null-assertion` | error |  |
| ADP-SAFETY-006 | `typescript/no-non-null-asserted-optional-chain` | warn | 1 |
| ADP-SAFETY-006 | `typescript/no-non-null-assertion` | warn | 2969 |
| ADP-SAFETY-007 | `typescript/no-unnecessary-type-assertion` | warn | 1368 |
| ADP-SAFETY-008 | `typescript/ban-ts-comment` | error |  |
| ADP-SAFETY-009 | `typescript/no-unsafe-argument` | warn | 47 |
| ADP-SAFETY-009 | `typescript/no-unsafe-assignment` | warn | 105 |
| ADP-SAFETY-009 | `typescript/no-unsafe-call` | warn | 186 |
| ADP-SAFETY-009 | `typescript/no-unsafe-member-access` | warn | 141 |
| ADP-SAFETY-009 | `typescript/no-unsafe-return` | warn | 27 |
| ADP-SECURITY-003 | `no-eval` | error |  |
| ADP-SECURITY-003 | `no-implied-eval` | error |  |
| ADP-SECURITY-003 | `no-new-func` | warn | 1 |
| ADP-SECURITY-003 | `typescript/no-implied-eval` | warn | 1 |
| ADP-SECURITY-006 | `typescript/no-base-to-string` | warn | 28 |
| ADP-TYPE-001 | `typescript/no-inferrable-types` | error |  |
| ADP-TYPE-002 | `typescript/explicit-module-boundary-types` | warn | 274 |
| ADP-TYPE-003 | `typescript/consistent-type-assertions` | warn | 70 |
| ADP-TYPE-005 | `typescript/consistent-type-definitions` | warn | 16 |
| ADP-TYPE-006 | `typescript/array-type` | warn | 664 |
| ADP-TYPE-007 | `typescript/consistent-indexed-object-style` | warn | 6 |
| ADP-TYPE-008 | `typescript/no-empty-object-type` | error |  |
| ADP-TYPE-008 | `typescript/no-unsafe-function-type` | error |  |
| ADP-TYPE-008 | `typescript/no-wrapper-object-types` | error |  |
| ADP-VAR-001 | `no-var` | error |  |
| ADP-VAR-001 | `prefer-const` | warn | 4 |
| ADP-VAR-002 | `one-var` | error |  |
| ADP-VAR-005 | `no-array-constructor` | error |  |
| ADP-VAR-005 | `no-new-wrappers` | error |  |
| ADP-VAR-005 | `no-object-constructor` | error |  |
| ADP-VAR-006 | `typescript/prefer-as-const` | error |  |
| ADP-VAR-007 | `no-implicit-coercion` | warn | 1 |
| ADP-VAR-007 | `radix` | error |  |
| ADP-VAR-008 | `typescript/restrict-template-expressions` | warn | 15 |

Two rules are held by `scripts/checks.mjs`, as errors, because no lint rule says them: ADP-ENUM-001 (no enum) and ADP-DOC-002 (no type in a `@param`).
