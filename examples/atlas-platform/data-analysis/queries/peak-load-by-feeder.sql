-- Peak load per feeder over the last 7 days
select f.code as feeder,
       max(r.load_kw) as peak_kw,
       count(*) as readings
from silver.meter_readings r
join ontology.feeder f on f.id = r.feeder_id
where r.read_at >= now() - interval '7 days'
group by f.code
order by peak_kw desc
limit 20
