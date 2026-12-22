from fastapi import HTTPException

CATALOG_ALLERGENS = {"dairy", "egg", "gluten", "peanut", "shellfish", "soy", "tree_nut"}


def allergen(value):
    key = value.casefold().strip().replace("-", "_").replace(" ", "_")
    return {"milk": "dairy", "peanuts": "peanut", "tree_nuts": "tree_nut",
            "eggs": "egg", "soya": "soy", "shrimp": "shellfish", "prawns": "shellfish",
            "almonds": "tree_nut", "cashews": "tree_nut", "walnuts": "tree_nut"}.get(key, key)


def check_dish(dish, diet, allergens):
    if diet in {"vegetarian", "jain"} and dish.get("veg_type") != "veg":
        raise HTTPException(422, "Dish does not meet dietary restrictions")
    if diet == "jain" and dish.get("jain_friendly") is not True:
        raise HTTPException(422, "Dish is not marked Jain-friendly")
    expected = {"nonvegetarian": "nonveg", "egg": "egg"}.get(diet)
    if expected and dish.get("veg_type") != expected:
        raise HTTPException(422, "Dish does not meet dietary restrictions")
    known = dish.get("allergens")
    requested = {allergen(value) for value in allergens}
    if requested - CATALOG_ALLERGENS:
        raise HTTPException(422, "Catalog does not cover a declared allergen")
    if allergens and (not isinstance(known, list) or not all(isinstance(value, str) for value in known)):
        raise HTTPException(422, "Allergen information is unavailable")
    if allergens and {allergen(value) for value in known} & requested:
        raise HTTPException(422, "Dish conflicts with declared allergens")


def check_budget(total, budget):
    if budget is not None and total > budget:
        raise HTTPException(422, "Total exceeds budget")
