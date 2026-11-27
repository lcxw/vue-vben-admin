<script setup lang="ts">
import type {
  AiConversation,
  AiExpert,
  AiWorkspace,
  AiWorkspaceFile,
} from '#/api/ai';

import { computed, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';

import {
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElMessage,
  ElRadioButton,
  ElRadioGroup,
  ElTag,
  ElTree,
} from 'element-plus';

import {
  aiExpertApi,
  aiWorkspaceApi,
} from '#/api/ai';

interface TreeNode extends AiWorkspaceFile {
  name: string;
  children?: TreeNode[];
}

const router = useRouter();
const workspaces = ref<AiWorkspace[]>([]);
const selectedId = ref<string>('');
const conversations = ref<AiConversation[]>([]);
const experts = ref<AiExpert[]>([]);
const files = ref<TreeNode[]>([]);
const fileLoading = ref(false);
const loading = ref(false);
const dialogOpen = ref(false);
const form = ref({ name: '', sandboxType: 'LOCAL' as 'LOCAL' | 'REMOTE' });
const newConversationTitle = ref('');

const current = computed(() =>
  workspaces.value.find((item) => item.id === selectedId.value),
);

const treeProps = {
  children: 'children',
  label: 'name',
  isLeaf: (data: any) => !data.directory,
};

function normalizePath(path: string) {
  return path.replaceAll('\\', '/').replace(/^\/+/, '').replace(/\/+$/, '');
}

function toNodes(rows: AiWorkspaceFile[]): TreeNode[] {
  return rows
    .map((file) => {
      const path = normalizePath(file.path);
      return {
        ...file,
        path,
        name: path.split('/').pop() || file.path,
        children: file.directory ? [] : undefined,
      };
    })
    .sort(
      (a, b) =>
        Number(b.directory) - Number(a.directory) ||
        a.name.localeCompare(b.name, 'zh-CN'),
    );
}

async function loadWorkspaces() {
  loading.value = true;
  try {
    workspaces.value = await aiWorkspaceApi.list();
    if (!selectedId.value && workspaces.value.length) {
      selectedId.value = workspaces.value[0]?.id || '';
    }
    if (selectedId.value && !workspaces.value.some((w) => w.id === selectedId.value)) {
      selectedId.value = '';
    }
  } catch (error: any) {
    ElMessage.error(error?.message || '工作区列表加载失败');
  } finally {
    loading.value = false;
  }
}

async function loadSelected() {
  const id = selectedId.value;
  if (!id) {
    conversations.value = [];
    files.value = [];
    return;
  }
  try {
    // 回到工作区先激活：本地自动挂载、远程探活/重建。
    const activated = await aiWorkspaceApi.activate(id);
    const index = workspaces.value.findIndex((item) => item.id === id);
    if (index >= 0) {
      workspaces.value[index] = activated;
    }
    conversations.value = await aiWorkspaceApi.conversations(id);
    await loadFiles(id);
  } catch (error: any) {
    ElMessage.error(error?.message || '工作区激活失败');
  }
}

async function loadFiles(id = selectedId.value) {
  if (!id) {
    return;
  }
  fileLoading.value = true;
  try {
    const rows = await aiWorkspaceApi.files(id);
    if (selectedId.value === id) {
      files.value = toNodes(rows);
    }
  } catch {
    if (selectedId.value === id) {
      files.value = [];
    }
  } finally {
    if (selectedId.value === id) {
      fileLoading.value = false;
    }
  }
}

async function loadChildren(
  node: any,
  resolve: (nodes: TreeNode[]) => void,
) {
  const id = selectedId.value;
  try {
    const rows = await aiWorkspaceApi.files(id, node.data.path);
    resolve(selectedId.value === id ? toNodes(rows) : []);
  } catch (error: any) {
    ElMessage.error(error?.message || '目录加载失败');
    resolve([]);
  }
}

async function createWorkspace() {
  if (!form.value.name.trim()) {
    ElMessage.warning('请填写工作区名称');
    return;
  }
  try {
    const created = await aiWorkspaceApi.create({
      name: form.value.name.trim(),
      sandboxType: form.value.sandboxType,
    });
    dialogOpen.value = false;
    form.value = { name: '', sandboxType: 'LOCAL' };
    await loadWorkspaces();
    selectedId.value = created.id;
    await loadSelected();
    ElMessage.success('工作区已创建');
  } catch (error: any) {
    ElMessage.error(error?.message || '工作区创建失败');
  }
}

async function removeWorkspace() {
  const target = current.value;
  if (!target) {
    return;
  }
  try {
    await aiWorkspaceApi.remove(target.id);
    selectedId.value = '';
    await loadWorkspaces();
    ElMessage.success('工作区已删除');
  } catch (error: any) {
    ElMessage.error(error?.message || '工作区删除失败');
  }
}

async function createConversation() {
  if (!selectedId.value) {
    return;
  }
  if (conversations.value.length && !newConversationTitle.value.trim()) {
    ElMessage.warning('请填写会话标题');
    return;
  }
  try {
    const expertCode = experts.value[0]?.code || 'default';
    const created = await aiWorkspaceApi.createConversation(
      selectedId.value,
      expertCode,
      newConversationTitle.value.trim() || undefined,
    );
    newConversationTitle.value = '';
    conversations.value = await aiWorkspaceApi.conversations(selectedId.value);
    await router.push({
      name: 'AiChat',
      query: { conversationId: created.id, workspaceId: selectedId.value },
    });
  } catch (error: any) {
    ElMessage.error(error?.message || '会话创建失败');
  }
}

async function openConversation(conv: AiConversation) {
  await router.push({
    name: 'AiChat',
    query: { conversationId: conv.id, workspaceId: conv.workspaceId },
  });
}

function sandboxTag(type?: string) {
  return type === 'REMOTE' ? '远程沙箱' : '本地沙箱';
}

watch(selectedId, () => void loadSelected());

onMounted(async () => {
  experts.value = await aiExpertApi.options().catch(() => []);
  await loadWorkspaces();
  if (selectedId.value) {
    await loadSelected();
  }
});
</script>

<template>
  <div class="workspace-page">
    <aside class="list-pane">
      <div class="pane-header">
        <strong>工作区</strong>
        <ElButton type="primary" size="small" @click="dialogOpen = true">
          新建工作区
        </ElButton>
      </div>
      <div class="ws-list">
        <div
          v-for="ws in workspaces"
          :key="ws.id"
          class="ws-item"
          :class="{ active: ws.id === selectedId }"
          @click="selectedId = ws.id"
        >
          <div class="ws-title">{{ ws.name }}</div>
          <div class="ws-meta">
            <ElTag size="small" effect="plain">{{ sandboxTag(ws.sandboxType) }}</ElTag>
            <span>{{ ws.lastUsedAt || ws.createdAt }}</span>
          </div>
        </div>
        <div v-if="!workspaces.length && !loading" class="empty">暂无工作区</div>
      </div>
    </aside>

    <main class="detail-pane">
      <template v-if="current">
        <div class="detail-header">
          <div>
            <h3>{{ current.name }}</h3>
            <div class="detail-meta">
              <ElTag size="small" :type="current.sandboxType === 'REMOTE' ? 'warning' : 'success'">
                {{ sandboxTag(current.sandboxType) }}
              </ElTag>
              <ElTag size="small" effect="plain">{{ current.status || 'ACTIVE' }}</ElTag>
              <span>ID: {{ current.id.slice(0, 8) }}</span>
              <span v-if="current.sandboxId">沙箱: {{ current.sandboxId.slice(0, 8) }}</span>
              <span v-if="current.skillsProvisionedAt">
                技能预置: {{ current.skillsProvisionedAt }}
              </span>
            </div>
          </div>
          <ElButton type="danger" size="small" plain @click="removeWorkspace">
            删除工作区
          </ElButton>
        </div>

        <div class="detail-body">
          <section class="conv-section">
            <div class="section-title">
              <span>会话</span>
              <ElButton size="small" @click="createConversation">新建会话</ElButton>
            </div>
            <ElInput
              v-if="conversations.length"
              v-model="newConversationTitle"
              size="small"
              placeholder="新会话标题（可选）"
              class="conv-title-input"
            />
            <div class="conv-list">
              <div
                v-for="conv in conversations"
                :key="conv.id"
                class="conv-item"
                @click="openConversation(conv)"
              >
                <span>{{ conv.title || '新会话' }}</span>
                <small>{{ conv.expertCode }}</small>
              </div>
              <div v-if="!conversations.length" class="empty">工作区内暂无会话</div>
            </div>
          </section>

          <section class="file-section">
            <div class="section-title">
              <span>文件树</span>
              <ElButton size="small" :loading="fileLoading" @click="loadFiles()">
                刷新
              </ElButton>
            </div>
            <div v-if="fileLoading" class="empty">加载中…</div>
            <ElTree
              v-else-if="files.length"
              :data="files"
              :props="treeProps"
              :load="loadChildren"
              lazy
              highlight-current
              node-key="path"
              class="file-tree"
            >
              <template #default="{ data }">
                <span class="tree-row">
                  <span class="file-icon">{{ data.directory ? 'DIR' : 'FILE' }}</span>
                  <span class="tree-name" :title="data.path">{{ data.name }}</span>
                </span>
              </template>
            </ElTree>
            <div v-else class="empty">工作区暂无文件</div>
          </section>
        </div>
      </template>
      <div v-else class="empty large">请从左侧选择或新建工作区</div>
    </main>

    <ElDialog v-model="dialogOpen" title="新建工作区" width="420px">
      <ElForm label-width="90px">
        <ElFormItem label="名称">
          <ElInput v-model="form.name" placeholder="例如：合同审查工作区" />
        </ElFormItem>
        <ElFormItem label="沙箱类型">
          <ElRadioGroup v-model="form.sandboxType">
            <ElRadioButton value="LOCAL">本地沙箱</ElRadioButton>
            <ElRadioButton value="REMOTE">远程沙箱</ElRadioButton>
          </ElRadioGroup>
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="dialogOpen = false">取消</ElButton>
        <ElButton type="primary" @click="createWorkspace">创建</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.workspace-page {
  display: flex;
  gap: 12px;
  height: calc(100vh - 120px);
  min-height: 520px;
}
.list-pane,
.detail-pane {
  overflow: hidden;
  background: var(--el-bg-color-overlay);
  border-radius: 8px;
}
.list-pane {
  display: flex;
  flex: 0 0 280px;
  flex-direction: column;
}
.pane-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.ws-list {
  flex: 1;
  overflow: auto;
}
.ws-item {
  padding: 10px 12px;
  cursor: pointer;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.ws-item:hover,
.ws-item.active {
  background: var(--el-fill-color-light);
}
.ws-title {
  font-size: 13px;
  font-weight: 600;
}
.ws-meta {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-top: 6px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}
.detail-pane {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  padding: 16px;
}
.detail-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.detail-header h3 {
  margin: 0 0 8px;
  font-size: 16px;
}
.detail-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 11px;
  color: var(--el-text-color-secondary);
}
.detail-body {
  display: flex;
  flex: 1;
  gap: 16px;
  min-height: 0;
  padding-top: 12px;
}
.conv-section,
.file-section {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.section-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}
.conv-title-input {
  margin-bottom: 8px;
}
.conv-list {
  flex: 1;
  overflow: auto;
}
.conv-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 10px;
  font-size: 13px;
  cursor: pointer;
  border-radius: 6px;
}
.conv-item:hover {
  background: var(--el-fill-color-light);
}
.conv-item small {
  color: var(--el-text-color-secondary);
}
.file-tree {
  flex: 1;
  overflow: auto;
  background: transparent;
}
.tree-row {
  display: flex;
  gap: 6px;
  align-items: center;
  width: 100%;
  font-size: 12px;
}
.file-icon {
  padding: 1px 4px;
  font-size: 9px;
  color: var(--el-color-primary);
  border: 1px solid var(--el-color-primary-light-5);
  border-radius: 3px;
}
.tree-name {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.empty {
  padding: 24px 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: center;
}
.empty.large {
  margin: auto;
  font-size: 14px;
}
</style>
