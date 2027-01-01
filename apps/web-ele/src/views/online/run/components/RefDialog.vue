<script lang="ts" setup>
/**
 * 引用选择弹窗（refSelect 单选 / refMulti 多选共用）。
 *
 * 数据流：
 * - 打开时按 meta（目标表/主键/显示列/固定过滤）调 /online/run/lookup 分页加载；
 * - 单选：点击行直接确认；多选：勾选多行后底部确认；
 * - 确认回传 ids（CSV 原始值）与对应 labels（展示用，不进入提交值）。
 */
import { computed, ref, watch } from 'vue';

import {
  ElButton,
  ElCheckbox,
  ElDialog,
  ElInput,
  ElMessage,
  ElPagination,
} from 'element-plus';

import {
  runLookup,
  type LookupColumnMeta,
  type LookupRow,
} from '#/api/online';
import type { RefMeta } from '../meta';
import { labelOfRow } from '../meta';

const props = withDefaults(
  defineProps<{
    modelValue: boolean;
    formId: string;
    meta: RefMeta;
    multiple?: boolean;
    title?: string;
    /** 当前已选 id 列表（多选回显勾选态） */
    selected?: Array<string | number>;
  }>(),
  {
    multiple: false,
    title: '选择',
    selected: () => [],
  },
);

const emit = defineEmits<{
  'update:modelValue': [visible: boolean];
  confirm: [payload: { ids: string[]; labels: string[] }];
}>();

const keyword = ref('');
const rows = ref<LookupRow[]>([]);
const total = ref(0);
const pageNum = ref(1);
const pageSize = ref(10);
const loading = ref(false);
/** 后端返回的列元数据（含 columnComment），用于未显式配置显示列时的兜底表头 */
const remoteColumns = ref<LookupColumnMeta[]>([]);
/** 多选勾选：id -> label */
const checked = ref<Map<string, string>>(new Map());

const resolved = computed(
  () => Boolean(props.meta.tableName || props.meta.tableModelId),
);

const columns = computed<LookupColumnMeta[]>(() => {
  const configured = (props.meta.columns ?? []).filter((c) => c.columnName);
  if (configured.length > 0) return configured;
  // 优先用后端列元数据（带中文注释），排除主键/审计列，label 列排最前
  const auditCols = new Set([
    'id',
    'create_by',
    'create_time',
    'update_by',
    'update_time',
    'deleted_flag',
  ]);
  const candidates = (remoteColumns.value ?? []).filter(
    (c) => c.columnName && !auditCols.has(c.columnName),
  );
  if (candidates.length > 0) {
    const label = props.meta.labelColumn;
    const sorted = label
      ? [
          ...candidates.filter((c) => c.columnName === label),
          ...candidates.filter((c) => c.columnName !== label),
        ]
      : candidates;
    return sorted.slice(0, 5);
  }
  // 兜底：取首行非主键/非审计列
  const sample = rows.value[0];
  if (!sample) return [];
  const keys = Object.keys(sample)
    .filter((k) => !auditCols.has(k) && k !== '_label' && !k.startsWith('_'))
    .slice(0, 5);
  const label = props.meta.labelColumn;
  if (label && keys.includes(label)) {
    keys.splice(keys.indexOf(label), 1);
    keys.unshift(label);
  }
  return keys.map((columnName) => ({ columnName, columnComment: undefined }));
});

function rowId(row: LookupRow): string {
  const pk = props.meta.pkColumn;
  const raw = pk && row[pk] !== undefined ? row[pk] : row.id;
  return String(raw ?? '');
}

function rowLabel(row: LookupRow): string {
  return labelOfRow(row, props.meta.labelColumn);
}

async function query() {
  if (!resolved.value) return;
  loading.value = true;
  try {
    const res = await runLookup({
      formId: props.formId,
      tableName: props.meta.tableName,
      tableModelId: props.meta.tableModelId,
      keyword: keyword.value.trim() || undefined,
      filters: props.meta.filters,
      pageNum: pageNum.value,
      pageSize: pageSize.value,
    });
    rows.value = res.rows ?? [];
    total.value = Number(res.total ?? 0);
    if (Array.isArray(res.columns) && res.columns.length > 0) {
      remoteColumns.value = res.columns;
    }
  } catch (error: any) {
    ElMessage.error(error?.message ?? '加载关联数据失败');
    rows.value = [];
    total.value = 0;
  } finally {
    loading.value = false;
  }
}

