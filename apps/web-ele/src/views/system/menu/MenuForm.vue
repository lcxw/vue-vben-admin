<script lang="ts" setup>
/**
 * 菜单与权限点共用同一张 permission 表，因此共用同一份表单。
 * type='3' 是按钮（权限点），其余为可生成路由的菜单节点；
 * 内部类型 onlineForm 底层仍是 MENU 菜单，额外绑定一个已发布在线表单。
 */
import type { FormInstance, FormRules } from 'element-plus';
import type {
  OnlinePublishedOption,
  PermissionFormData,
  PermissionNode,
} from '#/api/system';

import { computed, reactive, ref, watch } from 'vue';

import {
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
  ElOption,
  ElSelect,
  ElSwitch,
  ElTreeSelect,
} from 'element-plus';

import { getPublishedOnlineFormOptions } from '#/api/system';
import {
  MENU_TYPE_LABEL,
  MENU_TYPE_ONLINE_FORM,
  MENU_TYPE_OPTIONS,
} from './constants';
import { flattenTree, toTreeOptions } from '../shared/helpers';
import { L } from '../shared/labels';

const props = withDefaults(
  defineProps<{
    defaultParentId?: null | string;
    defaultType?: string;
    fixedType?: string;
    nodes: PermissionNode[];
    record?: null | PermissionNode;
  }>(),
  {
    defaultParentId: null,
    defaultType: '0',
    fixedType: '',
    record: null,
  },
);

const formRef = ref<FormInstance>();

/** 已发布在线表单下拉选项（远程加载） */
const onlineFormOptions = ref<OnlinePublishedOption[]>([]);
const onlineFormLoading = ref(false);

const parentOptions = computed(() => {
  const excluded = new Set<string>();
  if (props.record) {
    const collect = (node: PermissionNode) => {
      excluded.add(String(node.id));
      (node.children ?? []).forEach((child) => collect(child));
    };
    collect(props.record);
  }
  // 按钮权限点不作为父级；平铺后保留菜单层级关系会失真，这里用平铺列表
  const candidates = flattenTree(props.nodes).filter(
    (node) => node.type !== '3' && !excluded.has(String(node.id)),
  );
  return toTreeOptions(candidates, {
    labelKey: 'name',
    valueKey: 'id',
  });
});

function createModel(): PermissionFormData {
  return {
    bindType: 0,
    code: '',
    component: '',
    description: '',
    enabled: true,
    icon: '',
    name: '',
    onlineFormId: '',
    onlinePageId: '',
    openType: '',
    parentId: props.defaultParentId ?? undefined,
    path: '',
    sortable: 0,
    type: props.fixedType || props.defaultType,
    extraData: '',
    view: '',
  };
}

const model = reactive<PermissionFormData>(createModel());

const isButton = computed(() => model.type === '3');
const isOnlineForm = computed(() => model.type === MENU_TYPE_ONLINE_FORM);

const rules: FormRules = {
  name: [{ required: true, message: '请输入名称', trigger: 'blur' }],
  code: [{ required: true, message: '请输入权限标识', trigger: 'blur' }],
  type: [{ required: true, message: '请选择类型', trigger: 'change' }],
  onlinePageId: [
    {
      validator: (_rule, value, callback) => {
        if (isOnlineForm.value && !value) {
          callback(new Error('请选择关联在线表单'));
        } else {
          callback();
        }
      },
      trigger: 'change',
    },
  ],
  path: [
    {
      validator: (_rule, value, callback) => {
        if (model.type !== '3' && !value) {
          callback(new Error('菜单类型必须填写路由地址'));
        } else {
          callback();
        }
      },
      trigger: 'blur',
    },
  ],
};

async function loadOnlineFormOptions() {
  onlineFormLoading.value = true;
  try {
    onlineFormOptions.value = (await getPublishedOnlineFormOptions()) ?? [];
  } catch (error) {
    console.error('[menu] 加载已发布在线表单失败', error);
    onlineFormOptions.value = [];
  } finally {
    onlineFormLoading.value = false;
  }
}

/** 选择已发布表单后自动填充菜单字段与绑定信息 */
function onOnlineFormChange(pageId: string) {
  if (!pageId) {
    model.onlinePageId = '';
    model.onlineFormId = '';
    model.extraData = '';
    return;
  }
  const opt = onlineFormOptions.value.find((item) => item.pageId === pageId);
  if (!opt) return;
  model.name = opt.pageName;
  model.path = `run/${opt.pageCode}`;
  model.component = '/online/run/OnlineFormRun.vue';
  model.code = `menu:online:run:${opt.pageId}`;
  model.onlinePageId = opt.pageId;
  model.onlineFormId = opt.queryViewId;
  model.bindType = 1;
  model.extraData = JSON.stringify({
    bindType: 1,
    pageId: opt.pageId,
    pageCode: opt.pageCode,
    onlineFormId: opt.queryViewId,
    actions: ['view', 'add', 'edit', 'delete', 'export', 'import'],
  });
}

watch(
  () => model.type,
  (val, old) => {
    if (val !== MENU_TYPE_ONLINE_FORM) {
      // 切离在线表单：清理绑定信息，避免残留到普通菜单/按钮
      model.bindType = 0;
      model.onlinePageId = '';
      model.onlineFormId = '';
      model.extraData = '';
    } else if (old !== MENU_TYPE_ONLINE_FORM && onlineFormOptions.value.length === 0) {
      void loadOnlineFormOptions();
    }
  },
);

