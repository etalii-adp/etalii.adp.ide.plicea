"""The supply areas of Atlas: who lives and works there, and what their transformers carry, both ways: the panels of an
area may bring more than it uses."""

from dataclasses import dataclass


@dataclass(frozen=True)
class SupplyArea:
    """An area behind one substation. The counts are of connections and of what stands behind them."""

    id: str
    name: str
    about: str
    homes: int
    heat_pumps: int
    cars: int
    solar_mw: float
    shops_mw: float
    industry_mw: float
    capacity_mw: float

    def __post_init__(self) -> None:
        if min(self.homes, self.heat_pumps, self.cars, self.solar_mw, self.shops_mw, self.industry_mw) < 0:
            raise ValueError(f"{self.name} has less than nothing of something.")
        if self.capacity_mw <= 0:
            raise ValueError(f"The transformers of {self.name} carry nothing.")


AREAS: tuple[SupplyArea, ...] = (
    SupplyArea(
        id="harbour-east",
        name="Harbour East",
        about="Cold stores and workshops along the quay, with a few streets of homes behind them.",
        homes=4_200,
        heat_pumps=300,
        cars=700,
        solar_mw=6.0,
        shops_mw=1.4,
        industry_mw=9.5,
        capacity_mw=14.0,
    ),
    SupplyArea(
        id="old-town",
        name="Old Town",
        about="Shops, restaurants and offices in the centre, and the apartments over them.",
        homes=11_500,
        heat_pumps=450,
        cars=1_100,
        solar_mw=2.0,
        shops_mw=8.2,
        industry_mw=0.6,
        capacity_mw=17.5,
    ),
    SupplyArea(
        id="meadow-park",
        name="Meadow Park",
        about="A new district without gas: every home has a heat pump, and most have a car on a charger and panels.",
        homes=6_800,
        heat_pumps=6_100,
        cars=4_300,
        solar_mw=17.0,
        shops_mw=1.1,
        industry_mw=0.0,
        capacity_mw=18.5,
    ),
    SupplyArea(
        id="north-polder",
        name="North Polder",
        about="Farms, greenhouses and three villages, with more solar panels than the villages use at noon.",
        homes=3_900,
        heat_pumps=700,
        cars=900,
        solar_mw=24.0,
        shops_mw=0.8,
        industry_mw=5.2,
        capacity_mw=14.0,
    ),
)


def area_of(id: str) -> SupplyArea:
    """A supply area by its id; refused in words where there is none."""
    for area in AREAS:
        if area.id == id:
            return area
    raise KeyError(f"There is no supply area {id}: there are {', '.join(area.id for area in AREAS)}.")
