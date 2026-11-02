/**
 * Reference suggestions for a Philippine sari-sari store. This is not a claim
 * that any particular store carries these goods; add only what the owner sells.
 * Product identity and package sizes were checked against the linked public
 * listings on 2026-11-02. Images and barcodes are intentionally omitted.
 */
export const catalogCategories = [
  { id: "rice-grains", name: "Rice & grains" },
  { id: "instant-noodles", name: "Instant noodles" },
  { id: "canned-goods", name: "Canned goods" },
  { id: "biscuits", name: "Biscuits" },
  { id: "chips", name: "Chips" },
  { id: "candy", name: "Candy" },
  { id: "beverages", name: "Beverages" },
  { id: "coffee", name: "Coffee" },
  { id: "powdered-drinks", name: "Powdered drinks" },
  { id: "milk", name: "Milk" },
  { id: "condiments", name: "Condiments" },
  { id: "personal-care", name: "Personal care" },
  { id: "laundry", name: "Laundry" },
  { id: "household", name: "Household" },
  { id: "ice", name: "Ice" },
] as const;

export type StarterCatalogItem = {
  id: string;
  name: string;
  brand: string;
  categoryId: (typeof catalogCategories)[number]["id"];
  variant: string;
  packageSize: string;
  saleUnit: string;
  baseUnit: "piece" | "gram";
  barcode: null | string;
  imageUrl: null | string;
  sourceUrl: string;
};

const gaisanoGrocery = "https://shopgaisano.com/collections/grocery";
const gaisanoSnacks = "https://shopgaisano.com/collections/food-pantry-snacks";
const gaisanoBeverages =
  "https://shopgaisano.com/collections/grocery-food-beverage-beverages";
const gaisanoHousehold =
  "https://shopgaisano.com/collections/household-and-laundry";
const metroPantry = "https://shopmetro.ph/lenten-pantry-essentials/";
const metroNoodle =
  "https://shopmetro.ph/product/lucky-me-pancit-canton-original-60g/";
const riceVarieties = "https://www.philfarm.com/harvesters-rice-products/";

const item = (
  id: string,
  name: string,
  brand: string,
  categoryId: StarterCatalogItem["categoryId"],
  variant: string,
  packageSize: string,
  saleUnit: string,
  sourceUrl: string,
  baseUnit: StarterCatalogItem["baseUnit"] = "piece"
): StarterCatalogItem => ({
  id,
  name,
  brand,
  categoryId,
  variant,
  packageSize,
  saleUnit,
  baseUnit,
  barcode: null,
  imageUrl: null,
  sourceUrl,
});

