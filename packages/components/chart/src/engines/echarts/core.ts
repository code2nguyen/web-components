import * as components from 'echarts/components'
import * as echarts from 'echarts/core'
import * as features from 'echarts/features'
import * as renderers from 'echarts/renderers'

// What every chart needs: the core, the default renderer and the legend.
export const getInstanceByDom = echarts.getInstanceByDom
export const init = echarts.init
export const registerMap = echarts.registerMap
export const use = echarts.use
export const canvas = renderers.CanvasRenderer
export const legend = components.LegendComponent

/** `labelLayout: { hideOverlap }`. `echarts/core` registers it by a side effect that bundlers drop. */
export const labelLayout = features.LabelLayout
