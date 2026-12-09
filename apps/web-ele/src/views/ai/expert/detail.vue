<script setup lang="ts">
import type { FormInstance } from 'element-plus';

import type {
  AiExpert,
  ExpertFormOption,
  ExpertFormOptions,
  ExpertValidationResult,
  ResourceSelection,
} from '#/api/ai';
import type { DepartmentNode, SystemUser } from '#/api/system';

import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';

import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router';

import {
  ElAlert,
  ElButton,
  ElDialog,
  ElDivider,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElMessage,
  ElMessageBox,
  ElOption,
  ElRadio,
  ElRadioGroup,
  ElSelect,
  ElSwitch,
  ElTag,
} from 'element-plus';

import { aiExpertApi } from '#/api/ai';
import { getAllUsers, getDepartmentList } from '#/api/system';

import { usePermission } from '../../system/shared/helpers';
import {
  isAllSelection,
  readSelection,
  readStringList,
  toFlag,
  writeSelection,
  writeStringList,
} from '../shared/selection';

const SECTIONS = [
  { key: 'basic', title: '基本信息' },
  { key: 'model', title: '模型与提示词' },
  { key: 'capability', title: '能力绑定' },
  { key: 'context', title: '上下文控制' },
  { key: 'runtime', title: '运行限制' },
  { key: 'access', title: '共享与权限' },
  { key: 'inspect', title: '配置体检' },
] as const;

type SectionKey = (typeof SECTIONS)[number]['key'];

const route = useRoute();
const router = useRouter();
const { has } = usePermission();

const formRef = ref<FormInstance>();
const bodyRef = ref<HTMLElement>();
const activeSection = ref<SectionKey>('basic');

const expertId = computed(() => String(route.params.id ?? ''));
const isNew = computed(() => !expertId.value);
const loading = ref(false);
const saving = ref(false);
const validating = ref(false);
const dirty = ref(false);
const validation = ref<ExpertValidationResult | null>(null);
const current = ref<AiExpert | null>(null);

const formOptions = ref<ExpertFormOptions>({
  models: [],
  prompts: [],
  skills: [],
  mcpServers: [],
  knowledgeBases: [],
  builtinTools: [],
});
const departments = ref<DepartmentNode[]>([]);
const users = ref<SystemUser[]>([]);
const transferVisible = ref(false);
const transferTarget = ref('');

/** 回填期间置 false，避免 load() 刚结束就把页面标成「有未保存修改」。 */
let trackDirty = false;

const form = reactive(emptyForm());

const rules = {
  code: [
    { required: true, message: '请输入编码', trigger: 'blur' },
    {
      pattern: /^[A-Za-z0-9_-]{1,64}$/,
      message: '编码只能包含字母、数字、下划线和连字符，最长 64 位',
      trigger: 'blur',
    },
  ],
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  modelCode: [{ required: true, message: '请选择模型', trigger: 'change' }],
  maxIters: [
    { required: true, message: '请设置最大推理轮次', trigger: 'blur' },
  ],
};

const capabilities = computed(() => current.value?.capabilities);
const canManage = computed(() => capabilities.value?.canManage ?? isNew.value);
const canTransfer = computed(() => capabilities.value?.canTransfer ?? false);
const visibilityOptions = [
  { value: 'PUBLIC', label: '公开', tip: '所有登录用户都能在聊天里选用' },
  { value: 'DEPARTMENT', label: '部门共享', tip: '仅指定部门的用户可选用' },
  { value: 'PRIVATE', label: '私有', tip: '仅负责人与管理员可用' },
];
const promptValue = computed(() =>
  form.promptCode ? `${form.promptCode}@${form.promptVersion ?? ''}` : '',
);
const modelOptions = computed(() =>
  withMissing(formOptions.value.models, [form.modelCode, form.fallbackModelCode]),
);
const fallbackModelOptions = computed(() => [
  { value: '', label: '不降级', disabled: false },
  ...withMissing(formOptions.value.models, form.fallbackModelCode),
]);
const promptOptions = computed(() =>
  withMissing(formOptions.value.prompts, promptValue.value),
);
const skillOptions = computed(() =>
  withMissing(formOptions.value.skills, form.skillCodes),
);
const preloadSkillOptions = computed(() =>
  withMissing(formOptions.value.skills, form.preloadSkillCodes),
);
const mcpOptions = computed(() =>
  withMissing(formOptions.value.mcpServers, form.mcpCodes),
);
const knowledgeOptions = computed(() =>
  withMissing(formOptions.value.knowledgeBases, form.kbCodes),
);
const builtinToolOptions = computed(() =>
  withMissing(formOptions.value.builtinTools, [
    ...form.builtinTools.allow,
    ...form.builtinTools.deny,
  ]),
);
const deptOptions = computed(() =>
  departments.value.map((item) => ({ value: String(item.id), label: item.name ?? String(item.id) })),
);
const issueCount = computed(
  () => (validation.value?.errors.length ?? 0) + (validation.value?.warnings.length ?? 0),
);

