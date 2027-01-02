<script lang="ts" setup>
/* 在线表单预置组件：轻量富文本编辑器（contenteditable + 常用工具栏，无额外重型依赖） */
import { computed, nextTick, onMounted, ref, watch } from 'vue';

import { sanitizeRichHtml } from './presets';

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    height?: number;
    modelValue?: string;
    placeholder?: string;
    toolbar?: boolean;
  }>(),
  {
    disabled: false,
    height: 180,
    modelValue: '',
    placeholder: '请输入内容',
    toolbar: true,
  },
);

const emit = defineEmits<{ 'update:modelValue': [value: string] }>();

const editorRef = ref<HTMLDivElement>();
const displayHtml = computed(() => {
  const html = sanitizeRichHtml(props.modelValue);
  if (html) return html;
  const escapes: Record<string, string> = {
    '"': '&quot;',
    '&': '&amp;',
    "'": '&#39;',
    '<': '&lt;',
    '>': '&gt;',
  };
  const placeholder = String(props.placeholder || '').replaceAll(
    /[&<>"']/g,
    (char) => escapes[char] || '',
  );
  return `<span class="preset-rte__empty">${placeholder}</span>`;
});

const COMMANDS: Array<{ cmd: string; label: string; title: string }> = [
  { cmd: 'bold', label: 'B', title: '加粗' },
  { cmd: 'italic', label: 'I', title: '斜体' },
  { cmd: 'underline', label: 'U', title: '下划线' },
  { cmd: 'insertUnorderedList', label: '•', title: '无序列表' },
  { cmd: 'insertOrderedList', label: '1.', title: '有序列表' },
  { cmd: 'removeFormat', label: '⌫', title: '清除格式' },
];

function syncFromModel() {
  const el = editorRef.value;
  if (!el) return;
  const html = props.modelValue || '';
  if (el.innerHTML !== html) el.innerHTML = html;
}

const linkUrl = ref('');
const linkVisible = ref(false);

function toggleLink() {
  if (props.disabled) return;
  linkVisible.value = !linkVisible.value;
  if (!linkVisible.value) linkUrl.value = '';
}

function exec(cmd: string) {
  if (props.disabled) return;
  editorRef.value?.focus();
  document.execCommand(cmd, false);
  emitChange();
}

function applyLink() {
  const input = linkUrl.value.trim();
  if (!input) {
    toggleLink();
    return;
  }
  const url = /^(https?:\/\/|mailto:)/i.test(input)
    ? input
    : `https://${input}`;
  editorRef.value?.focus();
  document.execCommand('createLink', false, url);
  emitChange();
  linkUrl.value = '';
  linkVisible.value = false;
}

function emitChange() {
  emit('update:modelValue', editorRef.value?.innerHTML ?? '');
}

onMounted(() => {
  if (!props.disabled) void nextTick(syncFromModel);
});

watch(
  () => props.modelValue,
  () => {
    if (props.disabled) return;
    if (editorRef.value && document.activeElement !== editorRef.value) {
      syncFromModel();
    }
  },
);
</script>

<template>
  <div class="preset-rte" :class="{ 'is-disabled': disabled }">
    <div
      v-if="!disabled && toolbar"
      class="preset-rte__toolbar"
      @mousedown.prevent
    >
      <button
        v-for="item in COMMANDS"
        :key="item.cmd"
        type="button"
        :title="item.title"
        @click="exec(item.cmd)"
      >
        {{ item.label }}
      </button>
      <button type="button" title="插入链接" @click="toggleLink">🔗</button>
    </div>
    <div v-if="!disabled && linkVisible" class="preset-rte__linkbar">
      <input
        v-model="linkUrl"
        placeholder="https://example.com"
        type="url"
        @keydown.enter.prevent="applyLink"
      />
      <button type="button" @click="applyLink">确定</button>
      <button type="button" @click="toggleLink">取消</button>
    </div>
    <!-- eslint-disable vue/no-v-html -- 富文本为设计者在表单设计中录入的受控内容 -->
    <div
      v-if="disabled"
      class="preset-rte__body is-readonly"
      :style="{ minHeight: `${height}px` }"
      v-html="displayHtml"
    ></div>
    <!-- eslint-enable vue/no-v-html -->
    <div
      v-else
      ref="editorRef"
      class="preset-rte__body"
      :data-placeholder="placeholder"
      contenteditable="true"
      :style="{ minHeight: `${height}px` }"
      @input="emitChange"
      @blur="emitChange"
    ></div>
  </div>
</template>

<style scoped>
.preset-rte {
  width: 100%;
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
}

.preset-rte__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 4px 6px;
  background: var(--el-fill-color-light);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.preset-rte__toolbar button {
  min-width: 26px;
  padding: 2px 6px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 3px;
}

.preset-rte__toolbar button:hover {
  background: var(--el-fill-color);
  border-color: var(--el-border-color-lighter);
}

.preset-rte__linkbar {
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 4px 6px;
  background: var(--el-fill-color-lighter);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.preset-rte__linkbar input {
  flex: 1;
  min-width: 0;
  height: 24px;
  padding: 0 6px;
  font-size: 12px;
  color: var(--el-text-color-primary);
  outline: none;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 3px;
}

.preset-rte__linkbar button {
  padding: 2px 8px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 3px;
}

.preset-rte__body {
  padding: 8px 10px;
  overflow-y: auto;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-primary);
  outline: none;
}

.preset-rte__body:empty::before {
  color: var(--el-text-color-placeholder);
  pointer-events: none;
  content: attr(data-placeholder);
}

.preset-rte__body.is-readonly {
  overflow: visible;
  background: var(--el-fill-color-lighter);
}

.preset-rte__empty {
  color: var(--el-text-color-placeholder);
}
</style>
