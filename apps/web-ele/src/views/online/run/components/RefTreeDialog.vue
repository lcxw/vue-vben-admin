<script lang="ts" setup>
/**
 * 树形选择弹窗（refTree，自关联上级，如项目父级）。
 * 调 /online/run/tree 拿平铺行，前端建树；编辑态 excludeId 排除当前记录及其子树。
 */
import { computed, ref, watch } from 'vue';

import { ElButton, ElDialog, ElMessage, ElTree } from 'element-plus';

import { runTree, type TreeRow } from '#/api/online';
import type { RefMeta } from '../meta';

interface TreeNode {
  id: string;
  label: string;
  children: TreeNode[];
}

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    formId: string;
    meta: RefMeta;
    /** 编辑态当前记录主键（自关联时不允许选自己/自己的下级） */
    excludeId?: any;
    selectedId?: any;
    title?: string;
  }>(),
  {
    excludeId: undefined,
    selectedId: undefined,
    title: '选择上级',
  },
);

const emit = defineEmits<{
  'update:modelValue': [visible: boolean];
  confirm: [payload: { id: string; label: string }];
  clear: [];
}>();

const treeData = ref<TreeNode[]>([]);
const loading = ref(false);
const selectedKey = ref<string | undefined>(undefined);

const resolved = computed(
  () => Boolean(props.meta.tableName || props.meta.tableModelId),
);

async function loadTree() {
  if (!resolved.value) return;
  loading.value = true;
  try {
    const res = await runTree({
      formId: props.formId,
      tableName: props.meta.tableName,
      tableModelId: props.meta.tableModelId,
      parentColumn: props.meta.parentColumn || 'parent_id',
      labelColumn: props.meta.labelColumn,
      excludeId: props.excludeId,
    });
    const rows = res.rows ?? [];
    const excluded = new Set<string>();
    const excludeRaw =
      props.excludeId === undefined || props.excludeId === null
        ? ''
        : String(props.excludeId);
    if (excludeRaw) excluded.add(excludeRaw);

    const nodes = new Map<string, TreeNode>();
    rows.forEach((row: TreeRow) => {
      const id = String(row.id ?? '');
      if (!id || excluded.has(id)) return;
      nodes.set(id, { id, label: row.label || id, children: [] });
    });
    // 排除被排除节点的子树
    nodes.forEach((node) => {
      const parentId = String(
        rows.find((r) => String(r.id ?? '') === node.id)?.parentId ?? '',
      );
      if (excluded.has(parentId)) excluded.add(node.id);
    });

    const roots: TreeNode[] = [];
    rows.forEach((row: TreeRow) => {
      const id = String(row.id ?? '');
      const node = nodes.get(id);
      if (!node) return;
      const parentId = String(row.parentId ?? '');
      const parent = parentId ? nodes.get(parentId) : undefined;
      if (parent) parent.children.push(node);
      else roots.push(node);
    });
    treeData.value = roots;
    selectedKey.value =
      props.selectedId === undefined || props.selectedId === null
        ? undefined
        : String(props.selectedId);
  } catch (error: any) {
    ElMessage.error(error?.message ?? '加载树形数据失败');
    treeData.value = [];
  } finally {
    loading.value = false;
  }
}

function onNodeClick(node: TreeNode) {
  selectedKey.value = node.id;
}

function confirmSelect() {
  if (!selectedKey.value) {
    ElMessage.warning('请选择一个节点');
    return;
  }
  const findLabel = (nodes: TreeNode[]): string | undefined => {
    for (const n of nodes) {
      if (n.id === selectedKey.value) return n.label;
      const child = findLabel(n.children);
      if (child !== undefined) return child;
    }
    return undefined;
  };
  emit('confirm', { id: selectedKey.value, label: findLabel(treeData.value) ?? '' });
  emit('update:modelValue', false);
}

function clearSelect() {
  emit('clear');
  emit('update:modelValue', false);
}

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) void loadTree();
  },
);
</script>

<template>
  <ElDialog
    :model-value="modelValue"
    :title="title"
    width="480px"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="!resolved" class="tree-empty">未配置目标数据表，请检查字段引用配置</div>
    <div v-loading="loading" class="tree-body">
      <ElTree
        v-if="treeData.length"
        :data="treeData"
        node-key="id"
        highlight-current
        default-expand-all
        :props="{ label: 'label', children: 'children' }"
        :current-node-key="selectedKey"
        @node-click="onNodeClick"
      />
      <div v-else class="tree-empty">暂无数据</div>
    </div>
    <template #footer>
      <ElButton @click="emit('update:modelValue', false)">取消</ElButton>
      <ElButton @click="clearSelect">清空（根节点）</ElButton>
      <ElButton type="primary" @click="confirmSelect">确认选择</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.tree-body {
  min-height: 160px;
  max-height: 360px;
  overflow: auto;
}

.tree-empty {
  padding: 40px;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
