<script setup lang="ts">
import type { AiExpert } from '#/api/ai';
import type { DepartmentNode } from '#/api/system';

import { computed, onMounted, reactive, ref } from 'vue';

import { useRouter } from 'vue-router';

import {
  ElButton,
  ElDialog,
  ElInput,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElRadio,
  ElRadioGroup,
  ElSelect,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import { aiExpertApi } from '#/api/ai';
import { getDepartmentList } from '#/api/system';

import { usePermission } from '../../system/shared/helpers';
import { readStringList } from '../shared/selection';

const { has } = usePermission();
const router = useRouter();
const experts = ref<AiExpert[]>([]);
const keyword = ref('');
const status = ref('');
const scope = ref('');
const loading = ref(false);
const shareVisible = ref(false);
const sharingRow = ref<AiExpert | null>(null);
const shareForm = reactive({ deptIds: [] as string[], visibility: 'DEPARTMENT' });
const departments = ref<DepartmentNode[]>([]);

const VISIBILITY_LABELS: Record<string, string> = {
  PUBLIC: '公开',
  DEPARTMENT: '部门共享',
  PRIVATE: '私有',
};

const VISIBILITY_TAG_TYPES: Record<string, 'info' | 'success' | 'warning'> = {
  DEPARTMENT: 'warning',
  PRIVATE: 'info',
  PUBLIC: 'success',
};

function visibilityLabel(value?: string) {
  return VISIBILITY_LABELS[value ?? 'PRIVATE'];
}

function visibilityTagType(value?: string) {
  return VISIBILITY_TAG_TYPES[value ?? 'PRIVATE'];
}

const filteredExperts = computed(() => {
  const query = keyword.value.trim().toLowerCase();
  return experts.value.filter((item) => {
    const matchesStatus = status.value === '' || item.enabled === Number(status.value);
    const matchesScope = scope.value === '' || item.visibility === scope.value;
    const matchesQuery =
      !query ||
      `${item.name} ${item.code} ${item.description ?? ''} ${item.ownerName ?? ''}`
        .toLowerCase()
        .includes(query);
    return matchesStatus && matchesScope && matchesQuery;
  });
});

const stats = computed(() => ({
  total: experts.value.length,
  enabled: experts.value.filter((item) => item.enabled === 1).length,
  mine: experts.value.filter((item) => item.capabilities?.canManage).length,
  shared: experts.value.filter((item) => item.visibility !== 'PRIVATE').length,
}));

function selectionLabel(json?: string, nullMeansAll = false): string {
  if (!json) {
    return nullMeansAll ? '全部' : '未绑定';
  }
  if (json === '"all"') {
    return '全部';
  }
  const count = readStringList(json).length;
  return count === 0 ? '未绑定' : `${count}`;
}

function formatDate(value?: string) {
  return value ? value.replace('T', ' ').slice(0, 19) : '-';
}

function openConfig(row: AiExpert) {
  router.push({ name: 'AiExpertConfig', params: { id: row.id } });
}

function openAdd() {
  router.push({ name: 'AiExpertConfig' });
}

async function load() {
  loading.value = true;
  try {
    experts.value = await aiExpertApi.list();
  } finally {
    loading.value = false;
  }
}

async function toggle(row: AiExpert) {
  if (!row.id) {
    ElMessage.error('Agent ID 不能为空');
    return;
  }
  try {
    await aiExpertApi.toggle(row.id, row.enabled === 0 ? 1 : 0);
    ElMessage.success(row.enabled === 0 ? 'Agent 已启用' : 'Agent 已停用');
    await load();
  } catch (error: any) {
    ElMessage.error(error?.message || '状态更新失败');
  }
}

async function copy(row: AiExpert) {
  if (!row.id) {
    ElMessage.error('Agent ID 不能为空');
    return;
  }
  await ElMessageBox.confirm(`复制「${row.name}」为停用状态的 Agent？`, '复制 Agent', {
    type: 'info',
  });
  const created = await aiExpertApi.copy(row.id);
  ElMessage.success('已创建停用副本');
  await load();
  if (created?.id) {
    openConfig(created);
  }
}

async function remove(row: AiExpert) {
  if (!row.id) {
    ElMessage.error('Agent ID 不能为空');
    return;
  }
  await ElMessageBox.confirm(
    `确认删除「${row.name}」？删除后运行时会立即卸载该 Agent。`,
    '删除 Agent',
    { type: 'warning' },
  );
  await aiExpertApi.remove(row.id);
  ElMessage.success('Agent 已删除');
  await load();
}

async function openShare(row: AiExpert) {
  sharingRow.value = row;
  shareForm.visibility =
    row.visibility === 'PUBLIC' ? 'DEPARTMENT' : (row.visibility ?? 'PRIVATE');
  shareForm.deptIds = readStringList(row.sharedDeptIdsJson);
  if (departments.value.length === 0) {
    departments.value = await getDepartmentList();
  }
  shareVisible.value = true;
}

async function submitShare() {
  const row = sharingRow.value;
  if (!row?.id) {
    return;
  }
  if (shareForm.visibility === 'DEPARTMENT' && shareForm.deptIds.length === 0) {
    ElMessage.warning('部门共享至少要选择一个部门');
    return;
  }
  await aiExpertApi.share(row.id, shareForm.visibility, shareForm.deptIds);
  ElMessage.success('可见范围已更新');
  shareVisible.value = false;
  await load();
}

onMounted(load);
</script>

<template>
  <div class="expert-page">
    <div class="page-heading">
      <div>
        <h2>Agent 管理</h2>
        <p>统一配置模型、提示词、技能、MCP 与知识库，保存后热更新运行时。</p>
      </div>
      <div class="heading-actions">
        <ElButton :loading="loading" @click="load">刷新</ElButton>
        <ElButton v-if="has('ai:expert:add')" type="primary" @click="openAdd">
          新建 Agent
        </ElButton>
      </div>
    </div>

    <div class="stats-grid">
      <button class="stat-card" @click="status = ''">
        <span>全部 Agent</span>
        <strong>{{ stats.total }}</strong>
        <small>仅统计你有权查看的配置</small>
      </button>
      <button class="stat-card" @click="status = '1'">
        <span>已启用</span>
        <strong class="success">{{ stats.enabled }}</strong>
        <small>可在聊天中选择</small>
      </button>
      <button class="stat-card" @click="status = ''">
        <span>我可管理</span>
        <strong>{{ stats.mine }}</strong>
        <small>本人负责或平台内置</small>
      </button>
      <button class="stat-card" @click="scope = 'PUBLIC'">
        <span>已共享</span>
        <strong>{{ stats.shared }}</strong>
        <small>公开或部门共享</small>
      </button>
    </div>

    <div class="filter-bar">
      <ElInput
        v-model="keyword"
        clearable
        placeholder="搜索名称、编码、说明或负责人"
        style="width: 300px"
      />
      <ElSelect v-model="status" style="width: 140px" aria-label="状态筛选">
        <ElOption label="全部状态" value="" />
        <ElOption label="已启用" value="1" />
        <ElOption label="已停用" value="0" />
      </ElSelect>
      <ElSelect v-model="scope" style="width: 150px" aria-label="可见范围筛选">
        <ElOption label="全部范围" value="" />
        <ElOption label="公开" value="PUBLIC" />
        <ElOption label="部门共享" value="DEPARTMENT" />
        <ElOption label="私有" value="PRIVATE" />
      </ElSelect>
      <span class="filter-result">共 {{ filteredExperts.length }} 个 Agent</span>
    </div>

    <ElTable v-loading="loading" :data="filteredExperts" border stripe>
      <ElTableColumn label="Agent" min-width="220">
        <template #default="{ row }">
          <div class="agent-cell" @click="openConfig(row as AiExpert)">
            <ElTag effect="plain" size="large" class="agent-avatar">
              {{ row.name?.slice(0, 1) || 'A' }}
            </ElTag>
            <div>
              <div class="agent-name">{{ row.name }}</div>
              <div class="agent-code">{{ row.code }}</div>
            </div>
          </div>
        </template>
      </ElTableColumn>
      <ElTableColumn
        prop="description"
        label="说明"
        min-width="170"
        show-overflow-tooltip
      />
      <ElTableColumn prop="modelCode" label="模型" min-width="140" show-overflow-tooltip />
      <ElTableColumn label="能力" min-width="230">
        <template #default="{ row }">
          <ElTag size="small">技能 {{ selectionLabel(row.skillCodesJson) }}</ElTag>
          <ElTag size="small" type="warning">
            MCP {{ selectionLabel(row.mcpCodesJson, true) }}
          </ElTag>
          <ElTag size="small" type="info">
            知识库 {{ selectionLabel(row.kbCodesJson) }}
          </ElTag>
          <ElTag
            size="small"
            :type="row.sandboxType === 'REMOTE' ? 'warning' : 'success'"
          >
            {{ row.sandboxType === 'REMOTE' ? '远程沙箱' : '本地沙箱' }}
          </ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn label="负责人" min-width="120">
        <template #default="{ row }">
          {{ row.ownerName || row.ownerUserId || '-' }}
          <ElTag v-if="row.capabilities?.builtin" size="small" effect="plain">内置</ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn label="可见范围" width="110">
        <template #default="{ row }">
          <ElTag size="small" :type="visibilityTagType(row.visibility)">
            {{ visibilityLabel(row.visibility) }}
          </ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn prop="maxIters" label="轮次" width="80" align="center" />
      <ElTableColumn label="状态" width="90">
        <template #default="{ row }">
          <ElTag :type="row.enabled === 0 ? 'info' : 'success'">
            {{ row.enabled === 0 ? '停用' : '启用' }}
          </ElTag>
        </template>
      </ElTableColumn>
      <ElTableColumn label="更新时间" width="165">
        <template #default="{ row }">{{ formatDate(row.updateTime) }}</template>
      </ElTableColumn>
      <ElTableColumn label="操作" width="250" fixed="right">
        <template #default="{ row }">
          <ElButton link type="primary" @click="openConfig(row as AiExpert)">配置</ElButton>
          <ElButton
            v-if="has('ai:expert:share') && row.capabilities?.canManage"
            link
            @click="openShare(row as AiExpert)"
          >
            共享
          </ElButton>
          <ElButton
            v-if="has('ai:expert:add')"
            link
            @click="copy(row as AiExpert)"
          >
            复制
          </ElButton>
          <ElButton
            v-if="has('ai:expert:update') && row.capabilities?.canManage"
            link
            :type="row.enabled === 0 ? 'success' : 'warning'"
            @click="toggle(row as AiExpert)"
          >
            {{ row.enabled === 0 ? '启用' : '停用' }}
          </ElButton>
          <ElButton
            v-if="has('ai:expert:delete') && row.capabilities?.canManage"
            link
            type="danger"
            @click="remove(row as AiExpert)"
          >
            删除
          </ElButton>
        </template>
      </ElTableColumn>
    </ElTable>

    <ElDialog v-model="shareVisible" title="设置可见范围" width="480px">
      <p class="share-target">Agent：{{ sharingRow?.name }}</p>
      <ElRadioGroup v-model="shareForm.visibility">
        <ElRadio value="PUBLIC">公开</ElRadio>
        <ElRadio value="DEPARTMENT">部门共享</ElRadio>
        <ElRadio value="PRIVATE">私有</ElRadio>
      </ElRadioGroup>
      <ElSelect
        v-if="shareForm.visibility === 'DEPARTMENT'"
        v-model="shareForm.deptIds"
        multiple
        filterable
        placeholder="选择可见部门"
        style="width: 100%; margin-top: 12px"
      >
        <ElOption
          v-for="dept in departments"
          :key="dept.id"
          :label="dept.name ?? String(dept.id)"
          :value="String(dept.id)"
        />
      </ElSelect>
      <template #footer>
        <ElButton @click="shareVisible = false">取消</ElButton>
        <ElButton type="primary" @click="submitShare">保存</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.expert-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-height: 100%;
  padding: 16px;
}

