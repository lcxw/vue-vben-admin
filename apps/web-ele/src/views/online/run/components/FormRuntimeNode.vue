<script lang="ts" setup>
import type { RefMeta } from '../../run/meta';

import type { FormFieldModel, FormRefSelect } from '#/api/online/types';

import { computed } from 'vue';

import { ElButton, ElFormItem, ElInput, ElTabPane, ElTabs } from 'element-plus';

import RunWidget from '../../form/designer/RunWidget.vue';
import { styleToObject } from '../../form/designer/script';
import { isContainerKind } from '../../form/designer/types';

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

function onChange(v: any, extra?: any) {
  emit('change', props.field, v, extra);
}
</script>

<template>
  <template v-if="visible">
    <!-- 编辑态字段 -->
    <ElFormItem
      v-if="!container && mode === 'edit'"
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
      v-else-if="!container && mode === 'detail'"
      class="fr-detail-item"
      :style="styleToObject(field.styleConfig)"
    >
      <span class="fr-di-label">{{ field.label }}</span>
      <span class="fr-di-value">{{ helpers.displayLabel(field) || '-' }}</span>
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
</style>
