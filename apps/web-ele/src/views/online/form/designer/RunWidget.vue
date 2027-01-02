<script lang="ts" setup>
import type { RefMeta } from '../../run/meta';

import { computed, ref, watch } from 'vue';

import {
  ElButton,
  ElCheckbox,
  ElCheckboxGroup,
  ElDatePicker,
  ElInput,
  ElInputNumber,
  ElOption,
  ElRadio,
  ElRadioGroup,
  ElSelect,
  ElSwitch,
} from 'element-plus';

import RefDialog from '../../run/components/RefDialog.vue';
import RefTreeDialog from '../../run/components/RefTreeDialog.vue';
import UserSelect from '../../run/components/UserSelect.vue';
import { joinCsv, joinLabels, splitCsv } from '../../run/meta';
import { isPresetKind } from './presets';
import PresetWidget from './PresetWidget.vue';

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    modelValue?: any;
    options?: Array<{ label: string; value: any }>;
    preview?: boolean;
    widget: any;
    /** 引用目标元数据（目标表/主键/显示列/过滤条件），由运行时页面解析 */
    meta?: RefMeta;
    /** 当前表单 id（lookup/tree/userLookup 接口入参） */
    formId?: string;
    /** 回显标签（来自 detail _labels），无匹配选项时兜底展示 */
    displayLabel?: string;
    /** 编辑态当前记录主键（refTree 排除自己用） */
    excludeId?: any;
  }>(),
  {
    disabled: false,
    modelValue: undefined,
    options: () => [],
    preview: false,
    meta: () => ({}),
    formId: '',
    displayLabel: '',
    excludeId: undefined,
  },
);

const emit = defineEmits<{
  change: [value: any, extra?: any];
  'update:modelValue': [value: any];
}>();

const type = computed(
  () => props.widget?.widgetType || props.widget?.type || 'input',
);
const propsCfg = computed(() => props.widget?.props || {});
const isDisabled = computed(() => props.disabled || props.preview);
const isSelect = computed(
  () => type.value === 'select' || type.value === 'dictSelect',
);
const noSelectOptions = computed(
  () => isSelect.value && (props.options || []).length === 0,
);
const placeholder = computed(() => {
  const text = props.widget?.placeholder || propsCfg.value.placeholder || '';
  if (isSelect.value || type.value === 'date' || type.value === 'dateRange') {
    return text && !text.startsWith('请输入') ? text : '请选择';
  }
  return text;
});

// ---- v7 新增控件类型 ----
const isRefSelect = computed(() => type.value === 'refSelect');
const isRefMulti = computed(() => type.value === 'refMulti');
const isRefTree = computed(() => type.value === 'refTree');
const isUserSelect = computed(
  () => type.value === 'userSelect' || type.value === 'deptSelect',
);

/** 展示文本（引用/树/多选）；值存 id/CSV，展示 label 不进入提交值。 */
const displayText = ref(props.displayLabel || '');

watch(
  () => props.displayLabel,
  (v) => {
    if (v !== undefined) displayText.value = v;
  },
);
watch(
  () => props.modelValue,
  (v) => {
    if (v === undefined || v === null || v === '') displayText.value = '';
  },
);

/** 引用/树选择刚产生的展示标签，随 change 事件透传给父级（用于表格行 _labels 展示）。 */
let pendingLabel: string | undefined;

const value = computed<any>({
  get: () => props.modelValue,
  set: (v) => {
    emit('update:modelValue', v);
    const extra =
      pendingLabel === undefined ? undefined : { label: pendingLabel };
    pendingLabel = undefined;
    emit('change', v, extra);
  },
});

const rangeValue = computed<any>({
  get: () => {
    const v = props.modelValue;
    return Array.isArray(v) ? [v[0], v[1]] : [undefined, undefined];
  },
  set: (v: any) => {
    value.value = v;
  },
});

const numberStart = computed<any>({
  get: () =>
    Array.isArray(props.modelValue) ? props.modelValue[0] : undefined,
  set: (v) => {
    const current = Array.isArray(props.modelValue) ? props.modelValue : [];
    value.value = [v, current[1]];
  },
});
const numberEnd = computed<any>({
  get: () =>
    Array.isArray(props.modelValue) ? props.modelValue[1] : undefined,
  set: (v) => {
    const current = Array.isArray(props.modelValue) ? props.modelValue : [];
    value.value = [current[0], v];
  },
});

