# Research: Tariff Classes

## R1. Instances, not subclasses

- **Decision**: each tariff class is an instance of `TariffClass`.
- **Rationale**: classes change every year; a new instance is data, a new subclass a change of the model.
- **Alternatives considered**: a subclass per tariff.
