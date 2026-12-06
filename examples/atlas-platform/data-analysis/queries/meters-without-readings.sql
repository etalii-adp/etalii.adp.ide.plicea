-- Meters that reported nothing in the last 24 hours
select m.serial_number, sp.address
from ontology.meter m
join ontology.service_point sp on sp.id = m.service_point_id
left join silver.meter_readings r
  on r.meter_id = m.id and r.read_at >= now() - interval '24 hours'
where r.meter_id is null
order by sp.address
