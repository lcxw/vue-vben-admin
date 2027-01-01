<script lang="ts" setup>
import type { PocMode } from './adapter';

/**
 * FormCreate 窄口径 PoC 页面（独立组件，未注册路由）。
 *
 * 目的：验证「用 @form-create/element-ui 渲染编辑/详情/行编辑字段录入区」的可行性。
 * 左：贴入/编辑 widgetJson；中：form-create 规则渲染；右：getValue + 校验结果。
 * 下方可切换用现有自研 RunWidget 渲染同一份 JSON，做并排对照。
 *
 * 不改动：现有设计器、运行时、路由、后端。本目录下文件为 PoC 独立新增。
 */
import type { FormFieldModel } from '#/api/online/types';

import { computed, getCurrentInstance, onMounted, ref } from 'vue';

import formCreate from '@form-create/element-ui';
// 按需引入适配：把渲染器用到的 EP 组件显式注册到当前 app（vben 为按需引入体系）
import autoImport from '@form-create/element-ui/auto-import';
import { ElMessage } from 'element-plus';

import RunWidget from '../form/designer/RunWidget.vue';
import { buildOption, toFormCreateRules } from './adapter';
import { pocSampleDicts, pocSampleWidgetJson } from './sample';

// 渲染组件（formCreate 为插件 + util，表单组件经 $form() 取到）
const fcComp = computed(() => (formCreate as any).$form?.() ?? formCreate);

// ---- 全局只引导一次（PoC 级副作用，正式接入时应放到 bootstrap 适配层）----
let booted = false;
function boot() {
  if (booted) return;
  const app = getCurrentInstance()?.appContext.app;
  if (!app) return;
  // 先注册 useApp 回调，再 install 插件，确保 EP 组件在 install 阶段被挂上
  autoImport(formCreate);
  app.use(formCreate);
  booted = true;
}
onMounted(boot);

// ---- 状态 ----
const jsonText = ref(pocSampleWidgetJson);
const mode = ref<PocMode>('edit');
const model = ref<Record<string, any>>({});
const fApi = ref<any>(null);
const showCompare = ref(true);
const compareModel = ref<Record<string, any>>({});
const validateResult = ref('尚未校验');

/** 解析左侧 JSON：优先 pc.widgetList，兼容根 widgetList */
const fields = computed<FormFieldModel[]>(() => {
  try {
    const raw = JSON.parse(jsonText.value || '{}');
    const list = raw?.pc?.widgetList ?? raw?.widgetList ?? [];
    return Array.isArray(list) ? list : [];
  } catch (error) {
    ElMessage.error(`JSON 解析失败：${(error as Error).message}`);
    return [];
  }
});

const ctx = computed(() => ({ dicts: pocSampleDicts, mode: mode.value }));
const rules = computed(() => toFormCreateRules(fields.value, ctx.value));
const option = computed(() => buildOption(ctx.value));

function onModeChange() {
  validateResult.value = `已切换为 ${mode.value === 'detail' ? '只读详情' : '编辑'}模式`;
}

async function onValidate() {
  if (!fApi.value) return;
  try {
    await fApi.value.validate();
    const value = fApi.value.getValue();
    model.value = value;
    compareModel.value = { ...value };
    validateResult.value = '校验通过';
    ElMessage.success('校验通过');
  } catch (error) {
    validateResult.value = `校验未通过：${(error as Error).message ?? JSON.stringify(error)}`;
    ElMessage.warning('校验未通过');
  }
}

function onReset() {
  model.value = {};
  compareModel.value = {};
  validateResult.value = '已清空';
}

// 供对比面板使用的选项（与 adapter 同口径：内联优先，其次字典）
function optionsOf(field: FormFieldModel) {
  if (Array.isArray(field.options) && field.options.length > 0)
    return field.options;
  const dictCode = field.dictCode;
  return (dictCode && pocSampleDicts[dictCode]) ?? [];
}
</script>

