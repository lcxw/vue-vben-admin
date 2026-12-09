<script setup lang="ts">
import type { AiSkill, AiSkillVersion, SkillInspection } from '#/api/ai';

import { onMounted, ref } from 'vue';

import {
  ElAlert,
  ElButton,
  ElDialog,
  ElInput,
  ElMessage,
  ElTable,
  ElTableColumn,
  ElTag,
} from 'element-plus';

import { aiSkillApi } from '#/api/ai';

import ConfigPage from '../components/ConfigPage.vue';

const view = ref<'market' | 'config'>('market');
const skills = ref<AiSkill[]>([]);
const loading = ref(false);
const current = ref<AiSkill>();
const versions = ref<AiSkillVersion[]>([]);
const versionOpen = ref(false);
const uploadOpen = ref(false);
const uploadForm = ref({ version: '', changelog: '' });
const uploadFile = ref<File>();
const files = ref<string[]>([]);
const selectedFile = ref('');
const selectedVersion = ref('');
const fileContent = ref('');
const editOpen = ref(false);
const inspectionOpen = ref(false);
const inspection = ref<SkillInspection | null>(null);
const inspecting = ref(false);
const inspectingSkill = ref<AiSkill | null>(null);

const scopeLabel: Record<string, string> = {
  PUBLIC: '公开',
  DEPARTMENT: '指定部门',
  PRIVATE: '私有',
};

async function loadSkills() {
  loading.value = true;
  try {
    skills.value = await aiSkillApi.visible();
  } catch (error: any) {
    ElMessage.error(error?.message || '技能列表加载失败');
  } finally {
    loading.value = false;
  }
}

/** 正文体检只读，不改技能记录；frontmatter 问题在保存时才会被后端拦截。 */
async function openInspect(skill: AiSkill) {
  inspectingSkill.value = skill;
  inspection.value = null;
  inspectionOpen.value = true;
  inspecting.value = true;
  try {
    inspection.value = await aiSkillApi.check(skill);
  } catch (error: any) {
    ElMessage.error(error?.message || '正文体检失败');
  } finally {
    inspecting.value = false;
  }
}

const configApi = {
  ...aiSkillApi,
  extra: [{ label: '正文体检', onClick: (row: any) => openInspect(row as AiSkill) }],
};

async function openVersions(skill: AiSkill) {
  current.value = skill;
  versions.value = await aiSkillApi.versions(skill.code);
  files.value = [];
  versionOpen.value = true;
}

async function openUpload() {
  uploadForm.value = { version: '', changelog: '' };
  uploadFile.value = undefined;
  uploadOpen.value = true;
}

async function submitUpload() {
  if (!current.value || !uploadFile.value || !uploadForm.value.version.trim()) {
    ElMessage.warning('请选择 zip 包并填写版本号');
    return;
  }
  try {
    await aiSkillApi.upload(
      current.value.code,
      uploadForm.value.version.trim(),
      uploadForm.value.changelog,
      uploadFile.value,
    );
    uploadOpen.value = false;
    versions.value = await aiSkillApi.versions(current.value.code);
    ElMessage.success('技能包已上传');
  } catch (error: any) {
    ElMessage.error(error?.message || '上传失败');
  }
}

async function publish(version: AiSkillVersion) {
  if (!current.value) {
    return;
  }
  try {
    await aiSkillApi.publish(current.value.code, version.version);
    versions.value = await aiSkillApi.versions(current.value.code);
    await loadSkills();
    ElMessage.success(`已发布版本 ${version.version}`);
  } catch (error: any) {
    ElMessage.error(error?.message || '发布失败');
  }
}

async function loadPackageFiles(version: string) {
  if (!current.value) {
    return;
  }
  selectedVersion.value = version;
  files.value = await aiSkillApi.packageFiles(current.value.code, version);
  selectedFile.value = '';
  fileContent.value = '';
}

async function openFile(version: string, path: string) {
  if (!current.value) {
    return;
  }
  selectedFile.value = path;
  const result = await aiSkillApi.readFile(current.value.code, version, path);
  fileContent.value = result.content;
}