.page-heading,
.heading-actions,
.filter-bar,
.agent-cell {
  display: flex;
  align-items: center;
}

.page-heading {
  gap: 16px;
  justify-content: space-between;
}

.page-heading h2 {
  margin: 0;
}

.page-heading p {
  margin: 6px 0 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.heading-actions,
.filter-bar {
  gap: 10px;
}

.stats-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}

.stat-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-height: 104px;
  padding: 16px;
  color: inherit;
  text-align: left;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.stat-card span,
.stat-card small {
  color: var(--el-text-color-secondary);
}

.stat-card strong {
  font-size: 26px;
  line-height: 1.2;
}

.stat-card .success {
  color: var(--el-color-success);
}

.filter-result {
  margin-left: auto;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.agent-cell {
  gap: 10px;
  cursor: pointer;
}

.agent-avatar {
  flex: none;
  font-weight: 700;
}

.agent-name {
  font-weight: 600;
}

.agent-code {
  margin-top: 3px;
  font-family: monospace;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.share-target {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

@media (max-width: 1100px) {
  .stats-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 700px) {
  .page-heading {
    flex-direction: column;
    align-items: flex-start;
  }

  .filter-bar {
    flex-direction: column;
    align-items: stretch;
  }

  .filter-result {
    margin-left: 0;
  }
}
</style>