<template>
  <div class="poc-page">
    <div class="poc-toolbar">
      <span class="poc-title">FormCreate 字段录入区渲染 PoC</span>
      <span class="poc-hint">独立目录，未接路由；仅评估录入区，设计器保持自研</span>

      <div class="poc-actions">
        <span class="poc-label">模式</span>
        <label class="poc-radio">
          <input
            v-model="mode"
            type="radio"
            value="edit"
            @change="onModeChange"
          />
          编辑
        </label>
        <label class="poc-radio">
          <input
            v-model="mode"
            type="radio"
            value="detail"
            @change="onModeChange"
          />
          详情只读
        </label>
        <label class="poc-radio">
          <input
            v-model="mode"
            type="radio"
            value="dialog"
            @change="onModeChange"
          />
          行编辑弹窗
        </label>
        <button class="poc-btn" type="button" @click="onValidate">
          校验并取值
        </button>
        <button class="poc-btn" type="button" @click="onReset">清空</button>
        <label class="poc-radio">
          <input v-model="showCompare" type="checkbox" />
          显示自研 RunWidget 对照
        </label>
      </div>
    </div>

    <div class="poc-body">
      <!-- 左：widgetJson 编辑 -->
      <div class="poc-col poc-col-json">
        <div class="poc-col-title">widgetJson（可编辑）</div>
        <textarea
          v-model="jsonText"
          class="poc-json-editor"
          spellcheck="false"
          placeholder="{ &quot;pc&quot;: { &quot;widgetList&quot;: [ ... ] } }"
        ></textarea>
      </div>

      <!-- 中：form-create 渲染 -->
      <div class="poc-col poc-col-fc">
        <div class="poc-col-title">@form-create/element-ui 渲染</div>
        <component
          :is="fcComp"
          v-model="model"
          :rule="rules"
          :option="option"
          :api="fApi"
        />
      </div>

      <!-- 右：取值与校验 -->
      <div class="poc-col poc-col-value">
        <div class="poc-col-title">getValue / 校验结果</div>
        <div class="poc-result">
          <div class="poc-result-row">
            <span class="poc-label">校验状态：</span>{{ validateResult }}
          </div>
          <div class="poc-result-row">
            <span class="poc-label">模型值：</span>
          </div>
          <pre class="poc-json-view">{{ JSON.stringify(model, null, 2) }}</pre>
        </div>
      </div>
    </div>

    <!-- 下：自研 RunWidget 对照 -->
    <div v-if="showCompare" class="poc-compare">
      <div class="poc-col-title">现有自研 RunWidget 对照（同一 JSON）</div>
      <div class="poc-compare-grid">
        <div v-for="f in fields" :key="f.fieldKey" class="poc-compare-item">
          <label class="poc-compare-label">{{ f.label }}</label>
          <RunWidget
            v-model="compareModel[f.fieldKey]"
            :widget="f"
            :options="optionsOf(f) || undefined"
            :disabled="mode === 'detail'"
          />
        </div>
        <div v-if="!fields.length" class="poc-empty">无字段</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.poc-page {
  padding: 16px;
}

.poc-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin-bottom: 16px;
}

.poc-title {
  font-weight: 600;
}

.poc-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.poc-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
}

.poc-label {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.poc-radio {
  display: inline-flex;
  gap: 4px;
  align-items: center;
  font-size: 13px;
}

.poc-btn {
  padding: 6px 14px;
  color: #fff;
  cursor: pointer;
  background: var(--el-color-primary);
  border: none;
  border-radius: 4px;
}

.poc-body {
  display: grid;
  grid-template-columns: 1fr 1.2fr 1fr;
  gap: 16px;
  align-items: start;
}

.poc-col {
  min-width: 0;
}

.poc-col-title {
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
}

.poc-json-editor {
  width: 100%;
  height: 420px;
  padding: 10px;
  font-family: ui-monospace, monospace;
  font-size: 12px;
  resize: vertical;
  border: 1px solid var(--el-border-color);
  border-radius: 4px;
}

.poc-json-view {
  padding: 10px;
  margin: 4px 0 0;
  overflow: auto;
  font-size: 12px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.poc-result-row {
  margin-bottom: 8px;
}

.poc-compare {
  padding-top: 16px;
  margin-top: 24px;
  border-top: 1px dashed var(--el-border-color);
}

.poc-compare-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px 16px;
}

.poc-compare-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.poc-compare-label {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.poc-empty {
  color: var(--el-text-color-secondary);
}
</style>
