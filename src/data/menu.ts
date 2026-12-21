import type { MenuItem, ModifierGroup, Station, TaxClass } from '../types'

export const CATEGORIES = [
  'Starters',
  'Mains',
  'Burgers & Sandwiches',
  'Pizza & Pasta',
  'Desserts',
  'Coffee & Tea',
  'Soft Drinks',
  'Beer & Cider',
  'Wine',
  'Cocktails',
] as const

export const MODIFIER_GROUPS: ModifierGroup[] = [
  {
    id: 'doneness',
    name: 'Doneness',
    required: true,
    multi: false,
    options: ['Rare', 'Medium rare', 'Medium', 'Medium well', 'Well done'].map((name) => ({ name, price: 0 })),
  },
  {
    id: 'side',
    name: 'Choice of side',
    required: true,
    multi: false,
    options: [
      { name: 'Fries', price: 0 },
      { name: 'House salad', price: 0 },
      { name: 'Soup of the day', price: 0 },
      { name: 'Sub poutine', price: 4 },
      { name: 'Sweet potato fries', price: 2 },
    ],
  },
  {
    id: 'addons',
    name: 'Add-ons',
    required: false,
    multi: true,
    options: [
      { name: 'Peameal bacon', price: 3 },
      { name: 'Aged cheddar', price: 2 },
      { name: 'Avocado', price: 2.5 },
      { name: 'Fried egg', price: 2 },
      { name: 'Gluten-free bun', price: 2 },
    ],
  },
  {
    id: 'wings',
    name: 'Sauce',
    required: true,
    multi: false,
    options: ['Honey garlic', 'Buffalo', 'Maple BBQ', 'Salt & pepper', 'Suicide'].map((name) => ({ name, price: 0 })),
  },
  {
    id: 'milk',
    name: 'Milk',
    required: false,
    multi: false,
    options: [
      { name: '2% milk', price: 0 },
      { name: 'Oat milk', price: 0.75 },
      { name: 'Almond milk', price: 0.75 },
      { name: 'Lactose-free', price: 0.5 },
    ],
  },
  {
    id: 'size',
    name: 'Size',
    required: true,
    multi: false,
    options: [
      { name: 'Regular', price: 0 },
      { name: 'Large', price: 1 },
    ],
  },
  {
    id: 'pour',
    name: 'Pour',
    required: true,
    multi: false,
    options: [
      { name: '5 oz glass', price: 0 },
      { name: '8 oz glass', price: 5 },
      { name: 'Bottle', price: 34 },
    ],
  },
  {
    id: 'pizza',
    name: 'Extra toppings',
    required: false,
    multi: true,
    options: [
      { name: 'Mushrooms', price: 2 },
      { name: 'Double cheese', price: 3 },
      { name: 'Prosciutto', price: 4 },
      { name: 'Hot honey', price: 1.5 },
      { name: 'Gluten-free crust', price: 3 },
    ],
  },
]

type Row = [
  name: string,
  category: (typeof CATEGORIES)[number],
  price: number,
  cost: number,
  emoji: string,
  station: Station,
  description: string,
  mods: string[],
  allergens: string[],
  dietary: string[],
  popular?: boolean,
]

const ALCOHOL = new Set(['Beer & Cider', 'Wine', 'Cocktails'])

