<script lang="ts" setup>
/**
 * 单个统计图表卡片（维度+指标聚合，借鉴橙单图表组件的产品能力）。
 * 独立组件承载独立 echarts 实例（@vben/plugins/echarts 的 useEcharts 为单实例设计）。
 */
import type { AggregateChart } from '#/api/online';

import { computed, ref, watch } from 'vue';

import { EchartsUI, useEcharts } from '@vben/plugins/echarts';

const props = defineProps<{ chart: AggregateChart }>();

const chartRef = ref<InstanceType<typeof EchartsUI>>();
const { renderEcharts } = useEcharts(chartRef);

const option = computed(() => {
  const chart = props.chart;
  const data = (chart.data ?? []).map((d) => ({
    name: String(d.name ?? ''),
    value: Number(d.value) || 0,
  }));
  if (chart.type === 'pie') {
    return {
      tooltip: { trigger: 'item' },
      legend: { bottom: 0 },
      series: [
        {
          type: 'pie',
          radius: '62%',
          data,
        },
      ],
    };
  }
  if (chart.type === 'funnel') {
    return {
      tooltip: { trigger: 'item', formatter: '{b}: {c}' },
      legend: { bottom: 0 },
      series: [
        {
          type: 'funnel',
          left: '10%',
          top: 12,
          bottom: 40,
          width: '80%',
          sort: 'descending',
          label: { show: true, position: 'inside' },
          data,
        },
      ],
    };
  }
  if (chart.type === 'gauge') {
    const total = data.reduce((sum, d) => sum + d.value, 0);
    const max = Math.max(100, Math.ceil(total * 1.2));
    return {
      tooltip: { formatter: '{a}: {c}' },
      series: [
        {
          type: 'gauge',
          max,
          progress: { show: true },
          axisLine: { lineStyle: { width: 14 } },
          detail: { valueAnimation: true },
          data: [
            { value: total, name: data[0]?.name || chart.title || '指标' },
          ],
        },
      ],
    };
  }
  if (chart.type === 'radar') {
    const max = Math.max(1, ...data.map((d) => d.value));
    return {
      tooltip: {},
      radar: {
        indicator: data.map((d) => ({
          name: d.name,
          max: Math.ceil(max * 1.2),
        })),
      },
      series: [
        {
          type: 'radar',
          data: [
            {
              value: data.map((d) => d.value),
              name: chart.title || '指标',
            },
          ],
        },
      ],
    };
  }
  if (chart.type === 'scatter') {
    return {
      tooltip: { trigger: 'item' },
      grid: { left: 50, right: 20, bottom: 70, top: 30 },
      xAxis: {
        type: 'category',
        data: data.map((d) => d.name),
        axisLabel: { rotate: 30 },
      },
      yAxis: { type: 'value' },
      series: [
        {
          type: 'scatter',
          symbolSize: (val: any) =>
            Math.max(10, Math.min(40, Math.sqrt(Number(val) || 1) * 6)),
          data: data.map((d) => d.value),
          itemStyle: { color: '#409eff' },
        },
      ],
    };
  }
  return {
    tooltip: { trigger: 'axis' },
    grid: { left: 50, right: 20, bottom: 70, top: 30 },
    xAxis: {
      type: 'category',
      data: data.map((d) => d.name),
      axisLabel: { rotate: 30 },
    },
    yAxis: { type: 'value' },
    series: [
      {
        type: chart.type === 'line' ? 'line' : 'bar',
        data: data.map((d) => d.value),
        itemStyle: { borderRadius: [4, 4, 0, 0] },
      },
    ],
  };
});

watch(
  () => props.chart,
  async () => {
    await renderEcharts(option.value as never);
  },
  { immediate: true, deep: true },
);
</script>

<template>
  <div class="online-chart-card">
    <div class="oc-title">{{ chart.title }}</div>
    <EchartsUI ref="chartRef" height="260px" />
  </div>
</template>

<style scoped>
.online-chart-card {
  padding: 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.oc-title {
  margin-bottom: 8px;
  font-size: 14px;
  font-weight: 600;
}
</style>