function emptyForm() {
  return {
    code: '',
    name: '',
    avatar: '',
    icon: '',
    category: '',
    description: '',
    welcomeText: '',
    tags: [] as string[],
    exampleQuestions: [] as string[],
    sandboxType: 'LOCAL' as 'LOCAL' | 'REMOTE',
    sortOrder: 0,
    remark: '',
    enabled: 1,
    modelCode: '',
    fallbackModelCode: '',
    modelRetryTimes: 1,
    modelTimeoutMs: null as null | number,
    modelParamsOverrideJson: '',
    promptCode: '',
    promptVersion: '',
    systemPromptOverride: '',
    skillCodes: [] as ResourceSelection,
    preloadSkillCodes: [] as string[],
    mcpCodes: 'all' as ResourceSelection,
    kbCodes: [] as ResourceSelection,
    builtinTools: {
      allow: [] as string[],
      deny: [] as string[],
      strictAllow: false,
      defaultToolsEnabled: true,
    },
    enableWebTools: 0,
    enablePlanMode: 0,
    enableSkillManageTool: 0,
    maxContextTokens: null as null | number,
    compactionEnabled: 1,
    compactionTriggerTokens: null as null | number,
    compactionTriggerMessages: null as null | number,
    compactionKeepMessages: null as null | number,
    compactionSummaryPrompt: '',
    toolResultEvictionEnabled: 1,
    toolResultMaxChars: null as null | number,
    toolResultPreviewChars: null as null | number,
    maxIters: 20,
    toolTimeoutMs: null as null | number,
    visibility: 'PRIVATE' as 'DEPARTMENT' | 'PRIVATE' | 'PUBLIC',
    sharedDeptIds: [] as string[],
  };
}

/** 历史绑定可能在候选里已被停用/删除，补一个 disabled 选项避免提交时静默丢失。 */
function withMissing(
  options: ExpertFormOption[],
  current: null | string | string[],
): ExpertFormOption[] {
  const values: string[] = [];
  if (Array.isArray(current)) {
    values.push(...current);
  } else if (current) {
    values.push(current);
  }
  const missing = values.filter(
    (value) => value && !options.some((item) => item.value === value),
  );
  return [
    ...missing.map((value) => ({
      value,
      label: `${value}（历史绑定）`,
      disabled: false,
    })),
    ...options,
  ];
}

watch(
  form,
  () => {
    if (trackDirty) {
      dirty.value = true;
    }
  },
  { deep: true },
);

function sectionEl(key: SectionKey): HTMLElement | null {
  return bodyRef.value?.querySelector<HTMLElement>(`#section-${key}`) ?? null;
}

function onScroll() {
  const body = bodyRef.value;
  if (!body) {
    return;
  }
  const threshold = body.getBoundingClientRect().top + 96;
  let next: SectionKey = 'basic';
  for (const section of SECTIONS) {
    const el = sectionEl(section.key);
    if (el && el.getBoundingClientRect().top <= threshold) {
      next = section.key;
    }
  }
  activeSection.value = next;
}