watch(
  () =>
    [props.record, props.defaultParentId, props.defaultType, props.fixedType] as const,
  () => {
    Object.assign(model, createModel());
    if (props.record) {
      Object.assign(model, {
        bindType: props.record.bindType ?? 0,
        code: props.record.code ?? '',
        component: props.record.component ?? '',
        description: props.record.description ?? '',
        enabled: props.record.enabled ?? true,
        icon: props.record.icon ?? '',
        id: props.record.id,
        name: props.record.name ?? '',
        onlineFormId: props.record.onlineFormId ?? '',
        onlinePageId: props.record.onlinePageId ?? '',
        openType: props.record.openType ?? '',
        parentId: props.record.parentId ?? null,
        path: props.record.path ?? '',
        sortable: props.record.sortable ?? 0,
        type: props.record.type ?? props.defaultType,
        extraData: props.record.extraData ?? '',
        view: props.record.view ?? '',
      });
    }
    void loadOnlineFormOptions();
  },
  { immediate: true },
);

async function submit(): Promise<null | PermissionFormData> {
  const valid = await formRef.value?.validate().catch(() => false);
  if (!valid) {
    return null;
  }
  const payload: PermissionFormData = {
    ...model,
    type: props.fixedType || model.type,
  };
  if (isOnlineForm.value) {
    payload.bindType = 1;
  } else {
    payload.bindType = payload.bindType ?? 0;
  }
  return payload;
}

defineExpose({ submit });
</script>

<template>
  <ElForm
    ref="formRef"
    :model="model"
    :rules="rules"
    label-position="right"
    label-width="110px"
  >
    <ElFormItem :label="L.menu.parent" prop="parentId">
      <ElTreeSelect
        v-model="model.parentId"
        :data="parentOptions"
        :props="{ children: 'children', label: 'label' }"
        check-strictly
        clearable
        filterable
        node-key="value"
        class="w-full"
        :placeholder="L.menu.rootMenu"
      />
    </ElFormItem>
    <ElFormItem :label="L.menu.type" prop="type">
      <ElSelect v-model="model.type" :disabled="!!fixedType" class="w-full">
        <ElOption
          v-for="item in MENU_TYPE_OPTIONS"
          :key="item.value"
          :label="item.label"
          :value="item.value"
        />
      </ElSelect>
    </ElFormItem>
    <ElFormItem
      v-if="isOnlineForm"
      label="关联在线表单"
      prop="onlinePageId"
    >
      <ElSelect
        v-model="model.onlinePageId"
        :loading="onlineFormLoading"
        class="w-full"
        clearable
        filterable
        placeholder="选择已发布的在线表单"
        @change="onOnlineFormChange"
      >
        <ElOption
          v-for="item in onlineFormOptions"
          :key="item.pageId"
          :label="item.pageName"
          :value="item.pageId"
        >
          <span>{{ item.pageName }}</span>
          <span v-if="item.categoryName" class="ml-2 text-gray-400">
            {{ item.categoryName }}
          </span>
        </ElOption>
      </ElSelect>
    </ElFormItem>
    <ElFormItem :label="L.menu.name" prop="name">
      <ElInput v-model="model.name" />
    </ElFormItem>
    <ElFormItem :label="L.menu.code" prop="code">
      <ElInput v-model="model.code" :placeholder="L.permission.codeTip" />
    </ElFormItem>
    <template v-if="!isButton">
      <ElFormItem :label="L.menu.path" prop="path">
        <ElInput
          v-model="model.path"
          :readonly="isOnlineForm"
          placeholder="/system/user"
        />
      </ElFormItem>
      <ElFormItem :label="L.menu.component" prop="component">
        <ElInput
          v-model="model.component"
          :readonly="isOnlineForm"
          :placeholder="L.menu.componentTip"
        />
      </ElFormItem>
      <ElFormItem :label="L.menu.icon" prop="icon">
        <ElInput v-model="model.icon" placeholder="lucide:users" />
      </ElFormItem>
      <ElFormItem v-if="model.type === '1'" :label="L.menu.view" prop="view">
        <ElInput v-model="model.view" />
      </ElFormItem>
      <ElFormItem
        v-if="model.type === '2'"
        :label="L.menu.openType"
        prop="openType"
      >
        <ElInput v-model="model.openType" placeholder="https://" />
      </ElFormItem>
    </template>
    <ElFormItem :label="L.menu.sortable" prop="sortable">
      <ElInputNumber
        v-model="model.sortable"
        :min="0"
        class="w-full"
        controls-position="right"
      />
    </ElFormItem>
    <ElFormItem :label="L.menu.description" prop="description">
      <ElInput v-model="model.description" :rows="2" type="textarea" />
    </ElFormItem>
    <ElFormItem :label="L.menu.enabled" prop="enabled">
      <ElSwitch
        v-model="model.enabled"
        :active-text="L.common.enabled"
        :inactive-text="L.common.disabled"
      />
    </ElFormItem>
    <p class="text-xs text-gray-500">
      当前类型：{{ MENU_TYPE_LABEL[model.type ?? '0'] ?? model.type }}。{{
        L.menu.typeTip
      }}
    </p>
    <p v-if="isOnlineForm" class="text-xs text-gray-500">
      保存后系统自动生成「查看/新增/编辑/删除/导出/导入」按钮权限，请在
      角色管理 → 分配权限 中为角色勾选授权。
    </p>
  </ElForm>
</template>
