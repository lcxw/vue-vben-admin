<script lang="ts" setup>
import type { PresetFieldDef } from './presets';
import type { DesignWidget } from './types';

import { computed, reactive, watch } from 'vue';

import {
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElOption,
  ElSelect,
  ElSwitch,
} from 'element-plus';

import { presetFields } from './presets';

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    widget?: DesignWidget;
  }>(),
  {
    disabled: false,
    widget: () => ({}) as DesignWidget,
  },
);

const fields = computed<PresetFieldDef[]>(() =>
  presetFields(props.widget?.widgetType),
);

function ensureProps(): Record<string, any> {
  const widget = props.widget;
  if (!widget) return {};
  if (!widget.props || typeof widget.props !== 'object') widget.props = {};
  return widget.props;
}

function getValue(key: string): any {
  return ensureProps()[key];
}

function setValue(key: string, value: any) {
  ensureProps()[key] = value;
}

const drafts = reactive<Record<string, string>>({});
const invalid = reactive<Record<string, boolean>>({});

function resetDrafts() {
  for (const key of Object.keys(drafts)) {
    Reflect.deleteProperty(drafts, key);
  }
  for (const key of Object.keys(invalid)) {
    Reflect.deleteProperty(invalid, key);
  }
}

watch(
  () => [props.widget?.key, props.widget?.widgetType],
  () => resetDrafts(),
);

function jsonDraft(field: PresetFieldDef): string {
  if (!(field.key in drafts)) {
    const raw = getValue(field.key);
    drafts[field.key] = JSON.stringify(raw === undefined ? [] : raw, null, 2);
  }
  return drafts[field.key] ?? '';
}

function updateJson(field: PresetFieldDef, text: string) {
  drafts[field.key] = text;
  if (!text.trim()) {
    setValue(field.key, []);
    invalid[field.key] = false;
    return;
  }
  try {
    const parsed = JSON.parse(text);
    setValue(field.key, parsed);
    invalid[field.key] = false;
  } catch {
    invalid[field.key] = true;
  }
}
</script>

<template>
  <ElForm
    v-if="fields.length"
    label-position="top"
    size="small"
    class="prop-form preset-props-form"
  >
    <template v-for="field in fields" :key="field.key">
      <div v-if="field.type === 'switch'" class="switch-row">
        <span>{{ field.label }}</span>
        <ElSwitch
          :model-value="Boolean(getValue(field.key))"
          :disabled="disabled"
          size="small"
          @update:model-value="(v) => setValue(field.key, Boolean(v))"
        />
      </div>

      <ElFormItem v-else :label="field.label">
        <ElInput
          v-if="field.type === 'text'"
          :model-value="getValue(field.key)"
          :disabled="disabled"
          :placeholder="field.placeholder"
          clearable
          @update:model-value="(v: string) => setValue(field.key, v)"
        />

        <ElInput
          v-else-if="field.type === 'textarea'"
          :model-value="getValue(field.key)"
          :disabled="disabled"
          :placeholder="field.placeholder"
          :rows="field.rows || 3"
          type="textarea"
          @update:model-value="(v: string) => setValue(field.key, v)"
        />

        <ElInput
          v-else-if="field.type === 'color'"
          :model-value="getValue(field.key)"
          :disabled="disabled"
          type="color"
          class="preset-color-input"
          @update:model-value="(v: string) => setValue(field.key, v)"
        />

        <ElInputNumber
          v-else-if="field.type === 'number'"
          :model-value="getValue(field.key)"
          :disabled="disabled"
          :max="field.max"
          :min="field.min"
          :step="field.step || 1"
          class="w-full"
          controls-position="right"
          @update:model-value="
            (v: number | undefined) => setValue(field.key, v ?? 0)
          "
        />

        <ElSelect
          v-else-if="field.type === 'select'"
          :model-value="getValue(field.key)"
          :disabled="disabled"
          class="w-full"
          @update:model-value="(v: any) => setValue(field.key, v)"
        >
          <ElOption
            v-for="choice in field.choices || []"
            :key="String(choice.value)"
            :label="choice.label"
            :value="choice.value"
          />
        </ElSelect>

        <ElInput
          v-else-if="field.type === 'json'"
          :model-value="jsonDraft(field)"
          :placeholder="field.placeholder"
          :rows="field.rows || 4"
          :class="{ 'is-invalid': invalid[field.key] }"
          type="textarea"
          @update:model-value="(v: string) => updateJson(field, v)"
        />

        <div v-if="invalid[field.key]" class="field-error">
          JSON 格式不正确，当前修改尚未生效
        </div>
        <div v-if="field.tip" class="field-tip">{{ field.tip }}</div>
      </ElFormItem>
    </template>
  </ElForm>
</template>

<style scoped>
.preset-props-form {
  padding: 4px 12px 8px;
}

.preset-color-input {
  width: 60px;
  padding: 0 2px;
}

:deep(.is-invalid .el-textarea__inner) {
  border-color: var(--el-color-danger);
}

.field-tip {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.field-error {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-color-danger);
}

.switch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 4px 0;
  font-size: 13px;
  color: var(--el-text-color-regular);
}
</style>
