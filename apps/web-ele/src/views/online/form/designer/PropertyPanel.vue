<script lang="ts" setup>
/* eslint-disable vue/no-mutating-props -- 设计器属性面板沿用对传入 doc 的受控原地编辑，保存由父级统一序列化 */
import type {
  DataTableColumnConfig,
  DesignWidget,
  FormDesignDoc,
  RefConfig,
  TableCellPlacement,
  TableColumnDesign,
  WidgetKind,
} from './types';

import type {
  FormFieldModel,
  FormOperation,
  FormSubTable,
  OnlineDictVO,
} from '#/api/online/types';

import { computed, ref } from 'vue';

import {
  ElCollapse,
  ElCollapseItem,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElOption,
  ElRadioButton,
  ElRadioGroup,
  ElSelect,
  ElSwitch,
} from 'element-plus';

import { autoFillLabel } from '#/api/online/types';

import PresetPropsEditor from './PresetPropsEditor.vue';
import { hasPresetFields, isPresetKind, withPresetDefaults } from './presets';
import {
  FILTER_TYPE_OPTIONS,
  findWidgetParent,
  findWidgetRecursive,
  isContainerKind,
  isNonFieldKind,
  WIDGET_CATALOG,
} from './types';

const props = defineProps<{
  columns: FormFieldModel[];
  detailMode?: boolean;
  dicts: OnlineDictVO[];
  doc: FormDesignDoc;
  selection: { key?: string; kind: string };
  /** 当前表单已配置的子表（业务表格控件绑定用，只读选择） */
  subTables?: FormSubTable[];
}>();

/** 详情视图：编辑态属性置灰，结构/绑定仍可配置 */
const readonly = computed(() => Boolean(props.detailMode));

/** 表格操作按钮：类型与橙单 operation.type 对齐。 */
const OPERATION_TYPES = [
  { label: '新建（顶部）', value: 0, row: false, name: '新建' },
  { label: '编辑（行）', value: 1, row: true, name: '编辑' },
  { label: '删除（行）', value: 2, row: true, name: '删除' },
  { label: '批量删除（顶部）', value: 10, row: false, name: '批量删除' },
  { label: '详情（行）', value: 20, row: true, name: '详情' },
  { label: '导出（顶部）', value: 3, row: false, name: '导出' },
  { label: '导入（顶部）', value: 4, row: false, name: '导入' },
  { label: '提交流程（顶部）', value: 32, row: false, name: '提交流程' },
] as const;

const REF_WIDGETS = new Set(['refMulti', 'refSelect', 'refTree']);

const isQuery = computed(() => [1, 2].includes(props.doc.viewType));

const widget = computed<DesignWidget | undefined>(() =>
  props.selection.kind === 'condition'
    ? findWidgetRecursive(props.doc.widgetList, props.selection.key)
    : undefined,
);

/** 当前选中节点是否为布局容器 / 展示组件 */
const isContainer = computed(() =>
  widget.value ? isContainerKind(widget.value.widgetType) : false,
);

/** 当前控件绑定的字段模型（用于展示自动填充等只读信息） */
const widgetModel = computed<FormFieldModel | undefined>(() =>
  props.columns.find(
    (c) =>
      c.fieldKey === widget.value?.field || c.column === widget.value?.column,
  ),
);

const isRefWidget = computed(() =>
  widget.value ? REF_WIDGETS.has(widget.value.widgetType) : false,
);

/** 纯展示/动作类控件（image/button/dataTable 等），走独立属性面板分支 */
const isDisplayWidget = computed(() =>
  widget.value ? isNonFieldKind(widget.value.widgetType) : false,
);

const subTableOptions = computed(() =>
  (props.subTables || []).map((s) => ({
    label: `${s.title}${s.tableName ? `（${s.tableName}）` : ''}`,
    value: s.edgeId,
  })),
);

/** 当前绑定的子表（业务表格控件只读列清单）。 */
const boundSubTable = computed(() =>
  (props.subTables || []).find(
    (s) => s.edgeId === widget.value?.props?.subTableKey,
  ),
);

/** 当前选中节点的直接父节点（递归，根层节点无父级）。 */
const parentWidget = computed(() =>
  widget.value
    ? findWidgetParent(props.doc.widgetList, widget.value.key)
    : undefined,
);
/** 直接父节点是否为表格容器。 */
const parentIsTableContainer = computed(
  () => parentWidget.value?.widgetType === 'tableContainer',
);

function parentBound(
  raw: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const n = Number(raw);
  return Number.isFinite(n)
    ? Math.min(max, Math.max(min, Math.round(n)))
    : fallback;
}
const parentRows = computed(() =>
  parentBound(parentWidget.value?.props?.tableRows, 1, 12, 2),
);
const parentCols = computed(() =>
  parentBound(parentWidget.value?.props?.tableCols, 1, 8, 2),
);

/** 子项在表格容器中的单元格定位（缺省回退 1,1,1,1）。 */
const cellPlacement = computed<TableCellPlacement>(() => {
  const raw = widget.value?.props?.cell as
    | Partial<TableCellPlacement>
    | undefined;
  const num = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 1;
  };
  return {
    row: num(raw?.row),
    col: num(raw?.col),
    rowSpan: num(raw?.rowSpan),
    colSpan: num(raw?.colSpan),
  };
});

/** 修改单元格定位：夹紧到父容器范围，span 不超出剩余边界。 */
function updateCellPlacement(patch: Partial<TableCellPlacement>) {
  const w = widget.value;
  if (!w) return;
  const next = { ...cellPlacement.value, ...patch };
  next.row = Math.max(1, Math.min(next.row, parentRows.value));
  next.col = Math.max(1, Math.min(next.col, parentCols.value));
  next.rowSpan = Math.max(
    1,
    Math.min(next.rowSpan, parentRows.value - next.row + 1),
  );
  next.colSpan = Math.max(
    1,
    Math.min(next.colSpan, parentCols.value - next.col + 1),
  );
  w.props.cell = next;
}

/** 清空显式定位，回到自动布局。 */
function resetCellPlacement() {
  if (widget.value) delete widget.value.props.cell;
}

interface DataTableColDraft {
  fieldKey: string;
  sourceLabel: string;
  label: string;
  width: number | undefined;
  widthUnit: '%' | 'px';
  align: '' | 'center' | 'left' | 'right';
  visible: boolean;
  editable: boolean;
  custom: boolean;
}

/** 业务表格列草稿：按完整列清单的最终顺序回显（含隐藏列/自定义列），不直接回写。 */
const colDrafts = computed<DataTableColDraft[]>(() => {
  const all = boundSubTable.value?.columns ?? [];
  const cfgs = Array.isArray(widget.value?.props?.columns)
    ? (widget.value.props.columns as DataTableColumnConfig[])
    : [];
  const byKey = new Map(
    all.map((col) => [String(col.fieldKey || col.key || ''), col]),
  );
  const byField = new Map(cfgs.map((c) => [c.fieldKey, c]));
  const complete = widget.value?.props?.columnsComplete === true;
  const order: string[] = [];
  const seen = new Set<string>();
  for (const cfg of cfgs) {
    if (!cfg?.fieldKey || seen.has(cfg.fieldKey)) continue;
    const col = byKey.get(cfg.fieldKey);
    if (!col && !cfg.custom) continue;
    seen.add(cfg.fieldKey);
    order.push(cfg.fieldKey);
  }
  if (!complete) {
    for (const col of all) {
      const fieldKey = String(col.fieldKey || col.key || '');
      if (!seen.has(fieldKey)) {
        seen.add(fieldKey);
        order.push(fieldKey);
      }
    }
  }
  return order.map((fieldKey) => {
    const col = byKey.get(fieldKey);
    const cfg = byField.get(fieldKey);
    return {
      fieldKey,
      sourceLabel: cfg?.custom ? '自定义列' : col?.label || fieldKey,
      label: cfg?.label ?? col?.label ?? fieldKey,
      width:
        typeof cfg?.width === 'number' && cfg.width > 0 ? cfg.width : undefined,
      widthUnit: cfg?.widthUnit === '%' ? '%' : 'px',
      align: cfg?.align || '',
      visible: cfg ? cfg.visible !== false : true,
      editable: Boolean(cfg?.editable),
      custom: Boolean(cfg?.custom),
    };
  });
});

