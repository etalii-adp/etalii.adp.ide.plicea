from reading_collector.validation import problem_of, split_valid


def test_a_good_reading_has_no_problem(reading):
    assert problem_of(reading) is None


def test_a_value_below_zero_is_refused(reading):
    assert problem_of(reading.model_copy(update={"value": -1})) == "value is below zero"


def test_an_unknown_meter_id_is_refused(reading):
    assert problem_of(reading.model_copy(update={"meter_id": "X1"})) == "meter id is not M and eight digits"


def test_the_refused_ones_are_split_off(reading):
    bad = reading.model_copy(update={"unit": "MWh"})
    valid, rejected = split_valid([reading, bad])
    assert valid == [reading]
    assert rejected == [(bad, "unit MWh is not known")]
