-- Stored form of Load forecast overview. Edit it through its diagram in Logical Structure view.
select meter_id, read_at, value_kwh
from bronze.meter_readings
where quality = 'ok'