function toggleCheck(row: LookupRow, checkedState: boolean) {
  const id = rowId(row);
  if (!id) return;
  const next = new Map(checked.value);
  if (checkedState) next.set(id, rowLabel(row));
  else next.delete(id);
  checked.value = next;
}

function isChecked(row: LookupRow): boolean {
  return checked.value.has(rowId(row));
}

function confirmSingle(row: LookupRow) {
  const id = rowId(row);
  if (!id) return;
  emit('confirm', { ids: [id], labels: [rowLabel(row)] });
  emit('update:modelValue', false);
}

function confirmMulti() {
  if (checked.value.size === 0) {
    ElMessage.warning('请至少选择一条记录');
    return;
  }
  const ids = [...checked.value.keys()];
  const labels = ids.map((id) => checked.value.get(id) ?? '');
  emit('confirm', { ids, labels });
  emit('update:modelValue', false);
}

function onSearch() {
  pageNum.value = 1;
  void query();
}

function onPageChange(page: number) {
  pageNum.value = page;
  void query();
}

watch(
  () => props.modelValue,
  (visible) => {
    if (visible) {
      keyword.value = '';
      pageNum.value = 1;
      checked.value = new Map(
        (props.selected ?? []).map((id) => [String(id), '']),
      );
      void query();
    }
  },
);
</script>

<template>
  <ElDialog
    :model-value="modelValue"
    :title="title"
    width="720px"
    destroy-on-close
    @update:model-value="emit('update:modelValue', $event)"
  >
    <div v-if="!resolved" class="ref-empty">未配置目标数据表，请检查字段引用配置</div>
    <template v-else>
      <div class="ref-filter">
        <ElInput
          v-model="keyword"
          placeholder="输入关键字搜索"
          clearable
          style="width: 240px"
          @keyup.enter="onSearch"
        />
        <ElButton type="primary" size="small" @click="onSearch">查询</ElButton>
      </div>

      <div v-loading="loading" class="ref-table">
        <table class="ref-inner-table">
          <thead>
            <tr>
              <th v-if="multiple" class="ref-col-check">选</th>
              <th v-for="col in columns" :key="col.columnName">
                {{ col.columnComment || col.columnName }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, idx) in rows"
              :key="rowId(row) || idx"
              class="ref-row"
              :class="{ clickable: !multiple }"
              @click="multiple ? undefined : confirmSingle(row)"
            >
              <td v-if="multiple" class="ref-col-check">
                <ElCheckbox
                  :model-value="isChecked(row)"
                  @change="toggleCheck(row, Boolean($event))"
                />
              </td>
              <td v-for="col in columns" :key="col.columnName">
                {{ col.columnName === meta.labelColumn ? rowLabel(row) : row[col.columnName] }}
              </td>
            </tr>
            <tr v-if="!rows.length">
              <td :colspan="(columns.length + (multiple ? 1 : 0))" class="ref-empty">
                暂无数据
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="ref-pager">
        <ElPagination
          :current-page="pageNum"
          :page-size="pageSize"
          :total="total"
          background
          layout="prev, pager, next, total"
          @current-change="onPageChange"
        />
      </div>
    </template>

    <template #footer>
      <ElButton @click="emit('update:modelValue', false)">取消</ElButton>
      <ElButton v-if="multiple" type="primary" @click="confirmMulti">确认选择</ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.ref-filter {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.ref-table {
  max-height: 320px;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.ref-inner-table {
  width: 100%;
  font-size: 13px;
  border-collapse: collapse;
}

.ref-inner-table th,
.ref-inner-table td {
  padding: 8px 10px;
  text-align: left;
  white-space: nowrap;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.ref-inner-table th {
  font-weight: 600;
  background: var(--el-fill-color-light);
}

.ref-row.clickable {
  cursor: pointer;
}

.ref-row.clickable:hover {
  background: var(--el-color-primary-light-9);
}

.ref-col-check {
  width: 44px;
  text-align: center;
}

.ref-empty {
  padding: 40px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.ref-pager {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