/**
 * 确保 `props.columns` 为当前列清单：保留子表有效列与自定义列的已有配置及其顺序，
 * 丢弃旧子表遗留项；未接管列清单时按子表顺序补齐缺失列（默认可见），并标记 columnsComplete。
 */
function ensureFullColumns(): DataTableColumnConfig[] {
  const w = widget.value;
  if (!w) return [];
  const all = boundSubTable.value?.columns ?? [];
  const validKeys = new Set(
    all.map((col) => String(col.fieldKey || col.key || '')),
  );
  const existing = Array.isArray(w.props.columns)
    ? (w.props.columns as DataTableColumnConfig[])
    : [];
  const complete = w.props?.columnsComplete === true;
  const next: DataTableColumnConfig[] = [];
  const seen = new Set<string>();
  for (const cfg of existing) {
    if (!cfg?.fieldKey || seen.has(cfg.fieldKey)) continue;
    if (!validKeys.has(cfg.fieldKey) && !cfg.custom) continue;
    seen.add(cfg.fieldKey);
    next.push(cfg);
  }
  // columnsComplete 表示用户已接管列清单：不再自动补回被删除的子表列。
  if (!complete) {
    for (const col of all) {
      const fieldKey = String(col.fieldKey || col.key || '');
      if (!seen.has(fieldKey)) {
        seen.add(fieldKey);
        next.push({ fieldKey, visible: true });
      }
    }
  }
  w.props.columns = next;
  w.props.columnsComplete = true;
  return next;
}

function ensureColumnCfg(fieldKey: string): DataTableColumnConfig | undefined {
  const list = ensureFullColumns();
  let cfg = list.find((c) => c.fieldKey === fieldKey);
  if (!cfg) {
    cfg = { fieldKey, visible: true };
    list.push(cfg);
  }
  return cfg;
}

/** 单点修改某列配置（经显式 patch 写入 props.columns，避免 computed 内部直改）。 */
function patchColumn(fieldKey: string, patch: Partial<DataTableColumnConfig>) {
  const cfg = ensureColumnCfg(fieldKey);
  if (cfg) Object.assign(cfg, patch);
}

/** 上移/下移：交换相邻项顺序并整体写回 props.columns 数组顺序。 */
function moveColumn(index: number, delta: number) {
  const list = ensureFullColumns();
  const to = index + delta;
  if (to < 0 || to >= list.length) return;
  const [item] = list.splice(index, 1);
  if (item) list.splice(to, 0, item);
}

/** 恢复默认：清空自定义列配置与旧版展示列选择。 */
function resetDataTableColumns() {
  const w = widget.value;
  if (!w) return;
  delete w.props.columns;
  delete w.props.columnsComplete;
  w.props.columnKeys = [];
}

/** 从列配置中删除指定列（允许删到空数组）。 */
function removeColumn(fieldKey: string) {
  const list = ensureFullColumns();
  const filtered = list.filter((c) => c.fieldKey !== fieldKey);
  const w = widget.value;
  if (!w) return;
  w.props.columns = filtered;
  w.props.columnsComplete = true;
}

/** 待添加的子表列（当前草稿中尚未出现的项）。 */
const addableSubColumns = computed(() => {
  const all = boundSubTable.value?.columns ?? [];
  const existing = new Set(colDrafts.value.map((d) => d.fieldKey));
  return all.filter(
    (col) => !existing.has(String(col.fieldKey || col.key || '')),
  );
});

/** 列添加草稿（非持久化）：选择子表列 / 自定义列 key 与标题。 */
const columnAddKey = ref('');
const columnCustomKey = ref('');
const columnCustomLabel = ref('');

/** 添加一个子表列到列配置末尾。 */
function addSubColumn(fieldKey: string) {
  if (!fieldKey) return;
  const list = ensureFullColumns();
  if (list.some((c) => c.fieldKey === fieldKey)) return;
  list.push({ fieldKey, visible: true });
  columnAddKey.value = '';
}

/** 添加一个自定义列（字段 key 不要求存在于绑定子表列中）。 */
function addCustomColumn() {
  const key = columnCustomKey.value.trim();
  let label = columnCustomLabel.value.trim();
  if (!key) return;
  if (!label) label = key;
  const duplicated = colDrafts.value.some(
    (d) => d.fieldKey === key || d.label === label,
  );
  if (duplicated) return;
  const list = ensureFullColumns();
  list.push({
    fieldKey: key,
    label,
    visible: true,
    custom: true,
    editable: false,
  });
  columnCustomKey.value = '';
  columnCustomLabel.value = '';
}

/** 列拖拽排序状态。 */
const colDragIndex = ref<null | number>(null);
const colDragOverIndex = ref<null | number>(null);

function resetColDrag() {
  colDragIndex.value = null;
  colDragOverIndex.value = null;
}

function onColDragStart(index: number, e: DragEvent) {
  colDragIndex.value = index;
  e.dataTransfer?.setData('text/plain', String(index));
  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
}

function onColDragOver(index: number, e: DragEvent) {
  e.preventDefault();
  if (e.dataTransfer) e.dataTransfer.dropEffect = 'move';
  colDragOverIndex.value = index;
}

function onColDragLeave(index: number) {
  if (colDragOverIndex.value === index) colDragOverIndex.value = null;
}

function onColDrop(index: number, e: DragEvent) {
  e.preventDefault();
  const from =
    colDragIndex.value ??
    Number(e.dataTransfer?.getData('text/plain') ?? Number.NaN);
  if (Number.isNaN(from) || from === index || from < 0) {
    resetColDrag();
    return;
  }
  const list = ensureFullColumns();
  if (from >= list.length) {
    resetColDrag();
    return;
  }
  const [item] = list.splice(from, 1);
  if (item) {
    const target = Math.max(0, Math.min(index, list.length));
    list.splice(target, 0, item);
  }
  resetColDrag();
}

function onColDragEnd() {
  resetColDrag();
}

/** 列宽单位上限：px 最大 600，% 最大 100。 */
const WIDTH_UNIT_MAX: Record<'%' | 'px', number> = { px: 600, '%': 100 };

/** 切换列宽单位：当前宽度超过新单位上限时夹紧，宽度为空保持空。 */
function patchColumnUnit(
  fieldKey: string,
  unit: '%' | 'px',
  currentWidth: number | undefined,
) {
  const max = WIDTH_UNIT_MAX[unit];
  const width =
    currentWidth === undefined ? undefined : Math.min(currentWidth, max);
  patchColumn(fieldKey, { width, widthUnit: unit });
}

/** 引用配置（挂在 widget.props.refConfig，缺失时惰性创建） */
function refConfig(): RefConfig {
  const w = widget.value;
  if (!w) return {};
  if (!w.props.refConfig || typeof w.props.refConfig !== 'object') {
    w.props.refConfig = {};
  }
  return w.props.refConfig as RefConfig;
}

const autoFillText = computed(() => {
  const code = widget.value?.autoFill || widgetModel.value?.autoFill;
  return autoFillLabel(code);
});
const column = computed<TableColumnDesign | undefined>(() =>
  props.selection.kind === 'column'
    ? props.doc.table.columns.find((c) => c.key === props.selection.key)
    : undefined,
);

const mobileHidden = computed(() => widget.value?.props?.mobileHidden === true);
function setMobileHidden(value: boolean) {
  const w = widget.value;
  if (!w) return;
  w.props = w.props || {};
  if (value) w.props.mobileHidden = true;
  else delete w.props.mobileHidden;
}

const widgetKinds = computed(() => {
  const seen = new Set<string>();
  return WIDGET_CATALOG.filter((item) => {
    if (seen.has(item.kind)) return false;
    seen.add(item.kind);
    // 字段控件的类型切换不提供容器/展示组件
    return !item.layout;
  });
});

