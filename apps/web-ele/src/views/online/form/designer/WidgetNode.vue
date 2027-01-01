<script lang="ts" setup>
import type {
  DataTableColumnConfig,
  DesignWidget,
  FormDesignDoc,
  TableCellPlacement,
} from './types';

import { computed, onBeforeUnmount, ref } from 'vue';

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
  mobileMode?: boolean;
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
  updateCell: [widget: DesignWidget, cell: TableCellPlacement];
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
  if (props.mobileMode) {
    const mobileSpan = Number(w.props?.mobileSpan);
    if (Number.isFinite(mobileSpan) && mobileSpan >= 1) {
      return Math.min(24, Math.round(mobileSpan));
    }
    // 移动端未单独配置栅格时默认满宽，避免沿用 PC 的 12/8 栅格被挤成半屏。
    return 24;
  }
  return Math.min(24, Math.max(1, Number(w.span) || 12));
}

const mobileHidden = computed(
  () => props.mobileMode === true && widget.value.props?.mobileHidden === true,
);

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

// ---- 表格容器：单元格拖拽移动 / 拖拽缩放 ----
const cellDragKey = ref<null | string>(null);
const cellDragOverKey = ref<null | string>(null);

interface ResizeState {
  key: string;
  startX: number;
  startY: number;
  cellW: number;
  cellH: number;
  startRowSpan: number;
  startColSpan: number;
  row: number;
  col: number;
  maxRowSpan: number;
  maxColSpan: number;
}

const resizeState = ref<null | ResizeState>(null);
let resizeMoveHandler: ((ev: PointerEvent) => void) | null = null;
let resizeUpHandler: ((ev: PointerEvent) => void) | null = null;