async function saveFile(version: string) {
  if (!current.value || !selectedFile.value) {
    return;
  }
  try {
    await aiSkillApi.writeFile(
      current.value.code,
      version,
      selectedFile.value,
      fileContent.value,
    );
    editOpen.value = false;
    ElMessage.success('文件已保存');
  } catch (error: any) {
    ElMessage.error(error?.message || '保存失败');
  }
}

onMounted(loadSkills);
</script>

<template>
  <div class="skill-page">
    <div class="page-head">
      <div class="tabs">
        <ElButton :type="view === 'market' ? 'primary' : 'default'" @click="view = 'market'">
          技能市场
        </ElButton>
        <ElButton :type="view === 'config' ? 'primary' : 'default'" @click="view = 'config'">
          技能配置
        </ElButton>
      </div>
    </div>

    <ConfigPage
      v-if="view === 'config'"
      title="技能配置"
      :api="configApi"
      :columns="[
        { prop: 'code', label: '编码' },
        { prop: 'name', label: '名称' },
        { prop: 'scope', label: '范围' },
        { prop: 'version', label: '版本' },
        { prop: 'publishScope', label: '发布范围' },
      ]"
      :fields="[
        { prop: 'code', label: '编码' },
        { prop: 'name', label: '名称' },
        { prop: 'description', label: '描述' },
        { prop: 'contentMd', label: 'Markdown 正文', type: 'textarea' },
        {
          prop: 'publishScope',
          label: '发布范围',
          type: 'select',
          options: [
            { label: '公开', value: 'PUBLIC' },
            { label: '指定部门', value: 'DEPARTMENT' },
            { label: '私有', value: 'PRIVATE' },
          ],
        },
        { prop: 'allowedDeptsJson', label: '允许部门 ID（JSON 数组）' },
        { prop: 'version', label: '版本' },
      ]"
      @refresh="loadSkills"
    />

    <div v-else class="market">
      <ElTable :data="skills" v-loading="loading" border stripe>
        <ElTableColumn prop="code" label="编码" min-width="140" />
        <ElTableColumn prop="name" label="名称" min-width="160" />
        <ElTableColumn prop="version" label="当前版本" width="110" />
        <ElTableColumn label="发布范围" width="120">
          <template #default="{ row }">
            <ElTag size="small">{{ scopeLabel[row.publishScope || 'PRIVATE'] }}</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="技能包" width="120">
          <template #default="{ row }">
            <ElTag v-if="row.packagePath" size="small" type="success">已上传</ElTag>
            <ElTag v-else size="small" type="info">仅正文</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="140" fixed="right">
          <template #default="{ row }">
            <ElButton
              link
              type="primary"
              size="small"
              @click="openVersions(row as AiSkill)"
            >
              版本/文件
            </ElButton>
          </template>
        </ElTableColumn>
      </ElTable>
    </div>

    <ElDialog v-model="versionOpen" :title="`${current?.name || ''} · 版本`" width="860px">
      <div class="version-bar">
        <ElButton type="primary" size="small" @click="openUpload">上传版本</ElButton>
      </div>
      <ElTable :data="versions" border>
        <ElTableColumn prop="version" label="版本" width="100" />
        <ElTableColumn prop="changelog" label="变更说明" min-width="180" />
        <ElTableColumn prop="packageSize" label="大小(B)" width="110" />
        <ElTableColumn label="状态" width="100">
          <template #default="{ row }">
            <ElTag v-if="row.published" size="small" type="success">已发布</ElTag>
            <ElTag v-else size="small" type="info">草稿</ElTag>
          </template>
        </ElTableColumn>
        <ElTableColumn label="操作" width="220" fixed="right">
          <template #default="{ row }">
            <ElButton
              link
              type="primary"
              size="small"
              @click="publish(row as AiSkillVersion)"
            >发布</ElButton>
            <ElButton link type="primary" size="small" @click="loadPackageFiles(row.version)">
              文件
            </ElButton>
          </template>
        </ElTableColumn>
      </ElTable>

      <div v-if="files.length" class="file-browser">
        <div class="file-list">
          <div
            v-for="file in files"
            :key="file"
            class="file-item"
            :class="{ active: selectedFile === file }"
            @click="openFile(selectedVersion, file)"
          >
            {{ file }}
          </div>
        </div>
        <div class="file-preview">
          <div class="preview-head">
            <span>{{ selectedFile || '选择文件预览' }}</span>
            <ElButton
              v-if="selectedFile"
              size="small"
              @click="editOpen = true"
            >
              编辑
            </ElButton>
          </div>
          <pre class="preview-content">{{ fileContent }}</pre>
        </div>
      </div>
    </ElDialog>

    <ElDialog v-model="uploadOpen" title="上传技能包" width="480px">
      <div class="form-row">
        <label>版本</label>
        <ElInput v-model="uploadForm.version" placeholder="例如 1.1.0" />
      </div>
      <div class="form-row">
        <label>变更说明</label>
        <ElInput v-model="uploadForm.changelog" placeholder="本版本变更内容" />
      </div>
      <div class="form-row">
        <label>zip 包</label>
        <input type="file" accept=".zip" @change="(event: any) => uploadFile = event.target.files?.[0]" />
      </div>
      <template #footer>
        <ElButton @click="uploadOpen = false">取消</ElButton>
        <ElButton type="primary" @click="submitUpload">上传</ElButton>
      </template>
    </ElDialog>

    <ElDialog v-model="editOpen" title="编辑技能文件" width="720px">
      <ElInput v-model="fileContent" type="textarea" :rows="18" />
      <template #footer>
        <ElButton @click="editOpen = false">取消</ElButton>
        <ElButton
          type="primary"
          @click="saveFile(selectedVersion)"
        >
          保存
        </ElButton>
      </template>
    </ElDialog>

    <ElDialog
      v-model="inspectionOpen"
      :title="`正文体检 · ${inspectingSkill?.name || inspectingSkill?.code || ''}`"
      width="680px"
    >
      <ElAlert
        v-if="inspection"
        :type="inspection.errors.length ? 'error' : inspection.warnings.length ? 'warning' : 'success'"
        :title="inspection.errors.length ? '存在阻断问题' : inspection.warnings.length ? '仅有提示' : '正文正常'"
        :closable="false"
        show-icon
      />
      <p v-else class="inspect-hint">{{ inspecting ? '正在体检…' : '暂无体检结果' }}</p>
      <div v-if="inspection" class="inspect-list">
        <div v-for="error in inspection.errors" :key="`e-${error}`" class="inspect-error">
          {{ error }}
        </div>
        <div v-for="warning in inspection.warnings" :key="`w-${warning}`" class="inspect-warning">
          {{ warning }}
        </div>
      </div>
      <div v-if="inspection && Object.keys(inspection.values).length" class="inspect-values">
        <ElTag v-for="(value, key) in inspection.values" :key="key" size="small" effect="plain">
          {{ key }}: {{ value }}
        </ElTag>
      </div>
      <p v-if="inspection?.referencedByExperts.length" class="inspect-hint">
        被智能体引用：{{ inspection.referencedByExperts.join('、') }}
      </p>
    </ElDialog>
  </div>