const dateType = computed(() => propsCfg.value.dateType || 'date');
const valueFormat = computed(() => {
  if (propsCfg.value.valueFormat) return propsCfg.value.valueFormat;
  return dateType.value.includes('datetime')
    ? 'YYYY-MM-DD HH:mm:ss'
    : 'YYYY-MM-DD';
});

// ---- 引用选择弹窗状态 ----
const refDialogVisible = ref(false);
const treeDialogVisible = ref(false);

function openRefDialog() {
  if (isDisabled.value) return;
  refDialogVisible.value = true;
}
function openTreeDialog() {
  if (isDisabled.value) return;
  treeDialogVisible.value = true;
}

function onRefConfirm(payload: { ids: string[]; labels: string[] }) {
  if (isRefMulti.value) {
    const label = joinLabels(payload.labels);
    pendingLabel = label;
    value.value = joinCsv(payload.ids);
    displayText.value = label;
  } else {
    const label = payload.labels[0] ?? '';
    pendingLabel = label;
    value.value = payload.ids[0] ?? '';
    displayText.value = label;
  }
}

function onTreeConfirm(payload: { id: string; label: string }) {
  pendingLabel = payload.label;
  value.value = payload.id;
  displayText.value = payload.label;
}

function clearRef() {
  pendingLabel = '';
  value.value = '';
  displayText.value = '';
}

function selectedIds(): string[] {
  return splitCsv(props.modelValue);
}

function onUserChange(val: string, row?: any) {
  // 用户控件值变更后由父级按 userId 联动申请人部门；row 为选中用户摘要，一并透传。
  emit('change', val, row);
}

const refTitle = computed(
  () => props.meta?.title || props.widget?.label || '选择',
);
</script>

