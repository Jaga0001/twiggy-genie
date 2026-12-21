import argparse
import csv
import json
from decimal import Decimal
from pathlib import Path

from app.models import Dish, Restaurant, Session


def load(path, name):
    records = json.loads((path / f"{name}.json").read_text(encoding="utf-8-sig"))
    with (path / f"{name}.csv").open(encoding="utf-8-sig", newline="") as stream:
        csv_ids = [row["id"] for row in csv.DictReader(stream)]
    ids = [row["id"] for row in records]
    if len(set(ids)) != len(ids) or sorted(ids) != sorted(csv_ids):
        raise ValueError(f"Inconsistent or duplicate {name} IDs")
    return records


def import_data(path):
    restaurants = load(path, "restaurants")
    dishes = load(path, "dishes")
    restaurant_ids = {row["id"] for row in restaurants}
    if any(row["restaurant_id"] not in restaurant_ids for row in dishes):
        raise ValueError("Dish references an unknown restaurant")
    with Session.begin() as db:
        for row in restaurants:
            db.merge(Restaurant(id=row["id"], raw=row))
        db.flush()
        for row in dishes:
            price = Decimal(str(row["price"])) * 100
            if price < 0 or price != price.to_integral_value():
                raise ValueError(f"Invalid price for {row['id']}")
            db.merge(Dish(id=row["id"], restaurant_id=row["restaurant_id"], raw=row, price=int(price)))
    return len(restaurants), len(dishes)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("data", type=Path)
    args = parser.parse_args()
    restaurants, dishes = import_data(args.data)
    print(f"Imported {restaurants} restaurants and {dishes} dishes")

