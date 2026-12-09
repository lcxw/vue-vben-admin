<script setup lang="ts">
import type { AiMcpServer, McpCheckResult, McpToolInfo } from '#/api/ai';

import { ref } from 'vue';

import {
  ElButton,
  ElDialog,
  ElMessage,
  ElOption,
  ElRadio,
  ElRadioGroup,
  ElSelect,
  ElTag,
} from 'element-plus';

import { aiMcpApi } from '#/api/ai';

import { usePermission } from '../../system/shared/helpers';
import { readSelection, writeSelection } from '../shared/selection';
import ConfigPage from '../components/ConfigPage.vue';

const { has } = usePermission();

const current = ref<AiMcpServer | null>(null);
const checkVisible = ref(false);
const checking = ref(false);
const checkResult = ref<McpCheckResult | null>(null);
const allowlistVisible = ref(false);
const savingAllowlist = ref(false);
const allowAll = ref(true);
const selectedTools = ref<string[]>([]);
const tools = ref<McpToolInfo[]>([]);

async function runCheck() {
  if (!current.value?.id) {
    return;
  }
  checking.value = true;
  try {
    checkResult.value = await aiMcpApi.check(current.value.id);
    tools.value = checkResult.value.tools;
  } catch (error: any) {
    ElMessage.error(error?.message || '连通性检测失败');
  } finally {
    checking.value = false;
  }
}

function openCheck(row: AiMcpServer) {
  current.value = row;
  checkResult.value = null;
  tools.value = [];
  checkVisible.value = true;
  void runCheck();
}

async function openAllowlist(row: AiMcpServer) {
  current.value = row;
  const selection = readSelection(row.toolAllowlistJson, 'all');
  allowAll.value = selection === 'all';
  selectedTools.value = selection === 'all' ? [] : selection;
  try {
    tools.value = await aiMcpApi.tools(row.code);
  } catch (error: any) {
    tools.value = [];
    ElMessage.warning(error?.message || '工具列表加载失败，请先执行连通性检测');
  }
  allowlistVisible.value = true;
}

async function saveAllowlist() {
  if (!current.value?.id) {
    return;
  }
  const selection: 'all' | string[] = allowAll.value ? 'all' : selectedTools.value;
  savingAllowlist.value = true;
  try {
    await aiMcpApi.saveToolAllowlist(current.value.id, writeSelection(selection));
    ElMessage.success('工具白名单已保存');
    allowlistVisible.value = false;
  } catch (error: any) {
    ElMessage.error(error?.message || '保存失败');
  } finally {
    savingAllowlist.value = false;
  }
}

const api = {
  ...aiMcpApi,
  extra: [
    ...(has('ai:mcp:check') ? [{ label: '连通检测', onClick: (row: any) => openCheck(row as AiMcpServer) }] : []),
    ...(has('ai:mcp:update')
      ? [{ label: '工具白名单', onClick: (row: any) => openAllowlist(row as AiMcpServer) }]
      : []),
    { label: '获取工具', call: (row: any) => aiMcpApi.tools(row.code) },
    { label: '重载', call: () => aiMcpApi.reload() },
  ],
};
</script>

<template>
  <ConfigPage
    title="MCP 配置"
    :api="api"
    :columns="[
      { prop: 'code', label: '编码' },
      { prop: 'name', label: '名称' },
      { prop: 'transport', label: '传输' },
      { prop: 'url', label: 'URL / 命令' },
      { prop: 'toolCount', label: '工具数' },
      { prop: 'lastCheckStatus', label: '最近检测' },
    ]"
    :fields="[
      { prop: 'code', label: '编码' },
      { prop: 'name', label: '名称' },
      {
        prop: 'transport',
        label: '传输',
        type: 'select',
        options: [
          { label: 'Streamable HTTP', value: 'STREAMABLE_HTTP' },
          { label: 'SSE', value: 'SSE' },
          { label: 'STDIO（白名单）', value: 'STDIO' },
        ],
      },
      { prop: 'url', label: 'URL' },
      { prop: 'commandLine', label: 'STDIO 命令' },
      { prop: 'argsJson', label: 'STDIO 参数 JSON' },
      { prop: 'timeoutMs', label: '超时(ms)' },
      {
        prop: 'headersJson',
        label: '请求头 JSON（留空不修改）',
        type: 'textarea',
      },
    ]"
  />

  <ElDialog v-model="checkVisible" title="MCP 连通性检测" width="720px">
    <div class="result-summary">
      <ElTag v-if="checkResult" :type="checkResult.success ? 'success' : 'danger'" size="small">
        {{ checkResult.success ? '连接成功' : '连接失败' }}
      </ElTag>
      <span v-if="checkResult">
        工具 {{ checkResult.toolCount }} 个 · 耗时 {{ checkResult.elapsedMs }} ms
      </span>
      <ElButton size="small" :loading="checking" @click="runCheck">重新检测</ElButton>
    </div>
    <p v-if="checkResult?.error" class="result-error">{{ checkResult.error }}</p>
    <div v-for="tool in tools" :key="tool.qualifiedName" class="tool-row">
      <code>{{ tool.name }}</code>
      <span>{{ tool.description || tool.title || '-' }}</span>
    </div>
    <p v-if="checkResult && tools.length === 0" class="hint">没有检测到可用工具</p>
    <template #footer>
      <ElButton @click="checkVisible = false">关闭</ElButton>
    </template>
  </ElDialog>

  <ElDialog v-model="allowlistVisible" title="工具白名单" width="640px">
    <ElRadioGroup v-model="allowAll" class="mode-row">
      <ElRadio :value="true">全部工具</ElRadio>
      <ElRadio :value="false">仅选中的工具</ElRadio>
    </ElRadioGroup>
    <ElSelect
      v-if="!allowAll"
      v-model="selectedTools"
      multiple
      filterable
      style="width: 100%"
      placeholder="至少选择一个工具"
    >
      <ElOption
        v-for="tool in tools"
        :key="tool.qualifiedName"
        :label="`${tool.name}${tool.description ? ` · ${tool.description}` : ''}`"
        :value="tool.name"
      />
    </ElSelect>
    <p class="hint">留空等同全部工具；白名单只影响挂到模型可见集合的远程工具。</p>
    <template #footer>
      <ElButton @click="allowlistVisible = false">取消</ElButton>
      <ElButton type="primary" :loading="savingAllowlist" @click="saveAllowlist">
        保存
      </ElButton>
    </template>
  </ElDialog>
</template>

<style scoped>
.result-summary {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 10px;
  font-size: 13px;
}

.result-error,
.hint {
  margin: 6px 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
}

.result-error {
  color: var(--el-color-danger);
}

.tool-row {
  display: flex;
  gap: 12px;
  padding: 5px 0;
  font-size: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.tool-row code {
  flex: 0 0 220px;
  overflow-wrap: anywhere;
}

.mode-row {
  display: flex;
  gap: 16px;
  margin-bottom: 12px;
}
</style>
