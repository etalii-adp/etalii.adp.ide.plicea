language: rust
read: 2026-12-24
files: 15
types:
  - { name: Program meter-service, label: Program, form: program, file: crates/meter-service/src/main.rs, line: 1, takes: [ { name: meterService, type: meter_service::MeterService, by: made, line: 36 } ] }
  - { name: meter_service::watch::AlarmLog, label: AlarmLog, form: struct, file: crates/meter-service/src/watch.rs, line: 7 }
  - { name: meter_readings::alarms::alarm::AlarmSink, label: AlarmSink, form: trait, file: crates/meter-readings/src/alarms/alarm.rs, line: 13 }
  - { name: meter_readings::alarms::watch::UsageWatch, label: UsageWatch, form: struct, file: crates/meter-readings/src/alarms/watch.rs, line: 9, takes: [ { name: limit, type: u32, by: constructor, value: true, line: 19 }, { name: patience, type: usize, by: constructor, value: true, line: 19 }, { name: sink, type: meter_readings::alarms::alarm::AlarmSink, by: constructor, line: 19 } ] }
  - { name: meter_service::source::SampleReadings, label: SampleReadings, form: struct, file: crates/meter-service/src/source.rs, line: 21 }
  - { name: meter_service::source::ReadingSource, label: ReadingSource, form: trait, file: crates/meter-service/src/source.rs, line: 9 }
  - { name: meter_readings::tariffs::day_night::DayNightTariff, label: DayNightTariff, form: struct, file: crates/meter-readings/src/tariffs/day_night.rs, line: 8, takes: [ { name: day, type: u64, by: constructor, value: true, line: 14 }, { name: night, type: u64, by: constructor, value: true, line: 14 } ] }
  - { name: meter_readings::tariffs::Tariff, label: Tariff, form: trait, file: crates/meter-readings/src/tariffs/mod.rs, line: 17 }
  - { name: meter_service::MeterService, label: MeterService, form: struct, file: crates/meter-service/src/lib.rs, line: 24, takes: [ { name: source, type: meter_service::source::ReadingSource, by: constructor, line: 32 }, { name: tariff, type: meter_readings::tariffs::Tariff, by: constructor, line: 33 }, { name: watch, type: meter_readings::alarms::watch::UsageWatch, by: constructor, line: 34 } ] }
  - { name: meter_readings::tariffs::flat::FlatTariff, label: FlatTariff, form: struct, file: crates/meter-readings/src/tariffs/flat.rs, line: 8, takes: [ { name: per_kilowatt_hour, type: u64, by: field, value: true, line: 10 } ] }
  - { name: meter_service::source::FileReadings, label: FileReadings, form: struct, file: crates/meter-service/src/source.rs, line: 30, takes: [ { name: path, type: PathBuf, by: constructor, value: true, line: 35 } ] }
registrations:
  - { service: meter_readings::alarms::alarm::AlarmSink, type: meter_service::watch::AlarmLog, life: singleton, how: made, file: crates/meter-service/src/watch.rs, line: 7, code: AlarmLog::default() }
  - { service: meter_readings::alarms::watch::UsageWatch, type: meter_readings::alarms::watch::UsageWatch, life: singleton, how: made, file: crates/meter-readings/src/alarms/watch.rs, line: 20, code: "Self { limit, patience, silent: HashMap::new(), sink, }", gives: { sink: { type: meter_service::watch::AlarmLog } } }
  - { service: meter_service::source::ReadingSource, type: meter_service::source::SampleReadings, life: singleton, how: made, file: crates/meter-service/src/main.rs, line: 33, code: SampleReadings, when: [ { switch: env::var("READINGS"), values: [ None ] } ] }
  - { service: meter_readings::tariffs::Tariff, type: meter_readings::tariffs::day_night::DayNightTariff, life: singleton, how: made, file: crates/meter-readings/src/tariffs/day_night.rs, line: 15, code: "Self { day: FlatTariff { per_kilowatt_hour: day, }, night: FlatTariff { per_kilowatt_hour: night, }, }", when: [ { switch: env::var("TARIFF").as_deref(), values: [ day-night, None ] } ] }
  - { service: meter_service::MeterService, type: meter_service::MeterService, life: singleton, how: made, file: crates/meter-service/src/lib.rs, line: 36, code: "Self { source, tariff, watch, }", gives: { source: { ways: [ { type: meter_service::source::SampleReadings, when: [ { switch: env::var("READINGS"), values: [ None ] } ] }, { type: meter_service::source::FileReadings, when: [ { switch: env::var("READINGS"), values: [ Other ] } ] } ] }, tariff: { ways: [ { type: meter_readings::tariffs::day_night::DayNightTariff, when: [ { switch: env::var("TARIFF").as_deref(), values: [ day-night, None ] } ] }, { type: meter_readings::tariffs::flat::FlatTariff, when: [ { switch: env::var("TARIFF").as_deref(), values: [ flat ] } ] } ] }, watch: { type: meter_readings::alarms::watch::UsageWatch } } }
  - { service: meter_readings::tariffs::Tariff, type: meter_readings::tariffs::flat::FlatTariff, life: singleton, how: made, file: crates/meter-service/src/main.rs, line: 41, code: "FlatTariff { per_kilowatt_hour: 28_000, }", when: [ { switch: env::var("TARIFF").as_deref(), values: [ flat ] } ] }
  - { service: meter_service::source::ReadingSource, type: meter_service::source::FileReadings, life: singleton, how: made, file: crates/meter-service/src/source.rs, line: 36, code: "Self { path }", when: [ { switch: env::var("READINGS"), values: [ Other ] } ] }
roots:
  - { type: Program meter-service, note: Makes its objects itself }
switches:
  - { switch: env::var("READINGS"), label: Readings, code: env::var("READINGS"), file: crates/meter-service/src/main.rs, line: 31, values: [ { value: None, label: None }, { value: Other, label: Other } ] }
  - { switch: env::var("TARIFF").as_deref(), label: Tariff, code: env::var("TARIFF").as_deref(), file: crates/meter-service/src/main.rs, line: 39, values: [ { value: day-night, label: day-night }, { value: None, label: None }, { value: flat, label: flat } ] }
notes: []
places: []
