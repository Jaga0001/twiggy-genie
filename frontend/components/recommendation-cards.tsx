"use client";

import Image from "next/image";
import dishImages from "../dish-image-map.json";
import { useState } from "react";
import { rupees, type Dish, type Restaurant } from "./genie-api";
import { Icon } from "./icon";
import { Badge, Button, Skeleton } from "./ui";

const normalizeDishName = (name: string) => name.toLowerCase().replace(/\s*\((regular|special|combo|large)\)/gi, "").replace(/\s+/g, " ").trim();

export function DishPhoto({ name, compact = false }: { name: string; compact?: boolean }) {
  const match = dishImages[normalizeDishName(name) as keyof typeof dishImages];
  const [failedPhoto, setFailedPhoto] = useState<string | null>(null);
  const photo = match && failedPhoto !== match.image ? match.image : null;
  return <div className={`dish-photo ${compact ? "dish-thumb" : ""}`}>
    {photo ? <Image src={`/${photo}.webp`} alt="" fill sizes={compact ? "62px" : "(max-width: 600px) 90vw, 320px"}
      onError={() => setFailedPhoto(photo)} /> : <span className="dish-photo-placeholder" aria-label="Dish photo unavailable"><span aria-hidden="true" />Photo unavailable</span>}
    {!compact && photo && <small className="photo-label">Representative photo</small>}
  </div>;
}

export function RestaurantCard({ restaurant, matchingDish, disabled, onMenu }: {
  restaurant: Restaurant; matchingDish?: Dish; disabled: boolean; onMenu: () => void;
}) {
  const eta = matchingDish?.eta_minutes;
  return <article className="restaurant-card" data-restaurant-id={restaurant.id}>
    <div className="restaurant-card-meta" aria-hidden="true"><Icon name="orders" size={19} /></div>
    <div className="restaurant-details">
      <h4>{restaurant.name}</h4>
      <p>{restaurant.city} · {restaurant.cuisine}</p>
      <p className="restaurant-status">
        <Badge>{restaurant.is_open === undefined ? "Hours unavailable" : restaurant.is_open ? "Open" : "Closed"}</Badge>
        {eta != null && <span>{eta} min for a matching dish</span>}
      </p>
    </div>
    <Button className="menu-action" disabled={disabled || restaurant.is_open === false}
      aria-label={`View menu for ${restaurant.name}`} onClick={onMenu}>View menu</Button>
  </article>;
}

export function DishCard({ dish, restaurant, disabled, onAdd, onMenu }: {
  dish: Dish; restaurant?: Restaurant; disabled: boolean; onAdd: () => void; onMenu?: () => void;
}) {
  const diet = dish.veg_type === "veg" ? "Vegetarian" : dish.veg_type === "egg" ? "Contains egg" : "Non-vegetarian";
  const available = dish.is_available !== false && restaurant?.is_open !== false;
  return <article className="dish-card" data-dish-id={dish.id}>
    <DishPhoto name={dish.name} />
    <div className="dish-body">
      <div className="dish-title"><h4>{dish.name}</h4><strong className="dish-price">{rupees(dish.price_paise)}</strong></div>
      {restaurant && <p className="dish-restaurant">{onMenu ?
        <Button className="dish-menu-link" disabled={disabled || restaurant.is_open === false}
          aria-label={`View menu for ${restaurant.name}`} onClick={onMenu}>{restaurant.name}</Button> : restaurant.name}</p>}
      <div className="dish-meta"><Badge>{diet}</Badge>{dish.jain_friendly && <Badge>Jain-friendly</Badge>}</div>
      <p className="dish-allergens">{dish.allergens == null ? "Allergen information unavailable" :
        dish.allergens.length ? `Listed allergens: ${dish.allergens.join(", ")}` : "No allergens listed. Cross-contact unknown."}</p>
      <p className="dish-eta">{available ? "Available" : "Unavailable"}
        {dish.eta_minutes != null && <> <Icon name="clock" size={15} />{dish.eta_minutes} min</>}
      </p>
      <Button className="action" disabled={disabled || !available} aria-label={`Add ${dish.name} to cart`} onClick={onAdd}><Icon name="plus" size={16} />Add to cart</Button>
    </div>
  </article>;
}

export function RecommendationSkeleton() {
  return <div className="recommendation-skeleton" aria-hidden="true">
    <div className="results"><Skeleton /><Skeleton /></div>
  </div>;
}
