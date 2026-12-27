from risk_check import systems, what_to_do_first


def test_every_system_has_a_risk():
    assert all(s.get("Risk") for s in systems())


def test_no_prohibited_system_is_in_use():
    in_use = [s["Name"] for s in systems() if s["Risk"] == "Prohibited" and s.get("In use")]
    assert in_use == []


def test_the_earliest_date_comes_first():
    dates = [s["Applies from"] for s in what_to_do_first()]
    assert dates == sorted(dates)
