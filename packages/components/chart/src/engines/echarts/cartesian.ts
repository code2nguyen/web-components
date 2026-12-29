import * as charts from 'echarts/charts'
import * as components from 'echarts/components'
import * as echarts from 'echarts/core'

// What is drawn on axes, or freely (`custom`), and the drawing layer the dense scatter charts paint with.
export const bar = charts.BarChart
export const candlestick = charts.CandlestickChart
export const custom = charts.CustomChart
export const scatter = charts.ScatterChart
export const grid = components.GridComponent
export const markLine = components.MarkLineComponent
export const polar = components.PolarComponent
export const graphic = echarts.graphic
export const helper = echarts.helper
