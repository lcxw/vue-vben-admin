<script lang="ts" setup>
import type { OnlineDictVO, SchemaTableVO } from '#/api/online';
import type {
  ModelColumnV6,
  ModelEdgeV6,
  ModelTableV6,
} from '#/api/online/modelV6';

/** 表与字段 Tab：当前数据源下表模型 + 字段模型维护，支持从物理表反射导入。 */
import { computed, ref, watch } from 'vue';

import {
  ElButton,
  ElCheckbox,
  ElDialog,
  ElInput,
  ElMessage,
  ElOption,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import { ONLINE_FILTER_TYPES, ONLINE_WIDGET_TYPES } from '#/api/online';
import { getSchemaTables, importTableModel } from '#/api/online/modeling';
import {
  deleteTable,
  listColumns,
  listEdges,
  listTables,
  saveColumn,
} from '#/api/online/modelV6';

import { confirmAction, usePermission } from '../../../system/shared/helpers';

const props = defineProps<{
  dblinkCode: string;
  dsId: string;
  dictList: OnlineDictVO[];
}>();

const { has } = usePermission();

const FIELD_KIND_OPTIONS = [
  { label: '普通', value: 'normal' },
  { label: '字典', value: 'dict' },
  { label: '用户', value: 'user' },
  { label: '部门', value: 'dept' },
  { label: '创建时间', value: 'createTime' },
  { label: '更新时间', value: 'updateTime' },
];

const tables = ref<ModelTableV6[]>([]);
const edges = ref<ModelEdgeV6[]>([]);
const columns = ref<ModelColumnV6[]>([]);
const currentTableId = ref('');
const tablesLoading = ref(false);
const columnsLoading = ref(false);

const importVisible = ref(false);
const schemaOptions = ref<SchemaTableVO[]>([]);
const selectedTables = ref<string[]>([]);
const importing = ref(false);

const currentTable = computed(
  () =>
    tables.value.find((t) => t.tableModelId === currentTableId.value) ?? null,
);

/** 当前表中被关系边引用的列名集合 */
const referencedCols = computed(() => {
  const set = new Set<string>();
  edges.value.forEach((e) => {
    if (e.fromTableId === currentTableId.value && e.fromColumn) {
      set.add(e.fromColumn);
    }
    if (e.toTableId === currentTableId.value && e.toColumn) {
      set.add(e.toColumn);
    }
    if (e.bridgeTableId === currentTableId.value) {
      if (e.bridgeFromCol) set.add(e.bridgeFromCol);
      if (e.bridgeToCol) set.add(e.bridgeToCol);
    }
  });
  return set;
});

async function loadTables() {
  if (!props.dsId) {
    tables.value = [];
    edges.value = [];
    return;
  }
  tablesLoading.value = true;
  try {
    const [tableRows, edgeRows] = await Promise.all([
      listTables(props.dsId),
      listEdges(props.dsId),
    ]);
    tables.value = tableRows;
    edges.value = edgeRows;
    if (!tables.value.some((t) => t.tableModelId === currentTableId.value)) {
      currentTableId.value = tables.value[0]?.tableModelId ?? '';
    }
  } finally {
    tablesLoading.value = false;
  }
}

async function loadColumns() {
  if (!currentTableId.value) {
    columns.value = [];
    return;
  }
  columnsLoading.value = true;
  try {
    columns.value = await listColumns(currentTableId.value);
  } finally {
    columnsLoading.value = false;
  }
}

watch(
  () => props.dsId,
  () => {
    currentTableId.value = '';
    void loadTables();
  },
);

watch(currentTableId, () => void loadColumns());

void loadTables();

async function openImport() {
  if (!props.dblinkCode) {
    ElMessage.warning('请先在顶部选择数据库连接');
    return;
  }
  if (!props.dsId) {
    ElMessage.warning('请先选择数据源');
    return;
  }
  selectedTables.value = [];
  schemaOptions.value = await getSchemaTables(props.dblinkCode);
  importVisible.value = true;
}

async function submitImport() {
  if (selectedTables.value.length === 0) {
    ElMessage.warning('请选择要导入的物理表');
    return;
  }
  importing.value = true;
  try {
    let success = 0;
    for (const tableName of selectedTables.value) {
      await importTableModel({
        dsId: props.dsId,
        dblinkCode: props.dblinkCode,
        tableName,
      });
      success += 1;
    }
    ElMessage.success(`已导入 ${success} 张表`);
    importVisible.value = false;
    await loadTables();
  } finally {
    importing.value = false;
  }
}

async function saveRow(row: ModelColumnV6) {
  const saved = await saveColumn({ ...row }).catch(() => null);
  if (saved) {
    ElMessage.success('字段已保存');
    await loadColumns();
  }
}

async function saveAll() {
  if (columns.value.length === 0) return;
  for (const col of columns.value) {
    const saved = await saveColumn({ ...col }).catch(() => null);
    if (!saved) return;
  }
  ElMessage.success('字段已全部保存');
  await loadColumns();
}

async function onDeleteTable(row: ModelTableV6) {
  if (!(await confirmAction(`确定删除表模型「${row.tableName}」及其字段？`))) {
    return;
  }
  const id = row.tableModelId;
  if (!id) return;
  await deleteTable(id).catch(() => null);
  ElMessage.success('已删除');
  await loadTables();
}

function selectTable(row: ModelTableV6) {
  currentTableId.value = row.tableModelId ?? '';
}
</script>

<template>
  <div v-if="!props.dsId" class="panel-empty">
    请先在「数据源」中选择或新建数据源，再维护表与字段。
  </div>

  <div v-else class="table-field-wrap">
    <div class="table-list">
      <div class="panel-toolbar">
        <ElButton
          v-if="has('online:modeler:save')"
          type="primary"
          size="small"
          :disabled="!props.dblinkCode || !props.dsId"
          @click="openImport"
        >
          从物理表导入
        </ElButton>
      </div>
      <ElTable
        :data="tables"
        border
        size="small"
        row-key="tableModelId"
        :loading="tablesLoading"
        highlight-current-row
        @row-click="selectTable"
      >
        <ElTableColumn label="物理表名" min-width="160">
          <template #default="{ row }">
            <div class="table-name">{{ row.tableName }}</div>
            <div v-if="row.tableComment" class="table-comment">
              {{ row.tableComment }}
            </div>
          </template>
        </ElTableColumn>
        <ElTableColumn label="主键" width="110">
          <template #default="{ row }">{{ row.primaryKey || '-' }}</template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="80" fixed="right">
          <template #default="{ row }">
            <ElButton
              v-if="has('online:modeler:save')"
              link
              type="danger"
              size="small"
              @click.stop="onDeleteTable(row as ModelTableV6)"
            >
              删除
            </ElButton>
          </template>
        </ElTableColumn>
        <template #empty>
          <div class="panel-empty">当前数据源暂无表模型</div>
        </template>
      </ElTable>
    </div>

    <div class="column-list">
      <div class="panel-toolbar">
        <div class="column-title">
          <template v-if="currentTable">
            字段 · {{ currentTable.tableName }}
            <span v-if="currentTable.tableComment" class="table-comment">
              （{{ currentTable.tableComment }}）
            </span>
          </template>
          <template v-else>字段列表</template>
        </div>
        <ElButton
          v-if="has('online:modeler:save')"
          type="primary"
          size="small"
          :disabled="!columns.length"
          @click="saveAll"
        >
          保存全部
        </ElButton>
      </div>

      <ElTable
        :data="columns"
        border
        size="small"
        v-loading="columnsLoading"
        :max-height="460"
      >
        <ElTableColumn label="标题" min-width="150">
          <template #default="{ row }">
            <ElInput
              v-model="row.columnComment"
              size="small"
              placeholder="字段标题"
            />
          </template>
        </ElTableColumn>
        <ElTableColumn label="列名" min-width="140">
          <template #default="{ row }">
            <span>{{ row.columnName }}</span>
            <ElTag
              v-if="row.isPk === 1"
              size="small"
              type="warning"
              class="ml-1"
            >
              PK
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="控件类型" width="130">
          <template #default="{ row }">
            <ElSelect v-model="row.widgetType" size="small" class="w-full">
              <ElOption
                v-for="w in ONLINE_WIDGET_TYPES"
                :key="w.value"
                :label="w.label"
                :value="w.value"
              />
            </ElSelect>
          </template>
        </ElTableColumn>
        <ElTableColumn label="字典编码" width="150">
          <template #default="{ row }">
            <ElSelect
              v-model="row.dictCode"
              size="small"
              clearable
              filterable
              placeholder="可选"
            >
              <ElOption
                v-for="d in props.dictList"
                :key="d.dictId"
                :label="`${d.dictName}（${d.dictCode}）`"
                :value="d.dictCode"
              />
            </ElSelect>
          </template>
        </ElTableColumn>
        <ElTableColumn label="查询" width="64" align="center">
          <template #default="{ row }">
            <ElCheckbox
              v-model="row.isQuery"
              :true-value="1"
              :false-value="0"
            />
          </template>
        </ElTableColumn>
        <ElTableColumn label="列表" width="64" align="center">
          <template #default="{ row }">
            <ElCheckbox v-model="row.isList" :true-value="1" :false-value="0" />
          </template>
        </ElTableColumn>
        <ElTableColumn label="表单" width="64" align="center">
          <template #default="{ row }">
            <ElCheckbox v-model="row.isForm" :true-value="1" :false-value="0" />
          </template>
        </ElTableColumn>
        <ElTableColumn label="过滤方式" width="110">
          <template #default="{ row }">
            <ElSelect v-model="row.filterType" size="small" class="w-full">
              <ElOption
                v-for="f in ONLINE_FILTER_TYPES"
                :key="f.value"
                :label="f.label"
                :value="f.value"
              />
            </ElSelect>
          </template>
        </ElTableColumn>
        <ElTableColumn label="字段语义" width="120">
          <template #default="{ row }">
            <ElSelect
              v-model="row.fieldKind"
              size="small"
              filterable
              allow-create
              placeholder="normal"
            >
              <ElOption
                v-for="k in FIELD_KIND_OPTIONS"
                :key="k.value"
                :label="k.label"
                :value="k.value"
              />
            </ElSelect>
          </template>
        </ElTableColumn>
        <ElTableColumn label="引用" width="80" align="center">
          <template #default="{ row }">
            <ElTag
              v-if="referencedCols.has(row.columnName)"
              size="small"
              type="info"
            >
              被引用
            </ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="80" fixed="right">
          <template #default="{ row }">
            <ElButton
              v-if="has('online:modeler:save')"
              link
              type="primary"
              size="small"
              @click="saveRow(row as ModelColumnV6)"
            >
              保存
            </ElButton>
          </template>
        </ElTableColumn>
        <template #empty>
          <div class="panel-empty">从左侧选择一张表查看字段</div>
        </template>
      </ElTable>
    </div>
  </div>

  <ElDialog v-model="importVisible" title="从物理表导入" width="560px">
    <ElSelect
      v-model="selectedTables"
      multiple
      filterable
      collapse-tags
      collapse-tags-tooltip
      class="w-full"
      placeholder="选择要导入的物理表"
    >
      <ElOption
        v-for="t in schemaOptions"
        :key="t.tableName"
        :label="
          t.tableComment ? `${t.tableName}（${t.tableComment}）` : t.tableName
        "
        :value="t.tableName"
      />
    </ElSelect>
    <template #footer>
      <ElButton @click="importVisible = false">取消</ElButton>
      <ElButton type="primary" :loading="importing" @click="submitImport">
        导入
      </ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.table-field-wrap {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.table-list {
  flex-shrink: 0;
  width: 340px;
}

.column-list {
  flex: 1;
  min-width: 0;
}

.panel-toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.column-title {
  font-size: 14px;
  font-weight: 500;
}

.table-name {
  font-weight: 500;
}

.table-comment {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.panel-empty {
  padding: 40px 0;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