const fieldOptions = computed(() =>
  props.columns.map((c) => ({
    label: `${c.label || c.fieldKey}（${c.fieldKey}）`,
    value: c.fieldKey,
  })),
);

const dictOptions = computed(() =>
  props.dicts.map((d) => ({
    label: `${d.dictName}（${d.dictCode}）`,
    value: d.dictCode,
  })),
);

const columnOptions = computed(() =>
  props.doc.table.columns.map((c) => ({ label: c.label, value: c.field })),
);

function applyField(field: string) {
  if (!widget.value) return;
  const model = props.columns.find(
    (c) => c.fieldKey === field || c.column === field,
  );
  widget.value.field = field;
  widget.value.column = model?.column || field;
  if (model) {
    widget.value.label = model.label || field;
    if (model.dictCode) {
      widget.value.dictCode = model.dictCode;
      if (['dictSelect', 'input', 'select'].includes(widget.value.widgetType)) {
        widget.value.widgetType = 'dictSelect';
      }
    }
  }
}

function applyWidgetType(kind: WidgetKind) {
  if (!widget.value) return;
  widget.value.widgetType = kind;
  if (kind === 'dateRange' || kind === 'numberRange')
    widget.value.filterType = 3;
  else if (kind === 'input' || kind === 'textarea') widget.value.filterType = 2;
  else widget.value.filterType = 1;
  if (kind === 'dateRange' && !widget.value.props.rangeType) {
    widget.value.props.rangeType = 'daterange';
  }
  if (isPresetKind(kind)) {
    widget.value.props = withPresetDefaults(kind, widget.value.props);
  }
}

function onDictChange(code?: string) {
  if (!widget.value) return;
  const w = widget.value;
  if (code) {
    // 绑定字典后默认切换成下拉，避免出现“有字典却还是文本框”的割裂配置。
    if (
      !w.widgetType ||
      ['dictSelect', 'input', 'select'].includes(w.widgetType)
    ) {
      w.widgetType = w.props?.tree ? 'tree' : 'select';
    }
    if (w.filterType === 2 || w.filterType === 3) {
      w.filterType = w.dictMultiple ? 4 : 1;
    }
  } else if (w.widgetType === 'dictSelect') {
    w.widgetType = 'input';
  }
}

function setLayout(layout: 'flat' | 'tree') {
  props.doc.layout = layout;
  props.doc.leftTree.enabled = layout === 'tree';
}

function onLayoutChange(value: any) {
  setLayout(value === 'tree' ? 'tree' : 'flat');
}

function onMultipleChange(value: any) {
  if (!widget.value) return;
  widget.value.dictMultiple = Boolean(value);
  if (value) widget.value.filterType = 4;
}

/** 过滤方式与控件形态保持一致，避免「区间过滤」配了单个日期这种运行时对不上的组合。 */
function onFilterTypeChange(value: number) {
  if (!widget.value) return;
  if (value === 3) {
    if (widget.value.widgetType === 'date')
      widget.value.widgetType = 'dateRange';
    if (widget.value.widgetType === 'number')
      widget.value.widgetType = 'numberRange';
    if (
      widget.value.widgetType === 'dateRange' &&
      !widget.value.props.rangeType
    ) {
      widget.value.props.rangeType = 'daterange';
    }
  } else if (widget.value.widgetType === 'dateRange') {
    widget.value.widgetType = 'date';
  } else if (widget.value.widgetType === 'numberRange') {
    widget.value.widgetType = 'number';
  }
  if (
    value === 4 &&
    (widget.value.widgetType === 'select' ||
      widget.value.widgetType === 'dictSelect')
  ) {
    widget.value.dictMultiple = true;
  }
}

function updateOptions(text: string) {
  if (!widget.value) return;
  try {
    widget.value.options = JSON.parse(text || '[]');
  } catch {
    // 非法 JSON 不写回，等用户继续编辑
  }
}

function syncTablePageSizes(text: string) {
  props.doc.table.pageSizes = text
    .split(/[,，\s]+/)
    .map(Number)
    .filter((n) => Number.isFinite(n) && n > 0);
}

function pageSizesText() {
  return props.doc.table.pageSizes.join(', ');
}

function updatePageSizes(value: string) {
  syncTablePageSizes(value);
}

let opSeed = 0;
function addTableOp() {
  opSeed += 1;
  const existing = new Set(props.doc.table.operationList.map((o) => o.type));
  const def =
    OPERATION_TYPES.find((t) => !existing.has(t.value)) || OPERATION_TYPES[0];
  const op: FormOperation = {
    type: def.value,
    name: def.name,
    rowOperation: def.row,
    enabled: true,
    btnType: def.value === 2 ? 'danger' : 'primary',
    showOrder: props.doc.table.operationList.length + opSeed,
  };
  props.doc.table.operationList.push(op);
}

function changeOpType(op: FormOperation, type: number) {
  const def = OPERATION_TYPES.find((t) => t.value === type);
  if (!def) return;
  op.type = type;
  op.rowOperation = def.row;
  op.name = def.name;
  op.btnType = type === 2 ? 'danger' : 'primary';
}

function moveTableOp(index: number, delta: number) {
  const list = props.doc.table.operationList;
  const to = index + delta;
  if (to < 0 || to >= list.length) return;
  const [item] = list.splice(index, 1);
  if (item) list.splice(to, 0, item);
}

function removeTableOp(index: number) {
  props.doc.table.operationList.splice(index, 1);
}
</script>

