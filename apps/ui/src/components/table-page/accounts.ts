/** The accounts of the Table page: 2,000 rows made from a fixed seed, so every visit and every screenshot shows the same. */
export interface Account extends Record<string, unknown> {
  id: string
  account: string
  plan: string
  status: string
  owner: string
  seats: number
  mrr: number
  /** Over a year. None for an account that left. */
  growth: number | null
  renewal: string
  contact: string
  invoice: string
  used: number
}

export const PLANS = ['Enterprise', 'Business', 'Team']
export const STATUSES = [
  { value: 'active', label: 'Active', color: 'var(--c2-theme--chart-positive, #16a34a)' },
  { value: 'trial', label: 'Trial', color: 'var(--c2-theme--chart-series-1, #0265dc)' },
  { value: 'pastdue', label: 'Past due', color: 'var(--c2-theme--chart-series-5, #a16207)' },
  { value: 'churned', label: 'Churned', color: 'var(--c2-theme--color-outline-strong, #a1a1aa)' },
]

const FIRST =
  'Halden,Mirova,Oakline,Brightwater,Tessel,Corvane,Lumen Bay,Fernhill,Arcadia,Pellworth,Nordvik,Sable,Quillon,Verano,Marlowe,Kestrel,Ostara,Dunmore,Alpenglow,Rookery'
const SECOND = 'Foods,Logistics,Health,Studio,Energy,Robotics,Finance,Travel,Outdoors,Media,Labs,Freight'
const REGIONS = ['', ' Nordic', ' Iberia', ' Asia', ' UK', ' France', ' Canada', ' Brasil', ' Benelux']
const OWNERS = ['Ines Moreau', 'Tom Okafor', 'Priya Nair', 'Lena Fischer', 'Sam Ito']
const CONTACTS = ['Jonas Reyes, Head of operations', 'Amara Lind, Finance lead', 'Noor Haddad, IT manager', 'Elif Demir, Office manager']
/** Per plan: the price of a seat, the fewest seats and how many more there can be. */
const TERMS: Record<string, [price: number, from: number, more: number]> = { Enterprise: [42, 120, 900], Business: [24, 30, 170], Team: [12, 3, 30] }

export function accounts(count = 2000): Account[] {
  let seed = 90210
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const pick = <T>(values: T[]) => values[Math.floor(random() * values.length)]!
  const names = FIRST.split(',')
    .flatMap((first) => SECOND.split(',').map((second) => ({ name: `${first} ${second}`, order: random() })))
    .sort((a, b) => a.order - b.order)
  return Array.from({ length: count }, (_, index) => {
    const plan = pick(PLANS)
    const [price, from, more] = TERMS[plan]!
    const seats = from + Math.floor(random() * more)
    const status = random() < 0.72 ? 'active' : pick(['trial', 'pastdue', 'active', 'churned'])
    const left = status === 'churned'
    const mrr = left ? 0 : seats * price
    return {
      id: `A-${1001 + index}`,
      account: names[index % names.length]!.name + REGIONS[Math.floor(index / names.length)]!,
      plan,
      status,
      owner: pick(OWNERS),
      seats,
      mrr,
      growth: left ? null : Math.round((random() * 0.34 - 0.09) * 100) / 100,
      renewal: new Date(Date.UTC(2027, 0, 4 + Math.floor(random() * 340))).toISOString().slice(0, 10),
      contact: pick(CONTACTS),
      invoice: left ? 'none since the account closed' : `$${mrr.toLocaleString('en-US')} on December 1`,
      used: Math.ceil(seats * 0.8),
    }
  })
}
