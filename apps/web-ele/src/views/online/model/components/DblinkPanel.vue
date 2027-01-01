<script lang="ts" setup>
import type { OnlineDblinkVO } from '#/api/online';

/** 连接 Tab：数据库连接列表 + 新增/编辑/删除/测试连接。 */
import { reactive, ref } from 'vue';

import {
  ElButton,
  ElDrawer,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElMessage,
  ElOption,
  ElSelect,
  ElSwitch,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import {
  deleteOnlineDblink,
  saveOnlineDblink,
  testOnlineDblink,
} from '#/api/online';

import {
  confirmAction,
  usePermission,
  withFeedback,
} from '../../../system/shared/helpers';

const props = defineProps<{
  connections: OnlineDblinkVO[];
  currentCode: string;
}>();

const emit = defineEmits<{
  (e: 'selectDblink', code: string): void;
  (e: 'changed'): void;
}>();

const { has } = usePermission();

const drawerVisible = ref(false);
const saving = ref(false);
const editing = ref<null | OnlineDblinkVO>(null);

const form = reactive<OnlineDblinkVO>({
  code: '',
  name: '',
  dbType: 'mysql',
  jdbcUrl: '',
  username: '',
  password: '',
  driverClass: 'com.mysql.cj.jdbc.Driver',
  maxRows: 200,
  queryTimeout: 10,
  enabled: 1,
});

function resetForm(row?: OnlineDblinkVO) {
  Object.assign(form, {
    code: row?.code ?? '',
    name: row?.name ?? '',
    dbType: row?.dbType ?? 'mysql',
    jdbcUrl: row?.jdbcUrl ?? '',
    username: row?.username ?? '',
    password: '',
    driverClass: row?.driverClass ?? 'com.mysql.cj.jdbc.Driver',
    maxRows: row?.maxRows ?? 200,
    queryTimeout: row?.queryTimeout ?? 10,
    enabled: row?.enabled ?? 1,
  });
}

function openCreate() {
  editing.value = null;
  resetForm();
  drawerVisible.value = true;
}

function openEdit(row: OnlineDblinkVO) {
  editing.value = row;
  resetForm(row);
  drawerVisible.value = true;
}

async function onSubmit() {
  saving.value = true;
  try {
    const ok = await withFeedback(() =>
      saveOnlineDblink({ ...form, dblinkId: editing.value?.dblinkId }),
    );
    if (ok) {
      drawerVisible.value = false;
      emit('changed');
    }
  } finally {
    saving.value = false;
  }
}

async function onDelete(row: OnlineDblinkVO) {
  if (!(await confirmAction(`确定删除连接「${row.name}」？`))) return;
  const id = row.dblinkId;
  if (!id) return;
  const ok = await withFeedback(() => deleteOnlineDblink(id), '已删除');
  if (ok) emit('changed');
}

async function onTest(row: OnlineDblinkVO) {
  const id = row.dblinkId;
  if (!id) return;
  const result = await testOnlineDblink(id);
  if (result.success) {
    ElMessage.success('连接成功');
  } else {
    ElMessage.error(`连接失败：${result.errorMsg ?? ''}`);
  }
}

function pick(row: OnlineDblinkVO) {
  emit('selectDblink', row.code);
}
</script>

<template>
  <div>
    <div class="panel-toolbar">
      <ElButton
        v-if="has('online:dblink:save')"
        type="primary"
        @click="openCreate"
      >
        新增连接
      </ElButton>
    </div>

    <ElTable :data="props.connections" border size="small" row-key="dblinkId">
      <ElTableColumn label="名称" min-width="180">
        <template #default="{ row }">
          <ElButton link type="primary" @click="pick(row as OnlineDblinkVO)">
            {{ row.name }}
          </ElButton>
          <ElTag
            v-if="row.code === props.currentCode"
            size="small"
            type="success"
          >
            当前
          </ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn prop="code" label="编码" min-width="160" />
      <ElTableColumn prop="dbType" label="类型" width="110" />
      <ElTableColumn prop="jdbcUrl" label="JDBC URL" min-width="280" />
      <ElTableColumn label="状态" width="90">
        <template #default="{ row }">
          <ElTag :type="row.enabled === 1 ? 'success' : 'info'">
            {{ row.enabled === 1 ? '启用' : '禁用' }}
          </ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn label="操作" width="260" fixed="right">
        <template #default="{ row }">
          <ElButton
            link
            type="primary"
            size="small"
            @click="pick(row as OnlineDblinkVO)"
          >
            设为当前
          </ElButton>
          <ElButton
            v-if="has('online:dblink:save')"
            link
            type="primary"
            size="small"
            @click="openEdit(row as OnlineDblinkVO)"
          >
            编辑
          </ElButton>
          <ElButton link size="small" @click="onTest(row as OnlineDblinkVO)">
            测试连接
          </ElButton>
          <ElButton
            v-if="has('online:dblink:save')"
            link
            type="danger"
            size="small"
            @click="onDelete(row as OnlineDblinkVO)"
          >
            删除
          </ElButton>
        </template>
      </ElTableColumn>
      <template #empty>
        <div class="panel-empty">暂无数据库连接，点击「新增连接」创建。</div>
      </template>
    </ElTable>

    <ElDrawer
      v-model="drawerVisible"
      :title="editing ? '编辑连接' : '新增连接'"
      size="620px"
    >
      <ElForm label-position="top">
        <ElFormItem label="连接编码">
          <ElInput v-model="form.code" placeholder="如：local_workflow" />
        </ElFormItem>
        <ElFormItem label="连接名称">
          <ElInput v-model="form.name" />
        </ElFormItem>
        <ElFormItem label="数据库类型">
          <ElSelect v-model="form.dbType">
            <ElOption label="mysql" value="mysql" />
            <ElOption label="postgresql" value="postgresql" />
            <ElOption label="dameng" value="dameng" />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="JDBC URL">
          <ElInput
            v-model="form.jdbcUrl"
            placeholder="jdbc:mysql://host:3306/db"
          />
        </ElFormItem>
        <ElFormItem label="用户名">
          <ElInput v-model="form.username" />
        </ElFormItem>
        <ElFormItem label="密码">
          <ElInput
            v-model="form.password"
            type="password"
            show-password
            placeholder="编辑时留空表示不修改"
          />
        </ElFormItem>
        <ElFormItem label="驱动类">
          <ElInput v-model="form.driverClass" />
        </ElFormItem>
        <ElFormItem label="最大返回行数">
          <ElInputNumber v-model="form.maxRows" :min="1" :max="2000" />
        </ElFormItem>
        <ElFormItem label="查询超时（秒）">
          <ElInputNumber v-model="form.queryTimeout" :min="1" :max="30" />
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
