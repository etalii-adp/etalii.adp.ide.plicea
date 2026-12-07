# Architecture overview

Atlas Platform turns meter readings, grid telemetry and customer data into one shared model of the grid, and serves that model to analysts, AI models and the customer portal.

## How the solution is composed

Each area in the Explorer is one concern. **Ingestion** lands data in Bronze and Silver tables. **Ontology** gives that data meaning. **Schemas** describe every record that enters or leaves. **AI** and **Data analysis** read through the ontology, never from raw tables. **Portal** shows the results to customers.

Open the root in Canvas to see these areas and the flows between them.

## What is reused

- **Design system**, linked at a tag, supplies every portal component.
- **Identity and access** supplies sign-in, roles and the access review.
- **Audit logging** supplies the audit trail pipeline and its viewer.

Linked repositories appear as ordinary items. Their branch or tag is chosen per link.

## How a change ships

`Build and verify` runs the test suites and validation procedures. `Deploy to staging` follows on every merge into `develop`. `Deploy to production` waits for an approval.
