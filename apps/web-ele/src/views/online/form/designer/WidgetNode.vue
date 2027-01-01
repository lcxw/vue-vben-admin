<script lang="ts" setup>
import type {
  DataTableColumnConfig,
  DesignWidget,
  FormDesignDoc,
} from './types';

import { computed } from 'vue';

import { ElButton, ElFormItem, ElImage, ElTabPane, ElTabs } from 'element-plus';

import RunWidget from './RunWidget.vue';
import { styleToObject } from './script';
import {
  isContainerKind,
  isNonFieldKind,
  resolveTableContainerLayout,
} from './types';

const props = defineProps<{
  detailMode?: boolean;
  doc: FormDesignDoc;
  parentKey?: string;
  selectedKey?: string;
  selectedKind?: string;
  widget: DesignWidget;
}>();

const emit = defineEmits<{
  addTab: [key: string];
  addWidget: [kind: string, parentKey?: string];
  dropField: [field: string, parentKey?: string];
  duplicateWidget: [key: string];
  removeWidget: [key: string];
  select: [kind: string, key?: string];
}>();

const widget = computed(() => props.widget);
const kind = computed(() => widget.value.widgetType);
const container = computed(() => isContainerKind(kind.value));
const selected = computed(
  () =>
    props.selectedKind === 'condition' &&
    props.selectedKey === widget.value.key,
);

function optionsOf(w: DesignWidget) {
  return w.options?.length ? w.options : [];
}

function spanOf(w: DesignWidget) {
  return Math.min(24, Math.max(1, Number(w.span) || 12));
}

function onZoneDrop(event: DragEvent, targetKey = widget.value.key) {
  event.preventDefault();
  event.stopPropagation();
  const field =
    event.dataTransfer?.getData('text/lunar-field') ||
    event.dataTransfer?.getData('text/plain');
  const kindVal = event.dataTransfer?.getData('text/lunar-widget');
  if (field) emit('dropField', field, targetKey);
  else if (kindVal) emit('addWidget', kindVal, targetKey);
}

