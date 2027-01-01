<script lang="ts" setup>
import type { OnlineDblinkVO } from '#/api/online';
import type { ModelDatasourceV6 } from '#/api/online/modelV6';

/** 数据源 Tab：按当前连接列出数据源，支持新建/编辑，点击切换当前数据源。 */
import { reactive, ref } from 'vue';

import {
  ElButton,
  ElDrawer,
  ElForm,
  ElFormItem,
  ElInput,
  ElMessage,
  ElOption,
  ElSelect,
  ElSwitch,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import { saveDatasource } from '#/api/online/modelV6';

import { usePermission } from '../../../system/shared/helpers';

const props = defineProps<{
  datasources: ModelDatasourceV6[];
  connections: OnlineDblinkVO[];
  currentDblinkCode: string;
  currentDsId: string;
}>();

const emit = defineEmits<{
  (e: 'selectDs', dsId: string): void;
  (e: 'changed'): void;
}>();

const { has } = usePermission();

const drawerVisible = ref(false);
const saving = ref(false);
const editing = ref<ModelDatasourceV6 | null>(null);

const form = reactive<ModelDatasourceV6>({
  code: '',
  name: '',
  dblinkCode: '',
  remark: '',
  enabled: 1,
});

function linkName(code?: string): string {
  const link = props.connections.find((c) => c.code === code);
  return link ? `${link.name}（${link.code}）` : (code ?? '-');
}

function resetForm(row?: ModelDatasourceV6) {
  Object.assign(form, {
    code: row?.code ?? '',
    name: row?.name ?? '',
    dblinkCode: row?.dblinkCode ?? props.currentDblinkCode,
    remark: row?.remark ?? '',
    enabled: row?.enabled ?? 1,
  });
}

function openCreate() {
  editing.value = null;
  resetForm();
  drawerVisible.value = true;
}

function openEdit(row: ModelDatasourceV6) {
  editing.value = row;
  resetForm(row);
  drawerVisible.value = true;
}

async function onSubmit() {
  saving.value = true;
  try {
    const saved = await saveDatasource({
      ...form,
      dsId: editing.value?.dsId,
    }).catch(() => null);
    if (saved) {
      ElMessage.success(editing.value ? '已保存' : '已新建');
      drawerVisible.value = false;
      emit('changed');
      if (saved.dsId) emit('selectDs', saved.dsId);
    }
  } finally {
    saving.value = false;
  }
}

function pick(row: ModelDatasourceV6) {
  if (row.dsId) emit('selectDs', row.dsId);
}
</script>

<template>
  <div>
    <div class="panel-toolbar">
      <ElButton
        v-if="has('online:modeler:save')"
        type="primary"
        :disabled="!props.currentDblinkCode"
        @click="openCreate"
      >
        新增数据源
      </ElButton>
    </div>

    <ElTable :data="props.datasources" border size="small" row-key="dsId">
      <ElTableColumn label="名称" min-width="180">
        <template #default="{ row }">
          <ElButton link type="primary" @click="pick(row as ModelDatasourceV6)">
            {{ row.name }}
          </ElButton>
          <ElTag
            v-if="row.dsId === props.currentDsId"
            size="small"
            type="success"
          >
            当前
          </ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn prop="code" label="编码" min-width="160" />
      <ElTableColumn label="所属连接" min-width="200">
        <template #default="{ row }">{{ linkName(row.dblinkCode) }}</template>
      </ElTableColumn>
      <ElTableColumn prop="remark" label="备注" min-width="180" />
      <ElTableColumn label="状态" width="90">
        <template #default="{ row }">
          <ElTag :type="row.enabled === 1 ? 'success' : 'info'">
            {{ row.enabled === 1 ? '启用' : '禁用' }}
          </ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn label="操作" width="120" fixed="right">
        <template #default="{ row }">
          <ElButton
            v-if="has('online:modeler:save')"
            link
            type="primary"
            size="small"
            @click="openEdit(row as ModelDatasourceV6)"
          >
            编辑
          </ElButton>
        </template>
      </ElTableColumn>
      <template #empty>
        <div class="panel-empty">
          <template v-if="!props.currentDblinkCode">
            请先在「连接」中选择或新建一个数据库连接。
          </template>
          <template v-else>暂无数据源，点击「新增数据源」创建。</template>
        </div>
      </template>
    </ElTable>

    <ElDrawer
      v-model="drawerVisible"
      :title="editing ? '编辑数据源' : '新增数据源'"
      size="560px"
    >
      <ElForm label-position="top">
        <ElFormItem label="数据源名称">
          <ElInput v-model="form.name" />
        </ElFormItem>
        <ElFormItem label="数据源编码">
          <ElInput v-model="form.code" placeholder="如：order_ds" />
        </ElFormItem>
        <ElFormItem label="所属连接">
          <ElSelect v-model="form.dblinkCode" class="w-full">
            <ElOption
              v-for="c in props.connections"
              :key="c.dblinkId"
              :label="`${c.name}（${c.code}）`"
              :value="c.code"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="备注">
          <ElInput v-model="form.remark" type="textarea" :rows="2" />
        </ElFormItem>
        <ElFormItem label="启用">
          <ElSwitch
            v-model="form.enabled"
            :active-value="1"
            :inactive-value="0"
          />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="drawerVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="saving" @click="onSubmit">
          保存
        </ElButton>
      </template>
    </ElDrawer>
  </div>
</template>

<style scoped>
.panel-toolbar {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}

.panel-empty {
  padding: 40px 0;
  color: var(--el-text-color-secondary);
  text-align: center;
}
</style>
