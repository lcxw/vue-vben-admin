<script lang="ts" setup>
import type { FormSubTable } from '#/api/online/types';

import { computed } from 'vue';

const props = defineProps<{
  loading?: boolean;
  subTables: FormSubTable[];
}>();

const columnsOf = (sub: FormSubTable) =>
  (sub.columns ?? []).map((c) => c.label || c.fieldKey || c.column || '');

const relationLabel = computed(() => (type?: string) => {
  if (type === 'MANY_TO_MANY') return 'M:N 桥接';
  return '1:N';
});
</script>

<template>
  <div class="subtable-panel">
    <div class="subtable-head">
      <span class="subtable-title">子表配置（只读）</span>
      <span class="subtable-sub">由关系边推导；已绑定业务表格的子表在画布按组件位置所见即所得呈现，未绑定的在编辑/详情页底部自动渲染
        Tabs；如需调整请在数据模型 / 关系设计中维护</span>
    </div>

    <div v-if="loading" class="subtable-empty">子表配置加载中…</div>
    <div v-else-if="!subTables.length" class="subtable-empty">
      当前表单未配置子表（无一对多 / 多对多关系）
    </div>

    <div v-else class="subtable-list">
      <div
        v-for="sub in subTables"
        :key="sub.edgeId || sub.tableId || sub.title"
        class="subtable-card"
      >
        <div class="subtable-card-head">
          <span class="subtable-card-title">{{ sub.title }}</span>
          <span class="subtable-tag">{{
            relationLabel(sub.relationType)
          }}</span>
          <span v-if="sub.dialogFormId" class="subtable-tag">行编辑表单 {{ sub.dialogFormId }}</span>
        </div>
        <div class="subtable-meta">
          <span>表名：{{ sub.tableName || sub.tableId || '-' }}</span>
          <span>外键列：{{ sub.fkColumn || '-' }}</span>
          <span v-if="sub.masterColumn">主表列：{{ sub.masterColumn }}</span>
          <span v-if="sub.bridgeTable">桥接表：{{ sub.bridgeTable }}</span>
        </div>
        <div v-if="columnsOf(sub).length" class="subtable-columns">
          <span
            v-for="col in columnsOf(sub)"
            :key="col"
            class="subtable-column"
          >
            {{ col }}
          </span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.subtable-panel {
  padding: 14px 16px;
  margin: 0 16px 16px;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
}

.subtable-head {
  display: flex;
  gap: 10px;
  align-items: baseline;
  margin-bottom: 10px;
}

.subtable-title {
  flex: none;
  font-size: 13px;
  font-weight: 600;
  color: #303133;
  white-space: nowrap;
}

.subtable-sub {
  font-size: 11px;
  color: #909399;
}

.subtable-empty {
  padding: 16px;
  font-size: 12px;
  color: #909399;
  text-align: center;
  border: 1px dashed #e4e7ed;
  border-radius: 4px;
}

.subtable-list {
  display: grid;
  gap: 10px;
}

.subtable-card {
  padding: 10px 12px;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}

.subtable-card-head {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 6px;
}

.subtable-card-title {
  font-size: 13px;
  font-weight: 600;
  color: #303133;
}

.subtable-tag {
  padding: 1px 8px;
  font-size: 11px;
  color: #606266;
  background: #f4f4f5;
  border-radius: 3px;
}

.subtable-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 14px;
  margin-bottom: 6px;
  font-size: 12px;
  color: #606266;
}

.subtable-columns {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.subtable-column {
  padding: 1px 8px;
  font-size: 11px;
  color: #409eff;
  background: #ecf5ff;
  border-radius: 3px;
}
</style>
