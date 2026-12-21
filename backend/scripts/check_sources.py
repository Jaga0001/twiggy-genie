"""Check original file counts, IDs, and relationships without application dependencies."""
import csv
import json
from pathlib import Path

DATA = Path(__file__).resolve().parents[2] / "data"


def read(name, count):
    records = json.loads((DATA / f"{name}.json").read_text(encoding="utf-8-sig"))
    with (DATA / f"{name}.csv").open(encoding="utf-8-sig", newline="") as stream:
        csv_rows = list(csv.DictReader(stream))
    assert len(records) == len(csv_rows) == count
    json_ids = {row["id"] for row in records}
    assert len(json_ids) == count and json_ids == {row["id"] for row in csv_rows}
    if name == "dishes":
        assert {row["id"]: row["restaurant_id"] for row in records} == {
            row["id"]: row["restaurant_id"] for row in csv_rows}
    return records


if __name__ == "__main__":
    restaurants = read("restaurants", 120)
    dishes = read("dishes", 3000)
    assert {row["restaurant_id"] for row in dishes} == {row["id"] for row in restaurants}
    print("Verified 120 original restaurants and 3,000 original dishes, matching IDs and relationships.")