<template>
  <!-- eslint-disable vue/no-mutating-props -- 设计器属性面板沿用对传入 doc 的受控原地编辑，保存由父级统一序列化 -->
  <div class="property-panel">
    <!-- 表格容器子控件：单元格布局（字段控件 / 子容器选中均可见） -->
    <div v-if="widget && parentIsTableContainer" class="cell-layout">
      <div class="block-title">单元格布局</div>
      <ElForm label-position="top" size="small" class="prop-form">
        <div class="cell-layout-row">
          <ElFormItem :label="`行（1..${parentRows}）`">
            <ElInputNumber
              :model-value="cellPlacement.row"
              :min="1"
              :max="parentRows"
              controls-position="right"
              class="w-full"
              @update:model-value="
                (v: number | undefined) =>
                  updateCellPlacement({ row: Number(v) || 1 })
              "
            />
          </ElFormItem>
          <ElFormItem :label="`列（1..${parentCols}）`">
            <ElInputNumber
              :model-value="cellPlacement.col"
              :min="1"
              :max="parentCols"
              controls-position="right"
              class="w-full"
              @update:model-value="
                (v: number | undefined) =>
                  updateCellPlacement({ col: Number(v) || 1 })
              "
            />
          </ElFormItem>
        </div>
        <div class="cell-layout-row">
          <ElFormItem label="跨行">
            <ElInputNumber
              :model-value="cellPlacement.rowSpan"
              :min="1"
              :max="parentRows - cellPlacement.row + 1"
              controls-position="right"
              class="w-full"
              @update:model-value="
                (v: number | undefined) =>
                  updateCellPlacement({ rowSpan: Number(v) || 1 })
              "
            />
          </ElFormItem>
          <ElFormItem label="跨列">
            <ElInputNumber
              :model-value="cellPlacement.colSpan"
              :min="1"
              :max="parentCols - cellPlacement.col + 1"
              controls-position="right"
              class="w-full"
              @update:model-value="
                (v: number | undefined) =>
                  updateCellPlacement({ colSpan: Number(v) || 1 })
              "
            />
          </ElFormItem>
        </div>
        <button type="button" class="mini-btn" @click="resetCellPlacement">
          自动布局
        </button>
      </ElForm>
    </div>

    <!-- 移动端适配（编辑/详情页控件通用） -->
    <div v-if="widget && !isQuery" class="mobile-layout">
      <div class="block-title">移动端适配</div>
      <ElForm label-position="top" size="small" class="prop-form">
        <div class="switch-row">
          <span>移动端隐藏</span>
          <ElSwitch
            :model-value="mobileHidden"
            size="small"
            @update:model-value="(v) => setMobileHidden(Boolean(v))"
          />
        </div>
        <div class="field-tip">
          移动端画布按手机宽度预览，字段默认占满整行；开启隐藏后运行期窄屏（≤768px）不展示。
        </div>
      </ElForm>
    </div>

    <!-- 布局容器 / 展示组件 -->
    <template v-if="widget && isContainer">
      <div class="panel-head">
        <span class="panel-type">容器组件</span>
        <span class="panel-title">{{ widget.label }}</span>
      </div>
      <div v-if="readonly" class="panel-readonly-tip">
        详情页为只读预览：容器布局与展示属性可配置
      </div>
      <ElForm label-position="top" size="small" class="prop-form">
        <ElFormItem label="显示名称">
          <ElInput v-model="widget.label" />
        </ElFormItem>
        <ElFormItem label="变量名">
          <ElInput
            v-model="widget.variableName"
            placeholder="可选，脚本中引用"
          />
        </ElFormItem>
        <ElFormItem label="栅格宽度（1-24）">
          <ElInputNumber
            v-model="widget.span"
            :min="1"
            :max="24"
            controls-position="right"
            class="w-full"
          />
        </ElFormItem>

        <template v-if="widget.widgetType === 'tableContainer'">
          <ElFormItem label="行数（1-12）">
            <ElInputNumber
              v-model="widget.props.tableRows"
              :min="1"
              :max="12"
              controls-position="right"
              class="w-full"
            />
          </ElFormItem>
          <ElFormItem label="列数（1-8）">
            <ElInputNumber
              v-model="widget.props.tableCols"
              :min="1"
              :max="8"
              controls-position="right"
              class="w-full"
            />
          </ElFormItem>
          <ElFormItem label="单元格间距（0-32px）">
            <ElInputNumber
              v-model="widget.props.cellGap"
              :min="0"
              :max="32"
              controls-position="right"
              class="w-full"
            />
          </ElFormItem>
        </template>

        <template v-if="widget.widgetType === 'card'">
          <div class="switch-row">
            <span>显示边框</span>
            <ElSwitch v-model="widget.props.bordered" size="small" />
          </div>
          <ElFormItem label="悬浮阴影">
            <ElSelect v-model="widget.props.shadow">
              <ElOption label="无" value="never" />
              <ElOption label="悬浮显示" value="hover" />
              <ElOption label="总是显示" value="always" />
            </ElSelect>
          </ElFormItem>
        </template>

        <template v-if="widget.widgetType === 'collapse'">
          <div class="switch-row">
            <span>手风琴模式（同时只展开一个面板）</span>
            <ElSwitch v-model="widget.props.accordion" size="small" />
          </div>
        </template>

        <template v-if="widget.widgetType === 'title'">
          <div class="switch-row">
            <span>显示侧边色条</span>
            <ElSwitch v-model="widget.props.showBar" size="small" />
          </div>
          <ElFormItem label="背景色">
            <ElInput v-model="widget.props.bgColor" type="color" />
          </ElFormItem>
          <ElFormItem label="文字颜色">
            <ElInput v-model="widget.props.textColor" type="color" />
          </ElFormItem>
          <ElFormItem label="字号">
            <ElInputNumber
              v-model="widget.props.fontSize"
              :min="12"
              :max="24"
              controls-position="right"
              class="w-full"
            />
          </ElFormItem>
        </template>

        <div class="field-tip">
          容器内部可继续拖入字段或子容器；标签页、折叠面板的每个面板本身是一个分组块。
        </div>
      </ElForm>
    </template>

    <!-- 纯展示 / 动作控件（image / button / dataTable） -->
    <template v-else-if="widget && isDisplayWidget">
      <div class="panel-head">
        <span class="panel-type">展示组件</span>
        <span class="panel-title">{{ widget.label }}</span>
      </div>
      <ElForm label-position="top" size="small" class="prop-form">
        <ElFormItem v-if="isPresetKind(widget.widgetType)" label="组件名称">
          <ElInput v-model="widget.label" />
        </ElFormItem>
        <ElFormItem v-if="widget.widgetType === 'image'" label="图片地址">
          <ElInput
            v-model="widget.props.url"
            placeholder="https://... 或上传后返回的地址"
          />
        </ElFormItem>
        <template v-if="widget.widgetType === 'image'">
          <ElFormItem label="宽度">
            <ElInput
              v-model="widget.props.width"
              placeholder="如 100% / 240px"
            />
          </ElFormItem>
          <ElFormItem label="高度">
            <ElInput v-model="widget.props.height" placeholder="如 160px" />
          </ElFormItem>
          <ElFormItem label="圆角（px）">
            <ElInputNumber
              v-model="widget.props.round"
              :min="0"
              :max="48"
              controls-position="right"
              class="w-full"
            />
          </ElFormItem>
        </template>

        <template v-if="widget.widgetType === 'button'">
          <ElFormItem label="按钮文案">
            <ElInput v-model="widget.props.text" placeholder="按钮显示文字" />
          </ElFormItem>
          <ElFormItem label="按钮类型">
            <ElSelect v-model="widget.props.btnType">
              <ElOption label="主要" value="primary" />
              <ElOption label="默认" value="default" />
              <ElOption label="成功" value="success" />
              <ElOption label="警告" value="warning" />
              <ElOption label="危险" value="danger" />
              <ElOption label="信息" value="info" />
            </ElSelect>
          </ElFormItem>
          <div class="switch-row">
            <span>禁用状态</span>
            <ElSwitch v-model="widget.props.disabled" size="small" />
          </div>
          <div class="field-tip">
            按钮点击仅触发已配置的「点击」事件脚本；不内置跳转或危险操作。
          </div>
        </template>

        <template v-if="widget.widgetType === 'dataTable'">
          <ElFormItem label="表格标题">
            <ElInput v-model="widget.props.title" placeholder="表格标题" />
          </ElFormItem>
          <ElFormItem label="绑定子表">
            <ElSelect
              v-model="widget.props.subTableKey"
              clearable
              filterable
              placeholder="选择当前表单已配置的子表"
            >
              <ElOption
                v-for="opt in subTableOptions"
                :key="opt.value"
                :label="opt.label"
                :value="opt.value"
              />
            </ElSelect>
          </ElFormItem>

          <template v-if="boundSubTable">
            <ElFormItem label="展示列（旧版快捷选择）">
              <ElSelect
                v-model="widget.props.columnKeys"
                collapse-tags
                collapse-tags-tooltip
                filterable
                multiple
                placeholder="默认展示全部列，可勾选要展示的列"
              >
                <ElOption
                  v-for="col in boundSubTable.columns"
                  :key="col.fieldKey || col.key"
                  :label="col.label || col.fieldKey || col.key"
                  :value="col.fieldKey || col.key || ''"
                />
              </ElSelect>
              <div class="field-tip">
                配置了下方「列配置」后以列配置为准；此处仅作兼容快速勾选。
              </div>
            </ElFormItem>
          </template>

          <div class="dt-col-head">
            <span>列配置</span>
            <button
              type="button"
              class="mini-btn"
              @click="resetDataTableColumns"
            >
              恢复默认
            </button>
          </div>
          <div
            v-for="(draft, index) in colDrafts"
            :key="draft.fieldKey"
            class="dt-col-row"
            :class="{
              'is-dragging': colDragIndex === index,
              'is-drag-over':
                colDragOverIndex === index && colDragIndex !== index,
            }"
            @dragover="onColDragOver(index, $event)"
            @dragleave="onColDragLeave(index)"
            @drop="onColDrop(index, $event)"
          >
            <div class="dt-col-row__title">
              <span
                class="dt-col-drag-handle"
                title="拖拽排序"
                aria-label="拖拽排序"
                draggable="true"
                @dragstart="onColDragStart(index, $event)"
                @dragend="onColDragEnd"
              >
                ⋮⋮
              </span>
              <span class="dt-col-reorder">
                <button
                  type="button"
                  class="op-icon"
                  :disabled="index === 0"
                  title="上移"
                  aria-label="上移"
                  @click="moveColumn(index, -1)"
                >
                  ↑
                </button>
                <button
                  type="button"
                  class="op-icon"
                  :disabled="index === colDrafts.length - 1"
                  title="下移"
                  aria-label="下移"
                  @click="moveColumn(index, 1)"
                >
                  ↓
                </button>
              </span>
              <ElSwitch
                :model-value="draft.visible"
                size="small"
                @change="
                  (v: string | number | boolean) =>
                    patchColumn(draft.fieldKey, { visible: Boolean(v) })
                "
              />
              <span>{{ draft.sourceLabel }}</span>
              <span v-if="draft.custom" class="dt-col-custom-tag">自定义</span>
              <span class="dt-col-edit">
                <ElSwitch
                  :model-value="draft.editable"
                  size="small"
                  @change="
                    (v: string | number | boolean) =>
                      patchColumn(draft.fieldKey, { editable: Boolean(v) })
                  "
                />
                可编辑
              </span>
              <button
                type="button"
                class="op-icon danger"
                title="删除列"
                aria-label="删除列"
                @click.stop="removeColumn(draft.fieldKey)"
              >
                ×
              </button>
            </div>
            <div class="dt-col-row__fields">
              <ElInput
                :model-value="draft.label"
                placeholder="列标题"
                @update:model-value="
                  (v: string) => patchColumn(draft.fieldKey, { label: v })
                "
              />
              <ElInputNumber
                :model-value="draft.width"
                :min="0"
                :max="draft.widthUnit === '%' ? 100 : 600"
                controls-position="right"
                placeholder="宽"
                class="dt-col-width"
                @update:model-value="
                  (v: number | undefined) =>
                    patchColumn(draft.fieldKey, {
                      width:
                        v === undefined || v === null ? undefined : Number(v),
                    })
                "
              />
              <ElSelect
                :model-value="draft.widthUnit"
                class="dt-col-unit"
                @update:model-value="
                  (v: string | number | boolean) =>
                    patchColumnUnit(
                      draft.fieldKey,
                      v === '%' ? '%' : 'px',
                      draft.width,
                    )
                "
              >
                <ElOption label="px" value="px" />
                <ElOption label="%" value="%" />
              </ElSelect>
              <ElSelect
                :model-value="draft.align"
                @update:model-value="
                  (v: string | number | boolean) =>
                    patchColumn(draft.fieldKey, {
                      align: String(v || '') as any,
                    })
                "
              >
                <ElOption label="默认" value="" />
                <ElOption label="左" value="left" />
                <ElOption label="中" value="center" />
                <ElOption label="右" value="right" />
              </ElSelect>
            </div>
          </div>
          <div
            v-if="!colDrafts.length && widget.props?.columnsComplete === true"
            class="field-tip"
          >
            已删除全部列，可继续添加子表列或自定义列
          </div>
          <div v-else-if="!colDrafts.length" class="field-tip">
            未绑定子表时运行时仅展示结构占位；绑定后可配置列标题、列宽、对齐与显隐。
          </div>

          <div class="dt-col-add">
            <div v-if="boundSubTable" class="dt-col-add__row">
              <ElSelect
                v-model="columnAddKey"
                filterable
                placeholder="选择子表列"
                class="dt-col-add__select"
              >
                <ElOption
                  v-for="col in addableSubColumns"
                  :key="col.fieldKey || col.key"
                  :label="col.label || col.fieldKey || col.key"
                  :value="col.fieldKey || col.key || ''"
                />
              </ElSelect>
              <button
                type="button"
                class="mini-btn"
                @click="addSubColumn(columnAddKey)"
              >
                添加
              </button>
            </div>
            <div class="dt-col-add__row">
              <ElInput v-model="columnCustomKey" placeholder="字段 key" />
              <ElInput v-model="columnCustomLabel" placeholder="列标题" />
              <button type="button" class="mini-btn" @click="addCustomColumn">
                添加自定义列
              </button>
            </div>
          </div>
        </template>
      </ElForm>
      <PresetPropsEditor
        v-if="isPresetKind(widget.widgetType)"
        :disabled="readonly"
        :widget="widget"
      />
    </template>

    <!-- 查询条件 -->
    <template v-else-if="widget">
      <div class="panel-head">
        <span class="panel-type">{{ readonly ? '详情字段' : '查询条件' }}</span>
        <span class="panel-title">{{ widget.label || widget.field }}</span>
      </div>
      <div v-if="readonly" class="panel-readonly-tip">
        详情页为只读预览：占位、必填、默认值等编辑行为属性已置灰，字段绑定与展示仍可配置
      </div>

      <ElCollapse
        :model-value="
          hasPresetFields(widget.widgetType)
            ? ['basic', 'query', 'data', 'preset']
            : ['basic', 'query', 'data']
        "
      >
        <ElCollapseItem name="basic" title="基础属性">
          <ElForm label-position="top" size="small" class="prop-form">
            <ElFormItem label="显示名称">
              <ElInput v-model="widget.label" />
            </ElFormItem>
            <ElFormItem label="绑定字段">
              <ElSelect
                :model-value="widget.field"
                filterable
                placeholder="选择数据列"
                @change="applyField"
              >
                <ElOption
                  v-for="opt in fieldOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </ElSelect>
            </ElFormItem>
            <ElFormItem label="控件类型">
              <ElSelect
                :model-value="widget.widgetType"
                @change="applyWidgetType"
              >
                <ElOption
                  v-for="item in widgetKinds"
                  :key="item.kind"
                  :label="item.label"
                  :value="item.kind"
                />
              </ElSelect>
            </ElFormItem>
            <ElFormItem label="占位提示">
              <ElInput
                v-model="widget.placeholder"
                :disabled="readonly"
                placeholder="请输入/请选择"
              />
            </ElFormItem>
            <div class="switch-row">
              <span>必填标记</span>
              <ElSwitch
                v-model="widget.required"
                :disabled="readonly"
                size="small"
              />
            </div>
            <div class="switch-row">
              <span>默认展示</span>
              <ElSwitch v-model="widget.visible" size="small" />
            </div>
            <div class="switch-row">
              <span>折叠到「更多条件」</span>
              <ElSwitch
                v-model="widget.advanced"
                :disabled="readonly"
                size="small"
              />
            </div>
            <ElFormItem v-if="autoFillText" label="自动填充">
              <div class="field-tip">
                该字段由后端按「{{
                  autoFillText
                }}」自动填充，运行期不可手工覆盖。
              </div>
            </ElFormItem>
          </ElForm>
        </ElCollapseItem>

        <ElCollapseItem v-if="isQuery" name="query" title="查询行为">
          <ElForm label-position="top" size="small" class="prop-form">
            <ElFormItem label="过滤方式">
              <ElSelect
                v-model="widget.filterType"
                @change="onFilterTypeChange"
              >
                <ElOption
                  v-for="opt in FILTER_TYPE_OPTIONS"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                >
                  <div class="filter-option">
                    <span>{{ opt.label }}</span>
                    <small>{{ opt.desc }}</small>
                  </div>
                </ElOption>
              </ElSelect>
              <div class="field-tip">
                {{
                  FILTER_TYPE_OPTIONS.find(
                    (o) => o.value === widget?.filterType,
                  )?.desc
                }}
              </div>
            </ElFormItem>
            <ElFormItem label="条件项宽度（0 跟随全局）">
              <ElInputNumber
                v-model="widget.itemWidth"
                :min="0"
                :max="800"
                :step="20"
                controls-position="right"
                class="w-full"
              />
            </ElFormItem>
            <ElFormItem label="默认值">
              <ElInput
                v-model="widget.defaultValue"
                :disabled="readonly"
                placeholder="运行期初始值"
              />
            </ElFormItem>
            <ElFormItem
              v-if="widget.widgetType.includes('date')"
              label="日期类型"
            >
              <ElSelect v-model="widget.props.dateType">
                <ElOption label="日期" value="date" />
                <ElOption label="日期时间" value="datetime" />
                <ElOption label="月份" value="month" />
              </ElSelect>
            </ElFormItem>
          </ElForm>
        </ElCollapseItem>

        <ElCollapseItem name="data" title="数据与字典">
          <ElForm label-position="top" size="small" class="prop-form">
            <ElFormItem label="绑定字典">
              <ElSelect
                v-model="widget.dictCode"
                clearable
                filterable
                placeholder="不绑定则使用字段选项"
                @change="onDictChange"
              >
                <ElOption
                  v-for="opt in dictOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </ElSelect>
            </ElFormItem>
            <div class="switch-row">
              <span>多选（IN 查询）</span>
              <ElSwitch
                v-model="widget.dictMultiple"
                size="small"
                @change="onMultipleChange"
              />
            </div>
            <div class="switch-row">
              <span>字典树形数据</span>
              <ElSwitch
                v-model="widget.props.tree"
                size="small"
                :disabled="widget.widgetType !== 'tree'"
              />
            </div>
            <ElFormItem label="内联选项（JSON 数组）">
              <ElInput
                :model-value="JSON.stringify(widget.options || [])"
                type="textarea"
                :rows="3"
                placeholder="[{&quot;label&quot;:&quot;启用&quot;,&quot;value&quot;:1}]"
                @update:model-value="updateOptions"
              />
            </ElFormItem>
          </ElForm>
        </ElCollapseItem>

        <ElCollapseItem v-if="isRefWidget" name="ref" title="引用配置">
          <ElForm label-position="top" size="small" class="prop-form">
            <ElFormItem label="目标表名">
              <ElInput
                :model-value="refConfig().refTableName"
                placeholder="如 biz_bank"
                @update:model-value="
                  (v: string) => (refConfig().refTableName = v)
                "
              />
            </ElFormItem>
            <ElFormItem label="目标主键列">
              <ElInput
                :model-value="refConfig().refPkColumn"
                placeholder="如 id"
                @update:model-value="
                  (v: string) => (refConfig().refPkColumn = v)
                "
              />
            </ElFormItem>
            <ElFormItem label="标签列（显示文本）">
              <ElInput
                :model-value="refConfig().labelColumn"
                placeholder="如 bank_name"
                @update:model-value="
                  (v: string) => (refConfig().labelColumn = v)
                "
              />
            </ElFormItem>
            <ElFormItem
              v-if="widget?.widgetType === 'refTree'"
              label="树形父级列"
            >
              <ElInput
                :model-value="refConfig().parentColumn || 'parent_id'"
                placeholder="默认 parent_id"
                @update:model-value="
                  (v: string) => (refConfig().parentColumn = v)
                "
              />
            </ElFormItem>
            <div class="field-tip">
              {{
                widget?.widgetType === 'refMulti'
                  ? '多选结果以逗号分隔存储，弹窗支持多选回显。'
                  : widget?.widgetType === 'refTree'
                    ? '自关联上级字段，弹窗按树结构选择。'
                    : '弹窗选择一条关联记录，保存外键 id。'
              }}
            </div>
          </ElForm>
        </ElCollapseItem>

        <ElCollapseItem
          v-if="hasPresetFields(widget.widgetType)"
          name="preset"
          title="组件属性"
        >
          <PresetPropsEditor :disabled="readonly" :widget="widget" />
        </ElCollapseItem>
      </ElCollapse>
    </template>

    <!-- 表格列 -->
    <template v-else-if="column">
      <div class="panel-head">
        <span class="panel-type">列表列</span>
        <span class="panel-title">{{ column.label }}</span>
      </div>
      <ElForm label-position="top" size="small" class="prop-form">
        <ElFormItem label="列标题">
          <ElInput v-model="column.label" />
        </ElFormItem>
        <ElFormItem label="字段">
          <ElInput v-model="column.field" disabled />
        </ElFormItem>
        <ElFormItem label="列宽（px）">
          <ElInputNumber
            v-model="column.width"
            :min="40"
            :max="600"
            controls-position="right"
            class="w-full"
          />
        </ElFormItem>
        <ElFormItem label="最小宽度">
          <ElInputNumber
            v-model="column.minWidth"
            :min="40"
            :max="600"
            controls-position="right"
            class="w-full"
          />
        </ElFormItem>
        <ElFormItem label="对齐">
          <ElRadioGroup v-model="column.align">
            <ElRadioButton value="left">左</ElRadioButton>
            <ElRadioButton value="center">中</ElRadioButton>
            <ElRadioButton value="right">右</ElRadioButton>
          </ElRadioGroup>
        </ElFormItem>
        <ElFormItem label="固定列">
          <ElSelect v-model="column.fixed">
            <ElOption label="不固定" value="" />
            <ElOption label="固定左侧" value="left" />
            <ElOption label="固定右侧" value="right" />
          </ElSelect>
        </ElFormItem>
        <div class="switch-row">
          <span>允许排序</span>
          <ElSwitch v-model="column.sortable" size="small" />
        </div>
        <div class="switch-row">
          <span>显示该列</span>
          <ElSwitch v-model="column.show" size="small" />
        </div>
        <ElFormItem label="表尾统计">
          <ElSelect v-model="column.statType" clearable>
            <ElOption label="不统计" value="" />
            <ElOption label="求和 SUM" value="sum" />
            <ElOption label="平均 AVG" value="avg" />
            <ElOption label="计数 COUNT" value="count" />
            <ElOption label="最大 MAX" value="max" />
            <ElOption label="最小 MIN" value="min" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="列分组标题">
          <ElInput
            v-model="column.groupTitle"
            clearable
            placeholder="相邻同标题列在表头合并显示"
          />
        </ElFormItem>
        <div class="switch-row">
          <span>相同值合并单元格</span>
          <ElSwitch v-model="column.merge" size="small" />
        </div>
        <ElFormItem label="绑定字典">
          <ElSelect v-model="column.dictCode" clearable filterable>
            <ElOption
              v-for="opt in dictOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="列 class">
          <ElInput v-model="column.className" placeholder="如 amount-col" />
        </ElFormItem>
      </ElForm>
    </template>

    <!-- 表格 -->
    <template
      v-else-if="selection.kind === 'table' || selection.kind === 'column'"
    >
      <div class="panel-head">
        <span class="panel-type">数据表格</span>
        <span class="panel-title">分页与操作</span>
      </div>
      <ElForm label-position="top" size="small" class="prop-form">
        <div class="switch-row">
          <span>启用分页</span>
          <ElSwitch v-model="doc.table.paged" size="small" />
        </div>
        <div class="switch-row">
          <span>树形表格</span>
          <ElSwitch v-model="doc.table.tree" size="small" />
        </div>
        <ElFormItem v-if="doc.table.tree" label="树形父级列（pid）">
          <ElSelect
            v-model="doc.table.pidColumn"
            clearable
            filterable
            placeholder="选择 parent_id 等父级字段"
          >
            <ElOption
              v-for="opt in fieldOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </ElSelect>
        </ElFormItem>
        <div v-if="doc.table.tree" class="switch-row">
          <span>默认展开全部节点</span>
          <ElSwitch v-model="doc.table.treeExpandAll" size="small" />
        </div>
        <div v-if="doc.table.tree" class="field-tip">
          后端返回平铺行，按行 id + 父级列在前端转树；父级为空的行作为根节点。
        </div>
        <ElFormItem v-if="doc.table.paged" label="默认每页条数">
          <ElInputNumber
            v-model="doc.table.pageSize"
            :min="1"
            :max="1000"
            controls-position="right"
            class="w-full"
          />
        </ElFormItem>
        <ElFormItem v-if="doc.table.paged" label="每页条数选项（逗号分隔）">
          <ElInput
            :model-value="pageSizesText()"
            @update:model-value="updatePageSizes"
          />
        </ElFormItem>
        <div class="switch-row">
          <span>显示序号列</span>
          <ElSwitch v-model="doc.table.showIndex" size="small" />
        </div>
        <div class="switch-row">
          <span>显示边框</span>
          <ElSwitch v-model="doc.table.border" size="small" />
        </div>
        <div class="switch-row">
          <span>斑马纹</span>
          <ElSwitch v-model="doc.table.stripe" size="small" />
        </div>
        <ElFormItem label="表格高度（px，0 自适应）">
          <ElInputNumber
            v-model="doc.table.height"
            :min="0"
            :max="1200"
            controls-position="right"
            class="w-full"
          />
        </ElFormItem>
        <ElFormItem label="顶部模糊搜索字段">
          <ElSelect
            v-model="doc.table.likeQueryColumn"
            multiple
            filterable
            collapse-tags
          >
            <ElOption
              v-for="opt in columnOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="默认排序列">
          <ElSelect v-model="doc.table.orderColumn" clearable filterable>
            <ElOption
              v-for="opt in columnOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </ElSelect>
        </ElFormItem>
      </ElForm>

      <div class="op-head">
        <span>操作按钮</span>
        <button type="button" class="mini-btn" @click="addTableOp">
          ＋ 添加
        </button>
      </div>
      <div class="op-list">
        <div
          v-for="(op, index) in doc.table.operationList"
          :key="`${op.type}_${index}`"
          class="op-row"
        >
          <ElSelect
            :model-value="op.type"
            size="small"
            class="op-type"
            @change="(v: number) => changeOpType(op, v)"
          >
            <ElOption
              v-for="item in OPERATION_TYPES"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </ElSelect>
          <ElInput
            v-model="op.name"
            size="small"
            class="op-name"
            placeholder="按钮文字"
          />
          <ElSwitch v-model="op.enabled" size="small" />
          <button
            type="button"
            class="op-icon"
            title="上移"
            @click="moveTableOp(index, -1)"
          >
            ↑
          </button>
          <button
            type="button"
            class="op-icon"
            title="下移"
            @click="moveTableOp(index, 1)"
          >
            ↓
          </button>
          <button
            type="button"
            class="op-icon danger"
            title="删除按钮"
            @click="removeTableOp(index)"
          >
            ×
          </button>
        </div>
        <div
          v-for="(op, index) in doc.table.operationList"
          :key="`op-meta-${op.type}_${index}`"
          class="op-meta"
        >
          <div class="op-meta-field">
            <span>弹窗打开</span>
            <ElSwitch v-model="op.dialog" size="small" />
          </div>
          <ElInput
            v-model="op.formId"
            size="small"
            class="op-meta-input"
            placeholder="绑定目标表单 Id（详情/编辑）"
          />
        </div>
        <div v-if="!doc.table.operationList.length" class="op-empty">
          还没有操作按钮，点「添加」配置新建/编辑/详情/删除/导出/导入/提交流程。
        </div>
      </div>
    </template>

    <!-- 左树 -->
    <template v-else-if="selection.kind === 'leftTree'">
      <div class="panel-head">
        <span class="panel-type">左侧树</span>
        <span class="panel-title">{{ doc.leftTree.title }}</span>
      </div>
      <ElForm label-position="top" size="small" class="prop-form">
        <div class="switch-row">
          <span>启用左树右表</span>
          <ElSwitch
            :model-value="doc.layout === 'tree'"
            size="small"
            @change="onLayoutChange"
          />
        </div>
        <ElFormItem label="树标题">
          <ElInput v-model="doc.leftTree.title" />
        </ElFormItem>
        <ElFormItem label="左栏宽度（px）">
          <ElInputNumber
            v-model="doc.leftTree.width"
            :min="160"
            :max="420"
            controls-position="right"
            class="w-full"
          />
        </ElFormItem>
        <ElFormItem label="树数据字典">
          <ElSelect
            v-model="doc.leftTree.dictCode"
            clearable
            filterable
            placeholder="选择字典（parentValue 组树）"
          >
            <ElOption
              v-for="opt in dictOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="节点值写入字段">
          <ElSelect v-model="doc.leftTree.field" clearable filterable>
            <ElOption
              v-for="opt in fieldOptions"
              :key="opt.value"
              :label="opt.label"
              :value="opt.value"
            />
          </ElSelect>
        </ElFormItem>
        <div class="switch-row">
          <span>树内搜索框</span>
          <ElSwitch v-model="doc.leftTree.showSearch" size="small" />
        </div>
        <ElFormItem v-if="doc.leftTree.showSearch" label="搜索框占位">
          <ElInput v-model="doc.leftTree.searchPlaceholder" />
        </ElFormItem>
        <div class="switch-row">
          <span>默认展开全部</span>
          <ElSwitch v-model="doc.leftTree.defaultExpandAll" size="small" />
        </div>
        <div class="switch-row">
          <span>显示「全部」节点</span>
          <ElSwitch v-model="doc.leftTree.showAllNode" size="small" />
        </div>
      </ElForm>
    </template>

    <!-- 表单级 -->
    <template v-else>
      <div class="panel-head">
        <span class="panel-type">表单设置</span>
        <span class="panel-title">{{ isQuery ? '查询页' : '编辑页' }}</span>
      </div>

      <ElCollapse :model-value="['layout', 'filter', 'tree']">
        <ElCollapseItem name="layout" title="布局">
          <ElForm label-position="top" size="small" class="prop-form">
            <ElFormItem v-if="isQuery" label="页面形态">
              <ElRadioGroup
                :model-value="doc.layout"
                @change="(v: any) => setLayout(v)"
              >
                <ElRadioButton value="flat">条件 + 表格</ElRadioButton>
                <ElRadioButton value="tree">左树 + 右表</ElRadioButton>
              </ElRadioGroup>
            </ElFormItem>
            <ElFormItem label="标签宽度（px）">
              <ElInputNumber
                v-model="doc.labelWidth"
                :min="40"
                :max="260"
                controls-position="right"
                class="w-full"
              />
            </ElFormItem>
            <ElFormItem label="标签位置">
              <ElRadioGroup v-model="doc.labelPosition">
                <ElRadioButton value="right">右对齐</ElRadioButton>
                <ElRadioButton value="left">左对齐</ElRadioButton>
                <ElRadioButton value="top">顶部</ElRadioButton>
              </ElRadioGroup>
            </ElFormItem>
            <ElFormItem label="控件尺寸">
              <ElRadioGroup v-model="doc.size">
                <ElRadioButton value="small">小</ElRadioButton>
                <ElRadioButton value="default">中</ElRadioButton>
                <ElRadioButton value="large">大</ElRadioButton>
              </ElRadioGroup>
            </ElFormItem>
          </ElForm>
        </ElCollapseItem>

        <ElCollapseItem v-if="isQuery" name="filter" title="查询条件区">
          <ElForm label-position="top" size="small" class="prop-form">
            <ElFormItem label="每项宽度（px）">
              <ElInputNumber
                v-model="doc.filter.itemWidth"
                :min="180"
                :max="600"
                :step="10"
                controls-position="right"
                class="w-full"
              />
            </ElFormItem>
            <ElFormItem label="标签宽度（px）">
              <ElInputNumber
                v-model="doc.filter.labelWidth"
                :min="40"
                :max="220"
                controls-position="right"
                class="w-full"
              />
            </ElFormItem>
            <ElFormItem label="标签位置">
              <ElRadioGroup v-model="doc.filter.labelPosition">
                <ElRadioButton value="right">右</ElRadioButton>
                <ElRadioButton value="left">左</ElRadioButton>
                <ElRadioButton value="top">顶部</ElRadioButton>
              </ElRadioGroup>
            </ElFormItem>
            <ElFormItem label="条件间距（px）">
              <ElInputNumber
                v-model="doc.filter.gutter"
                :min="0"
                :max="48"
                controls-position="right"
                class="w-full"
              />
            </ElFormItem>
            <div class="switch-row">
              <span>超过行数自动折叠</span>
              <ElSwitch v-model="doc.filter.collapsible" size="small" />
            </div>
            <ElFormItem v-if="doc.filter.collapsible" label="默认展示行数">
              <ElInputNumber
                v-model="doc.filter.defaultRows"
                :min="1"
                :max="6"
                controls-position="right"
                class="w-full"
              />
            </ElFormItem>
            <div class="switch-row">
              <span>隐藏所有标签</span>
              <ElSwitch v-model="doc.filter.hideLabel" size="small" />
            </div>
            <div class="switch-row">
              <span>显示查询按钮</span>
              <ElSwitch v-model="doc.filter.showSearch" size="small" />
            </div>
            <div class="switch-row">
              <span>显示重置按钮</span>
              <ElSwitch v-model="doc.filter.showReset" size="small" />
            </div>
            <ElFormItem label="查询按钮文案">
              <ElInput v-model="doc.filter.searchText" />
            </ElFormItem>
            <ElFormItem label="重置按钮文案">
              <ElInput v-model="doc.filter.resetText" />
            </ElFormItem>
          </ElForm>
        </ElCollapseItem>

        <ElCollapseItem
          v-if="isQuery && doc.layout === 'tree'"
          name="tree"
          title="左侧树"
        >
          <ElForm label-position="top" size="small" class="prop-form">
            <ElFormItem label="树标题">
              <ElInput v-model="doc.leftTree.title" />
            </ElFormItem>
            <ElFormItem label="左栏宽度（px）">
              <ElInputNumber
                v-model="doc.leftTree.width"
                :min="160"
                :max="420"
                controls-position="right"
                class="w-full"
              />
            </ElFormItem>
            <ElFormItem label="树数据字典">
              <ElSelect v-model="doc.leftTree.dictCode" clearable filterable>
                <ElOption
                  v-for="opt in dictOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </ElSelect>
            </ElFormItem>
            <ElFormItem label="节点值写入字段">
              <ElSelect v-model="doc.leftTree.field" clearable filterable>
                <ElOption
                  v-for="opt in fieldOptions"
                  :key="opt.value"
                  :label="opt.label"
                  :value="opt.value"
                />
              </ElSelect>
            </ElFormItem>
            <div class="switch-row">
              <span>树内搜索框</span>
              <ElSwitch v-model="doc.leftTree.showSearch" size="small" />
            </div>
            <div class="switch-row">
              <span>默认展开全部</span>
              <ElSwitch v-model="doc.leftTree.defaultExpandAll" size="small" />
            </div>
          </ElForm>
        </ElCollapseItem>
      </ElCollapse>

      <div class="panel-tip">
        <p>
          提示：在左侧字段面板拖字段到画布即可添加条件；选中任意条件后可配置类型、过滤方式、字典、事件与样式。
        </p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.property-panel {
  height: 100%;
  padding: 0 12px 24px;
  overflow: auto;
  background: #fff;
}