function clampNum(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function childCell(child: DesignWidget) {
  return cellByKey.value.get(child.key);
}

function findChildByKey(key: string) {
  return widget.value.children?.find((c) => c.key === key);
}

function clearDragState() {
  cellDragKey.value = null;
  cellDragOverKey.value = null;
}

function onCellDragStart(child: DesignWidget, event: DragEvent) {
  cellDragKey.value = child.key;
  cellDragOverKey.value = null;
  event.dataTransfer?.setData('text/plain', child.key);
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
}

function onCellDragEnd() {
  clearDragState();
}

function onCellDragOver(child: DesignWidget, event: DragEvent) {
  if (!cellDragKey.value || cellDragKey.value === child.key) return;
  event.preventDefault();
  event.stopPropagation();
  cellDragOverKey.value = child.key;
}

function onCellDragLeave(child: DesignWidget) {
  if (cellDragOverKey.value === child.key) cellDragOverKey.value = null;
}

function onCellDrop(targetChild: DesignWidget, event: DragEvent) {
  const fromKey =
    cellDragKey.value || event.dataTransfer?.getData('text/plain') || '';
  if (!fromKey) return;
  const source = findChildByKey(fromKey);
  if (!source) return;
  if (fromKey === targetChild.key) {
    clearDragState();
    return;
  }
  const targetCell = childCell(targetChild);
  const sourceCell = childCell(source);
  if (!targetCell || !sourceCell) return;
  event.preventDefault();
  event.stopPropagation();
  const layout = tableLayout.value;
  const rows = Math.max(1, layout?.rows ?? targetCell.row);
  const cols = Math.max(1, layout?.cols ?? targetCell.col);
  const rowSpan = clampNum(
    sourceCell.rowSpan,
    1,
    Math.max(1, rows - targetCell.row + 1),
  );
  const colSpan = clampNum(
    sourceCell.colSpan,
    1,
    Math.max(1, cols - targetCell.col + 1),
  );
  source.props = source.props || {};
  source.props.cell = {
    row: targetCell.row,
    col: targetCell.col,
    rowSpan,
    colSpan,
  };
  if (targetChild.props) delete targetChild.props.cell;
  emit('updateCell', source, source.props.cell);
  clearDragState();
}

function onGridDrop(event: DragEvent) {
  if (!cellDragKey.value) {
    onZoneDrop(event);
    return;
  }
  const source = findChildByKey(cellDragKey.value);
  const layout = tableLayout.value;
  if (!source || !layout) {
    clearDragState();
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  const gridEl = event.currentTarget as HTMLElement;
  const rect = gridEl.getBoundingClientRect();
  const rows = Math.max(1, layout.rows);
  const cols = Math.max(1, layout.cols);
  const col = clampNum(
    Math.floor((event.clientX - rect.left) / (rect.width / cols)) + 1,
    1,
    cols,
  );
  const row = clampNum(
    Math.floor((event.clientY - rect.top) / (rect.height / rows)) + 1,
    1,
    rows,
  );
  const sourceCell = childCell(source);
  const rowSpan = clampNum(
    sourceCell?.rowSpan ?? 1,
    1,
    Math.max(1, rows - row + 1),
  );
  const colSpan = clampNum(
    sourceCell?.colSpan ?? 1,
    1,
    Math.max(1, cols - col + 1),
  );
  source.props = source.props || {};
  source.props.cell = { row, col, rowSpan, colSpan };
  emit('updateCell', source, source.props.cell);
  clearDragState();
}

function onCellResizeStart(child: DesignWidget, event: PointerEvent) {
  const cell = childCell(child);
  const layout = tableLayout.value;
  if (!cell || !layout) return;
  const gridEl = (event.currentTarget as HTMLElement).closest(
    '.node-table-grid',
  ) as HTMLElement | null;
  const rect = gridEl?.getBoundingClientRect();
  const rows = Math.max(1, layout.rows);
  const cols = Math.max(1, layout.cols);
  const gap = layout.gap || 0;
  const cellW = rect ? Math.max(1, (rect.width - gap * (cols - 1)) / cols) : 1;
  const cellH = rect ? Math.max(1, (rect.height - gap * (rows - 1)) / rows) : 1;
  resizeState.value = {
    key: child.key,
    startX: event.clientX,
    startY: event.clientY,
    cellW,
    cellH,
    startRowSpan: cell.rowSpan,
    startColSpan: cell.colSpan,
    row: cell.row,
    col: cell.col,
    maxRowSpan: Math.max(1, rows - cell.row + 1),
    maxColSpan: Math.max(1, cols - cell.col + 1),
  };

  resizeMoveHandler = (ev: PointerEvent) => {
    const state = resizeState.value;
    if (!state) return;
    const dCol = Math.round((ev.clientX - state.startX) / state.cellW);
    const dRow = Math.round((ev.clientY - state.startY) / state.cellH);
    const colSpan = clampNum(state.startColSpan + dCol, 1, state.maxColSpan);
    const rowSpan = clampNum(state.startRowSpan + dRow, 1, state.maxRowSpan);
    const target = findChildByKey(state.key);
    if (!target) return;
    target.props = target.props || {};
    target.props.cell = {
      row: state.row,
      col: state.col,
      rowSpan,
      colSpan,
    };
    emit('updateCell', target, target.props.cell);
  };
  resizeUpHandler = () => cleanupResize();
  window.addEventListener('pointermove', resizeMoveHandler);
  window.addEventListener('pointerup', resizeUpHandler);
  window.addEventListener('pointercancel', resizeUpHandler);
}

function cleanupResize() {
  if (resizeMoveHandler) {
    window.removeEventListener('pointermove', resizeMoveHandler);
  }
  if (resizeUpHandler) {
    window.removeEventListener('pointerup', resizeUpHandler);
    window.removeEventListener('pointercancel', resizeUpHandler);
  }
  resizeMoveHandler = null;
  resizeUpHandler = null;
  resizeState.value = null;
}

onBeforeUnmount(cleanupResize);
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
      'is-mobile-hidden': mobileHidden,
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
    :class="{ 'is-selected': selected, 'is-mobile-hidden': mobileHidden }"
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
      @drop="onGridDrop"
    >
      <div
        v-for="child in widget.children"
        :key="child.key"
        class="node-table-cell"
        :class="{
          'is-cell-dragging': cellDragKey === child.key,
          'is-cell-drag-over':
            cellDragOverKey === child.key && cellDragKey !== child.key,
        }"
        :style="cellStyle(child)"
        @dragover="onCellDragOver(child, $event)"
        @dragleave="onCellDragLeave(child)"
        @drop="onCellDrop(child, $event)"
      >
        <button
          type="button"
          class="cell-drag-handle"
          title="拖拽移动单元格"
          aria-label="拖拽移动单元格"
          draggable="true"
          @dragstart.stop="onCellDragStart(child, $event)"
          @dragend.stop="onCellDragEnd"
          @click.stop
        >
          ⋮⋮
        </button>
        <button
          type="button"
          class="cell-resize-handle"
          title="拖拽调整跨度"
          aria-label="拖拽调整跨度"
          draggable="false"
          @pointerdown.stop.prevent="onCellResizeStart(child, $event)"
          @click.stop
        ></button>
        <WidgetNode
          :detail-mode="detailMode"
          :doc="doc"
          :mobile-mode="mobileMode"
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
          @update-cell="(w, c) => emit('updateCell', w, c)"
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
    :class="[
      `node-${kind}`,
      { 'is-selected': selected, 'is-mobile-hidden': mobileHidden },
    ]"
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
        :mobile-mode="mobileMode"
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
        @update-cell="(w, c) => emit('updateCell', w, c)"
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
    :class="{ 'is-selected': selected, 'is-mobile-hidden': mobileHidden }"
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
            :mobile-mode="mobileMode"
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
            @update-cell="(w, c) => emit('updateCell', w, c)"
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
    :class="{ 'is-selected': selected, 'is-mobile-hidden': mobileHidden }"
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
        :mobile-mode="mobileMode"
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
        @update-cell="(w, c) => emit('updateCell', w, c)"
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
  position: relative;
  min-width: 0;
}

.cell-drag-handle {
  position: absolute;
  top: 2px;
  left: 2px;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  font-size: 10px;
  line-height: 1;
  color: #909399;
  cursor: grab;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 3px;
  opacity: 0;
  transition: opacity 0.15s;
}

.node-table-cell:hover .cell-drag-handle {
  opacity: 0.8;
}

.cell-drag-handle:hover {
  color: #409eff;
  opacity: 1;
}

.cell-resize-handle {
  position: absolute;
  right: 2px;
  bottom: 2px;
  z-index: 2;
  width: 12px;
  height: 12px;
  cursor: nwse-resize;
  background: #fff;
  border: 1px solid #c0c4cc;
  border-right: 2px solid #409eff;
  border-bottom: 2px solid #409eff;
  border-radius: 2px;
  opacity: 0;
  transition: opacity 0.15s;
}

.node-table-cell:hover .cell-resize-handle {
  opacity: 1;
}

.node-table-cell.is-cell-dragging {
  opacity: 0.5;
}

.node-table-cell.is-cell-drag-over {
  outline: 2px dashed #409eff;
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

/* 移动端预览中标记「移动端隐藏」的控件：仍可选中编辑，但弱化展示 */
.is-mobile-hidden {
  outline: 1px dashed #f56c6c;
  outline-offset: 1px;
  opacity: 0.38;
  filter: grayscale(1);
}
</style>