function onZoneDragOver(event: DragEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function onSelect() {
  emit('select', 'condition', widget.value.key);
}

function onRemove() {
  emit('removeWidget', widget.value.key);
}

function onDuplicate() {
  emit('duplicateWidget', widget.value.key);
}

// ---- title 节点样式缺省 ----
const titleStyle = computed(() => {
  const p = widget.value.props || {};
  return {
    background: p.bgColor || undefined,
    color: p.textColor || undefined,
    fontSize: `${p.fontSize || 14}px`,
  };
});
const showBar = computed(() => widget.value.props?.showBar !== false);

const titlePanels = computed(() => widget.value.children ?? []);

const isDisplay = computed(() => isNonFieldKind(kind.value));

const imageProps = computed(() => widget.value.props || {});
const imageStyle = computed(() => ({
  width: imageProps.value.width || undefined,
  height: imageProps.value.height || undefined,
  borderRadius: imageProps.value.round
    ? `${imageProps.value.round}px`
    : undefined,
}));

const buttonProps = computed(() => widget.value.props || {});

const dataTableMeta = computed(() => {
  const p = widget.value.props || {};
  return p.title || p.subTableKey || '未绑定子表';
});

/** 设计态可见列名（优先 props.columns 可见项，兼容旧 columnKeys）。 */
const dataTableCols = computed<string[]>(() => {
  const p = widget.value.props || {};
  const cfgs: DataTableColumnConfig[] = Array.isArray(p.columns)
    ? p.columns
    : [];
  if (cfgs.length > 0) {
    return cfgs
      .filter((c) => c.visible !== false)
      .map((c) => c.label || c.fieldKey);
  }
  if (Array.isArray(p.columnKeys) && p.columnKeys.length > 0) {
    return p.columnKeys.map(String);
  }
  return [];
});

/** 表格容器网格布局（仅设计态预览，与运行时同一套解析规则）。 */
const tableLayout = computed(() =>
  kind.value === 'tableContainer'
    ? resolveTableContainerLayout(
        widget.value.children ?? [],
        widget.value.props,
      )
    : undefined,
);
const cellByKey = computed(() => {
  const map = new Map<
    string,
    NonNullable<typeof tableLayout.value>['cells'][number]
  >();
  tableLayout.value?.cells.forEach((cell) => map.set(cell.key, cell));
  return map;
});
const nodeGridStyle = computed(() => {
  const layout = tableLayout.value;
  if (!layout) return {};
  return {
    gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
    gap: `${layout.gap}px`,
  };
});

function cellStyle(child: DesignWidget) {
  const cell = cellByKey.value.get(child.key);
  if (!cell) return { minWidth: 0 };
  return {
    gridRow: `${cell.row} / span ${cell.rowSpan}`,
    gridColumn: `${cell.col} / span ${cell.colSpan}`,
    minWidth: 0,
  };
}
</script>

<template>
  <!-- 普通字段节点 -->
  <div
    v-if="!container"
    class="edit-cell"
    :class="{
      'is-selected': selected,
      'is-hidden': widget.visible === false,
      'is-divider': kind === 'divider',
      'is-display': isDisplay,
    }"
    :style="{
      ...styleToObject(widget.styleConfig),
      gridColumn: `span ${spanOf(widget)}`,
    }"
    @click.stop="onSelect"
  >
    <template v-if="kind === 'divider'">
      <div class="divider-line">{{ widget.label }}</div>
    </template>

    <div v-else-if="kind === 'image'" class="design-image">
      <ElImage
        v-if="imageProps.url"
        :src="imageProps.url"
        :style="imageStyle"
        fit="cover"
        class="design-image__img"
      />
      <div v-else class="design-image__empty">未配置图片地址</div>
    </div>

    <div v-else-if="kind === 'button'" class="design-button">
      <ElButton
        :type="(buttonProps.btnType as any) || 'primary'"
        :disabled="Boolean(buttonProps.disabled)"
        size="small"
      >
        {{ buttonProps.text || widget.label }}
      </ElButton>
    </div>

    <div v-else-if="kind === 'dataTable'" class="design-table">
      <div class="design-table__head">
        <span class="design-table__title">{{ dataTableMeta }}</span>
        <span class="design-table__hint">只读业务表格</span>
      </div>
      <div v-if="dataTableCols.length" class="design-table__cols">
        <span v-for="col in dataTableCols" :key="col" class="design-table__col">
          {{ col }}
        </span>
      </div>
      <div v-else class="design-table__rows">
        <span v-for="i in 3" :key="i" class="design-table__row"></span>
      </div>
    </div>

    <ElFormItem
      v-else
      :label="widget.label"
      :required="widget.required"
      :label-width="
        widget.styleConfig?.labelWidth
          ? `${widget.styleConfig.labelWidth}px`
          : undefined
      "
    >
      <div v-if="detailMode" class="readonly-value">
        {{ widget.defaultValue || '—' }}
      </div>
      <RunWidget
        v-else
        :model-value="widget.defaultValue"
        :options="optionsOf(widget)"
        :widget="widget"
        preview
      />
    </ElFormItem>
    <div class="cell-actions">
      <span class="cell-span">{{ spanOf(widget) }}/24</span>
      <button title="复制" @click.stop="onDuplicate">⧉</button>
      <button title="删除" @click.stop="onRemove">×</button>
    </div>
  </div>

  <!-- 表格容器：固定行列网格 + 单元格合并（设计态预览） -->
  <div
    v-else-if="kind === 'tableContainer'"
    class="node-container node-tableContainer"
    :class="{ 'is-selected': selected }"
    :style="{ gridColumn: `span ${spanOf(widget)}` }"
    @click.stop="onSelect"
  >
    <div class="container-head">
      <span class="container-title">{{ widget.label }}</span>
      <div class="cell-actions">
        <button title="复制" @click.stop="onDuplicate">⧉</button>
        <button title="删除" @click.stop="onRemove">×</button>
      </div>
    </div>
    <div
      class="node-table-grid"
      :style="nodeGridStyle"
      @dragover="onZoneDragOver"
      @drop="onZoneDrop"
    >
      <div
        v-for="child in widget.children"
        :key="child.key"
        class="node-table-cell"
        :style="cellStyle(child)"
      >
        <WidgetNode
          :detail-mode="detailMode"
          :doc="doc"
          :parent-key="widget.key"
          :selected-key="selectedKey"
          :selected-kind="selectedKind"
          :widget="child"
          @add-tab="(k) => emit('addTab', k)"
          @add-widget="(k, p) => emit('addWidget', k, p)"
          @drop-field="(f, p) => emit('dropField', f, p)"
          @duplicate-widget="(k) => emit('duplicateWidget', k)"
          @remove-widget="(k) => emit('removeWidget', k)"
          @select="(k, key) => emit('select', k, key)"
        />
      </div>
      <div v-if="!widget.children?.length" class="node-empty">
        拖入字段或组件到本块
      </div>
    </div>
  </div>

  <!-- 基础块 / 卡片 -->
  <div
    v-else-if="kind === 'block' || kind === 'card'"
    class="node-container"
    :class="[`node-${kind}`, { 'is-selected': selected }]"
    :style="{ gridColumn: `span ${spanOf(widget)}` }"
    @click.stop="onSelect"
  >
    <div class="container-head">
      <span class="container-title">{{ widget.label }}</span>
      <div class="cell-actions">
        <button title="复制" @click.stop="onDuplicate">⧉</button>
        <button title="删除" @click.stop="onRemove">×</button>
      </div>
    </div>
    <div class="node-grid" @dragover="onZoneDragOver" @drop="onZoneDrop">
      <WidgetNode
        v-for="child in widget.children"
        :key="child.key"
        :detail-mode="detailMode"
        :doc="doc"
        :parent-key="widget.key"
        :selected-key="selectedKey"
        :selected-kind="selectedKind"
        :widget="child"
        @add-tab="(k) => emit('addTab', k)"
        @add-widget="(k, p) => emit('addWidget', k, p)"
        @drop-field="(f, p) => emit('dropField', f, p)"
        @duplicate-widget="(k) => emit('duplicateWidget', k)"
        @remove-widget="(k) => emit('removeWidget', k)"
        @select="(k, key) => emit('select', k, key)"
      />
      <div v-if="!widget.children?.length" class="node-empty">
        拖入字段或组件到本块
      </div>
    </div>
  </div>

  <!-- 标签页容器：children 为多个面板节点，每个面板有自己的 label 和 children -->
  <div
    v-else-if="kind === 'tabs'"
    class="node-container node-tabs"
    :class="{ 'is-selected': selected }"
    :style="{ gridColumn: `span ${spanOf(widget)}` }"
    @click.stop="onSelect"
  >
    <div class="container-head">
      <span class="container-title">{{ widget.label }}</span>
      <div class="cell-actions">
        <button title="新增页签" @click.stop="emit('addTab', widget.key)">
          ＋页签
        </button>
        <button title="复制" @click.stop="onDuplicate">⧉</button>
        <button title="删除" @click.stop="onRemove">×</button>
      </div>
    </div>
    <ElTabs>
      <ElTabPane
        v-for="panel in titlePanels"
        :key="panel.key"
        :label="panel.label"
      >
        <div
          class="node-grid"
          :class="{
            'is-selected':
              selectedKind === 'condition' && selectedKey === panel.key,
          }"
          @click.stop="emit('select', 'condition', panel.key)"
          @dragover="onZoneDragOver"
          @drop="onZoneDrop($event, panel.key)"
        >
          <WidgetNode
            v-for="child in panel.children"
            :key="child.key"
            :detail-mode="detailMode"
            :doc="doc"
            :parent-key="panel.key"
            :selected-key="selectedKey"
            :selected-kind="selectedKind"
            :widget="child"
            @add-tab="(k) => emit('addTab', k)"
            @add-widget="(k, p) => emit('addWidget', k, p)"
            @drop-field="(f, p) => emit('dropField', f, p)"
            @duplicate-widget="(k) => emit('duplicateWidget', k)"
            @remove-widget="(k) => emit('removeWidget', k)"
            @select="(k, key) => emit('select', k, key)"
          />
          <div v-if="!panel.children?.length" class="node-empty">
            拖入字段或组件到本面板
          </div>
        </div>
      </ElTabPane>
    </ElTabs>
  </div>

  <!-- 标题栏 -->
  <div
    v-else-if="kind === 'title'"
    class="node-container node-title"
    :class="{ 'is-selected': selected }"
    :style="{ gridColumn: `span ${spanOf(widget)}` }"
    @click.stop="onSelect"
  >
    <div class="title-bar" :style="titleStyle">
      <span v-if="showBar" class="title-bar__side"></span>
      <span class="title-bar__text">{{ widget.label }}</span>
      <div class="cell-actions">
        <button title="复制" @click.stop="onDuplicate">⧉</button>
        <button title="删除" @click.stop="onRemove">×</button>
      </div>
    </div>
    <div
      v-if="widget.children?.length"
      class="node-grid"
      @dragover="onZoneDragOver"
      @drop="onZoneDrop"
    >
      <WidgetNode
        v-for="child in widget.children"
        :key="child.key"
        :detail-mode="detailMode"
        :doc="doc"
        :parent-key="widget.key"
        :selected-key="selectedKey"
        :selected-kind="selectedKind"
        :widget="child"
        @add-tab="(k) => emit('addTab', k)"
        @add-widget="(k, p) => emit('addWidget', k, p)"
        @drop-field="(f, p) => emit('dropField', f, p)"
        @duplicate-widget="(k) => emit('duplicateWidget', k)"
        @remove-widget="(k) => emit('removeWidget', k)"
        @select="(k, key) => emit('select', k, key)"
      />
    </div>
  </div>
