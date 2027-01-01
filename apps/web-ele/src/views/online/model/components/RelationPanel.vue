<script lang="ts" setup>
import type {
  ModelColumnV6,
  ModelEdgeV6,
  ModelTableV6,
} from '#/api/online/modelV6';

/** 关系 Tab：当前数据源下的对等关系边列表 + 新增/编辑/删除，含 M:N 桥接配置。 */
import { computed, reactive, ref, watch } from 'vue';

import {
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElMessage,
  ElOption,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import {
  deleteEdge,
  listColumns,
  listEdges,
  listTables,
  saveEdge,
} from '#/api/online/modelV6';

import { confirmAction, usePermission } from '../../../system/shared/helpers';

const props = defineProps<{
  dsId: string;
}>();

const { has } = usePermission();

const CARDINALITY_OPTIONS = [
  { label: '一对一（1:1）', value: 'ONE_TO_ONE' },
  { label: '一对多（1:N）', value: 'ONE_TO_MANY' },
  { label: '多对一（N:1）', value: 'MANY_TO_ONE' },
  { label: '多对多（N:M）', value: 'MANY_TO_MANY' },
];

const JOIN_TYPE_OPTIONS = [
  { label: 'INNER', value: 'INNER' },
  { label: 'LEFT', value: 'LEFT' },
];

const DIRECTION_OPTIONS = [
  { label: '有向', value: 'DIRECTED' },
  { label: '无向', value: 'UNDIRECTED' },
];

const edges = ref<ModelEdgeV6[]>([]);
const tables = ref<ModelTableV6[]>([]);
const columnsMap = ref<Record<string, ModelColumnV6[]>>({});

const dialogVisible = ref(false);
const saving = ref(false);
const editing = ref<ModelEdgeV6 | null>(null);

const form = reactive<ModelEdgeV6>({
  edgeName: '',
  fromTableId: '',
  fromColumn: '',
  toTableId: '',
  toColumn: '',
  cardinality: 'MANY_TO_ONE',
  joinType: 'LEFT',
  direction: 'DIRECTED',
  bridgeTableId: '',
  bridgeFromCol: '',
  bridgeToCol: '',
  showOrder: 0,
});

const isManyToMany = computed(() => form.cardinality === 'MANY_TO_MANY');

function tableName(id?: string): string {
  const t = tables.value.find((item) => item.tableModelId === id);
  return t ? t.tableName : (id ?? '-');
}

function columnsOf(tableId?: string): ModelColumnV6[] {
  return tableId ? (columnsMap.value[tableId] ?? []) : [];
}

function cardinalityLabel(value?: string): string {
  return (
    CARDINALITY_OPTIONS.find((c) => c.value === value)?.label ?? value ?? '-'
  );
}

function cardinalityTagType(value?: string): 'info' | 'primary' | 'warning' {
  if (value === 'MANY_TO_MANY') return 'warning';
  if (value === 'ONE_TO_ONE') return 'info';
  return 'primary';
}

async function load() {
  if (!props.dsId) {
    edges.value = [];
    tables.value = [];
    columnsMap.value = {};
    return;
  }
  const [edgeRows, tableRows] = await Promise.all([
    listEdges(props.dsId),
    listTables(props.dsId),
  ]);
  edges.value = edgeRows;
  tables.value = tableRows;

  const map: Record<string, ModelColumnV6[]> = {};
  await Promise.all(
    tableRows.map(async (t) => {
      const id = t.tableModelId;
      if (!id) return;
      map[id] = await listColumns(id).catch(() => []);
    }),
  );
  columnsMap.value = map;
}

watch(
  () => props.dsId,
  () => void load(),
);
void load();

function resetForm(row?: ModelEdgeV6) {
  Object.assign(form, {
    edgeName: row?.edgeName ?? '',
    fromTableId: row?.fromTableId ?? '',
    fromColumn: row?.fromColumn ?? '',
    toTableId: row?.toTableId ?? '',
    toColumn: row?.toColumn ?? '',
    cardinality: row?.cardinality ?? 'MANY_TO_ONE',
    joinType: row?.joinType ?? 'LEFT',
    direction: row?.direction ?? 'DIRECTED',
    bridgeTableId: row?.bridgeTableId ?? '',
    bridgeFromCol: row?.bridgeFromCol ?? '',
    bridgeToCol: row?.bridgeToCol ?? '',
    showOrder: row?.showOrder ?? 0,
  });
}

function openCreate() {
  editing.value = null;
  resetForm();
  dialogVisible.value = true;
}

function openEdit(row: ModelEdgeV6) {
  editing.value = row;
  resetForm(row);
  dialogVisible.value = true;
}

function onFromTableChange() {
  form.fromColumn = '';
}

function onToTableChange() {
  form.toColumn = '';
}

function onBridgeTableChange() {
  form.bridgeFromCol = '';
  form.bridgeToCol = '';
}

async function onSubmit() {
  if (!form.fromTableId || !form.fromColumn) {
    ElMessage.warning('请选择起点表与起点列');
    return;
  }
  if (!form.toTableId || !form.toColumn) {
    ElMessage.warning('请选择终点表与终点列');
    return;
  }
  if (
    isManyToMany.value &&
    (!form.bridgeTableId || !form.bridgeFromCol || !form.bridgeToCol)
  ) {
    ElMessage.warning('多对多关系需配置桥接表及桥接列');
    return;
  }
  saving.value = true;
  try {
    const payload: ModelEdgeV6 = { ...form, edgeId: editing.value?.edgeId };
    if (!isManyToMany.value) {
      payload.bridgeTableId = '';
      payload.bridgeFromCol = '';
      payload.bridgeToCol = '';
    }
    const saved = await saveEdge(payload).catch(() => null);
    if (saved) {
      ElMessage.success('关系已保存');
      dialogVisible.value = false;
      await load();
    }
  } finally {
    saving.value = false;
  }
}

async function onDelete(row: ModelEdgeV6) {
  if (!(await confirmAction('确定删除该关系？'))) return;
  const id = row.edgeId;
  if (!id) return;
  await deleteEdge(id).catch(() => null);
  ElMessage.success('已删除');
  await load();
}
</script>

<template>
  <div v-if="!props.dsId" class="panel-empty">
    请先在「数据源」中选择数据源，再维护表关系。
  </div>

  <div v-else>
    <div class="panel-toolbar">
      <ElButton
        v-if="has('online:modeler:save')"
        type="primary"
        @click="openCreate"
      >
        新增关系
      </ElButton>
    </div>

    <ElTable :data="edges" border size="small" row-key="edgeId">
      <ElTableColumn label="关系名称" min-width="160">
        <template #default="{ row }">
          {{
            row.edgeName || `${tableName(row.fromTableId)}.${row.fromColumn}`
          }}
        </template>
      </ElTableColumn>
      <ElTableColumn label="起点" min-width="180">
        <template #default="{ row }">
          {{ tableName(row.fromTableId) }}.<span class="col-ref">{{
            row.fromColumn
          }}</span>
        </template>
      </ElTableColumn>
      <ElTableColumn label="终点" min-width="180">
        <template #default="{ row }">
          {{ tableName(row.toTableId) }}.<span class="col-ref">{{
            row.toColumn
          }}</span>
        </template>
      </ElTableColumn>
      <ElTableColumn label="基数" width="150">
        <template #default="{ row }">
          <ElTag :type="cardinalityTagType(row.cardinality)" size="small">
            {{ cardinalityLabel(row.cardinality) }}
          </ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn label="连接方式" width="90">
        <template #default="{ row }">{{ row.joinType || '-' }}</template>
      </ElTableColumn>
      <ElTableColumn label="桥接配置" min-width="180">
        <template #default="{ row }">
          <template
            v-if="row.cardinality === 'MANY_TO_MANY' && row.bridgeTableId"
          >
            {{ tableName(row.bridgeTableId) }}（{{ row.bridgeFromCol }} /
            {{ row.bridgeToCol }}）
          </template>
          <span v-else>-</span>
        </template>
      </ElTableColumn>
      <ElTableColumn label="操作" width="140" fixed="right">
        <template #default="{ row }">
          <ElButton
            v-if="has('online:modeler:save')"
            link
            type="primary"
            size="small"
            @click="openEdit(row as ModelEdgeV6)"
          >
            编辑
          </ElButton>
          <ElButton
            v-if="has('online:modeler:save')"
            link
            type="danger"
            size="small"
            @click="onDelete(row as ModelEdgeV6)"
          >
            删除
          </ElButton>
        </template>
      </ElTableColumn>
      <template #empty>
        <div class="panel-empty">当前数据源暂无关系</div>
      </template>
    </ElTable>

    <ElDialog
      v-model="dialogVisible"
      :title="editing ? '编辑关系' : '新增关系'"
      width="600px"
    >
      <ElForm label-width="100px">
        <ElFormItem label="关系名称">
          <ElInput v-model="form.edgeName" placeholder="可选，如：订单-明细" />
        </ElFormItem>

        <ElFormItem label="起点表">
          <ElSelect
            v-model="form.fromTableId"
            class="w-full"
            @change="onFromTableChange"
          >
            <ElOption
              v-for="t in tables"
              :key="t.tableModelId"
              :label="t.tableName"
              :value="t.tableModelId!"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="起点列">
          <ElSelect v-model="form.fromColumn" class="w-full" filterable>
            <ElOption
              v-for="c in columnsOf(form.fromTableId)"
              :key="c.columnName"
              :label="c.columnName"
              :value="c.columnName"
            />
          </ElSelect>
        </ElFormItem>

        <ElFormItem label="终点表">
          <ElSelect
            v-model="form.toTableId"
            class="w-full"
            @change="onToTableChange"
          >
            <ElOption
              v-for="t in tables"
              :key="t.tableModelId"
              :label="t.tableName"
              :value="t.tableModelId!"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="终点列">
          <ElSelect v-model="form.toColumn" class="w-full" filterable>
            <ElOption
              v-for="c in columnsOf(form.toTableId)"
              :key="c.columnName"
              :label="c.columnName"
              :value="c.columnName"
            />
          </ElSelect>
        </ElFormItem>

        <ElFormItem label="基数">
          <ElSelect v-model="form.cardinality" class="w-full">
            <ElOption
              v-for="c in CARDINALITY_OPTIONS"
              :key="c.value"
              :label="c.label"
              :value="c.value"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="连接方式">
          <ElSelect v-model="form.joinType" class="w-full">
            <ElOption
              v-for="j in JOIN_TYPE_OPTIONS"
              :key="j.value"
              :label="j.label"
              :value="j.value"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="方向">
          <ElSelect v-model="form.direction" class="w-full">
            <ElOption
              v-for="d in DIRECTION_OPTIONS"
              :key="d.value"
              :label="d.label"
              :value="d.value"
            />
          </ElSelect>
        </ElFormItem>

        <template v-if="isManyToMany">
          <ElFormItem label="桥接表">
            <ElSelect
              v-model="form.bridgeTableId"
              class="w-full"
              @change="onBridgeTableChange"
            >
              <ElOption
                v-for="t in tables"
                :key="t.tableModelId"
                :label="t.tableName"
                :value="t.tableModelId!"
              />
            </ElSelect>
          </ElFormItem>
          <ElFormItem label="桥接起点列">
            <ElSelect v-model="form.bridgeFromCol" class="w-full" filterable>
              <ElOption
                v-for="c in columnsOf(form.bridgeTableId)"
                :key="c.columnName"
                :label="c.columnName"
                :value="c.columnName"
              />
            </ElSelect>
          </ElFormItem>
          <ElFormItem label="桥接终点列">
            <ElSelect v-model="form.bridgeToCol" class="w-full" filterable>
              <ElOption
                v-for="c in columnsOf(form.bridgeTableId)"
                :key="c.columnName"
                :label="c.columnName"
                :value="c.columnName"
              />
            </ElSelect>
          </ElFormItem>
        </template>

        <ElFormItem label="排序号">
          <ElInputNumber v-model="form.showOrder" :min="0" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="dialogVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="saving" @click="onSubmit">
          保存
        </ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.panel-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.col-ref {
  color: var(--el-color-primary);
}

.panel-empty {
  padding: 40px 0;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