const rows: Row[] = [
  ['Classic Poutine', 'Starters', 11.5, 3.1, '🍟', 'Fry', 'Hand-cut fries, Québec cheese curds, house gravy', [], ['Milk', 'Wheat'], [], true],
  ['Smoked Meat Poutine', 'Starters', 15.5, 5.2, '🥘', 'Fry', 'Classic poutine topped with Montréal smoked meat', [], ['Milk', 'Wheat', 'Mustard'], []],
  ['Maple Bacon Brussels Sprouts', 'Starters', 12, 3.4, '🥬', 'Fry', 'Crispy sprouts, maple glaze, double-smoked bacon', [], [], ['GF']],
  ['Crispy Calamari', 'Starters', 16, 4.9, '🦑', 'Fry', 'Lemon aioli, pickled chili', [], ['Molluscs', 'Wheat', 'Egg'], []],
  ['PEI Mussels', 'Starters', 18, 6.1, '🦪', 'Grill', 'White wine, garlic, cream, grilled sourdough', [], ['Molluscs', 'Milk', 'Wheat', 'Sulphites'], []],
  ['Soup of the Day', 'Starters', 8, 1.8, '🥣', 'Cold', 'Ask your server — made fresh every morning', [], [], ['V']],
  ['Caesar Salad', 'Starters', 13, 3.3, '🥗', 'Cold', 'Romaine, parmesan, bacon, garlic croutons', [], ['Fish', 'Milk', 'Wheat', 'Egg'], []],
  ['Chicken Wings (1 lb)', 'Starters', 17, 6.4, '🍗', 'Fry', 'Ontario chicken, carrots & celery, ranch', ['wings'], ['Milk'], ['GF'], true],

  ['Maple-Glazed Atlantic Salmon', 'Mains', 29, 10.8, '🐟', 'Grill', 'Wild rice pilaf, seasonal vegetables', [], ['Fish'], ['GF'], true],
  ['AAA Alberta Striploin 10 oz', 'Mains', 42, 17.5, '🥩', 'Grill', 'Peppercorn jus, choice of side', ['doneness', 'side'], ['Milk'], ['GF'], true],
  ['Tourtière', 'Mains', 23, 6.9, '🥧', 'Grill', 'Traditional Québec meat pie, fruit ketchup, salad', [], ['Wheat', 'Milk', 'Egg'], []],
  ['Fish & Chips', 'Mains', 22, 7.2, '🍤', 'Fry', 'Beer-battered haddock, tartar sauce, slaw', [], ['Fish', 'Wheat', 'Egg'], []],
  ['Butter Chicken', 'Mains', 24, 7.0, '🍛', 'Grill', 'Basmati rice, garlic naan', [], ['Milk', 'Wheat', 'Tree nuts'], ['Halal']],
  ['Roasted Half Chicken', 'Mains', 26, 8.3, '🍖', 'Grill', 'Herb jus, roasted potatoes', ['side'], [], ['GF']],
  ['Wild Mushroom Risotto', 'Mains', 22, 5.6, '🍄', 'Grill', 'Arborio, BC mushrooms, parmesan, truffle oil', [], ['Milk', 'Sulphites'], ['V', 'GF']],

  ['Peameal Bacon Burger', 'Burgers & Sandwiches', 21, 6.8, '🍔', 'Grill', 'Canadian beef, peameal bacon, aged cheddar', ['side', 'addons'], ['Wheat', 'Milk', 'Egg', 'Sesame'], [], true],
  ['Classic Cheeseburger', 'Burgers & Sandwiches', 19, 5.9, '🍔', 'Grill', '6 oz patty, cheddar, lettuce, tomato, house sauce', ['side', 'addons'], ['Wheat', 'Milk', 'Egg', 'Sesame'], []],
  ['Montréal Smoked Meat Sandwich', 'Burgers & Sandwiches', 19, 6.5, '🥪', 'Cold', 'Rye, yellow mustard, dill pickle', ['side'], ['Wheat', 'Mustard'], [], true],
  ['Plant-Based Burger', 'Burgers & Sandwiches', 20, 6.6, '🌱', 'Grill', 'Plant-based patty, vegan cheddar, vegan aioli', ['side', 'addons'], ['Wheat', 'Soy', 'Sesame'], ['VG']],
  ['Atlantic Lobster Roll', 'Burgers & Sandwiches', 27, 11.9, '🦞', 'Cold', 'Nova Scotia lobster, brioche, lemon mayo', ['side'], ['Crustaceans', 'Wheat', 'Egg', 'Milk'], []],

  ['Margherita Pizza', 'Pizza & Pasta', 18, 4.4, '🍕', 'Grill', 'San Marzano, fior di latte, basil', ['pizza'], ['Wheat', 'Milk'], ['V']],
  ['Pepperoni Pizza', 'Pizza & Pasta', 20, 5.3, '🍕', 'Grill', 'Cup-and-char pepperoni, mozzarella', ['pizza'], ['Wheat', 'Milk'], []],
  ['Lobster Mac & Cheese', 'Pizza & Pasta', 26, 9.7, '🧀', 'Grill', 'Three-cheese sauce, panko crust', [], ['Crustaceans', 'Wheat', 'Milk'], []],
  ['Spaghetti Bolognese', 'Pizza & Pasta', 21, 5.5, '🍝', 'Grill', 'Slow-braised beef ragù, parmesan', [], ['Wheat', 'Milk', 'Egg'], []],

  ['Butter Tart', 'Desserts', 7, 1.6, '🥮', 'Pastry', 'Ontario classic, baked in-house', [], ['Wheat', 'Milk', 'Egg'], ['V'], true],
  ['Nanaimo Bar', 'Desserts', 7, 1.7, '🍫', 'Pastry', 'Chocolate, custard, coconut-graham base', [], ['Wheat', 'Milk', 'Tree nuts', 'Egg'], ['V']],
  ['Maple Crème Brûlée', 'Desserts', 10, 2.3, '🍮', 'Pastry', 'Québec maple syrup, torched sugar', [], ['Milk', 'Egg'], ['V', 'GF']],
  ['Sticky Toffee Pudding', 'Desserts', 11, 2.6, '🍰', 'Pastry', 'Warm toffee sauce, vanilla ice cream', [], ['Wheat', 'Milk', 'Egg'], ['V']],

  ['Drip Coffee', 'Coffee & Tea', 3.5, 0.5, '☕', 'Bar', 'Locally roasted, free refills', ['size'], [], ['VG']],
  ['Latte', 'Coffee & Tea', 5.25, 1.1, '🥛', 'Bar', 'Double espresso, steamed milk', ['size', 'milk'], ['Milk'], ['V']],
  ['Cappuccino', 'Coffee & Tea', 5, 1.0, '☕', 'Bar', 'Double espresso, velvety foam', ['milk'], ['Milk'], ['V']],
  ['London Fog', 'Coffee & Tea', 5.5, 1.0, '🍵', 'Bar', 'Earl Grey, vanilla, steamed milk', ['milk'], ['Milk'], ['V']],

  ['Soft Drink', 'Soft Drinks', 3.75, 0.5, '🥤', 'Bar', 'Coke, Diet Coke, Sprite, ginger ale', [], [], ['VG']],
  ['Sparkling Water', 'Soft Drinks', 4, 0.9, '💧', 'Bar', '500 ml', [], [], ['VG']],
  ['Fresh Lemonade', 'Soft Drinks', 5, 0.9, '🍋', 'Bar', 'Pressed daily', [], [], ['VG']],

  ['Local Lager (pint)', 'Beer & Cider', 8.5, 2.4, '🍺', 'Bar', '20 oz — rotating Ontario craft', [], ['Wheat'], []],
  ['West Coast IPA (pint)', 'Beer & Cider', 9.5, 2.8, '🍻', 'Bar', '20 oz — 6.5% ABV', [], ['Wheat'], []],
  ['Okanagan Cider', 'Beer & Cider', 9, 2.9, '🍏', 'Bar', '473 ml can, dry', [], ['Sulphites'], ['GF']],

  ['Niagara Riesling', 'Wine', 12, 3.4, '🥂', 'Bar', 'VQA Niagara Peninsula, off-dry', ['pour'], ['Sulphites'], []],
  ['Okanagan Pinot Noir', 'Wine', 14, 4.1, '🍷', 'Bar', 'BC VQA, cherry and spice', ['pour'], ['Sulphites'], []],
  ['Prosecco', 'Wine', 12, 3.2, '🍾', 'Bar', 'DOC, extra dry', [], ['Sulphites'], []],

  ['Classic Caesar', 'Cocktails', 13, 3.0, '🍅', 'Bar', "Canada's cocktail — vodka, Clamato, celery salt rim", [], ['Molluscs', 'Fish', 'Celery'], [], true],
  ['Old Fashioned', 'Cocktails', 15, 3.6, '🥃', 'Bar', 'Canadian rye, bitters, orange', [], [], []],
  ['Maple Whisky Sour', 'Cocktails', 15, 3.4, '🍹', 'Bar', 'Rye, lemon, maple syrup, egg white', [], ['Egg'], []],
  ['Aperol Spritz', 'Cocktails', 14, 3.5, '🍊', 'Bar', 'Aperol, prosecco, soda', [], ['Sulphites'], []],
]

export const MENU: MenuItem[] = rows.map((r, i) => ({
  id: `m${i + 1}`,
  name: r[0],
  category: r[1],
  price: r[2],
  cost: r[3],
  emoji: r[4],
  station: r[5],
  description: r[6],
  modifierGroups: r[7],
  allergens: r[8],
  dietary: r[9],
  popular: !!r[10],
  taxClass: (ALCOHOL.has(r[1]) ? 'alcohol' : 'food') as TaxClass,
  available: !['Atlantic Lobster Roll'].includes(r[0]),
}))