</template>

<style scoped>
.edit-cell {
  position: relative;
  grid-column: span 12;
  padding: 4px;
  cursor: pointer;
  border: 1px solid transparent;
  border-radius: 4px;
}

.edit-cell:hover {
  background: #f8fafc;
  border-color: #dcdfe6;
}

.edit-cell.is-selected {
  background: #ecf5ff;
  border-color: #409eff;
}

.edit-cell.is-hidden {
  opacity: 0.5;
}

.edit-cell.is-divider {
  padding-top: 10px;
}

.divider-line {
  padding-bottom: 4px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  border-bottom: 1px dashed #dcdfe6;
}

.node-container {
  position: relative;
  grid-column: span 24;
  padding: 12px;
  border-radius: 6px;
}

.node-block {
  border: 1px dashed #c0c4cc;
}

.node-tableContainer {
  border: 1px dashed #a0cfff;
}

.node-card {
  padding: 0;
  background: #fff;
  border: 1px solid #ebeef5;
  box-shadow: 0 1px 4px rgb(0 0 0 / 6%);
}

.node-container.is-selected {
  outline: 2px solid #409eff;
}

.container-head {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  padding: 2px 2px 10px;
}

.node-card .container-head {
  padding: 12px 12px 0;
}

.container-title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.node-grid {
  display: grid;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  gap: 12px;
}

