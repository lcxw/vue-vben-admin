<script lang="ts" setup>
import type { OnlineDblinkVO, OnlineDictVO } from '#/api/online';
import type { ModelDatasourceV6 } from '#/api/online/modelV6';

/**
 * 数据建模工作台：连接 / 数据源 / 表与字段 / 关系 / 字典 一体化入口。
 * 顶部维护「当前连接 / 当前数据源」上下文，切换后各 Tab 联动刷新。
 */
import { computed, onMounted, ref } from 'vue';

import { Page } from '@vben/common-ui';

import { ElOption, ElSelect, ElTabPane, ElTabs } from 'element-plus';

import { getOnlineDblinkList, getOnlineDictList } from '#/api/online';
import { listDatasources } from '#/api/online/modelV6';

import DatasourcePanel from './components/DatasourcePanel.vue';
import DblinkPanel from './components/DblinkPanel.vue';
import DictPanel from './components/DictPanel.vue';
import RelationPanel from './components/RelationPanel.vue';
import TableFieldPanel from './components/TableFieldPanel.vue';

const connections = ref<OnlineDblinkVO[]>([]);
const datasources = ref<ModelDatasourceV6[]>([]);
const dictList = ref<OnlineDictVO[]>([]);

const currentDblinkCode = ref('');
const currentDsId = ref('');
const activeTab = ref('dblink');

const filteredDatasources = computed(() => {
  if (!currentDblinkCode.value) return datasources.value;
  return datasources.value.filter(
    (ds) => ds.dblinkCode === currentDblinkCode.value,
  );
});

async function loadConnections() {
  connections.value = await getOnlineDblinkList();
}

async function loadDatasources() {
  datasources.value = await listDatasources();
}

async function loadDictList() {
  dictList.value = await getOnlineDictList();
}

onMounted(async () => {
  await Promise.all([loadConnections(), loadDatasources(), loadDictList()]);
  if (!currentDblinkCode.value && connections.value.length > 0) {
    currentDblinkCode.value = connections.value[0]?.code ?? '';
  }
  if (!currentDsId.value) {
    const first = filteredDatasources.value[0];
    if (first?.dsId) currentDsId.value = first.dsId;
  }
});

function onSelectDblink(code: string) {
  currentDblinkCode.value = code;
  const still = datasources.value.find(
    (ds) => ds.dsId === currentDsId.value && ds.dblinkCode === code,
  );
  if (!still) currentDsId.value = '';
}

function onSelectDs(dsId: string) {
  currentDsId.value = dsId;
}

async function onConnectionsChanged() {
  await loadConnections();
}

async function onDatasourcesChanged() {
  await loadDatasources();
}
</script>

<template>
  <Page>
    <div class="model-toolbar">
      <div class="model-context">
        <span class="context-label">当前连接</span>
        <ElSelect
          v-model="currentDblinkCode"
          clearable
          placeholder="选择数据库连接"
          class="context-select"
          @change="onSelectDblink"
        >
          <ElOption
            v-for="c in connections"
            :key="c.dblinkId"
            :label="`${c.name}（${c.code}）`"
            :value="c.code"
          />
        </ElSelect>
        <span class="context-label">当前数据源</span>
        <ElSelect
          v-model="currentDsId"
          clearable
          placeholder="选择数据源"
          class="context-select"
          @change="onSelectDs"
        >
          <ElOption
            v-for="d in filteredDatasources"
            :key="d.dsId"
            :label="`${d.name}（${d.code}）`"
            :value="d.dsId ?? ''"
          />
        </ElSelect>
      </div>
    </div>

    <ElTabs v-model="activeTab" class="model-tabs">
      <ElTabPane label="连接" name="dblink">
        <DblinkPanel
          v-if="activeTab === 'dblink'"
          :connections="connections"
          :current-code="currentDblinkCode"
          @changed="onConnectionsChanged"
          @select-dblink="onSelectDblink"
        />
      </ElTabPane>

      <ElTabPane label="数据源" name="datasource">
        <DatasourcePanel
          v-if="activeTab === 'datasource'"
          :connections="connections"
          :current-dblink-code="currentDblinkCode"
          :current-ds-id="currentDsId"
          :datasources="filteredDatasources"
          @changed="onDatasourcesChanged"
          @select-ds="onSelectDs"
        />
      </ElTabPane>

      <ElTabPane label="表与字段" name="table">
        <TableFieldPanel
          v-if="activeTab === 'table'"
          :dict-list="dictList"
          :dblink-code="currentDblinkCode"
          :ds-id="currentDsId"
        />
      </ElTabPane>

      <ElTabPane label="关系" name="relation">
        <RelationPanel v-if="activeTab === 'relation'" :ds-id="currentDsId" />
      </ElTabPane>

      <ElTabPane label="字典" name="dict">
        <DictPanel v-if="activeTab === 'dict'" />
      </ElTabPane>
    </ElTabs>
  </Page>
</template>

<style scoped>
.model-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
}

.model-context {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.context-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.context-select {
  width: 220px;
}

.model-tabs :deep(.el-tabs__content) {
  min-height: 320px;
}
</style>
