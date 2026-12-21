from fastapi import HTTPException


def check_dish(dish, diet, allergens):
    if diet in {"vegetarian", "jain"} and dish.get("veg_type") != "veg":
        raise HTTPException(422, "Dish does not meet dietary restrictions")
    if diet == "jain" and dish.get("jain_friendly") is not True:
        raise HTTPException(422, "Dish is not marked Jain-friendly")
    known = dish.get("allergens")
    if allergens and not isinstance(known, list):
        raise HTTPException(422, "Allergen information is unavailable")
    if allergens and {value.casefold() for value in known} & {value.casefold() for value in allergens}:
        raise HTTPException(422, "Dish conflicts with declared allergens")


def check_budget(total, budget):
    if budget is not None and total > budget:
        raise HTTPException(422, "Total exceeds budget")

