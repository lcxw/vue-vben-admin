<script lang="ts" setup>
import type { RefMeta } from '../../run/meta';

import type {
  FormFieldModel,
  FormRefSelect,
  FormSubTable,
} from '#/api/online/types';

import { computed, ref, watch } from 'vue';

import {
  ElButton,
  ElCollapse,
  ElCollapseItem,
  ElFormItem,
  ElImage,
  ElInput,
  ElTabPane,
  ElTabs,
} from 'element-plus';

import { isPresetDisplayKind } from '../../form/designer/presets';
import PresetWidget from '../../form/designer/PresetWidget.vue';
import RunWidget from '../../form/designer/RunWidget.vue';
import { styleToObject } from '../../form/designer/script';
import {
  formatDataTableWidth,
  isContainerKind,
  resolveDataTableColumns,
  resolveTableContainerLayout,
} from '../../form/designer/types';

/** 由运行时页面注入的字段取值/解析助手，避免节点内复制业务规则。 */
export interface RuntimeHelpers {
  autoFillText: (field: FormFieldModel) => string;
  disabled: (field: FormFieldModel) => boolean;
  displayLabel: (field: FormFieldModel) => string;
  legacyRef: (field: FormFieldModel) => FormRefSelect | undefined;
  metaOf: (field: FormFieldModel) => RefMeta;
  optionsOf: (field: FormFieldModel) => Array<{ label: string; value: any }>;
  readonlyAutofill: (field: FormFieldModel) => boolean;
  valueOf: (field: FormFieldModel) => any;
  visible: (field: FormFieldModel) => boolean;
  /** 当前表单子表清单（业务表格控件绑定用） */
  subTables?: () => FormSubTable[];
  /** 按子表 edgeId 取只读行数据（业务表格控件用） */
  subRowsOf?: (edgeId: string) => any[];
  /** 编辑态本地草稿：更新子表指定行某字段（业务表格行内编辑用，不直连后端） */
  updateSubRow?: (
    edgeId: string,
    rowIndex: number,
    fieldKey: string,
    value: any,
  ) => void;
  /** 编辑态是否允许维护子表草稿行（新增/编辑/删除随主表一起保存） */
  canEditSub?: () => boolean;
  /** 打开子表行编辑弹窗（不传行下标为新增） */
  openSubEditor?: (edgeId: string, rowIndex?: number) => void;
  /** 移除子表草稿行（旧协议直接删除） */
  removeSubRow?: (edgeId: string, rowIndex: number) => void;
}

const props = withDefaults(
  defineProps<{
    excludeId?: any;
    field: FormFieldModel;
    formId?: string;
    helpers: RuntimeHelpers;
    mode: 'detail' | 'edit';
  }>(),
  {
    excludeId: undefined,
    formId: undefined,
  },
);

const emit = defineEmits<{
  change: [field: FormFieldModel, value: any, extra?: any];
  clearRef: [field: FormFieldModel, rs: FormRefSelect];
  click: [field: FormFieldModel];
  openPick: [field: FormFieldModel, rs: FormRefSelect];
  blur: [field: FormFieldModel];
  focus: [field: FormFieldModel];
}>();

const kind = computed(() => String(props.field.widgetType || ''));
const container = computed(() => isContainerKind(kind.value));
const children = computed(
  () => props.field.childWidgetList ?? (props.field as any).children ?? [],
);
/** 经可见性脚本过滤后的子控件（表格容器网格布局按此清单放置）。 */
const visibleChildren = computed(() =>
  children.value.filter((child: FormFieldModel) =>
    props.helpers.visible(child),
  ),
);

