<script lang="ts" setup>
import type { DesignWidget, FormDesignDoc, TableCellPlacement } from './types';

import { ElButton, ElForm } from 'element-plus';

import { styleToObject } from './script';
import WidgetNode from './WidgetNode.vue';

const props = defineProps<{
  detailMode?: boolean;
  doc: FormDesignDoc;
  mobileMode?: boolean;
  selectedKey?: string;
  selectedKind?: string;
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

function onTopDrop(event: DragEvent) {
  event.preventDefault();
  const field =
    event.dataTransfer?.getData('text/lunar-field') ||
    event.dataTransfer?.getData('text/plain');
  const kind = event.dataTransfer?.getData('text/lunar-widget');
  if (field) emit('dropField', field);
  else if (kind) emit('addWidget', kind);
}
</script>

<template>
  <div
    class="edit-canvas"
    :class="{ 'is-detail': detailMode, 'is-mobile': mobileMode }"
    @click="emit('select', 'form')"
  >
    <div class="canvas-page">
      <div class="edit-head">
        <div>
          <span class="form-title">{{
            doc.formKey || (detailMode ? '详情表单' : '编辑表单')
          }}</span>
          <span v-if="detailMode" class="detail-badge">详情页 · 只读预览</span>
          <span v-if="mobileMode" class="detail-badge mobile-badge">
            移动端预览 · 默认满宽
          </span>
          <span class="form-meta">栅格 24 · 标签宽度 {{ doc.labelWidth }}px</span>
        </div>
        <div v-if="!detailMode" class="edit-actions">
          <ElButton size="small" type="primary">保存</ElButton>
          <ElButton size="small">取消</ElButton>
        </div>
      </div>

      <div
        class="edit-body"
        @dragover.prevent
        @drop.prevent="onTopDrop"
        @click.stop="emit('select', 'form')"
      >
        <ElForm
          :label-position="doc.labelPosition"
          :label-width="`${doc.labelWidth}px`"
          :style="styleToObject(doc.formStyle)"
        >
          <div class="edit-grid">
            <WidgetNode
              v-for="widget in doc.widgetList"
              :key="widget.key"
              :detail-mode="detailMode"
              :doc="doc"
              :mobile-mode="mobileMode"
              :selected-key="selectedKey"
              :selected-kind="selectedKind"
              :widget="widget"
              @add-tab="(k) => emit('addTab', k)"
              @add-widget="(k, p) => emit('addWidget', k, p)"
              @drop-field="(f, p) => emit('dropField', f, p)"
              @duplicate-widget="(k) => emit('duplicateWidget', k)"
              @remove-widget="(k) => emit('removeWidget', k)"
              @select="(k, key) => emit('select', k, key)"
              @update-cell="(w, c) => emit('updateCell', w, c)"
            />
          </div>
        </ElForm>
        <div
          class="edit-empty"
          :class="{ 'is-disabled': detailMode }"
          @click="!detailMode && emit('addWidget', 'input')"
        >
          {{
            detailMode
              ? '详情页为只读预览；字段可在右侧属性面板配置，不可在画布新增控件'
              : '拖入字段或点击添加表单控件'
          }}
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.edit-canvas {
  min-height: 100%;
  padding: 16px;
  background: #f3f5f9;
}

.edit-canvas.is-mobile .canvas-page {
  max-width: 430px;
  margin: 0 auto;
}

.edit-canvas.is-mobile .edit-head {
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 16px;
}

.edit-canvas.is-mobile .edit-body {
  padding: 12px 14px 24px;
}

.edit-canvas.is-mobile .edit-grid {
  gap: 8px;
}

.mobile-badge {
  color: #409eff;
  background: #ecf5ff;
}

.canvas-page {
  min-height: 620px;
  background: #fff;
  border: 1px solid #e4e7ed;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgb(0 0 0 / 4%);
}

.edit-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 24px;
  border-bottom: 1px solid #ebeef5;
}

.form-title {
  font-size: 14px;
  font-weight: 600;
  color: #303133;
}

.form-meta {
  margin-left: 8px;
  font-size: 11px;
  color: #909399;
}

.edit-body {
  padding: 20px 24px 30px;
}

.edit-grid {
  display: grid;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  gap: 12px;
}

.edit-empty {
  padding: 24px;
  margin-top: 20px;
  font-size: 12px;
  color: #909399;
  text-align: center;
  cursor: pointer;
  border: 1px dashed #dcdfe6;
  border-radius: 4px;
}

.edit-empty:hover {
  color: #409eff;
  border-color: #a0cfff;
}

.edit-empty.is-disabled {
  color: #909399;
  cursor: default;
}

.edit-empty.is-disabled:hover {
  color: #909399;
  border-color: #e4e7ed;
}

.edit-canvas.is-detail .canvas-page {
  background: #fafafa;
}

.detail-badge {
  padding: 1px 8px;
  margin-left: 8px;
  font-size: 11px;
  color: #e6a23c;
  background: #fdf6ec;
  border: 1px solid #f5dab1;
  border-radius: 3px;
}
</style>
