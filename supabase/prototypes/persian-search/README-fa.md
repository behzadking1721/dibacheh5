# Persian search SQL prototype

This folder contains isolated SQL helpers for the Dibacheh Persian search experiment.

## Safety boundary

- These files are **not migrations**.
- They are executed only by GitHub Actions against a disposable PostgreSQL 17 service.
- Do not paste them into the Supabase SQL Editor or apply them to the production project.
- No extensions are required for phase A.

## Run in CI

The workflow creates a temporary PostgreSQL database, loads `01-functions.sql`, then runs `01-functions.test.sql`.

The first phase tests only:
- Persian/Arabic character normalization;
- diacritics, ZWNJ and digit normalization;
- one-edit typo tolerance;
- exact and joined/separated word scoring.

The full book search, materialized search document, triggers, RPC, pagination and RLS tests are later phases.