const isTableContainer = computed(() => kind.value === 'tableContainer');
const tableLayout = computed(() =>
  isTableContainer.value
    ? resolveTableContainerLayout(visibleChildren.value, props.field.props)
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
const tableGridStyle = computed(() => {
  const layout = tableLayout.value;
  if (!layout) return {};
  return {
    gridTemplateColumns: `repeat(${layout.cols}, minmax(0, 1fr))`,
    gap: `${layout.gap}px`,
  };
});

function cellStyle(child: FormFieldModel) {
  const cell = cellByKey.value.get(child.key || child.fieldKey || '');
  if (!cell) return { minWidth: 0 };
  return {
    gridRow: `${cell.row} / span ${cell.rowSpan}`,
    gridColumn: `${cell.col} / span ${cell.colSpan}`,
    minWidth: 0,
  };
}

const value = computed(() => props.helpers.valueOf(props.field));
const visible = computed(() => props.helpers.visible(props.field));
const disabled = computed(() => props.helpers.disabled(props.field));
const readonlyAutofill = computed(() =>
  props.helpers.readonlyAutofill(props.field),
);
const legacyRef = computed(() => props.helpers.legacyRef(props.field));

const titleStyle = computed(() => {
  const p = props.field.props || {};
  return {
    background: p.bgColor || undefined,
    color: p.textColor || undefined,
    fontSize: `${p.fontSize || 14}px`,
  };
});
const showBar = computed(() => props.field.props?.showBar !== false);

/** 折叠面板默认展开全部面板；配置 defaultActive 时按其索引展开。 */
const collapseActive = computed(() => {
  const panels = children.value;
  const configured = props.field.props?.defaultActive;
  if (Array.isArray(configured) && configured.length > 0) {
    return configured
      .map((index: any) => panels[Number(index)])
      .filter(Boolean)
      .map((panel: any) => String(panel.fieldKey || panel.key || ''));
  }
  return panels.map((panel: any) => String(panel.fieldKey || panel.key || ''));
});
const collapseOpen = ref<string[]>([]);
watch(
  collapseActive,
  (names) => {
    collapseOpen.value = names;
  },
  { immediate: true },
);

/** 详情态需要以只读控件呈现的输入类预置组件（富文本 / 签名图片）。 */
const DETAIL_PRESET_KINDS = new Set(['richEditor', 'signature']);
const isDetailPreset = computed(
  () => !container.value && DETAIL_PRESET_KINDS.has(kind.value),
);

const imageProps = computed(() => props.field.props || {});
const imageStyle = computed(() => ({
  width: imageProps.value.width || undefined,
  height: imageProps.value.height || undefined,
  borderRadius: imageProps.value.round
    ? `${imageProps.value.round}px`
    : undefined,
}));

const buttonProps = computed(() => props.field.props || {});

const boundSubTable = computed(() => {
  const key = props.field.props?.subTableKey;
  const list = props.helpers.subTables?.() ?? [];
  if (!key) return undefined;
  return (
    list.find((s) => s.edgeId === key) || list.find((s) => s.tableName === key)
  );
});
const boundColumns = computed(() =>
  resolveDataTableColumns(boundSubTable.value?.columns, props.field.props),
);
const boundRows = computed(() => {
  if (!boundSubTable.value || !props.helpers.subRowsOf) return [];
  return props.helpers.subRowsOf(boundSubTable.value.edgeId) || [];
});
/** 编辑态可维护子表行：显示新增按钮与操作列（详情态保持纯只读）。 */
const dataTableEditable = computed(
  () => props.mode === 'edit' && Boolean(props.helpers.canEditSub?.()),
);

function onAddSubRow() {
  if (boundSubTable.value) {
    props.helpers.openSubEditor?.(boundSubTable.value.edgeId);
  }
}
function onEditSubRow(rowIndex: number) {
  if (boundSubTable.value) {
    props.helpers.openSubEditor?.(boundSubTable.value.edgeId, rowIndex);
  }
}
function onRemoveSubRow(rowIndex: number) {
  if (boundSubTable.value) {
    props.helpers.removeSubRow?.(boundSubTable.value.edgeId, rowIndex);
  }
}

/** 表头/单元格列样式：列宽（px / %）+ 对齐方式。 */
function columnStyle(col: {
  align?: string;
  width?: number;
  widthUnit?: '%' | 'px';
}): Record<string, string> {
  const style: Record<string, string> = {};
  const width = formatDataTableWidth(col.width, col.widthUnit);
  if (width) style.width = width;
  if (col.align) style.textAlign = col.align;
  return style;
}

/** 单元格展示文本：优先取字段值，其次字典标签；空值显示「-」（0 需显示为 0）。 */
function cellText(row: Record<string, any>, col: { fieldKey: string }): string {
  const raw = row[col.fieldKey];
  if (raw !== undefined && raw !== null && raw !== '') return String(raw);
  const label = row._labels?.[col.fieldKey];
  if (label !== undefined && label !== null && label !== '')
    return String(label);
  return '-';
}

/** 行内编辑输入框的值：空值回退为空字符串。 */
function cellEditableValue(
  row: Record<string, any>,
  col: { fieldKey: string },
): string {
  const raw = row[col.fieldKey];
  return raw === undefined || raw === null ? '' : String(raw);
}

function onButtonClick() {
  emit('click', props.field);
}

function onChange(v: any, extra?: any) {
  emit('change', props.field, v, extra);
}
</script>

<template>
  <template v-if="visible">
    <!-- 图像 -->
    <div v-if="kind === 'image'" class="rt-display">
      <ElImage
        v-if="imageProps.url"
        :src="imageProps.url"
        :style="imageStyle"
        fit="cover"
        class="rt-image"
      />
      <div v-else class="rt-mini-empty">未配置图片</div>
    </div>

    <!-- 按钮：仅触发已配置的点击事件，不内置跳转/危险动作 -->
    <div v-else-if="kind === 'button'" class="rt-display">
      <ElButton
        :type="(buttonProps.btnType as any) || 'primary'"
        :disabled="Boolean(buttonProps.disabled)"
        size="small"
        @click="onButtonClick"
      >
        {{ buttonProps.text || field.label }}
      </ElButton>
    </div>

    <!-- 业务表格：绑定已有子表；编辑态可直接新增/编辑/删除子表行（随主表一起保存） -->
    <div v-else-if="kind === 'dataTable'" class="rt-data-table">
      <div
        v-if="field.props?.title || (dataTableEditable && boundSubTable)"
        class="rt-data-table__bar"
      >
        <span v-if="field.props?.title" class="rt-data-table__title">
          {{ field.props.title }}
        </span>
        <ElButton
          v-if="dataTableEditable && boundSubTable"
          class="rt-data-table__add"
          size="small"
          type="primary"
          @click="onAddSubRow"
        >
          新增
        </ElButton>
      </div>
      <table v-if="boundSubTable && boundColumns.length" class="rt-mini-table">
        <thead>
          <tr>
            <th
              v-for="col in boundColumns"
              :key="col.fieldKey"
              :style="columnStyle(col)"
            >
              {{ col.label }}
            </th>
            <th v-if="dataTableEditable" class="rt-mini-op">操作</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(row, ri) in boundRows" :key="ri">
            <td
              v-for="col in boundColumns"
              :key="col.fieldKey"
              :style="columnStyle(col)"
            >
              <ElInput
                v-if="
                  mode === 'edit' &&
                  col.editable &&
                  boundSubTable &&
                  helpers.updateSubRow
                "
                size="small"
                :model-value="cellEditableValue(row, col)"
                @update:model-value="
                  (v: string) =>
                    helpers.updateSubRow?.(
                      boundSubTable?.edgeId ?? '',
                      ri,
                      col.fieldKey,
                      v,
                    )
                "
              />
              <template v-else>{{ cellText(row, col) }}</template>
            </td>
            <td v-if="dataTableEditable" class="rt-mini-op">
              <ElButton
                link
                size="small"
                type="primary"
                @click="onEditSubRow(ri)"
              >
                编辑
              </ElButton>
              <ElButton
                link
                size="small"
                type="danger"
                @click="onRemoveSubRow(ri)"
              >
                删除
              </ElButton>
            </td>
          </tr>
          <tr v-if="!boundRows.length">
            <td
              :colspan="boundColumns.length + (dataTableEditable ? 1 : 0)"
              class="rt-mini-empty"
            >
              暂无数据
            </td>
          </tr>
        </tbody>
      </table>
      <div v-else-if="boundSubTable" class="rt-mini-empty">暂无可用列</div>
      <div v-else class="rt-mini-empty">未绑定子表</div>
    </div>

    <!-- 预置展示组件（标签/徽标/统计/进度/时间线/步骤/二维码等） -->
    <div
      v-else-if="isPresetDisplayKind(kind)"
      class="rt-display rt-preset-display"
    >
      <PresetWidget :widget="field" />
    </div>

    <!-- 编辑态字段 -->
    <ElFormItem
      v-else-if="!container && mode === 'edit'"
      :label="field.label"
      :required="field.required"
      :label-width="
        field.styleConfig?.labelWidth
          ? `${field.styleConfig.labelWidth}px`
          : undefined
      "
      :style="styleToObject(field.styleConfig)"
    >
      <ElInput
        v-if="readonlyAutofill"
        :model-value="helpers.autoFillText(field)"
        readonly
        disabled
      />
      <div v-else-if="legacyRef" class="fr-ref-select">
        <ElInput
          :model-value="helpers.displayLabel(field) || String(value ?? '')"
          :placeholder="`点击选择${legacyRef.refTitle ?? ''}`"
          readonly
        />
        <ElButton
          size="small"
          type="primary"
          plain
          @click="emit('openPick', field, legacyRef)"
        >
          选择
        </ElButton>
        <ElButton
          v-if="value"
          size="small"
          @click="emit('clearRef', field, legacyRef)"
        >
          清空
        </ElButton>
      </div>
      <RunWidget
        v-else
        :model-value="value"
        :disabled="disabled"
        :options="helpers.optionsOf(field)"
        :widget="field"
        :meta="helpers.metaOf(field)"
        :display-label="helpers.displayLabel(field)"
        :form-id="formId"
        :exclude-id="excludeId"
        @change="onChange"
        @click="emit('click', field)"
        @blur="emit('blur', field)"
        @focus="emit('focus', field)"
      />
    </ElFormItem>

    <!-- 详情态字段 -->
    <div
      v-else-if="!container && mode === 'detail' && isDetailPreset"
      class="fr-detail-item"
      :style="styleToObject(field.styleConfig)"
    >
      <span class="fr-di-label">{{ field.label }}</span>
      <span class="fr-di-value">
        <PresetWidget :disabled="true" :model-value="value" :widget="field" />
      </span>
    </div>

    <!-- 详情态字段 -->
    <div
      v-else-if="!container && mode === 'detail'"
      class="fr-detail-item"
      :style="styleToObject(field.styleConfig)"
    >
      <span class="fr-di-label">{{ field.label }}</span>
      <span class="fr-di-value">{{ helpers.displayLabel(field) || '-' }}</span>
    </div>

    <!-- 表格容器：固定行列网格 + 单元格合并 -->
    <div
      v-else-if="kind === 'tableContainer'"
      class="rt-container rt-tableContainer"
    >
      <div v-if="field.label" class="rt-container__head">{{ field.label }}</div>
      <div class="rt-table-grid" :style="tableGridStyle">
        <div
          v-for="child in visibleChildren"
          :key="child.key || child.fieldKey"
          class="rt-table-cell"
          :style="cellStyle(child)"
        >
          <FormRuntimeNode
            :field="child"
            :form-id="formId"
            :exclude-id="excludeId"
            :helpers="helpers"
            :mode="mode"
            @change="(f, v, extra) => emit('change', f, v, extra)"
            @clear-ref="(f, rs) => emit('clearRef', f, rs)"
            @click="(f) => emit('click', f)"
            @open-pick="(f, rs) => emit('openPick', f, rs)"
            @blur="(f) => emit('blur', f)"
            @focus="(f) => emit('focus', f)"
          />
        </div>
      </div>
    </div>

    <!-- 基础块 / 卡片 -->
    <div
      v-else-if="kind === 'block' || kind === 'card'"
      class="rt-container"
      :class="`rt-${kind}`"
    >
      <div v-if="field.label" class="rt-container__head">{{ field.label }}</div>
      <div class="rt-grid">
        <FormRuntimeNode
          v-for="child in children"
          :key="child.fieldKey || child.key"
          :field="child"
          :form-id="formId"
          :exclude-id="excludeId"
          :helpers="helpers"
          :mode="mode"
          @change="(f, v, extra) => emit('change', f, v, extra)"
          @clear-ref="(f, rs) => emit('clearRef', f, rs)"
          @click="(f) => emit('click', f)"
          @open-pick="(f, rs) => emit('openPick', f, rs)"
          @blur="(f) => emit('blur', f)"
          @focus="(f) => emit('focus', f)"
        />
      </div>
    </div>

    <!-- 标签页：children 为多个面板节点，面板 label 作为页签标题 -->
    <div v-else-if="kind === 'tabs'" class="rt-container rt-tabs">
      <div v-if="field.label" class="rt-container__head">{{ field.label }}</div>
      <ElTabs>
        <ElTabPane
          v-for="panel in children"
          :key="panel.fieldKey || panel.key"
          :label="panel.label"
        >
          <div class="rt-grid">
            <FormRuntimeNode
              v-for="child in panel.childWidgetList ??
              (panel as any).children ??
              []"
              :key="child.fieldKey || child.key"
              :field="child"
              :form-id="formId"
              :exclude-id="excludeId"
              :helpers="helpers"
              :mode="mode"
              @change="(f, v, extra) => emit('change', f, v, extra)"
              @clear-ref="(f, rs) => emit('clearRef', f, rs)"
              @click="(f) => emit('click', f)"
              @open-pick="(f, rs) => emit('openPick', f, rs)"
              @blur="(f) => emit('blur', f)"
              @focus="(f) => emit('focus', f)"
            />
          </div>
        </ElTabPane>
      </ElTabs>
    </div>

    <!-- 折叠面板：children 为多个面板节点，面板 label 作为标题 -->
    <div v-else-if="kind === 'collapse'" class="rt-container rt-collapse">
      <div v-if="field.label" class="rt-container__head">{{ field.label }}</div>
      <ElCollapse
        v-model="collapseOpen"
        :accordion="Boolean(field.props?.accordion)"
      >
        <ElCollapseItem
          v-for="panel in children"
          :key="panel.fieldKey || panel.key"
          :name="String(panel.fieldKey || panel.key || '')"
          :title="panel.label"
        >
          <div class="rt-grid">
            <FormRuntimeNode
              v-for="child in panel.childWidgetList ??
              (panel as any).children ??
              []"
              :key="child.fieldKey || child.key"
              :field="child"
              :form-id="formId"
              :exclude-id="excludeId"
              :helpers="helpers"
              :mode="mode"
              @change="(f, v, extra) => emit('change', f, v, extra)"
              @clear-ref="(f, rs) => emit('clearRef', f, rs)"
              @click="(f) => emit('click', f)"
              @open-pick="(f, rs) => emit('openPick', f, rs)"
              @blur="(f) => emit('blur', f)"
              @focus="(f) => emit('focus', f)"
            />
          </div>
        </ElCollapseItem>
      </ElCollapse>
    </div>

    <!-- 标题栏 -->
    <div v-else-if="kind === 'title'" class="rt-container rt-title">
      <div class="title-bar" :style="titleStyle">
        <span v-if="showBar" class="title-bar__side"></span>
        <span class="title-bar__text">{{ field.label }}</span>
      </div>
      <div v-if="children.length" class="rt-grid">
        <FormRuntimeNode
          v-for="child in children"
          :key="child.fieldKey || child.key"
          :field="child"
          :form-id="formId"
          :exclude-id="excludeId"
          :helpers="helpers"
          :mode="mode"
          @change="(f, v, extra) => emit('change', f, v, extra)"
          @clear-ref="(f, rs) => emit('clearRef', f, rs)"
          @click="(f) => emit('click', f)"
          @open-pick="(f, rs) => emit('openPick', f, rs)"
          @blur="(f) => emit('blur', f)"
          @focus="(f) => emit('focus', f)"
        />
      </div>
    </div>
  </template>
</template>

<style scoped>
.rt-container {
  margin-bottom: 16px;
}

.rt-block {
  padding: 12px;
  border: 1px dashed #dcdfe6;
  border-radius: 6px;
}

.rt-card {
  padding: 0;
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 8px;
  box-shadow: 0 1px 4px rgb(0 0 0 / 6%);
}

.rt-container__head {
  padding: 12px 12px 8px;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.rt-block .rt-grid {
  padding: 0 12px;
}

.rt-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
  padding: 0 12px 12px;
}

.rt-tableContainer {
  padding: 12px;
  border: 1px dashed #a0cfff;
  border-radius: 6px;
}

.rt-table-grid {
  display: grid;
  gap: 8px;
}

.rt-table-cell {
  min-width: 0;
}

.rt-tabs .rt-container__head {
  padding-bottom: 4px;
}

.rt-tabs .rt-grid {
  padding: 0;
}

.title-bar {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 8px 12px;
  margin-bottom: 12px;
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

.fr-ref-select {
  display: flex;
  gap: 8px;
  width: 100%;
}

.fr-ref-select .el-input {
  flex: 1;
}

.rt-display {
  display: flex;
  align-items: center;
  min-height: 32px;
  margin-bottom: 16px;
}

.rt-image {
  max-width: 100%;
}

.rt-data-table {
  margin-bottom: 16px;
}

.rt-data-table__bar {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 6px;
}

.rt-data-table__title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.rt-data-table__add {
  margin-left: auto;
}

.rt-mini-table .rt-mini-op {
  width: 96px;
  text-align: center;
  white-space: nowrap;
}

.rt-mini-table {
  width: 100%;
  border-collapse: collapse;
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}

.rt-mini-table th,
.rt-mini-table td {
  padding: 6px 10px;
  font-size: 12px;
  text-align: left;
  border-bottom: 1px solid #ebeef5;
}

.rt-mini-table th {
  color: #606266;
  background: #f8f8f9;
}

.rt-mini-table .el-input {
  width: 100%;
}

.rt-mini-empty {
  padding: 12px;
  font-size: 12px;
  color: #909399;
  text-align: center;
}

/* 详情字段：标签与值横向对齐（放在递归节点组件内，覆盖平铺/容器内所有层级）。 */
.fr-detail-item {
  display: flex;
  flex-direction: row;
  gap: 8px;
  align-items: baseline;
}

.fr-di-label {
  flex: none;
  min-width: 90px;
  font-size: 12px;
  color: #909399;
}

.fr-di-value {
  flex: 1;
  font-size: 14px;
  color: #303133;
  word-break: break-all;
}
</style>
