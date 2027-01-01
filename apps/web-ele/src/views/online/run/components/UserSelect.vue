<script lang="ts" setup>
/**
 * 人员选择（userSelect）：远程搜索 /online/run/userLookup。
 * - 值存 userId；显示 realName（空则 username）；
 * - 回显：父组件把 detail `_labels[col]` 经 label prop 传入，缺选项时原样展示。
 */
import { computed, ref, watch } from 'vue';

import { ElOption, ElSelect } from 'element-plus';

import { runUserLookup, type UserLookupRow } from '#/api/online';

interface UserOption {
  value: string;
  label: string;
  raw?: UserLookupRow;
}

const props = withDefaults(
  defineProps<{
    modelValue?: string;
    formId: string;
    disabled?: boolean;
    placeholder?: string;
    /** 回显标签（来自 detail _labels），无匹配选项时兜底展示 */
    label?: string;
  }>(),
  {
    disabled: false,
    placeholder: '输入姓名/账号搜索',
    label: '',
  },
);

const emit = defineEmits<{
  'update:modelValue': [value: string];
  change: [value: string, row?: UserLookupRow];
}>();

const options = ref<UserOption[]>([]);
const keyword = ref('');
const loading = ref(false);

const selected = computed({
  get: () => (props.modelValue === undefined || props.modelValue === null ? '' : String(props.modelValue)),
  set: (v: string) => emit('update:modelValue', v),
});

function toOption(row: UserLookupRow): UserOption {
  return {
    value: String(row.userId),
    label: row.realName || row.username,
    raw: row,
  };
}

async function remoteMethod(query: string) {
  keyword.value = query;
  if (!props.formId) return;
  loading.value = true;
  try {
    const res = await runUserLookup({ formId: props.formId, keyword: query || undefined });
    options.value = (res ?? []).map(toOption);
  } catch {
    options.value = [];
  } finally {
    loading.value = false;
  }
}

function onChange(value: string) {
  const row = options.value.find((o) => o.value === value)?.raw;
  emit('change', value, row);
}

// 外部值回显：无匹配选项时塞入兜底选项展示 label
watch(
  () => props.modelValue,
  (val) => {
    const current = val === undefined || val === null ? '' : String(val);
    if (!current) return;
    const hit = options.value.some((o) => o.value === current);
    if (!hit) {
      options.value = [
        { value: current, label: props.label || current },
        ...options.value,
      ];
    }
  },
  { immediate: true },
);

watch(
  () => props.label,
  (label) => {
    if (!selected.value || !label) return;
    const opt = options.value.find((o) => o.value === selected.value);
    if (opt && opt.label !== label) opt.label = label;
  },
);

// 首次挂载预载一批人员，避免下拉空白
void remoteMethod('');
</script>

<template>
  <ElSelect
    v-model="selected"
    :disabled="disabled"
    :placeholder="placeholder"
    filterable
    remote
    clearable
    :remote-method="remoteMethod"
    :loading="loading"
    class="w-full"
    @change="onChange"
  >
    <ElOption v-for="opt in options" :key="opt.value" :label="opt.label" :value="opt.value">
      <span>{{ opt.label }}</span>
      <span v-if="opt.raw?.departmentName" class="user-dept">
        ｜{{ opt.raw.departmentName }}
      </span>
    </ElOption>
  </ElSelect>
</template>

<style scoped>
.w-full {
  width: 100%;
}

.user-dept {
  margin-left: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