</template>

<style scoped>
.skill-page {
  padding-bottom: 24px;
}
.page-head {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 12px;
}
.tabs {
  display: flex;
  gap: 8px;
}
.version-bar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 10px;
}
.file-browser {
  display: flex;
  gap: 12px;
  height: 320px;
  margin-top: 14px;
}
.file-list {
  flex: 0 0 240px;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}
.file-item {
  padding: 6px 10px;
  font-size: 12px;
  cursor: pointer;
}
.file-item:hover,
.file-item.active {
  background: var(--el-fill-color-light);
}
.file-preview {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}
.preview-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  font-size: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.preview-content {
  flex: 1;
  margin: 0;
  padding: 10px;
  overflow: auto;
  font-size: 11px;
  line-height: 1.5;
  white-space: pre-wrap;
}
.form-row {
  display: flex;
  gap: 12px;
  align-items: center;
  margin-bottom: 12px;
}
.form-row label {
  flex: 0 0 80px;
  font-size: 13px;
  text-align: right;
}
.inspect-list {
  margin-top: 10px;
  font-size: 12px;
  line-height: 1.7;
}
.inspect-error {
  color: var(--el-color-danger);
}
.inspect-warning {
  color: var(--el-color-warning);
}
.inspect-values {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 10px;
}
.inspect-hint {
  margin: 8px 0 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