<template>
  <div class="lunar-run-widget" :class="{ 'is-preview': preview }">
    <!-- v7：单选引用弹窗 -->
    <div v-if="isRefSelect" class="lunar-ref">
      <ElInput
        :model-value="displayText || String(modelValue ?? '')"
        :placeholder="placeholder || `点击选择${refTitle}`"
        readonly
        :disabled="isDisabled"
        @click="openRefDialog"
      />
      <ElButton
        v-if="!isDisabled"
        size="small"
        type="primary"
        plain
        @click="openRefDialog"
      >
        选择
      </ElButton>
      <ElButton v-if="!isDisabled && modelValue" size="small" @click="clearRef">
        清空
      </ElButton>
    </div>

    <!-- v7：多选引用弹窗（值 CSV，展示顿号拼接） -->
    <div v-else-if="isRefMulti" class="lunar-ref">
      <ElInput
        :model-value="displayText || String(modelValue ?? '')"
        :placeholder="placeholder || `点击选择${refTitle}`"
        readonly
        :disabled="isDisabled"
        @click="openRefDialog"
      />
      <ElButton
        v-if="!isDisabled"
        size="small"
        type="primary"
        plain
        @click="openRefDialog"
      >
        选择
      </ElButton>
      <ElButton v-if="!isDisabled && modelValue" size="small" @click="clearRef">
        清空
      </ElButton>
    </div>

    <!-- v7：树形选择弹窗（自关联上级） -->
    <div v-else-if="isRefTree" class="lunar-ref">
      <ElInput
        :model-value="displayText || String(modelValue ?? '')"
        :placeholder="placeholder || '点击选择上级'"
        readonly
        :disabled="isDisabled"
        @click="openTreeDialog"
      />
      <ElButton
        v-if="!isDisabled"
        size="small"
        type="primary"
        plain
        @click="openTreeDialog"
      >
        选择
      </ElButton>
      <ElButton v-if="!isDisabled && modelValue" size="small" @click="clearRef">
        清空
      </ElButton>
    </div>

    <!-- v7：人员远程搜索 -->
    <UserSelect
      v-else-if="isUserSelect"
      :model-value="modelValue"
      :form-id="formId"
      :disabled="isDisabled"
      :label="displayLabel"
      :placeholder="placeholder"
      @update:model-value="(v) => (value = v)"
      @change="onUserChange"
    />

    <ElInput
      v-else-if="type === 'input' || noSelectOptions"
      v-model="value"
      :disabled="isDisabled"
      :placeholder="placeholder"
      clearable
    />

    <ElInput
      v-else-if="type === 'textarea' || type === 'text'"
      v-model="value"
      :autosize="{ minRows: 2, maxRows: 4 }"
      :disabled="isDisabled"
      :placeholder="placeholder"
      type="textarea"
    />

    <ElInputNumber
      v-else-if="type === 'number'"
      v-model="value"
      :controls="false"
      :disabled="isDisabled"
      :placeholder="placeholder"
      class="w-full"
    />

    <div v-else-if="type === 'numberRange'" class="lunar-range">
      <ElInputNumber
        v-model="numberStart"
        :controls="false"
        :disabled="isDisabled"
        placeholder="最小值"
        class="range-input"
      />
      <span class="range-sep">~</span>
      <ElInputNumber
        v-model="numberEnd"
        :controls="false"
        :disabled="isDisabled"
        placeholder="最大值"
        class="range-input"
      />
    </div>

    <ElDatePicker
      v-else-if="type === 'date' || type === 'datetime'"
      v-model="value"
      :disabled="isDisabled"
      :placeholder="placeholder || '请选择日期'"
      :type="dateType === 'datetime' ? 'datetime' : 'date'"
      :value-format="valueFormat"
      class="w-full"
    />

    <ElDatePicker
      v-else-if="type === 'dateRange'"
      v-model="rangeValue"
      :disabled="isDisabled"
      :end-placeholder="propsCfg.endPlaceholder || '结束日期'"
      :start-placeholder="propsCfg.startPlaceholder || '开始日期'"
      :type="propsCfg.rangeType || 'daterange'"
      :value-format="valueFormat"
      class="w-full"
      range-separator="~"
    />

    <ElSelect
      v-else-if="isSelect"
      v-model="value"
      :disabled="isDisabled"
      :multiple="props.widget?.dictMultiple || propsCfg.multiple"
      :placeholder="placeholder || '请选择'"
      class="w-full"
      clearable
      filterable
    >
      <ElOption
        v-for="opt in options"
        :key="String(opt.value)"
        :label="opt.label"
        :value="opt.value"
      />
    </ElSelect>

    <ElRadioGroup
      v-else-if="type === 'radio'"
      v-model="value"
      :disabled="isDisabled"
    >
      <ElRadio
        v-for="opt in options"
        :key="String(opt.value)"
        :value="opt.value"
      >
        {{ opt.label }}
      </ElRadio>
    </ElRadioGroup>

    <ElCheckboxGroup
      v-else-if="type === 'checkbox'"
      v-model="value"
      :disabled="isDisabled"
    >
      <ElCheckbox
        v-for="opt in options"
        :key="String(opt.value)"
        :value="opt.value"
      >
        {{ opt.label }}
      </ElCheckbox>
    </ElCheckboxGroup>

    <ElSwitch
      v-else-if="type === 'switch'"
      v-model="value"
      :disabled="isDisabled"
    />

    <div v-else-if="type === 'divider'" class="lunar-divider">
      {{ props.widget?.label || '分组标题' }}
    </div>

    <PresetWidget
      v-else-if="isPresetKind(type)"
      :disabled="isDisabled"
      :model-value="modelValue"
      :options="options"
      :preview="preview"
      :widget="widget"
      @update:model-value="(v: any) => (value = v)"
    />

    <ElInput
      v-else
      v-model="value"
      :disabled="isDisabled"
      :placeholder="placeholder"
    />

    <!-- 引用单选/多选弹窗 -->
    <RefDialog
      v-if="isRefSelect || isRefMulti"
      v-model="refDialogVisible"
      :form-id="formId"
      :meta="meta"
      :multiple="isRefMulti"
      :title="refTitle"
      :selected="selectedIds()"
      @confirm="onRefConfirm"
    />

    <!-- 树形选择弹窗 -->
    <RefTreeDialog
      v-if="isRefTree"
      v-model="treeDialogVisible"
      :form-id="formId"
      :meta="meta"
      :exclude-id="excludeId"
      :selected-id="modelValue"
      :title="refTitle"
      @confirm="onTreeConfirm"
      @clear="clearRef"
    />
  </div>
</template>

<style scoped>
.lunar-run-widget {
  width: 100%;
}

.w-full {
  width: 100%;
}

.lunar-ref {
  display: flex;
  gap: 8px;
  width: 100%;
}

.lunar-ref .el-input {
  flex: 1;
}

.lunar-range {
  display: flex;
  gap: 8px;
  align-items: center;
  width: 100%;
}

.range-input {
  flex: 1;
  min-width: 0;
}

.range-sep {
  flex: none;
  color: var(--el-text-color-secondary);
}

.lunar-divider {
  padding-bottom: 4px;
  font-weight: 600;
  color: var(--el-text-color-regular);
  border-bottom: 1px dashed var(--el-border-color);
}
</style>