.node-table-grid {
  display: grid;
  gap: 12px;
}

.node-table-cell {
  min-width: 0;
}

.node-empty {
  grid-column: span 24;
  padding: 16px;
  font-size: 12px;
  color: #909399;
  text-align: center;
  border: 1px dashed #e4e7ed;
  border-radius: 4px;
}

.node-grid.is-selected {
  outline: 2px solid #409eff;
  outline-offset: 2px;
}

.node-tabs .container-head {
  padding-bottom: 8px;
}

.title-bar {
  position: relative;
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 12px;
  border-radius: 4px;
}

.title-bar__side {
  width: 4px;
  height: 16px;
  background: currentcolor;
  border-radius: 2px;
}

.title-bar__text {
  flex: 1;
  font-weight: 600;
}

.cell-actions {
  position: relative;
  display: none;
  gap: 4px;
  align-items: center;
  padding: 1px 4px;
  font-size: 10px;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 3px;
}

.edit-cell:hover .cell-actions,
.node-container:hover .cell-actions {
  display: flex;
}

.cell-actions button {
  padding: 0 4px;
  color: #909399;
  cursor: pointer;
  background: none;
  border: none;
}

.cell-actions button:hover {
  color: #f56c6c;
}

.cell-span {
  color: #909399;
}

.readonly-value {
  width: 100%;
  min-height: 32px;
  padding: 6px 10px;
  font-size: 13px;
  line-height: 20px;
  color: #606266;
  background: #f5f7fa;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
}

.design-image {
  display: flex;
  align-items: center;
  min-height: 48px;
  padding: 6px 0;
}

.design-image__img {
  max-width: 100%;
}

.design-image__empty {
  width: 100%;
  padding: 12px;
  font-size: 12px;
  color: #909399;
  text-align: center;
  background: #f5f7fa;
  border: 1px dashed #e4e7ed;
  border-radius: 4px;
}

.design-button {
  display: flex;
  align-items: center;
  min-height: 32px;
  padding: 4px 0;
}

.design-table {
  padding: 8px;
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}

.design-table__head {
  display: flex;
  justify-content: space-between;
  margin-bottom: 8px;
}

.design-table__title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.design-table__hint {
  font-size: 10px;
  color: #909399;
}

.design-table__cols {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.design-table__col {
  padding: 2px 8px;
  font-size: 11px;
  color: #606266;
  background: #f2f3f5;
  border-radius: 3px;
}

.design-table__rows {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.design-table__row {
  height: 12px;
  background: #f2f3f5;
  border-radius: 3px;
}
</style>
