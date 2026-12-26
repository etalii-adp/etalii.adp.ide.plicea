-- The tables the SQL queries of this folder read, from which their editor knows the columns
create table ontology.feeder (
  id uuid primary key,
  code text not null,
  substation text not null
);
create table ontology.service_point (
  id uuid primary key,
  address text not null,
  feeder_id uuid not null
);
create table ontology.meter (
  id uuid primary key,
  serial_number text not null,
  service_point_id uuid not null
);
create table silver.meter_readings (
  meter_id uuid not null,
  feeder_id uuid not null,
  read_at timestamptz not null,
  load_kw numeric(10, 3) not null
);