.panel-head {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 2px 10px;
  border-bottom: 1px solid #ebeef5;
}

.panel-type {
  font-size: 11px;
  color: #909399;
  letter-spacing: 0.04em;
}

.panel-title {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 14px;
  font-weight: 600;
  color: #303133;
  white-space: nowrap;
}

.prop-form {
  padding-top: 8px;
}

.prop-form :deep(.el-form-item) {
  margin-bottom: 12px;
}

.prop-form :deep(.el-form-item__label) {
  padding-bottom: 2px;
  font-size: 12px;
  line-height: 18px;
  color: #606266;
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
  font-size: 12px;
  color: #606266;
}

.field-tip {
  margin-top: 2px;
  font-size: 11px;
  color: #909399;
}

.dt-col-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 8px 0 6px;
  font-size: 12px;
  font-weight: 600;
  color: #303133;
}

.dt-col-row {
  padding: 8px 0;
  border-bottom: 1px dashed #ebeef5;
}

.dt-col-row__title {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 6px;
  font-size: 12px;
  color: #606266;
}

.dt-col-reorder {
  display: inline-flex;
  gap: 2px;
  align-items: center;
}

.dt-col-drag-handle {
  flex: none;
  padding: 0 2px;
  font-size: 12px;
  line-height: 16px;
  color: #c0c4cc;
  cursor: grab;
  user-select: none;
}

