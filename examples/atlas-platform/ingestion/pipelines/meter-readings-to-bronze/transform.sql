-- Stored form of Meter readings to Bronze. Edit it through its diagram in Logical Structure view.
select meter_id, read_at, value_kwh
from bronze.meter_readings
where quality = 'ok'
