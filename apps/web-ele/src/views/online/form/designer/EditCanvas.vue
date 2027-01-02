<script lang="ts" setup>
import type { DesignWidget, FormDesignDoc, TableCellPlacement } from './types';

import type { FormSubTable } from '#/api/online/types';

import { computed } from 'vue';

import { ElButton, ElForm, ElTabPane, ElTabs } from 'element-plus';

import { styleToObject } from './script';
import { collectDataTableSubKeys } from './types';
import WidgetNode from './WidgetNode.vue';

const props = defineProps<{
  detailMode?: boolean;
  doc: FormDesignDoc;
  mobileMode?: boolean;
  selectedKey?: string;
  selectedKind?: string;
  subTables?: FormSubTable[];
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

/** 未绑定业务表格（dataTable）的子表：运行期会在页面底部自动渲染 Tabs，画布同步所见即所得预览。 */
const unboundSubTables = computed(() => {
  const list = props.subTables || [];
  if (list.length === 0) return [];
  const bound = new Set(collectDataTableSubKeys(props.doc?.widgetList as any));
  return list.filter(
    (s) => !bound.has(s.edgeId) && !(s.tableName && bound.has(s.tableName)),
  );
});

function previewSubColumns(sub: FormSubTable) {
  const fields = (sub.columns ?? []).filter((f) => f.widgetType !== 'divider');
  const listCols = fields.filter((f) => f.isList);
  return listCols.length > 0 ? listCols : fields;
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
              :sub-tables="subTables"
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

        <!-- 未绑定业务表格的从表：运行期在编辑/详情页底部按 Tabs 自动渲染（所见即所得预览） -->
        <div v-if="unboundSubTables.length" class="edit-subtables" @click.stop>
          <div class="edit-subtables__tip">
            从表 · 运行时自动渲染（未绑定业务表格）
          </div>
          <ElTabs>
            <ElTabPane
              v-for="sub in unboundSubTables"
              :key="sub.edgeId"
              :label="sub.title"
            >
              <div v-if="!detailMode" class="edit-subtables__toolbar">
                <span class="edit-subtables__add">＋ 新增</span>
              </div>
              <div class="edit-subtables__scroll">
                <table class="edit-subtables__table">
                  <thead>
                    <tr>
                      <th
                        v-for="f in previewSubColumns(sub)"
                        :key="f.fieldKey ?? ''"
                      >
                        {{ f.label }}
                      </th>
                      <th v-if="!detailMode" class="edit-subtables__op">
                        操作
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td
                        :colspan="
                          previewSubColumns(sub).length + (detailMode ? 0 : 1)
                        "
                        class="edit-subtables__empty"
                      >
                        暂无数据
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </ElTabPane>
          </ElTabs>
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

.edit-subtables {
  padding-top: 8px;
  margin-top: 20px;
  cursor: default;
  border-top: 1px dashed #e4e7ed;
}

.edit-subtables__tip {
  margin-bottom: 4px;
  font-size: 11px;
  color: #909399;
}

.edit-subtables__toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 6px;
}

.edit-subtables__add {
  padding: 2px 10px;
  font-size: 11px;
  color: #fff;
  background: #409eff;
  border-radius: 4px;
}

.edit-subtables__scroll {
  overflow-x: auto;
}

.edit-subtables__table {
  width: 100%;
  border-collapse: collapse;
  background: #fff;
  border: 1px solid #ebeef5;
  border-radius: 6px;
}

.edit-subtables__table th,
.edit-subtables__table td {
  padding: 6px 10px;
  font-size: 12px;
  text-align: left;
  border-bottom: 1px solid #ebeef5;
}

.edit-subtables__table th {
  font-weight: 500;
  color: #606266;
  background: #f8f8f9;
}

.edit-subtables__op {
  width: 96px;
  color: #409eff;
  text-align: center;
  white-space: nowrap;
}

.edit-subtables__empty {
  color: #909399;
  text-align: center;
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