.dt-col-drag-handle:hover {
  color: #909399;
}

.dt-col-row.is-dragging {
  opacity: 0.5;
}

.dt-col-row.is-drag-over {
  border-top: 1px dashed #2563eb;
}

.dt-col-custom-tag {
  flex: none;
  padding: 0 5px;
  font-size: 10px;
  line-height: 14px;
  color: #2563eb;
  background: #ecf5ff;
  border-radius: 3px;
}

.dt-col-edit {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  font-size: 11px;
  color: #606266;
  white-space: nowrap;
}

.dt-col-add {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 8px 0 2px;
  border-top: 1px dashed #ebeef5;
}

.dt-col-add__row {
  display: flex;
  gap: 6px;
  align-items: center;
}

.dt-col-add__row .el-input,
.dt-col-add__select {
  flex: 1;
  min-width: 0;
}

.op-icon:disabled {
  color: #c0c4cc;
  cursor: not-allowed;
  background: none;
}

.op-icon:disabled:hover {
  color: #c0c4cc;
  background: none;
}

.dt-col-row__fields {
  display: flex;
  gap: 6px;
}

.dt-col-row__fields .el-input,
.dt-col-row__fields .el-select {
  flex: 1;
}

.dt-col-width {
  width: 90px;
}

.dt-col-unit {
  width: 64px;
}

