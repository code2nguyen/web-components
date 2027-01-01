/**
 * The shop behind the examples of the lists (select, autocomplete, tree select, cascader, facet list, view options): its
 * cups, customers, orders and places. One world, so that a count on one page is true on the next.
 */

export interface Cup {
  name: string
  size: '250 ml' | '300 ml' | '400 ml'
  price: number
  stock: number
}

export const CUPS: Cup[] = [
  { name: 'Clay', size: '300 ml', price: 18, stock: 24 },
  { name: 'Sea', size: '300 ml', price: 18, stock: 12 },
  { name: 'Corn', size: '250 ml', price: 18, stock: 9 },
  { name: 'Moss', size: '400 ml', price: 20, stock: 8 },
  { name: 'Plum', size: '400 ml', price: 20, stock: 5 },
  { name: 'Chalk', size: '250 ml', price: 18, stock: 0 },
]

export const cupPicture = (cup: Cup) => `/web-components/images/cup-${cup.name.toLowerCase()}.svg`
