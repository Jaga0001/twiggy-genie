import { readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontend = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = path.resolve(frontend, "..");
const dishes = JSON.parse(await readFile(path.join(root, "data/dishes.json"), "utf8"));
const restaurants = JSON.parse(await readFile(path.join(root, "data/restaurants.json"), "utf8"));
const imageMap = JSON.parse(await readFile(path.join(frontend, "dish-image-map.json"), "utf8"));
const attributions = JSON.parse(await readFile(path.join(root, "docs/DISH_IMAGE_ATTRIBUTIONS.json"), "utf8"));
const restaurantById = new Map(restaurants.map((restaurant) => [restaurant.id, restaurant]));
const normalize = (name) => name.toLowerCase().replace(/\s*\((regular|special|combo|large)\)/gi, "").replace(/\s+/g, " ").trim();
const families = new Map();
const usedImages = new Set();
const unmapped = new Set();
const exactByDishName = new Set();
const cuisineByFamily = new Map();
let exactMatches = 0;
let categoryMatches = 0;
let dietaryMismatches = 0;

for (const dish of dishes) {
  const key = normalize(dish.name);
  families.set(key, (families.get(key) ?? 0) + 1);
  const cuisine = restaurantById.get(dish.restaurant_id)?.cuisine ?? "Unknown";
  cuisineByFamily.set(key, [...(cuisineByFamily.get(key) ?? []), cuisine]);
  exactByDishName.add(dish.name);
  const mapping = imageMap[key];
  if (!mapping) {
    unmapped.add(key);
    continue;
  }
  const filename = `${mapping.image}.webp`;
  await stat(path.join(frontend, "public", filename));
  usedImages.add(filename);
  if (mapping.diet !== dish.veg_type) dietaryMismatches += 1;
  if (mapping.match === "exact" && dish.name.trim().toLowerCase() === key) exactMatches += 1;
  else categoryMatches += 1;
}

const report = {
  generatedAt: new Date().toISOString(),
  totalDishes: dishes.length,
  uniqueNormalizedCategories: families.size,
  uniqueRawDishNames: exactByDishName.size,
  duplicateNameRows: dishes.length - exactByDishName.size,
  cuisineLabels: [...new Set(restaurants.map((restaurant) => restaurant.cuisine))].sort(),
  imageCategories: [...families].map(([name, count]) => ({
    name,
    dishes: count,
    cuisines: [...new Set(cuisineByFamily.get(name))].sort(),
    mappedImage: imageMap[name]?.image ? `${imageMap[name].image}.webp` : null,
  })).sort((a, b) => a.name.localeCompare(b.name)),
  reusableImageCount: usedImages.size,
  exactMatches,
  categoryLevelMatches: categoryMatches,
  unmatchedDishes: dishes.filter((dish) => !imageMap[normalize(dish.name)]).length,
  unmatchedCategories: [...unmapped].sort(),
  placeholderUsage: dishes.filter((dish) => !imageMap[normalize(dish.name)]).length,
  dietaryClassificationMismatches: dietaryMismatches,
  mappedImageStorageBytes: (await Promise.all([...usedImages].map((filename) => stat(path.join(frontend, "public", filename))))).reduce((sum, item) => sum + item.size, 0),
};

const unusedMapKeys = Object.keys(imageMap).filter((key) => !families.has(key));
if (unusedMapKeys.length) throw new Error(`Image-map keys absent from catalog: ${unusedMapKeys.join(", ")}`);
if (dietaryMismatches) throw new Error(`${dietaryMismatches} dish rows have a dietary image mismatch.`);
const attributedImages = attributions.map((attribution) => attribution.filename);
if (new Set(attributedImages).size !== attributedImages.length) throw new Error("Duplicate image attribution entries found.");
const missingAttributions = [...usedImages].filter((filename) => !attributedImages.includes(filename));
if (missingAttributions.length) throw new Error(`Mapped images without attribution entries: ${missingAttributions.join(", ")}`);
const unusedAttributions = attributedImages.filter((filename) => !usedImages.has(filename));
if (unusedAttributions.length) throw new Error(`Attributions not referenced by the map: ${unusedAttributions.join(", ")}`);
report.coveredCategories = families.size - unmapped.size;
report.categoryCoveragePercentage = Number(((report.coveredCategories / families.size) * 100).toFixed(1));
report.attributionEntries = attributedImages.length;
await writeFile(path.join(root, "docs/dish-image-coverage.json"), `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ ...report, imageCategories: undefined }, null, 2));
