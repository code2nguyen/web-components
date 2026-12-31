/**
 * Bars that share an x have no place on its axis. Where a date has several names, the engine gets the places of its bars, and
 * the chart keeps its dates or numbers: what the engine is asked, and what it tells, goes through here.
 */
import type { ChartAdapter, ChartAdapterEvents } from './chart-adapter.js'
import type { ChartRangeEventDetail } from './chart-types.js'

/** The place of an x, and the x of a place, between two of them too. */
export interface BarPlaces {
  toPlace(x: number): number
  toX(place: number): number
  /** The range of x where the bars of a date or a number begin and end. Between two of them it is only that x. */
  around(x: number): [number, number]
  /** The range of x that has the dates or numbers of all bars between two places. */
  over(min: number, max: number): [number, number]
}

/** The adapter of an engine that gets places, for a chart that asks and hears of x. `placesOf` tells by the data the engine is given. */
export function placedAdapter(adapter: ChartAdapter, placesOf: (data: unknown) => BarPlaces | undefined): ChartAdapter {
  // Those that are drawn, and not those of rows that are still to come.
  let places: BarPlaces | undefined
  const range = (value: ChartRangeEventDetail, to: 'toX' | 'toPlace') => (places ? { ...value, min: places[to](value.min), max: places[to](value.max) } : value)
  return {
    ...adapter,
    create(container, options, data, events: ChartAdapterEvents) {
      places = placesOf(data)
      const zoom: ChartAdapterEvents['zoom'] = (asked, shown) => {
        // A bar beside the middle of its date is at none: the date of what is on show is in the range.
        const [min, max] = places?.over(shown.min, shown.max) ?? [shown.min, shown.max]
        events.zoom(range(asked, 'toX'), { ...shown, min, max })
      }
      return adapter.create(container, options, data, { ...events, zoom })
    },
    setData(data, view) {
      places = placesOf(data)
      adapter.setData(data, view && range(view, 'toPlace'))
    },
    xRange() {
      const shown = adapter.xRange?.()
      return shown && range(shown, 'toX')
    },
    xGeometry(values) {
      // In pairs, the ends of a range: from one date to another it has all the bars of both.
      const placeOf = (x: number, index: number) => {
        const other = values[index % 2 ? index - 1 : index + 1]
        return places && places.toPlace(other === undefined || other === x ? x : places.around(x)[x < other ? 0 : 1])
      }
      return adapter.xGeometry?.(places ? values.map((x, index) => placeOf(x, index) as number) : values) ?? null
    },
    valueAt(px, py) {
      const value = adapter.valueAt?.(px, py) ?? null
      return value && places ? { ...value, x: places.toX(value.x) } : value
    },
    // A selection from one date to another has all the bars of both, however many come to be there.
    pixelAt: (x, y, end) => adapter.pixelAt?.(places ? places.toPlace(places.around(x)[end ? 1 : 0]) : x, y) ?? null,
  }
}