function scrollToSection(key: SectionKey) {
  activeSection.value = key;
  sectionEl(key)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function applyExpert(expert: AiExpert) {
  current.value = expert;
  Object.assign(form, emptyForm(), {
    code: expert.code,
    name: expert.name,
    avatar: expert.avatar ?? '',
    icon: expert.icon ?? '',
    category: expert.category ?? '',
    description: expert.description ?? '',
    welcomeText: expert.welcomeText ?? '',
    tags: readStringList(expert.tagsJson),
    exampleQuestions: readStringList(expert.exampleQuestionsJson),
    sandboxType: expert.sandboxType === 'REMOTE' ? 'REMOTE' : 'LOCAL',
    sortOrder: expert.sortOrder ?? 0,
    remark: expert.remark ?? '',
    enabled: expert.enabled ?? 1,
    modelCode: expert.modelCode,
    fallbackModelCode: expert.fallbackModelCode ?? '',
    modelRetryTimes: expert.modelRetryTimes ?? 1,
    modelTimeoutMs: expert.modelTimeoutMs ?? null,
    modelParamsOverrideJson: expert.modelParamsOverrideJson ?? '',
    promptCode: expert.promptCode ?? '',
    promptVersion: expert.promptVersion ?? '',
    systemPromptOverride: expert.systemPromptOverride ?? '',
    skillCodes: readSelection(expert.skillCodesJson, []),
    preloadSkillCodes: readStringList(expert.preloadSkillCodesJson),
    mcpCodes: readSelection(expert.mcpCodesJson, 'all'),
    kbCodes: readSelection(expert.kbCodesJson, []),
    builtinTools: parseBuiltinTools(expert.builtinToolsJson),
    enableWebTools: expert.enableWebTools ?? 0,
    enablePlanMode: expert.enablePlanMode ?? 0,
    enableSkillManageTool: expert.enableSkillManageTool ?? 0,
    maxContextTokens: expert.maxContextTokens ?? null,
    compactionEnabled: expert.compactionEnabled ?? 1,
    compactionTriggerTokens: expert.compactionTriggerTokens ?? null,
    compactionTriggerMessages: expert.compactionTriggerMessages ?? null,
    compactionKeepMessages: expert.compactionKeepMessages ?? null,
    compactionSummaryPrompt: expert.compactionSummaryPrompt ?? '',
    toolResultEvictionEnabled: expert.toolResultEvictionEnabled ?? 1,
    toolResultMaxChars: expert.toolResultMaxChars ?? null,
    toolResultPreviewChars: expert.toolResultPreviewChars ?? null,
    maxIters: expert.maxIters ?? 20,
    toolTimeoutMs: expert.toolTimeoutMs ?? null,
    visibility: expert.visibility ?? 'PRIVATE',
    sharedDeptIds: readStringList(expert.sharedDeptIdsJson),
  });
}

function parseBuiltinTools(json?: string) {
  const base = {
    allow: [] as string[],
    deny: [] as string[],
    strictAllow: false,
    defaultToolsEnabled: true,
  };
  if (!json) {
    return base;
  }
  try {
    const raw = JSON.parse(json) as Record<string, unknown>;
    return {
      allow: strings(raw.allow),
      deny: strings(raw.deny),
      strictAllow: raw.strictAllow === true,
      defaultToolsEnabled: raw.defaultToolsEnabled !== false,
    };
  } catch {
    return base;
  }
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function payload(): AiExpert {
  const tools = form.builtinTools;
  const hasTools =
    tools.allow.length > 0 || tools.deny.length > 0 || tools.strictAllow;
  return {
    id: expertId.value || undefined,
    code: form.code.trim(),
    name: form.name.trim(),
    avatar: form.avatar || undefined,
    icon: form.icon || undefined,
    category: form.category || undefined,
    description: form.description || undefined,
    welcomeText: form.welcomeText || undefined,
    tagsJson: writeStringList(form.tags),
    exampleQuestionsJson: writeStringList(form.exampleQuestions),
    sandboxType: form.sandboxType,
    sortOrder: form.sortOrder,
    remark: form.remark || undefined,
    enabled: form.enabled,
    modelCode: form.modelCode,
    fallbackModelCode: form.fallbackModelCode || undefined,
    modelRetryTimes: form.modelRetryTimes,
    modelTimeoutMs: form.modelTimeoutMs ?? undefined,
    modelParamsOverrideJson: form.modelParamsOverrideJson || undefined,
    promptCode: form.promptCode || undefined,
    promptVersion: form.promptVersion || undefined,
    systemPromptOverride: form.systemPromptOverride || undefined,
    skillCodesJson: writeSelection(form.skillCodes),
    preloadSkillCodesJson: writeStringList(form.preloadSkillCodes),
    mcpCodesJson: writeSelection(form.mcpCodes),
    kbCodesJson: writeSelection(form.kbCodes),
    builtinToolsJson: hasTools
      ? JSON.stringify({
          allow: tools.allow,
          deny: tools.deny,
          strictAllow: tools.strictAllow,
          defaultToolsEnabled: tools.defaultToolsEnabled,
        })
      : undefined,
    enableWebTools: form.enableWebTools,
    enablePlanMode: form.enablePlanMode,
    enableSkillManageTool: form.enableSkillManageTool,
    maxContextTokens: form.maxContextTokens ?? undefined,
    compactionEnabled: form.compactionEnabled,
    compactionTriggerTokens: form.compactionTriggerTokens ?? undefined,
    compactionTriggerMessages: form.compactionTriggerMessages ?? undefined,
    compactionKeepMessages: form.compactionKeepMessages ?? undefined,
    compactionSummaryPrompt: form.compactionSummaryPrompt || undefined,
    toolResultEvictionEnabled: form.toolResultEvictionEnabled,
    toolResultMaxChars: form.toolResultMaxChars ?? undefined,
    toolResultPreviewChars: form.toolResultPreviewChars ?? undefined,
    maxIters: form.maxIters,
    toolTimeoutMs: form.toolTimeoutMs ?? undefined,
    visibility: form.visibility,
    sharedDeptIdsJson: writeStringList(
      form.visibility === 'DEPARTMENT' ? form.sharedDeptIds : [],
    ),
  };
}

function selectPrompt(value: string) {
  const separator = value.lastIndexOf('@');
  form.promptCode = separator === -1 ? value : value.slice(0, separator);
  form.promptVersion = separator === -1 ? '' : value.slice(separator + 1);
  validation.value = null;
}

function toggleAll(target: 'kbCodes' | 'mcpCodes' | 'skillCodes') {
  form[target] = isAllSelection(form[target]) ? [] : 'all';
}

async function runValidation(): Promise<ExpertValidationResult | null> {
  validating.value = true;
  try {
    validation.value = await aiExpertApi.validate(payload());
    return validation.value;
  } finally {
    validating.value = false;
  }
}

async function load() {
  loading.value = true;
  trackDirty = false;
  try {
    formOptions.value = await aiExpertApi.formOptions();
    if (isNew.value) {
      applyExpert({ code: '', name: '', modelCode: '' } as AiExpert);
      current.value = null;
    } else {
      applyExpert(await aiExpertApi.detail(expertId.value));
    }
    validation.value = null;
    dirty.value = false;
    await nextTick();
    trackDirty = true;
  } finally {
    loading.value = false;
  }
}

async function save() {
  await formRef.value?.validate();
  const result = await runValidation();
  if (result && !result.valid) {
    ElMessage.warning('请先处理配置体检发现的问题');
    scrollToSection('inspect');
    return;
  }
  saving.value = true;
  try {
    const saved = isNew.value
      ? await aiExpertApi.add(payload())
      : await aiExpertApi.update(payload());
    ElMessage.success(isNew.value ? 'Agent 已创建并生效' : '配置已保存并生效');
    dirty.value = false;
    if (isNew.value) {
      await router.replace({
        name: 'AiExpertConfig',
        params: { id: saved.id },
      });
    } else {
      current.value = saved;
    }
  } finally {
    saving.value = false;
    trackDirty = true;
  }
}

async function transferOwner() {
  if (!transferTarget.value) {
    ElMessage.warning('请选择新负责人');
    return;
  }
  const user = users.value.find((item) => item.userId === transferTarget.value);
  const ownerName = user?.nickName || user?.username || '';
  await aiExpertApi.transfer(expertId.value, transferTarget.value, ownerName);
  ElMessage.success('负责人已转移');
  transferVisible.value = false;
  // 私有智能体转出后原负责人会失去查看详情的权限，直接回列表，避免再请求 detail 报 403。
  dirty.value = false;
  await router.replace({ name: 'AiExpert' });
}

function openTransfer() {
  transferTarget.value = '';
  if (users.value.length === 0) {
    getAllUsers().then((list) => {
      users.value = list;
    });
  }
  transferVisible.value = true;
}

function beforeUnload(event: BeforeUnloadEvent) {
  if (dirty.value) {
    event.preventDefault();
  }
}

/** 未保存时站内跳转会丢掉编辑内容，这里强制二次确认；tab 关闭交给 beforeunload。 */
onBeforeRouteLeave(async () => {
  if (!dirty.value) {
    return true;
  }
  try {
    await ElMessageBox.confirm('当前配置尚未保存，确认离开？', '未保存的修改', {
      type: 'warning',
      confirmButtonText: '放弃修改',
      cancelButtonText: '继续编辑',
    });
    dirty.value = false;
    return true;
  } catch {
    return false;
  }
});

onMounted(async () => {
  window.addEventListener('beforeunload', beforeUnload);
  await Promise.all([
    load(),
    getDepartmentList().then((list) => {
      departments.value = list;
    }),
  ]);
});

onBeforeUnmount(() => {
  window.removeEventListener('beforeunload', beforeUnload);
});

watch(expertId, () => {
  load();
});
</script>

<template>
  <div class="config-page">
    <header class="config-header">
      <ElButton link @click="router.push({ name: 'AiExpert' })">← 返回列表</ElButton>
      <div class="header-title">
        <h2>{{ isNew ? '新建 Agent' : form.name || '未命名 Agent' }}</h2>
        <ElTag v-if="!isNew" size="small" effect="plain">{{ form.code }}</ElTag>
        <ElTag v-if="!canManage && !isNew" size="small" type="warning">只读</ElTag>
        <ElTag v-if="dirty" size="small" type="danger">未保存</ElTag>
      </div>
      <div class="header-actions">
        <ElButton v-if="!isNew" :loading="loading" :disabled="saving" @click="load">
          重新加载
        </ElButton>
        <ElButton :loading="validating" @click="runValidation">配置体检</ElButton>
        <ElButton
          v-if="canManage && (isNew ? has('ai:expert:add') : has('ai:expert:update'))"
          type="primary"
          :loading="saving"
          @click="save"
        >
          保存并生效
        </ElButton>
      </div>
    </header>

    <div class="config-body">
      <nav class="anchor-nav">
        <button
          v-for="section in SECTIONS"
          :key="section.key"
          class="anchor-item"
          :class="{ active: activeSection === section.key }"
          @click="scrollToSection(section.key)"
        >
          <span>{{ section.title }}</span>
          <ElTag
            v-if="section.key === 'inspect' && issueCount > 0"
            size="small"
            type="warning"
          >
            {{ issueCount }}
          </ElTag>
        </button>
      </nav>

      <div ref="bodyRef" class="scroll-body" @scroll.passive="onScroll">
        <ElForm
          ref="formRef"
          :model="form"
          :rules="rules"
          :disabled="saving || (!canManage && !isNew)"
          label-width="132px"
          label-position="right"
        >
          <section id="section-basic" class="anchor-section">
            <h3>基本信息</h3>
            <div class="grid-2">
              <ElFormItem label="名称" prop="name">
                <ElInput v-model="form.name" maxlength="128" placeholder="例如：通用运维助手" />
              </ElFormItem>
              <ElFormItem label="编码" prop="code">
                <ElInput
                  v-model="form.code"
                  :disabled="!isNew"
                  maxlength="64"
                  placeholder="唯一编码，同时作为 AG-UI agentId"
                />
              </ElFormItem>
              <ElFormItem label="分类">
                <ElInput v-model="form.category" maxlength="64" placeholder="例如：研发效率" />
              </ElFormItem>
              <ElFormItem label="图标">
                <ElInput v-model="form.icon" placeholder="图标名或 URL，可选" />
              </ElFormItem>
              <ElFormItem label="头像 URL">
                <ElInput v-model="form.avatar" placeholder="可选" />
              </ElFormItem>
              <ElFormItem label="排序">
                <ElInputNumber v-model="form.sortOrder" :min="0" :max="9999" />
              </ElFormItem>
            </div>
            <ElFormItem label="标签">
              <ElSelect
                v-model="form.tags"
                multiple
                filterable
                allow-create
                default-first-option
                :reserve-keyword="false"
                style="width: 100%"
                placeholder="输入后回车添加"
              />
            </ElFormItem>
            <ElFormItem label="说明">
              <ElInput
                v-model="form.description"
                type="textarea"
                :rows="2"
                maxlength="512"
                show-word-limit
                placeholder="说明这个 Agent 适合处理什么任务"
              />
            </ElFormItem>
            <ElFormItem label="欢迎语">
              <ElInput
                v-model="form.welcomeText"
                type="textarea"
                :rows="2"
                maxlength="1024"
                show-word-limit
                placeholder="新会话开场时展示"
              />
            </ElFormItem>
            <ElFormItem label="示例问题">
              <ElSelect
                v-model="form.exampleQuestions"
                multiple
                filterable
                allow-create
                default-first-option
                :reserve-keyword="false"
                :multiple-limit="10"
                style="width: 100%"
                placeholder="最多 10 条，输入后回车添加"
              />
              <span class="field-tip">聊天页首屏展示的引导问题</span>
            </ElFormItem>
            <div class="grid-2">
              <ElFormItem label="沙箱类型">
                <ElRadioGroup v-model="form.sandboxType">
                  <ElRadio value="LOCAL">本地沙箱</ElRadio>
                  <ElRadio value="REMOTE">远程沙箱</ElRadio>
                </ElRadioGroup>
              </ElFormItem>
              <ElFormItem label="启用状态">
                <ElSwitch v-model="form.enabled" :active-value="1" :inactive-value="0" />
                <span class="field-tip">启用后立即进入聊天 Agent 选择器</span>
              </ElFormItem>
            </div>
            <ElFormItem label="备注">
              <ElInput v-model="form.remark" type="textarea" :rows="2" maxlength="512" />
            </ElFormItem>
          </section>

          <ElDivider />

          <section id="section-model" class="anchor-section">
            <h3>模型与提示词</h3>
            <div class="grid-2">
              <ElFormItem label="主模型" prop="modelCode">
                <ElSelect v-model="form.modelCode" filterable style="width: 100%">
                  <ElOption
                    v-for="option in modelOptions"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                    :disabled="option.disabled"
                  />
                </ElSelect>
              </ElFormItem>
              <ElFormItem label="降级模型">
                <ElSelect v-model="form.fallbackModelCode" filterable style="width: 100%">
                  <ElOption
                    v-for="option in fallbackModelOptions"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                    :disabled="option.disabled"
                  />
                </ElSelect>
                <span class="field-tip">主模型连续失败后切换，需与主模型不同</span>
              </ElFormItem>
              <ElFormItem label="模型重试次数">
                <ElInputNumber v-model="form.modelRetryTimes" :min="0" :max="10" />
              </ElFormItem>
              <ElFormItem label="模型超时(ms)">
                <ElInputNumber
                  v-model="form.modelTimeoutMs"
                  :min="1000"
                  :step="1000"
                  placeholder="留空用模型配置"
                />
              </ElFormItem>
            </div>
            <ElFormItem label="提示词">
              <ElSelect
                :model-value="promptValue"
                filterable
                clearable
                style="width: 100%"
                @update:model-value="selectPrompt($event || '')"
              >
                <ElOption
                  v-for="option in promptOptions"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </ElSelect>
              <span class="field-tip">仅展示已发布版本，留空使用平台默认提示词</span>
            </ElFormItem>
            <ElFormItem label="参数覆盖 JSON">
              <ElInput
                v-model="form.modelParamsOverrideJson"
                type="textarea"
                :rows="3"
                placeholder='{"temperature":0.2,"maxTokens":4096}'
              />
              <span class="field-tip">覆盖模型默认参数，留空沿用模型配置</span>
            </ElFormItem>
            <ElFormItem label="系统提示词覆盖">
              <ElInput
                v-model="form.systemPromptOverride"
                type="textarea"
                :rows="4"
                placeholder="留空使用提示词库/平台默认"
              />
              <span class="field-tip">填写后优先于提示词库，两者都填时本字段生效</span>
            </ElFormItem>
          </section>

          <ElDivider />

          <section id="section-capability" class="anchor-section">
            <h3>能力绑定</h3>
            <ElFormItem label="技能">
              <div class="selection-row">
                <ElButton size="small" @click="toggleAll('skillCodes')">
                  {{ isAllSelection(form.skillCodes) ? '改为指定' : '使用全部' }}
                </ElButton>
                <ElSelect
                  v-if="!isAllSelection(form.skillCodes)"
                  v-model="form.skillCodes"
                  multiple
                  filterable
                  clearable
                  style="flex: 1"
                  placeholder="选择要注入的技能"
                >
                  <ElOption
                    v-for="option in skillOptions"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                    :disabled="option.disabled"
                  />
                </ElSelect>
                <ElTag v-else size="small" type="success">
                  运行时按当前用户的可见技能动态展开
                </ElTag>
              </div>
            </ElFormItem>
            <ElFormItem label="预加载技能">
              <ElSelect
                v-model="form.preloadSkillCodes"
                multiple
                filterable
                clearable
                style="width: 100%"
                placeholder="把选中 SKILL.md 正文直接写进系统提示词"
              >
                <ElOption
                  v-for="option in preloadSkillOptions"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                  :disabled="option.disabled"
                />
              </ElSelect>
              <span class="field-tip">
                不选时模型按需加载技能；占用上下文，建议只放 1–2 个高频技能
              </span>
            </ElFormItem>
            <ElFormItem label="MCP 服务">
              <div class="selection-row">
                <ElButton size="small" @click="toggleAll('mcpCodes')">
                  {{ isAllSelection(form.mcpCodes) ? '改为指定' : '使用全部' }}
                </ElButton>
                <ElSelect
                  v-if="!isAllSelection(form.mcpCodes)"
                  v-model="form.mcpCodes"
                  multiple
                  filterable
                  clearable
                  style="flex: 1"
                  placeholder="留空表示一个都不挂"
                >
                  <ElOption
                    v-for="option in mcpOptions"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                    :disabled="option.disabled"
                  />
                </ElSelect>
                <ElTag v-else size="small" type="success">全部已启用的 MCP 服务</ElTag>
              </div>
            </ElFormItem>
            <ElFormItem label="知识库">
              <div class="selection-row">
                <ElButton size="small" @click="toggleAll('kbCodes')">
                  {{ isAllSelection(form.kbCodes) ? '改为指定' : '使用全部' }}
                </ElButton>
                <ElSelect
                  v-if="!isAllSelection(form.kbCodes)"
                  v-model="form.kbCodes"
                  multiple
                  filterable
                  clearable
                  style="flex: 1"
                  placeholder="选择要挂载检索工具的知识库"
                >
                  <ElOption
                    v-for="option in knowledgeOptions"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                    :disabled="option.disabled"
                  />
                </ElSelect>
                <ElTag v-else size="small" type="success">全部可访问知识库</ElTag>
              </div>
            </ElFormItem>

            <ElDivider content-position="left">内置工具</ElDivider>
            <div class="grid-2">
              <ElFormItem label="允许工具 allow">
                <ElSelect
                  v-model="form.builtinTools.allow"
                  multiple
                  filterable
                  clearable
                  style="width: 100%"
                  placeholder="留空表示不限制"
                >
                  <ElOption
                    v-for="option in builtinToolOptions"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                  />
                </ElSelect>
              </ElFormItem>
              <ElFormItem label="禁用工具 deny">
                <ElSelect
                  v-model="form.builtinTools.deny"
                  multiple
                  filterable
                  clearable
                  style="width: 100%"
                  placeholder="优先级高于 allow"
                >
                  <ElOption
                    v-for="option in builtinToolOptions"
                    :key="option.value"
                    :label="option.label"
                    :value="option.value"
                  />
                </ElSelect>
              </ElFormItem>
            </div>
            <div class="grid-2">
              <ElFormItem label="严格白名单">
                <ElSwitch v-model="form.builtinTools.strictAllow" />
                <span class="field-tip">
                  开启后只有 allow 列出的产品工具可用；平台工具不受 allow 影响，但可被 deny 移除
                </span>
              </ElFormItem>
              <ElFormItem label="默认工具集">
                <ElSwitch v-model="form.builtinTools.defaultToolsEnabled" />
                <span class="field-tip">关闭后仅保留显式 allow 的工具</span>
              </ElFormItem>
            </div>
            <div class="grid-2">
              <ElFormItem label="联网工具">
                <ElSwitch
                  :model-value="form.enableWebTools === 1"
                  @update:model-value="form.enableWebTools = toFlag(Boolean($event))"
                />
                <span class="field-tip">web_search / web_fetch</span>
              </ElFormItem>
              <ElFormItem label="计划模式">
                <ElSwitch
                  :model-value="form.enablePlanMode === 1"
                  @update:model-value="form.enablePlanMode = toFlag(Boolean($event))"
                />
                <span class="field-tip">先出计划再执行，需要用户批准</span>
              </ElFormItem>
              <ElFormItem label="技能管理工具">
                <ElSwitch
                  :model-value="form.enableSkillManageTool === 1"
                  @update:model-value="form.enableSkillManageTool = toFlag(Boolean($event))"
                />
                <span class="field-tip">允许运行期创建/维护技能</span>
              </ElFormItem>
            </div>
          </section>

          <ElDivider />

          <section id="section-context" class="anchor-section">
            <h3>上下文控制</h3>
            <div class="grid-2">
              <ElFormItem label="上下文上限 tokens">
                <ElInputNumber
                  v-model="form.maxContextTokens"
                  :min="1024"
                  :step="1024"
                  placeholder="留空用模型默认"
                />
              </ElFormItem>
              <ElFormItem label="历史压缩">
                <ElSwitch v-model="form.compactionEnabled" :active-value="1" :inactive-value="0" />
                <span class="field-tip">关闭后每轮都携带完整历史，长会话容易超限</span>
              </ElFormItem>
            </div>
            <div v-if="form.compactionEnabled === 1" class="grid-2">
              <ElFormItem label="压缩触发 tokens">
                <ElInputNumber v-model="form.compactionTriggerTokens" :min="1024" :step="1024" />
              </ElFormItem>
              <ElFormItem label="压缩触发条数">
                <ElInputNumber v-model="form.compactionTriggerMessages" :min="1" :max="200" />
              </ElFormItem>
              <ElFormItem label="保留最近条数">
                <ElInputNumber v-model="form.compactionKeepMessages" :min="1" :max="200" />
              </ElFormItem>
              <ElFormItem label="压缩提示词">
                <ElInput
                  v-model="form.compactionSummaryPrompt"
                  type="textarea"
                  :rows="2"
                  placeholder="留空用平台默认摘要提示词"
                />
              </ElFormItem>
            </div>
            <div class="grid-2">
              <ElFormItem label="工具结果截断">
                <ElSwitch
                  v-model="form.toolResultEvictionEnabled"
                  :active-value="1"
                  :inactive-value="0"
                />
                <span class="field-tip">超长工具输出改存工作区文件，只回显摘要</span>
              </ElFormItem>
            </div>
            <div v-if="form.toolResultEvictionEnabled === 1" class="grid-2">
              <ElFormItem label="工具结果上限字符">
                <ElInputNumber v-model="form.toolResultMaxChars" :min="256" :step="256" />
              </ElFormItem>
              <ElFormItem label="回显预览字符">
                <ElInputNumber v-model="form.toolResultPreviewChars" :min="0" :step="64" />
                <span class="field-tip">需不大于上限</span>
              </ElFormItem>
            </div>
          </section>

          <ElDivider />

          <section id="section-runtime" class="anchor-section">
            <h3>运行限制</h3>
            <div class="grid-2">
              <ElFormItem label="最大推理轮次" prop="maxIters">
                <ElInputNumber v-model="form.maxIters" :min="1" :max="200" />
                <span class="field-tip">限制单次任务最大推理轮次，建议 10–30</span>
              </ElFormItem>
              <ElFormItem label="工具超时(ms)">
                <ElInputNumber
                  v-model="form.toolTimeoutMs"
                  :min="1000"
                  :step="1000"
                  placeholder="留空用平台默认"
                />
                <span class="field-tip">同时作用于同步与异步工具调用</span>
              </ElFormItem>
            </div>
          </section>

          <ElDivider />

          <section id="section-access" class="anchor-section">
            <h3>共享与权限</h3>
            <ElFormItem label="可见范围">
              <ElRadioGroup v-model="form.visibility">
                <ElRadio v-for="item in visibilityOptions" :key="item.value" :value="item.value">
                  {{ item.label }}
                </ElRadio>
              </ElRadioGroup>
              <span class="field-tip">
                {{
                  visibilityOptions.find((item) => item.value === form.visibility)?.tip
                }}
              </span>
            </ElFormItem>
            <ElFormItem v-if="form.visibility === 'DEPARTMENT'" label="共享部门">
              <ElSelect
                v-model="form.sharedDeptIds"
                multiple
                filterable
                style="width: 100%"
                placeholder="至少选择一个部门"
              >
                <ElOption
                  v-for="option in deptOptions"
                  :key="option.value"
                  :label="option.label"
                  :value="option.value"
                />
              </ElSelect>
            </ElFormItem>
            <div class="owner-row">
              <span>
                负责人：{{ current?.ownerName || current?.ownerUserId || '-' }}
              </span>
              <ElTag v-if="capabilities?.builtin" size="small">平台内置</ElTag>
              <ElTag v-if="capabilities?.canManage" size="small" type="success">可管理</ElTag>
              <ElTag v-if="capabilities?.canRun" size="small" type="info">可运行</ElTag>
              <ElButton
                v-if="canTransfer && has('ai:expert:transfer')"
                link
                type="primary"
                @click="openTransfer"
              >
                转移负责人
              </ElButton>
            </div>
            <span class="field-tip">
              负责人创建后只能转移，不能直接编辑；绑定资源在运行时还会与当前用户的可见范围求交集。
            </span>
          </section>

          <ElDivider />

          <section id="section-inspect" class="anchor-section">
            <h3>配置体检</h3>
            <ElAlert
              v-if="!validation"
              type="info"
              title="尚未体检"
              description="点击「配置体检」检查模型可用性、绑定资源是否存在、上下文参数是否自洽。保存时会自动体检一次。"
              :closable="false"
              show-icon
            />
            <ElAlert
              v-else
              :type="validation.valid ? 'success' : 'error'"
              :title="validation.valid ? '配置体检通过' : '配置体检未通过'"
              :closable="false"
              show-icon
            >
              <div v-if="validation.errors.length">
                <div v-for="error in validation.errors" :key="error" class="issue-error">
                  {{ error }}
                </div>
              </div>
              <div v-if="validation.warnings.length" class="issue-warn">
                <div v-for="warning in validation.warnings" :key="warning">
                  {{ warning }}
                </div>
              </div>
              <div v-if="validation.valid" class="inspect-summary">
                <ElTag size="small">模型 {{ validation.modelName || '-' }}</ElTag>
                <ElTag size="small">技能 {{ validation.skillCount }}</ElTag>
                <ElTag size="small" type="warning">
                  MCP {{ validation.mcpCount < 0 ? '全部' : validation.mcpCount }}
                </ElTag>
                <ElTag size="small" type="info">
                  知识库 {{ validation.knowledgeBaseCount }}
                </ElTag>
              </div>
            </ElAlert>
          </section>
        </ElForm>
      </div>
    </div>

    <ElDialog v-model="transferVisible" title="转移负责人" width="420px">
      <ElSelect v-model="transferTarget" filterable placeholder="选择用户" style="width: 100%">
        <ElOption
          v-for="user in users"
          :key="user.userId"
          :label="`${user.nickName || user.realName || user.username}（${user.username}）`"
          :value="user.userId"
        />
      </ElSelect>
      <template #footer>
        <ElButton @click="transferVisible = false">取消</ElButton>
        <ElButton type="primary" @click="transferOwner">确认转移</ElButton>
      </template>
    </ElDialog>
  </div>
</template>

<style scoped>
.config-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  padding: 14px 16px 0;
}

.config-header,
.header-title,
.header-actions,
.selection-row,
.owner-row,
.inspect-summary {
  display: flex;
  align-items: center;
  gap: 10px;
}

.config-header {
  justify-content: space-between;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.header-title {
  flex: 1;
  min-width: 0;
}

.header-title h2 {
  margin: 0;
  font-size: 17px;
}

.config-body {
  display: flex;
  flex: 1;
  gap: 18px;
  min-height: 0;
}

.anchor-nav {
  display: flex;
  flex: none;
  flex-direction: column;
  gap: 4px;
  width: 168px;
  padding: 12px 0;
}

.anchor-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  color: var(--el-text-color-regular);
  text-align: left;
  background: none;
  border: none;
  border-left: 2px solid transparent;
  border-radius: 4px;
  cursor: pointer;
}

.anchor-item:hover {
  background: var(--el-fill-color-light);
}

.anchor-item.active {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-left-color: var(--el-color-primary);
}

.scroll-body {
  flex: 1;
  min-width: 0;
  padding-bottom: 28px;
  overflow-y: auto;
}

.anchor-section {
  scroll-margin-top: 12px;
}

.anchor-section h3 {
  margin: 0 0 14px;
  font-size: 15px;
}

.grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 18px;
}

.field-tip {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.owner-row {
  flex-wrap: wrap;
  margin: 6px 0 4px;
  font-size: 13px;
}

.issue-error {
  color: var(--el-color-danger);
}

.issue-warn {
  margin-top: 6px;
  color: var(--el-color-warning);
}

.inspect-summary {
  flex-wrap: wrap;
  margin-top: 10px;
}

@media (max-width: 900px) {
  .grid-2 {
    grid-template-columns: minmax(0, 1fr);
  }

  .anchor-nav {
    display: none;
  }
}
</style>