export const starterCatalog: StarterCatalogItem[] = [
  item(
    "rice-sinandomeng-loose",
    "Sinandomeng rice (loose, store-defined)",
    "Generic",
    "rice-grains",
    "Sinandomeng",
    "Store-defined; weighed to order",
    "kg",
    riceVarieties,
    "gram"
  ),
  item(
    "rice-dinorado-loose",
    "Dinorado rice (loose, store-defined)",
    "Generic",
    "rice-grains",
    "Dinorado",
    "Store-defined; weighed to order",
    "kg",
    riceVarieties,
    "gram"
  ),
  item(
    "rice-jasmine-loose",
    "Jasmine rice (loose, store-defined)",
    "Generic",
    "rice-grains",
    "Jasmine",
    "Store-defined; weighed to order",
    "kg",
    "https://www.landers.ph/food-cupboard/rice-grains-pasta-noodles/rice.html",
    "gram"
  ),
  item(
    "grain-oats-golden-400g",
    "Golden Oats Instant Oatmeal 400g",
    "Golden Oats",
    "rice-grains",
    "Instant oatmeal",
    "400 g",
    "pack",
    gaisanoGrocery
  ),
  item(
    "grain-bihon-ram-227g",
    "Ram Special Bihon 227g",
    "Ram",
    "rice-grains",
    "Special bihon",
    "227 g",
    "pack",
    gaisanoGrocery
  ),

  item(
    "noodle-lm-canton-original-60g",
    "Lucky Me! Pancit Canton Original 60g",
    "Lucky Me!",
    "instant-noodles",
    "Original",
    "60 g",
    "pack",
    metroNoodle
  ),
  item(
    "noodle-lm-mami-chicken-55g",
    "Lucky Me! Instant Mami Chicken 55g",
    "Lucky Me!",
    "instant-noodles",
    "Chicken",
    "55 g",
    "pack",
    metroPantry
  ),
  item(
    "noodle-payless-canton-130g",
    "Payless Extra Big Pancit Canton 130g",
    "Payless",
    "instant-noodles",
    "Extra Big",
    "130 g",
    "pack",
    gaisanoGrocery
  ),
  item(
    "noodle-indomie-goreng-80g",
    "Indomie Mi Goreng Original 80g",
    "Indomie",
    "instant-noodles",
    "Original",
    "80 g",
    "pack",
    "https://shopgaisano.com/collections/grocery?page=2"
  ),
  item(
    "noodle-quickchow-beef-55g",
    "Quickchow Beef 55g",
    "Quickchow",
    "instant-noodles",
    "Beef",
    "55 g",
    "pack",
    "https://shopgaisano.com/collections/food-pantry"
  ),

  item(
    "canned-555-sardines-tomato-155g",
    "555 Sardines in Tomato Sauce 155g",
    "555",
    "canned-goods",
    "Tomato sauce",
    "155 g",
    "can",
    "https://smmarkets.ph/"
  ),
  item(
    "canned-argentina-beefloaf-150g",
    "Argentina Beef Loaf 150g",
    "Argentina",
    "canned-goods",
    "Beef loaf",
    "150 g",
    "can",
    "https://smmarkets.ph/"
  ),
  item(
    "canned-mega-sardines-155g",
    "Mega Sardines Regular 155g",
    "Mega",
    "canned-goods",
    "Regular",
    "155 g",
    "can",
    gaisanoGrocery
  ),
  item(
    "canned-bingo-cornedbeef-150g",
    "Bingo Corned Beef 150g",
    "Bingo",
    "canned-goods",
    "Corned beef",
    "150 g",
    "can",
    gaisanoGrocery
  ),
  item(
    "canned-family-sardines-hot-155g",
    "Family's Sardines Hot 155g",
    "Family's",
    "canned-goods",
    "Hot",
    "155 g",
    "can",
    "https://shopgaisano.com/collections/food-pantry"
  ),
  item(
    "canned-reno-liver-spread-85g",
    "Reno Liver Spread 85g",
    "Reno",
    "canned-goods",
    "Liver spread",
    "85 g",
    "can",
    "https://smmarkets.ph/"
  ),

  item(
    "biscuit-rebisco-crackers-10s",
    "Rebisco Crackers 10s",
    "Rebisco",
    "biscuits",
    "Crackers",
    "10 pieces",
    "pack",
    gaisanoSnacks
  ),
  item(
    "biscuit-cream-o-vanilla-10s",
    "Cream-O Vanilla Cookies 10s",
    "Cream-O",
    "biscuits",
    "Vanilla",
    "10 pieces",
    "pack",
    gaisanoSnacks
  ),
  item(
    "biscuit-presto-creams-peanut-10s",
    "Presto Creams Peanut Butter 10s",
    "Presto",
    "biscuits",
    "Peanut butter",
    "10 pieces",
    "pack",
    gaisanoSnacks
  ),
  item(
    "biscuit-eggnog-18g",
    "Eggnog Cookies 18g",
    "Jack 'n Jill",
    "biscuits",
    "Eggnog",
    "18 g",
    "pack",
    gaisanoSnacks
  ),
  item(
    "biscuit-oreo-vanilla-29g-9s",
    "Oreo Vanilla 29.4g × 9 packs",
    "Oreo",
    "biscuits",
    "Vanilla",
    "9 × 29.4 g packs",
    "multipack",
    gaisanoSnacks
  ),

  item(
    "chips-chippy-bbq-27g",
    "Chippy Barbeque 27g",
    "Jack 'n Jill",
    "chips",
    "Barbeque",
    "27 g",
    "pack",
    gaisanoSnacks
  ),
  item(
    "chips-nova-cheddar-78g",
    "Nova Country Cheddar 78g",
    "Jack 'n Jill",
    "chips",
    "Country Cheddar",
    "78 g",
    "pack",
    gaisanoSnacks
  ),
  item(
    "chips-supercrunch-sweetcorn-55g",
    "Super Crunch Sweet Corn 55g",
    "Super Crunch",
    "chips",
    "Sweet corn",
    "55 g",
    "pack",
    gaisanoSnacks
  ),
  item(
    "chips-supercrunch-cheese-55g",
    "Super Crunch Corn Cheese 55g",
    "Super Crunch",
    "chips",
    "Corn cheese",
    "55 g",
    "pack",
    gaisanoSnacks
  ),

  item(
    "candy-kitkat-4f-35g",
    "Nestlé KitKat 4 Finger 35g",
    "Nestlé",
    "candy",
    "Milk chocolate wafer",
    "35 g",
    "bar",
    gaisanoGrocery
  ),
  item(
    "candy-bingo-doublechoco-10s",
    "Bingo Double Choco 10s",
    "Bingo",
    "biscuits",
    "Double chocolate",
    "10 pieces",
    "pack",
    gaisanoSnacks
  ),
  item(
    "candy-cream-o-chocofudge-10s",
    "Cream-O Choco Fudge 10s",
    "Cream-O",
    "biscuits",
    "Choco fudge",
    "10 pieces",
    "pack",
    gaisanoSnacks
  ),

  item(
    "beverage-chuckie-250ml",
    "Nestlé Chuckie Calci-N 250ml",
    "Nestlé",
    "beverages",
    "Chocolate milk drink",
    "250 ml",
    "pack",
    gaisanoBeverages
  ),
  item(
    "beverage-dutchmill-strawberry-180ml-4s",
    "Dutchmill Strawberry 180ml × 4 packs",
    "Dutchmill",
    "beverages",
    "Strawberry",
    "4 × 180 ml packs",
    "multipack",
    "https://shopgaisano.com/collections/grocery"
  ),
  item(
    "beverage-dutchmill-strawberry-180ml-single",
    "Dutchmill Strawberry single pack 180ml",
    "Dutchmill",
    "beverages",
    "Strawberry; single bottle from 4-pack listing",
    "1 × 180 ml pack",
    "pack",
    "https://shopgaisano.com/collections/grocery"
  ),
  item(
    "beverage-dutchmill-superfruits-180ml-4s",
    "Dutchmill Superfruits 180ml × 4 packs",
    "Dutchmill",
    "beverages",
    "Superfruits",
    "4 × 180 ml packs",
    "multipack",
    "https://shopgaisano.com/collections/grocery"
  ),
  item(
    "beverage-dutchmill-superfruits-180ml-single",
    "Dutchmill Superfruits single pack 180ml",
    "Dutchmill",
    "beverages",
    "Superfruits; single bottle from 4-pack listing",
    "1 × 180 ml pack",
    "pack",
    "https://shopgaisano.com/collections/grocery"
  ),
  item(
    "beverage-bearbrand-sterilized-1l",
    "Bear Brand Sterilized 1L",
    "Bear Brand",
    "beverages",
    "Sterilized milk drink",
    "1 L",
    "carton",
    gaisanoGrocery
  ),

  item(
    "coffee-greattaste-premium-2gx36",
    "Great Taste Premium Blend 2g × 36 sachets",
    "Great Taste",
    "coffee",
    "Premium Blend",
    "36 × 2 g sachets",
    "multipack",
    gaisanoGrocery
  ),
  item(
    "coffee-nescafe-classic-25g",
    "Nescafé Classic Refill 25g",
    "Nescafé",
    "coffee",
    "Classic",
    "25 g",
    "pouch",
    gaisanoBeverages
  ),
  item(
    "coffee-nescafe-sticks-2gx48",
    "Nescafé Classic Sticks 2g × 48 sachets",
    "Nescafé",
    "coffee",
    "Classic instant coffee",
    "48 × 2 g sachets",
    "multipack",
    "https://shopgaisano.com/products/nescafe-classic-sticks-2gx48s-1"
  ),
  item(
    "coffee-nescafe-stick-2g-single",
    "Nescafé Classic single stick 2g",
    "Nescafé",
    "coffee",
    "Classic instant coffee; single sachet from multipack listing",
    "1 × 2 g sachet",
    "sachet",
    "https://shopgaisano.com/products/nescafe-classic-sticks-2gx48s-1"
  ),

  item(
    "powder-milo-active-go-24gx12",
    "Milo Active Go 24g × 12 sachets",
    "Milo",
    "powdered-drinks",
    "Chocolate malt drink",
    "12 × 24 g sachets",
    "multipack",
    "https://shopgaisano.com/products/milo-active-go-winner-14s-24g"
  ),
  item(
    "powder-nestea-lemon-25g",
    "Nestea Iced Tea Lemon 25g",
    "Nestea",
    "powdered-drinks",
    "Lemon iced tea",
    "25 g",
    "sachet",
    gaisanoBeverages
  ),
  item(
    "powder-bearbrand-fortified-135g",
    "Bear Brand Fortified Milk Drink 135g",
    "Bear Brand",
    "powdered-drinks",
    "Fortified with iron",
    "135 g",
    "pouch",
    gaisanoBeverages
  ),

  item(
    "milk-bearbrand-powder-680g",
    "Bear Brand Powdered Milk Drink 680g",
    "Bear Brand",
    "milk",
    "Fortified powdered milk drink",
    "680 g",
    "pack",
    gaisanoBeverages
  ),
  item(
    "milk-birchtree-fortified-300g",
    "Birch Tree Fortified Milk Drink 300g",
    "Birch Tree",
    "milk",
    "Fortified milk drink",
    "300 g",
    "pack",
    gaisanoGrocery
  ),
  item(
    "milk-angel-condensada-380g",
    "Angel Condensada 380g",
    "Angel",
    "milk",
    "Sweetened condensed milk",
    "380 g",
    "can",
    gaisanoGrocery
  ),

  item(
    "condiment-datuputi-soysauce-200ml",
    "Datu Puti Soy Sauce 200ml",
    "Datu Puti",
    "condiments",
    "Soy sauce",
    "200 ml",
    "bottle",
    gaisanoGrocery
  ),
  item(
    "condiment-datuputi-vinegar-385ml",
    "Datu Puti White Vinegar 385ml",
    "Datu Puti",
    "condiments",
    "White vinegar",
    "385 ml",
    "bottle",
    gaisanoGrocery
  ),
  item(
    "condiment-papa-bananacatsup-320g",
    "Papa Banana Catsup 320g",
    "Papa",
    "condiments",
    "Banana ketchup",
    "320 g",
    "bottle",
    gaisanoGrocery
  ),
  item(
    "condiment-maggi-magic-sarap-8gx16",
    "Maggi Magic Sarap 8g × 16 sachets",
    "Maggi",
    "condiments",
    "All-in-one seasoning",
    "16 × 8 g sachets",
    "multipack",
    "https://shopgaisano.com/products/maggi-magic-sarap-8gx16s-1"
  ),
  item(
    "condiment-maggi-magic-sarap-8g-single",
    "Maggi Magic Sarap single sachet 8g",
    "Maggi",
    "condiments",
    "All-in-one seasoning; single sachet from multipack listing",
    "1 × 8 g sachet",
    "sachet",
    "https://shopgaisano.com/products/maggi-magic-sarap-8gx16s-1"
  ),

  item(
    "care-sunsilk-shampoo-15ml",
    "Sunsilk Strong & Long single sachet 15ml",
    "Sunsilk",
    "personal-care",
    "Strong & Long; single sachet from 11+1 multipack listing",
    "1 × 15 ml sachet",
    "sachet",
    "https://shopgaisano.com/products/sunsilk-shampoo-strong-long-11-1-sachets-15ml"
  ),
  item(
    "care-colgate-toothpaste-140g",
    "Colgate Anticavity Toothpaste 140g",
    "Colgate",
    "personal-care",
    "Anticavity",
    "140 g",
    "tube",
    "https://shopgaisano.com/collections/all-products"
  ),
  item(
    "care-safeguard-bar-55g",
    "Safeguard Arctic Fresh 55g",
    "Safeguard",
    "personal-care",
    "Arctic Fresh",
    "55 g",
    "bar",
    gaisanoGrocery
  ),
  item(
    "care-dove-bar-regular-135g",
    "Dove Bar Regular 135g",
    "Dove",
    "personal-care",
    "Regular",
    "135 g",
    "bar",
    "https://shopgaisano.com/collections/all-products"
  ),

  item(
    "laundry-surf-powder-65g",
    "Surf Powder Rose Fresh single sachet 65g",
    "Surf",
    "laundry",
    "Rose Fresh; single sachet from 6+1 listing",
    "1 × 65 g sachet",
    "sachet",
    gaisanoHousehold
  ),
  item(
    "laundry-tide-bar-125g",
    "Tide Cut Bar with Downy 125g",
    "Tide",
    "laundry",
    "Cut bar with Downy",
    "125 g",
    "bar",
    gaisanoHousehold
  ),
  item(
    "laundry-downy-antibac-27ml",
    "Downy Antibac single sachet 27ml",
    "Downy",
    "laundry",
    "Antibac; single sachet from 6+1 listing",
    "1 × 27 ml sachet",
    "sachet",
    gaisanoHousehold
  ),
  item(
    "laundry-surf-fabcon-antibac-800ml",
    "Surf Fabcon Antibac Pouch 800ml",
    "Surf",
    "laundry",
    "Antibac with mint extracts",
    "800 ml",
    "pouch",
    gaisanoHousehold
  ),

  item(
    "household-joy-kalamansi-45ml",
    "Joy Kalamansi Dishwashing Liquid 45ml",
    "Joy",
    "household",
    "Kalamansi",
    "45 ml",
    "sachet",
    gaisanoHousehold
  ),
  item(
    "household-joy-lemon-45ml",
    "Joy Lemon Dishwashing Liquid 45ml",
    "Joy",
    "household",
    "Lemon",
    "45 ml",
    "sachet",
    gaisanoHousehold
  ),
  item(
    "household-domex-whitefresh-880ml",
    "Domex White Fresh Cleaner 880ml",
    "Domex",
    "household",
    "Stain & limescale cleaner",
    "880 ml",
    "bottle",
    gaisanoGrocery
  ),

  item(
    "store-ice",
    "Ice (store-configurable)",
    "Store-defined",
    "ice",
    "Owner-defined bag, block, or cup",
    "Set package and serving size in store",
    "piece",
    "docs/phase-1-progress.md"
  ),

  item(
    "beverage-coke-mismo-295ml",
    "Coca-Cola Mismo 295ml",
    "Coca-Cola",
    "beverages",
    "Original cola",
    "295 ml",
    "bottle",
    "https://primomart.ph/products/4801981118502"
  ),
  item(
    "beverage-sprite-mismo-295ml",
    "Sprite Mismo 295ml",
    "Sprite",
    "beverages",
    "Lemon-lime",
    "295 ml",
    "bottle",
    "https://www.magicstarsupermarket.com/products/sprite-mismo-300ml"
  ),
  item(
    "beverage-royal-mismo-250ml",
    "Royal Tru-Orange Mismo 250ml",
    "Royal",
    "beverages",
    "Orange",
    "250 ml",
    "bottle",
    "https://www.magicstarsupermarket.com/collections/new-products/carbonated-soft-drinks?page=2"
  ),
  item(
    "beverage-natures-spring-water-500ml",
    "Nature's Spring Purified Water 500ml",
    "Nature's Spring",
    "beverages",
    "Purified",
    "500 ml",
    "bottle",
    "https://shopmetro.ph/product-tag/best-buys/"
  ),
  item(
    "coffee-great-taste-white-30g",
    "Great Taste White Coffee Mix 30g",
    "Great Taste",
    "coffee",
    "White coffee",
    "30 g",
    "sachet",
    "https://shopmetro.ph/product/great-taste-white-coffee-mix-30g/"
  ),
  item(
    "coffee-kopiko-brown-275g-single",
    "Kopiko Brown single sachet 27.5g",
    "Kopiko",
    "coffee",
    "Brown; single sachet from 10-pack listing",
    "1 × 27.5 g sachet",
    "sachet",
    "https://dmc.com.ph/shop/category/coffee-44"
  ),
  item(
    "coffee-kopiko-blanca-30g-single",
    "Kopiko Blanca single sachet 30g",
    "Kopiko",
    "coffee",
    "Blanca; single sachet from 10-pack listing",
    "1 × 30 g sachet",
    "sachet",
    "https://dmc.com.ph/shop/category/coffee-44"
  ),
  item(
    "powder-milo-24g-single",
    "Milo Active Go single sachet 24g",
    "Milo",
    "powdered-drinks",
    "Chocolate malt; single sachet from 12-pack listing",
    "1 × 24 g sachet",
    "sachet",
    "https://shopgaisano.com/products/milo-active-go-winner-14s-24g"
  ),
  item(
    "candy-maxx-cherry-single",
    "Maxx Cherry candy single piece",
    "Maxx",
    "candy",
    "Cherry; single piece from 50-piece pack",
    "1 piece; weight not verified",
    "piece",
    "https://take.app/filomericastore/c/cmv0ryw8f000106nrt5rwbqb2"
  ),
  item(
    "candy-snowbear-single",
    "SnowBear Menthol candy single piece",
    "SnowBear",
    "candy",
    "Menthol; single piece from 50-piece pack",
    "1 piece; weight not verified",
    "piece",
    "https://take.app/filomericastore/c/cmv0ryw8f000106nrt5rwbqb2"
  ),
  item(
    "candy-mentos-mint-375g",
    "Mentos Mint roll 37.5g",
    "Mentos",
    "candy",
    "Mint",
    "37.5 g",
    "roll",
    "https://take.app/filomericastore/c/cmv0ryw8f000106nrt5rwbqb2"
  ),
  item(
    "candy-cloud9-classic-28g",
    "Cloud 9 Classic chocolate bar 28g",
    "Cloud 9",
    "candy",
    "Classic",
    "28 g",
    "bar",
    "https://take.app/filomericastore/c/cmv0ryw8f000106nrt5rwbqb2"
  ),
  item(
    "household-glow-candle-22-2s",
    "Glow White Candle No.22 2 pieces",
    "Glow",
    "household",
    "White No.22",
    "2 pieces",
    "pack",
    "https://shopmetro.ph/product/glow-white-candle-22-2s/"
  ),
];