.dt-col-width .el-input__inner {
  text-align: center;
}

.cell-layout {
  padding: 4px 2px 12px;
  border-bottom: 1px solid #ebeef5;
}

.mobile-layout {
  padding: 4px 2px 12px;
  border-bottom: 1px solid #ebeef5;
}

.block-title {
  padding: 6px 2px;
  font-size: 12px;
  font-weight: 600;
  color: #303133;
}

.cell-layout-row {
  display: flex;
  gap: 8px;
}

.cell-layout-row .el-form-item {
  flex: 1;
  min-width: 0;
}

.panel-readonly-tip {
  padding: 6px 8px;
  margin: 6px 0 2px;
  font-size: 11px;
  line-height: 16px;
  color: #e6a23c;
  background: #fdf6ec;
  border-radius: 4px;
}

.filter-option {
  display: flex;
  flex-direction: column;
  line-height: 16px;
}

.filter-option small {
  color: #909399;
}

.panel-tip {
  padding: 10px;
  margin-top: 12px;
  font-size: 11px;
  line-height: 18px;
  color: #909399;
  background: #fafafa;
  border: 1px dashed #e4e7ed;
  border-radius: 4px;
}

.w-full {
  width: 100%;
}

.op-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 16px 2px 8px;
  font-size: 12px;
  font-weight: 600;
  color: #303133;
}

.mini-btn {
  padding: 1px 8px;
  font-size: 11px;
  color: #2563eb;
  cursor: pointer;
  background: #fff;
  border: 1px dashed #a8c7fa;
  border-radius: 4px;
}

.mini-btn:hover {
  background: #f0f7ff;
}

.op-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.op-row {
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 5px 6px;
  background: #fafbfc;
  border: 1px solid #ebeef5;
  border-radius: 5px;
}

.op-type {
  flex: none;
  width: 108px;
}

.op-name {
  flex: 1;
  min-width: 0;
}

.op-meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin: -2px 6px 4px;
}

.op-meta-field {
  display: flex;
  gap: 6px;
  align-items: center;
  font-size: 11px;
  color: #606266;
  white-space: nowrap;
}

.op-meta-input {
  flex: 1;
  min-width: 0;
}

.op-icon {
  flex: none;
  width: 18px;
  height: 18px;
  padding: 0;
  font-size: 11px;
  line-height: 16px;
  color: #909399;
  cursor: pointer;
  background: none;
  border: none;
  border-radius: 3px;
}

.op-icon:hover {
  color: #2563eb;
  background: #ecf5ff;
}

.op-icon.danger:hover {
  color: #f56c6c;
  background: #fef0f0;
}

.op-empty {
  padding: 12px;
  font-size: 11px;
  line-height: 18px;
  color: #909399;
  text-align: center;
  background: #fafafa;
  border: 1px dashed #e4e7ed;
  border-radius: 4px;
}
</style>
