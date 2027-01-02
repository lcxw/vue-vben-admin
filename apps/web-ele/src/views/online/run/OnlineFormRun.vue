<script lang="ts" setup>
import type { FormInstance } from 'element-plus';

import type { RuntimeHelpers } from './components/FormRuntimeNode.vue';
import type { RefMeta } from './meta';

import type { FlowEntryVO } from '#/api/flow';
/**
 * 在线表单运行时（唯一渲染组件，对应橙单 OnlinePageRender）。
 *
 * 两种使用方式：
 *   1) 菜单驱动：菜单 bind_type=1 → 路由 OnlineFormRun?formId=xxx → formId 来自 query
 *   2) 设计器预览：作为组件传入 formId prop
 *
 * 按 formType 分派：
 *   QUERY(1) → 过滤区 + 数据表格 + 新建/编辑/删除操作（操作 formId 跳到编辑页）
 *   FORM(5)  → 主表字段编辑 + 从表 tabs + 保存
 */
import type {
  AggregateChart,
  CurrentUserVO,
  FormFieldModel,
  FormOperation,
  FormRefSelect,
  FormRenderVo,
  FormSubTable,
  RunSubTablePayload,
  UserLookupRow,
} from '#/api/online';

import {
  computed,
  onActivated,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue';
import { useRoute, useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';

import dayjs from 'dayjs';
import {
  ElButton,
  ElDialog,
  ElForm,
  ElFormItem,
  ElInput,
  ElMessage,
  ElOption,
  ElSelect,
  ElTabPane,
  ElTabs,
  ElTag,
} from 'element-plus';

import { getStartableFlowList } from '#/api/flow';
import {
  aggregateOnlineForm,
  getCurrentUser,
  renderFormRuntime,
  runDelete,
  runDetail,
  runLookup,
  runQuery,
  runSave,
  runUserLookup,
  submitOnlineForm,
} from '#/api/online';

import { confirmAction } from '../../system/shared/helpers';
import RunWidget from '../form/designer/RunWidget.vue';
import {
  evalEventFlag,
  fireEvent,
  styleToObject,
} from '../form/designer/script';
import {
  collectDataTableSubKeys,
  isContainerKind,
  isNonFieldKind,
} from '../form/designer/types';
import FormRuntimeNode from './components/FormRuntimeNode.vue';
import QueryPage from './components/QueryPage.vue';
import {
  autoFillJsonOf,
  autoFillOf,
  joinLabels,
  resolveRefMeta,
  splitCsv,
} from './meta';
import OnlineChart from './OnlineChart.vue';
import { canAction, filterOperations } from './perm';

// formId 支持 props 或路由 query（菜单/设计器两用）
const props = withDefaults(
  defineProps<{ formId?: string; embedded?: boolean }>(),
  {
    formId: undefined,
    embedded: false,
  },
);
const route = useRoute();
const router = useRouter();

// 菜单 meta（transformer 透传：onlineFormId 入口视图、pageId、pageCode、bindType）
const routeMeta = computed(() => (route.meta ?? {}) as Record<string, any>);
// 渲染报文入参 formId 解析链：props.formId（设计器预览）> query.formId > meta.onlineFormId（入口视图）
const effectiveFormId = computed(
  () =>
    props.formId ||
    (route.query.formId as string) ||
    (routeMeta.value.onlineFormId as string) ||
    '',
);
// 页面编码：静态路由 params.pageCode 优先，其次菜单 meta.pageCode；后端 render 入参仍为 formId
const pageCode = computed(
  () =>
    (route.params.pageCode as string) ||
    (routeMeta.value.pageCode as string) ||
    '',
);
const render = ref<FormRenderVo | null>(null);
const queryPageRef = ref<null | {
  reload: (resetPage?: boolean) => Promise<void>;
}>(null);
const loading = ref(false);

// 查询页状态
const filters = ref<Record<string, any>>({});
const rows = ref<Array<Record<string, unknown>>>([]);
const total = ref(0);
const pageNum = ref(1);
const pageSize = ref(20);

// 编辑页状态
const editPk = ref<unknown>(null);
const editData = ref<Record<string, any>>({});
const detailLoading = ref(false);
const editFormRef = ref<FormInstance>();

// v7：当前用户摘要 / 字段展示标签映射 / 人员缓存（申请人部门联动）
const currentUser = ref<CurrentUserVO | null>(null);
/** 字段列 → 展示文本（引用/人员/字典标签，来自 detail _labels 或回查） */
const fieldLabelMap = ref<Record<string, string>>({});
/** userId → 用户摘要缓存，供申请人变化时推导部门 */
const userCache = ref<Map<string, UserLookupRow>>(new Map());

// 「提交并发起流程」弹窗状态
const submitVisible = ref(false);
const submitting = ref(false);
const startableFlows = ref<FlowEntryVO[]>([]);
const submitEntryId = ref('');
const submitTitle = ref('');

const isQuery = computed(() => render.value?.formType === 1);
const isEdit = computed(() => render.value?.formType === 5);
/** 详情页（只读展示 + 从表只读 Tabs），v4 viewType=10；兼容旧 3 */
const isDetail = computed(() =>
  [3, 10].includes(Number(render.value?.formType)),
);
/** 统计页（维度+指标聚合图表），viewType=6 */
const isChart = computed(() => render.value?.formType === 6);
/** 左分组右列表查询（简化左树右表），viewType=2 */
const isGroupQuery = computed(() => render.value?.formType === 2);
/** 左分组右列表：当前选中的分组值 */
const activeGroup = ref<unknown>(null);
const noActiveGroup = computed(
  () => activeGroup.value === null || activeGroup.value === undefined,
);
/** 左分组候选值（来自第一个关联维度的 pick 表单全量数据） */
const groupValues = ref<Array<Record<string, unknown>>>([]);

async function loadGroupValues() {
  const first = refSelects.value[0];
  if (!first?.pickFormId) return;
  try {
    const res = await runQuery({
      formId: first.pickFormId,
      filters: {},
      pageNum: 1,
      pageSize: 100,
    });
    groupValues.value = res.rows ?? [];
  } catch {
    groupValues.value = [];
  }
}

function groupLabel(row: Record<string, unknown>): string {
  const first = refSelects.value[0];
  const cols = first ? pickDisplayColumns(first) : [];
  if (cols.length > 0 && cols[0]?.fieldKey) {
    const v = row[cols[0].fieldKey];
    return v === null || v === undefined ? '(空)' : String(v);
  }
  return String(row.id ?? '');
}

const filterFields = computed<FormFieldModel[]>(() =>
  (render.value?.design?.widgetList ?? []).filter(
    (f) => f.isQuery && f.widgetType !== 'divider',
  ),
);
const listFields = computed<FormFieldModel[]>(() =>
  render.value?.design?.tableWidget?.tableColumnList?.length
    ? render.value.design.tableWidget.tableColumnList
    : (render.value?.design?.widgetList ?? []).filter((f) => f.isList),
);
/** 递归展平字段（容器节点、纯展示/动作控件、分割线剔除；容器内字段参与回填/校验/保存）。 */
function flattenRuntimeWidgets(list: FormFieldModel[]): FormFieldModel[] {
  const out: FormFieldModel[] = [];
  const walk = (nodes: FormFieldModel[]) => {
    for (const n of nodes) {
      if (isContainerKind(n.widgetType)) {
        if (n.childWidgetList?.length) walk(n.childWidgetList);
      } else if (!isNonFieldKind(n.widgetType)) {
        out.push(n);
      }
    }
  };
  walk(list);
  return out;
}

/** 渲染用根节点（保留容器层级，模板递归渲染）。 */
const rootWidgets = computed<FormFieldModel[]>(
  () => render.value?.design?.widgetList ?? [],
);
/** 根层存在递归容器时，详情网格改为块级纵向堆叠，避免多容器被并排挤压。 */
const hasRootContainers = computed(() =>
  rootWidgets.value.some((f) => isContainerKind(String(f.widgetType || ''))),
);
const formFields = computed<FormFieldModel[]>(() =>
  flattenRuntimeWidgets(rootWidgets.value),
);
const rowOperations = computed<FormOperation[]>(() =>
  filterOperations(
    render.value,
    (render.value?.design?.tableWidget?.operationList ?? []).filter(
      (o) => o.rowOperation,
    ),
  ),
);

/** 编辑页「保存」放行：新增或编辑权限其一即可（后端 save 鉴权为 :add|:edit）。 */
const canSave = computed(
  () => canAction(render.value, 'edit') || canAction(render.value, 'add'),
);
/** 从表草稿行随主表一起保存：新增/编辑/删除与主表保存权限一致（add | edit）。 */
const canSubEdit = computed(() => canSave.value);
const canSubDelete = computed(() => canSave.value);

function optionsOf(
  field: FormFieldModel,
): Array<{ label: string; value: number | string }> {
  const dictCode =
    field.dictCode ||
    ((field.props as any)?.dictInfo?.dictCode as string | undefined);
  if (dictCode && render.value?.dicts?.[dictCode]) {
    return render.value.dicts[dictCode] ?? [];
  }
  return (field.options ?? []) as Array<{
    label: string;
    value: number | string;
  }>;
}

/** 字段列名兜底：fieldKey > column。 */
function fieldCol(field: FormFieldModel): string {
  return field.fieldKey || field.column || '';
}

/** 解析字段引用目标元数据（旧协议 refSelects 兜底匹配）。 */
function metaOf(field: FormFieldModel): RefMeta {
  return resolveRefMeta(field, refSelects.value);
}

/** 申请人部门字段列（autoFill=APPLICANT_DEPT）。 */
function applicantDeptCol(): string | undefined {
  return formFields.value.find((f) => autoFillOf(f) === 'APPLICANT_DEPT')
    ?.fieldKey;
}

/** 加载当前登录用户摘要；接口失败时退化为空对象，不阻塞页面。 */
async function loadCurrentUser() {
  if (!render.value?.formId) return;
  try {
    currentUser.value = await getCurrentUser(render.value.formId);
    if (currentUser.value?.userId) {
      userCache.value.set(currentUser.value.userId, {
        userId: currentUser.value.userId,
        username: currentUser.value.username,
        realName: currentUser.value.realName ?? '',
        departmentId: currentUser.value.departmentId,
        departmentName: currentUser.value.departmentName,
      });
    }
  } catch {
    currentUser.value = null;
  }
}

/** 自动编码规则提示文案，如 XM-日期-0001。 */
function autoCodeHint(field: FormFieldModel): string {
  const rule = autoFillJsonOf(field);
  const prefix = rule.prefix ?? '';
  const dateFormat = rule.dateFormat || 'yyyyMMdd';
  const seq =
    Number(rule.seqLength) > 0 ? '0'.repeat(Number(rule.seqLength)) : '序号';
  const sep = rule.separator ?? '-';
  return `保存后自动生成（${[prefix, dateFormat, seq].filter(Boolean).join(sep)}）`;
}

/**
 * 新增态自动填充：创建人/创建部门/申请人/申请人部门/当前时间。
 * 编辑态不覆盖已有业务值；后端 save 时仍会强一致覆盖（前端仅展示预填）。
 */
function applyAutoFillDefaults(isNew: boolean) {
  const user = currentUser.value;
  for (const field of formFields.value) {
    const col = fieldCol(field);
    if (!col) continue;
    const kind = autoFillOf(field);
    if (!kind) continue;
    switch (kind) {
      case 'CREATE_BY': {
        if (isNew && user) {
          editData.value[col] = user.username;
          fieldLabelMap.value[col] = user.username;
        }
        break;
      }
      case 'CREATE_DEPT': {
        if (isNew && user) {
          editData.value[col] = user.departmentId ?? '';
          fieldLabelMap.value[col] = user.departmentName ?? '';
        }
        break;
      }
      case 'APPLICANT': {
        if (isNew) {
          editData.value[col] = user?.userId ?? '';
          fieldLabelMap.value[col] = user?.realName || user?.username || '';
        }
        break;
      }
      case 'APPLICANT_DEPT': {
        // 申请人部门随申请人；初始按当前用户部门填充，申请人变化后联动更新。
        if (isNew && user) {
          editData.value[col] = user.departmentId ?? '';
          fieldLabelMap.value[col] = user.departmentName ?? '';
        }
        break;
      }
      case 'AUTO_CODE': {
        fieldLabelMap.value[col] = autoCodeHint(field);
        break;
      }
      case 'CURRENT_TIME': {
        if (
          isNew &&
          (editData.value[col] === undefined || editData.value[col] === '')
        ) {
          const isDateTime = String(field.widgetType || '').includes(
            'datetime',
          );
          editData.value[col] = dayjs().format(
            isDateTime ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD',
          );
        }
        break;
      }
      default: {
        break;
      }
    }
  }
}

/** 申请人变化 → 联动申请人部门（值=部门 id，展示=部门名称）。 */
function syncApplicantDept(applicantUserId: string | undefined) {
  const deptCol = applicantDeptCol();
  if (!deptCol) return;
  if (!applicantUserId) {
    editData.value[deptCol] = '';
    Reflect.deleteProperty(fieldLabelMap.value, deptCol);
    return;
  }
  const info = userCache.value.get(String(applicantUserId));
  if (info) {
    editData.value[deptCol] = info.departmentId ?? '';
    fieldLabelMap.value[deptCol] = info.departmentName ?? '';
  } else {
    editData.value[deptCol] = '';
    Reflect.deleteProperty(fieldLabelMap.value, deptCol);
  }
}

/**
 * 回显兜底：detail 未带 _labels 的引用/人员列，按 id 集合回查翻译。
 * 优先 lookup ids；人员列走 userLookup。
 */
async function fallbackResolveLabels(fields: FormFieldModel[]) {
  const refs = fields.filter((f) =>
    ['refMulti', 'refSelect', 'refTree'].includes(String(f.widgetType)),
  );
  const userFields = fields.filter((f) =>
    ['deptSelect', 'userSelect'].includes(String(f.widgetType)),
  );

  for (const field of refs) {
    const col = fieldCol(field);
    const ids = splitCsv(editData.value[col]);
    if (ids.length === 0 || fieldLabelMap.value[col]) continue;
    const meta = metaOf(field);
    if (!meta.tableName && !meta.tableModelId) continue;
    try {
      const res = await runLookup({
        formId: render.value?.formId || '',
        tableName: meta.tableName,
        tableModelId: meta.tableModelId,
        ids,
      });
      const byId = new Map(
        (res.rows ?? []).map((r) => [
          String(r.id ?? r[meta.pkColumn ?? '']),
          r,
        ]),
      );
      const labels = ids.map((id) => {
        const row = byId.get(id);
        return row
          ? joinLabels([row._label ?? row[meta.labelColumn ?? '']])
          : id;
      });
      fieldLabelMap.value[col] = joinLabels(labels);
    } catch {
      /* 回查失败保留原值 */
    }
  }

  for (const field of userFields) {
    const col = fieldCol(field);
    const userId = editData.value[col];
    if (!userId || fieldLabelMap.value[col]) continue;
    try {
      const res = await runUserLookup({
        formId: render.value?.formId || '',
      });
      const hit = (res ?? []).find((u) => String(u.userId) === String(userId));
      if (hit) {
        userCache.value.set(String(hit.userId), hit);
        fieldLabelMap.value[col] = hit.realName || hit.username;
      }
    } catch {
      /* 忽略 */
    }
  }
}

function formatDateValue(raw: unknown, field: FormFieldModel) {
  const type = String((field as any).widgetType || (field as any).type || '');
  const isDate =
    type.includes('date') || /date|time/i.test(field.fieldKey || '');
  if (!isDate || raw === null || raw === undefined || raw === '') return null;
  const date = dayjs(raw as any);
  if (!date.isValid()) return null;
  return type === 'datetime' || type.includes('datetime')
    ? date.format('YYYY-MM-DD HH:mm:ss')
    : date.format('YYYY-MM-DD');
}

/** 编辑态把后端返回的 UTC 时间串转成本地日历值，避免日期选择器少一天。 */
function normalizePickerDates(
  data: Record<string, any>,
  fields: Array<{ fieldKey?: null | string; widgetType?: null | string }>,
) {
  for (const f of fields) {
    if (!f.fieldKey) continue;
    const type = String(f.widgetType || '');
    if (
      !type.includes('date') ||
      data[f.fieldKey] === null ||
      data[f.fieldKey] === undefined
    )
      continue;
    const date = dayjs(data[f.fieldKey]);
    if (!date.isValid()) continue;
    data[f.fieldKey] = type.includes('datetime')
      ? date.format('YYYY-MM-DD HH:mm:ss')
      : date.format('YYYY-MM-DD');
  }
}

function labelOf(row: Record<string, unknown>, field: FormFieldModel): unknown {
  const labels = row._labels as Record<string, unknown> | undefined;
  if (labels && field.fieldKey && field.fieldKey in labels)
    return labels[field.fieldKey];
  const raw = field.fieldKey ? row[field.fieldKey] : undefined;
  const type = String(field.widgetType || '');
  const opts = optionsOf(field);
  const labelFor = (value: any, list: any[] = opts): string | undefined => {
    for (const o of list) {
      if (String(o.value) === String(value)) return o.label;
      if (Array.isArray(o.children) && o.children.length > 0) {
        const found = labelFor(value, o.children);
        if (found !== undefined) return found;
      }
    }
    return undefined;
  };
  if (Array.isArray(raw)) {
    if (raw.length === 0) return '-';
    return raw.map((item) => labelFor(item) ?? String(item)).join('、');
  }
  const dictCode =
    field.dictCode ||
    ((field.props as any)?.dictInfo?.dictCode as string | undefined);
  if (
    dictCode ||
    [
      'cascader',
      'checkbox',
      'inputSelect',
      'radio',
      'radioButtonGroup',
      'select',
      'transfer',
      'tree',
    ].includes(type)
  ) {
    const label = labelFor(raw);
    if (label !== undefined) return label;
  }
  if (type === 'richEditor' || type === 'richText') {
    const text = String(raw ?? '')
      .replaceAll(/<[^>]+>/g, '')
      .trim();
    return text || '-';
  }
  const formatted = formatDateValue(raw, field);
  return formatted ?? raw ?? '-';
}

function editScope(extra: Record<string, any> = {}) {
  return {
    form: editData.value,
    value: undefined,
    oldValue: undefined,
    field: undefined,
    row: undefined,
    params: {},
    rows: [],
    total: 0,
    user: (currentUser.value ?? undefined) as Record<string, any> | undefined,
    setValue: (field: string, value: any) => {
      editData.value[field] = value;
    },
    reload: () => void loadForEdit(),
    setState: (patch: Record<string, any>) => {
      Object.assign(editData.value, patch ?? {});
    },
    message: (text: string, type: any = 'info') =>
      ElMessage({ message: text, type }),
    openForm: (role: string, id?: any) => {
      if (role === 'detail' || role === 'view') {
        void router.push({
          name: 'OnlineFormRun',
          query: {
            formId: resolveDetailFormId(),
            pk: id ? String(id) : '',
          } as Record<string, any>,
        });
      } else {
        void openEdit(id ? { id } : null);
      }
    },
    console,
    ...extra,
  };
}

function editFieldVisible(field: FormFieldModel) {
  if (field.visible === false) return false;
  const narrow =
    isMobile.value ||
    (typeof window !== 'undefined' &&
      window.matchMedia('(max-width: 768px)').matches);
  if (narrow && field.props?.mobileHidden === true) return false;
  return evalEventFlag(
    field.events,
    'visible',
    editScope({ value: editData.value[field.fieldKey || ''] }),
    true,
  );
}

/** 自动填充只读字段（创建人/创建部门/申请人部门/自动编码）不走可编辑控件。 */
const READONLY_AUTOFILL = new Set([
  'APPLICANT_DEPT',
  'AUTO_CODE',
  'CREATE_BY',
  'CREATE_DEPT',
]);
function isAutoFillReadonly(field: FormFieldModel): boolean {
  const kind = autoFillOf(field);
  return Boolean(kind && READONLY_AUTOFILL.has(kind));
}

/** 只读自动填充字段的展示文本（自动编码：已有值显示编码，新增显示规则提示；其余显示 _labels/部门名/姓名）。 */
function autoFillDisplay(field: FormFieldModel): string {
  const col = fieldCol(field);
  if (autoFillOf(field) === 'AUTO_CODE') {
    const current = editData.value[col];
    return current !== undefined && current !== null && String(current) !== ''
      ? String(current)
      : autoCodeHint(field);
  }
  return fieldLabelMap.value[col] ?? String(editData.value[col] ?? '');
}

/** 旧协议一对一/多对一关联（v7 新控件 refSelect/refMulti/refTree/userSelect 不走该分支）。 */
const LEGACY_EXCLUDE = new Set([
  'deptSelect',
  'refMulti',
  'refSelect',
  'refTree',
  'userSelect',
]);
function legacyRefFor(field: FormFieldModel): FormRefSelect | undefined {
  if (LEGACY_EXCLUDE.has(String(field.widgetType))) return undefined;
  return refSelectFor(field.fieldKey);
}

function editFieldDisabled(field: FormFieldModel) {
  if (isDetail.value || isAutoFillReadonly(field)) return true;
  return evalEventFlag(
    field.events,
    'disabled',
    editScope({ value: editData.value[field.fieldKey || ''] }),
    false,
  );
}

function onEditFieldChange(field: FormFieldModel, value: any, extra?: any) {
  const col = fieldCol(field);
  const oldValue = editData.value[col];
  if (col) editData.value[col] = value;
  fireEvent(
    field.events,
    'change',
    editScope({ value, oldValue, field: col, [col]: value }),
  );
  // 选中用户摘要缓存（人员选择回传 row），供申请人部门联动
  if (extra?.userId) {
    userCache.value.set(String(extra.userId), extra as UserLookupRow);
  }
  // 申请人变化 → 联动申请人部门
  if (autoFillOf(field) === 'APPLICANT') {
    syncApplicantDept(value);
  }
}

function onEditFieldEvent(field: FormFieldModel, eventType: string) {
  fireEvent(
    field.events,
    eventType,
    editScope({
      value: editData.value[fieldCol(field)],
      field: fieldCol(field),
    }),
  );
}

/** 递归节点注入的字段解析助手，规则与原平铺字段一致。 */
const helpers: RuntimeHelpers = {
  optionsOf,
  metaOf,
  visible: (f) => editFieldVisible(f),
  disabled: (f) => editFieldDisabled(f),
  readonlyAutofill: (f) => isAutoFillReadonly(f),
  autoFillText: (f) => autoFillDisplay(f),
  legacyRef: (f) => legacyRefFor(f),
  valueOf: (f) => editData.value[fieldCol(f)],
  displayLabel: (f) =>
    isDetail.value
      ? String(labelOf(editData.value, f) ?? '')
      : (fieldLabelMap.value[fieldCol(f)] ??
        refLabelMap.value[fieldCol(f)] ??
        ''),
  subTables: () => subTables.value,
  subRowsOf: (edgeId) => subRowsMap.value[edgeId] ?? [],
  updateSubRow: (edgeId, rowIndex, fieldKey, value) => {
    const rows = subRowsMap.value[edgeId];
    const row = rows?.[rowIndex];
    if (!row) return;
    row[fieldKey] = value;
  },
  canEditSub: () => canSubEdit.value,
  openSubEditor: (edgeId, rowIndex) => {
    const sub = findSubTable(edgeId);
    if (!sub) return;
    const rows = subRowsMap.value[sub.edgeId] ?? [];
    openSubDialog(sub, rowIndex === undefined ? undefined : rows[rowIndex]);
  },
  removeSubRow: (edgeId, rowIndex) => {
    const sub = findSubTable(edgeId);
    if (!sub) return;
    const row = (subRowsMap.value[sub.edgeId] ?? [])[rowIndex];
    if (row) void deleteSubRow(sub, row);
  },
};

async function load() {
  if (!effectiveFormId.value && !pageCode.value) return;
  loading.value = true;
  try {
    render.value = await renderFormRuntime(
      effectiveFormId.value || '',
      pageCode.value,
    );
    await loadCurrentUser();
    if (isGroupQuery.value) {
      await doQuery();
      await loadGroupValues();
    } else if (isEdit.value || isDetail.value) await loadForEdit();
    else if (isChart.value) await loadCharts();
  } catch (error: any) {
    ElMessage.error(error?.message ?? '加载表单失败');
    render.value = null;
  } finally {
    loading.value = false;
  }
}

async function doQuery() {
  if (!render.value) return;
  loading.value = true;
  try {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(filters.value)) {
      if (v !== undefined && v !== null && String(v) !== '') clean[k] = v;
    }
    const res = await runQuery({
      formId: render.value.formId,
      filters: clean,
      pageNum: pageNum.value,
      pageSize: pageSize.value,
    });
    rows.value = res.rows ?? [];
    total.value = res.total ?? 0;
  } catch (error: any) {
    ElMessage.error(error?.message ?? '查询失败');
  } finally {
    loading.value = false;
  }
}

function onSearch() {
  pageNum.value = 1;
  void doQuery();
}
function onReset() {
  filters.value = {};
  onSearch();
}

// ---- 统计图表（viewType=6）：每个图表卡片一个 OnlineChart 实例 ----
const charts = ref<AggregateChart[]>([]);

async function loadCharts() {
  loading.value = true;
  try {
    charts.value = await aggregateOnlineForm(render.value?.formId ?? '');
  } catch (error: any) {
    ElMessage.error(error?.message ?? '统计加载失败');
  } finally {
    loading.value = false;
  }
}

/** 左分组右列表：选中分组 → 过滤右表 */
async function onGroupSelect(value: unknown) {
  const first = refSelects.value[0];
  if (!first) return;
  activeGroup.value = activeGroup.value === value ? null : value;
  filters.value =
    activeGroup.value === null || activeGroup.value === undefined
      ? {}
      : { [first.fkColumn]: activeGroup.value };
  pageNum.value = 1;
  await doQuery();
}

// ---- 操作分派（橙单 operation.type）----
async function onOperation(op: FormOperation, row?: Record<string, unknown>) {
  switch (op.type) {
    case 0: {
      // 新建 → 打开编辑表单（formId 或当前页面第一个编辑表单）
      await openEdit(null, op.formId);
      break;
    }
    case 1: {
      // 编辑
      await openEdit(row ?? null, op.formId);
      break;
    }
    case 2: {
      // 删除
      await doDelete(row);
      break;
    }
    case 20: {
      // 表单操作（详情等）：跳目标表单带行主键；设计器默认按钮未绑定 formId 时按页面 detail 角色表单兜底
      const detailFormId = await resolveDetailFormId(op.formId);
      if (!detailFormId) {
        ElMessage.warning(
          '未配置详情表单，请在设计器中为「详情」操作指定目标表单',
        );
        break;
      }
      await router.push({
        name: 'OnlineFormRun',
        query: {
          formId: detailFormId,
          pk: row ? String(row.id ?? row._dataId ?? '') : '',
        },
      });
      break;
    }
    case 10: {
      // 批量删除（简化为单条提示）
      ElMessage.info('批量删除请逐条操作');
      break;
    }
    default: {
      if (op.formId) await openEdit(null, op.formId);
    }
  }
}

/** 找编辑表单：优先 operation.formId，其次同页面 edit 角色表单（render.forms），最后缓存 */
async function resolveEditFormId(opFormId?: string): Promise<string> {
  if (opFormId) return opFormId;
  const pageForms = (render.value?.forms ?? []) as Array<{
    formId: string;
    pageRole?: string;
  }>;
  const editForm = pageForms.find((f) => f.pageRole === 'edit');
  if (editForm) return editForm.formId;
  const cached = render.value?.formId
    ? sessionStorage.getItem(`editForm_${render.value.formId}`)
    : null;
  return cached ?? '';
}

/** 找详情表单：优先 operation.formId，其次同页面 detail 角色表单（render.forms）。 */
async function resolveDetailFormId(opFormId?: string): Promise<string> {
  if (opFormId) return opFormId;
  const pageForms = (render.value?.forms ?? []) as Array<{
    formId?: string;
    pageRole?: string;
  }>;
  return pageForms.find((f) => f.pageRole === 'detail')?.formId ?? '';
}

async function openEdit(
  row: null | Record<string, unknown>,
  opFormId?: string,
) {
  const formId = await resolveEditFormId(opFormId);
  if (!formId) {
    ElMessage.warning(
      '未配置编辑表单，请在设计器中为「新建/编辑」操作指定目标表单',
    );
    return;
  }
  // 编辑表单作为独立路由页面打开（像橙单跳页操作）
  await router.push({
    name: 'OnlineFormRun',
    query: { formId, pk: row ? String(row.id ?? row._dataId ?? '') : '' },
  });
}

async function doDelete(row?: Record<string, unknown>) {
  if (!row || !render.value) return;
  if (!(await confirmAction('确定删除该记录？'))) return;
  const pk = row.id ?? row._dataId;
  const ok = await runDelete(render.value.formId, pk)
    .then(() => true)
    .catch(() => false);
  if (ok) {
    ElMessage.success('已删除');
    await (isQuery.value ? queryPageRef.value?.reload() : doQuery());
  }
}

/** 查询页批量删除：一次确认、逐条走统一删除接口，最后刷新当前条件与分页。 */
async function onBatchDelete(selected: Array<Record<string, unknown>>) {
  if (selected.length === 0 || !render.value) return;
  if (!(await confirmAction(`确定删除选中的 ${selected.length} 条记录？`)))
    return;
  let done = 0;
  let failed = 0;
  for (const row of selected) {
    const pk = row.id ?? row._dataId;
    if (pk === undefined || pk === null) {
      failed += 1;
      continue;
    }
    try {
      await runDelete(render.value.formId, pk);
      done += 1;
    } catch {
      failed += 1;
    }
  }
  if (done)
    ElMessage.success(`已删除 ${done} 条${failed ? `，${failed} 条失败` : ''}`);
  else ElMessage.error('删除失败，请检查数据权限或主键配置');
  await queryPageRef.value?.reload();
}

// ---- 一对一/多对一关联选择（render 自动推导，借鉴橙单"一对一选择页面"） ----
const refSelects = computed(() => render.value?.design?.refSelects ?? []);
function refSelectFor(fieldKey?: string): FormRefSelect | undefined {
  if (!fieldKey) return undefined;
  return refSelects.value.find((r) => r.fkColumn === fieldKey);
}
/** 外键→显示文本缓存（编辑载入后按 pick 表单回查展示列） */
const refLabelMap = ref<Record<string, string>>({});

async function loadRefLabels() {
  for (const rs of refSelects.value) {
    const fkValue = editData.value[rs.fkColumn];
    if (!fkValue || !rs.pickFormId || rs.displayColumns.length === 0) continue;
    try {
      const res = await runLookup({
        formId: rs.pickFormId,
        ids: [String(fkValue)],
      });
      const row = (res.rows ?? []).find(
        (r) => String(r.id ?? r[rs.refPkColumn ?? 'id']) === String(fkValue),
      );
      if (!row) continue;
      const firstCol = rs.displayColumns.find(
        (c) => c.fieldKey && c.fieldKey !== rs.refPkColumn,
      );
      refLabelMap.value[rs.fkColumn] = String(
        row[firstCol?.fieldKey ?? ''] ?? row._label ?? fkValue,
      );
    } catch {
      refLabelMap.value[rs.fkColumn] = String(fkValue);
    }
  }
}

// 关联选择弹窗
const pickVisible = ref(false);
const pickRef = ref<FormRefSelect | null>(null);
const pickRows = ref<Array<Record<string, unknown>>>([]);
const pickLoading = ref(false);
const pickFilters = ref<Record<string, any>>({});
const pickPageNum = ref(1);
const pickTotal = ref(0);

function pickDisplayColumns(rs: FormRefSelect): FormFieldModel[] {
  const list = (rs.displayColumns ?? []).filter(
    (c) => c.isList && c.fieldKey && c.fieldKey !== rs.refPkColumn,
  );
  return list.length > 0
    ? list.slice(0, 5)
    : (rs.displayColumns ?? []).slice(0, 5);
}

async function openPickDialog(rs: FormRefSelect) {
  pickRef.value = rs;
  pickFilters.value = {};
  pickPageNum.value = 1;
  pickVisible.value = true;
  await doPickQuery();
}

async function doPickQuery() {
  const rs = pickRef.value;
  if (!rs?.pickFormId) return;
  pickLoading.value = true;
  try {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(pickFilters.value)) {
      if (v !== undefined && v !== null && String(v) !== '') clean[k] = v;
    }
    const res = await runQuery({
      formId: rs.pickFormId,
      filters: clean,
      pageNum: pickPageNum.value,
      pageSize: 10,
    });
    pickRows.value = res.rows ?? [];
    pickTotal.value = res.total ?? 0;
  } catch (error: any) {
    ElMessage.error(error?.message ?? '加载关联数据失败');
  } finally {
    pickLoading.value = false;
  }
}

function confirmPick(row: Record<string, unknown>) {
  const rs = pickRef.value;
  if (!rs) return;
  editData.value[rs.fkColumn] = row.id ?? row._dataId ?? null;
  const firstCol = pickDisplayColumns(rs)[0];
  if (firstCol?.fieldKey)
    refLabelMap.value[rs.fkColumn] = String(row[firstCol.fieldKey] ?? row.id);
  pickVisible.value = false;
}

function clearRef(rs: FormRefSelect) {
  editData.value[rs.fkColumn] = null;
  Reflect.deleteProperty(refLabelMap.value, rs.fkColumn);
}

// ---- 编辑表单（主子表：主表区 + 从表 Tabs，借鉴橙单编辑页产品形态） ----
async function loadForEdit() {
  const pk = route.query.pk as string;
  subRowsMap.value = {};
  subLoaded.value = {};
  fireEvent(
    render.value?.design?.formEventList,
    'beforeLoadFormData',
    editScope(),
  );
  if (pk) {
    detailLoading.value = true;
    try {
      const detail = await runDetail(render.value?.formId ?? '', pk);
      editData.value = detail;
      // v6 详情回显：_subTables = {key: rows}，key 为从表表名(1:N) 或桥接表名(M:N)
      const subTableData = (detail._subTables ?? {}) as RunSubTablePayload;
      // 行内 _labels：引用/人员/字典翻译文本优先用于展示
      const labels = (detail._labels ?? {}) as Record<string, unknown>;
      fieldLabelMap.value = Object.fromEntries(
        Object.entries(labels).map(([k, v]) => [k, String(v ?? '')]),
      );
      normalizePickerDates(editData.value, formFields.value);
      editPk.value = pk;
      await loadRefLabels();
      await fallbackResolveLabels(formFields.value);
      await loadAllSubRows(subTableData);
      fireEvent(
        render.value?.design?.formEventList,
        'afterLoadFormData',
        editScope(),
      );
      fireEvent(
        render.value?.design?.formEventList,
        'afterCreate',
        editScope(),
      );
      fireEvent(
        render.value?.design?.formEventList,
        'formCreated',
        editScope(),
      );
    } catch (error: any) {
      ElMessage.error(error?.message ?? '加载详情失败');
    } finally {
      detailLoading.value = false;
    }
  } else {
    editPk.value = null;
    editData.value = {};
    fieldLabelMap.value = {};
    applyAutoFillDefaults(true);
    fireEvent(render.value?.design?.formEventList, 'afterCreate', editScope());
    fireEvent(render.value?.design?.formEventList, 'formCreated', editScope());
    if (isDetail.value) ElMessage.warning('请从列表页点击「详情」进入');
  }
}

/** 从表 Tabs（render 从 ONE_TO_MANY 关系边自动推导） */
const subTables = computed(() => render.value?.design?.subTables ?? []);
/** 已被业务表格（dataTable）绑定的子表：按画布位置渲染，不在底部重复渲染 Tabs。 */
const unboundSubTables = computed(() => {
  const bound = new Set(collectDataTableSubKeys(rootWidgets.value as any));
  return subTables.value.filter(
    (s) => !bound.has(s.edgeId) && !(s.tableName && bound.has(s.tableName)),
  );
});
/** 从表行数据：edgeId → rows（v6 为本地草稿行，随主表一次性提交；旧协议为逐行保存结果） */
const subRowsMap = ref<Record<string, Array<Record<string, unknown>>>>({});
/** 从表是否已成功加载：编辑态防止加载失败时保存误清空旧行 */
const subLoaded = ref<Record<string, boolean>>({});
let localRowSeq = 0;
function newLocalRowKey(): string {
  localRowSeq += 1;
  return `__rid_${Date.now()}_${localRowSeq}`;
}
/** 草稿行稳定标识：服务端行用主键，新建未保存行用临时 _rid。 */
function subRowIdentity(row?: null | Record<string, unknown>): unknown {
  return row?.id ?? row?._dataId ?? row?._rid ?? null;
}
function findSubTable(edgeKey: string): FormSubTable | undefined {
  return subTables.value.find(
    (s) => s.edgeId === edgeKey || (s.tableName && s.tableName === edgeKey),
  );
}

/**
 * 从表在保存载荷中的 key：
 * - M:N（relationType=MANY_TO_MANY 或带 bridgeTable）→ 桥接表名；
 * - 1:N → 从表表名；解析不出返回空串（走旧协议逐行保存）。
 */
function subPayloadKey(sub: FormSubTable): string {
  if (sub.relationType === 'MANY_TO_MANY' || sub.bridgeTable) {
    return sub.bridgeTable ?? '';
  }
  return sub.tableName ?? '';
}

async function loadSubRows(
  sub: FormSubTable,
  subTableData?: RunSubTablePayload,
) {
  const key = subPayloadKey(sub);
  // v6：优先用 detail 返回的 _subTables 回显（空数组也视为已加载，保存时可清空旧行）
  if (key && subTableData && Array.isArray(subTableData[key])) {
    subRowsMap.value[sub.edgeId] = subTableData[key];
    subLoaded.value[sub.edgeId] = true;
    return;
  }
  // 旧协议：通过 dialogFormId 查询（v5 兼容）
  if (!sub.dialogFormId || !editPk.value) return;
  try {
    const res = await runQuery({
      formId: sub.dialogFormId,
      filters: { [sub.fkColumn]: editPk.value },
      pageNum: 1,
      pageSize: 100,
    });
    subRowsMap.value[sub.edgeId] = res.rows ?? [];
  } catch {
    subRowsMap.value[sub.edgeId] = [];
  }
}

async function loadAllSubRows(subTableData?: RunSubTablePayload) {
  for (const sub of subTables.value) await loadSubRows(sub, subTableData);
}

// 从表行编辑弹窗
const dlgVisible = ref(false);
const dlgSub = ref<FormSubTable | null>(null);
const dlgPk = ref<unknown>(null);
const dlgData = ref<Record<string, any>>({});
const dlgLabelMap = ref<Record<string, string>>({});
const dlgSaving = ref(false);

function subFormFields(sub: FormSubTable): FormFieldModel[] {
  return (sub.columns ?? []).filter((f) => f.widgetType !== 'divider');
}
function subListFields(sub: FormSubTable): FormFieldModel[] {
  const list = subFormFields(sub).filter((f) => f.isList);
  return list.length > 0 ? list : subFormFields(sub);
}

function openSubDialog(sub: FormSubTable, row?: Record<string, unknown>) {
  // v6 聚合草稿行可先新增随主表一次性保存；旧协议逐行保存才要求主表已落库。
  const hasPayloadKey = Boolean(subPayloadKey(sub));
  if (!hasPayloadKey && !editPk.value) {
    ElMessage.warning('请先保存主表记录，再维护从表数据');
    return;
  }
  dlgSub.value = sub;
  dlgPk.value = row ? subRowIdentity(row) : null;
  dlgData.value = row ? { ...row } : { [sub.fkColumn]: editPk.value ?? '' };
  normalizePickerDates(dlgData.value, sub.columns ?? []);
  const rowLabels = (row?._labels ?? {}) as Record<string, unknown>;
  dlgLabelMap.value = Object.fromEntries(
    Object.entries(rowLabels).map(([k, v]) => [k, String(v ?? '')]),
  );
  dlgVisible.value = true;
}

/** 子表行内字段变更：透传 change 事件（引用/人员控件值落 dlgData，标签落 _labels 供表格展示）。 */
function onSubFieldChange(field: FormFieldModel, value: any, extra?: any) {
  const col = fieldCol(field);
  if (col) dlgData.value[col] = value;
  const label = extra?.label ?? extra?.realName;
  if (col && label !== undefined) {
    dlgLabelMap.value = { ...dlgLabelMap.value, [col]: String(label ?? '') };
    dlgData.value._labels = {
      ...dlgData.value._labels,
      [col]: String(label ?? ''),
    };
  }
  fireEvent(
    field.events,
    'change',
    editScope({ value, row: dlgData.value, field: col, [col]: value }),
  );
}

/** 子表字段引用元数据（子表无 refSelects 推导，只读字段 props）。 */
function subMetaOf(field: FormFieldModel): RefMeta {
  return resolveRefMeta(field, []);
}

async function saveSubDialog() {
  const sub = dlgSub.value;
  if (!sub) return;
  // 必填校验（前端轻校验）
  for (const f of subFormFields(sub)) {
    if (
      f.required &&
      (dlgData.value[f.fieldKey ?? ''] === undefined ||
        dlgData.value[f.fieldKey ?? ''] === '')
    ) {
      ElMessage.warning(`请填写「${f.label}」`);
      return;
    }
  }
  const key = subPayloadKey(sub);
  // v6 聚合保存：只更新本地草稿行，随主表一次性提交，不逐行落库
  if (key) {
    const rows = [...(subRowsMap.value[sub.edgeId] ?? [])];
    const editingKey = dlgPk.value;
    if (editingKey === null || editingKey === undefined) {
      rows.push({ ...dlgData.value, _rid: newLocalRowKey() });
    } else {
      const idx = rows.findIndex((r) => subRowIdentity(r) === editingKey);
      if (idx === -1) {
        rows.push({ ...dlgData.value, _rid: newLocalRowKey() });
      } else {
        const rid = rows[idx]?._rid;
        rows[idx] = rid
          ? { ...dlgData.value, _rid: rid }
          : { ...dlgData.value };
      }
    }
    subRowsMap.value[sub.edgeId] = rows;
    subLoaded.value[sub.edgeId] = true;
    dlgVisible.value = false;
    return;
  }
  // 旧协议：逐行保存到 dialogFormId
  if (!sub.dialogFormId) return;
  dlgSaving.value = true;
  try {
    await runSave({
      formId: sub.dialogFormId,
      data: { ...dlgData.value },
      pkValue: dlgPk.value,
    });
    ElMessage.success(dlgPk.value ? '已更新' : '已添加');
    dlgVisible.value = false;
    await loadSubRows(sub);
  } catch (error: any) {
    ElMessage.error(error?.message ?? '保存失败');
  } finally {
    dlgSaving.value = false;
  }
}

async function deleteSubRow(sub: FormSubTable, row: Record<string, unknown>) {
  const key = subPayloadKey(sub);
  // v6 聚合保存：本地草稿行直接移除，随主表一次性提交
  if (key) {
    const target = subRowIdentity(row);
    subRowsMap.value[sub.edgeId] = (subRowsMap.value[sub.edgeId] ?? []).filter(
      (r) => subRowIdentity(r) !== target,
    );
    subLoaded.value[sub.edgeId] = true;
    return;
  }
  // 旧协议：逐行删除
  if (!sub.dialogFormId) return;
  if (!(await confirmAction('确定删除该从表记录？'))) return;
  const pk = row.id ?? row._dataId;
  const ok = await runDelete(sub.dialogFormId, pk)
    .then(() => true)
    .catch(() => false);
  if (ok) {
    ElMessage.success('已删除');
    await loadSubRows(sub);
  }
}

/**
 * 汇总从表草稿行到保存载荷：key = 从表表名(1:N) / 桥接表名(M:N)；
 * 新建态与已加载的从表都会下发（含空数组，便于清空旧行）；无任何 v6 从表时返回 undefined。
 */
/** 把行内任意 ISO UTC 时间串按本地时区转为后端可写入的日期/时间文本（隐藏列也能覆盖）。 */
function normalizeIsoDateValues(row: Record<string, any>) {
  for (const [key, value] of Object.entries(row)) {
    if (typeof value !== 'string') continue;
    if (
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})$/.test(
        value,
      )
    ) {
      continue;
    }
    const date = dayjs(value);
    if (!date.isValid()) continue;
    row[key] = /time|_at$/i.test(key)
      ? date.format('YYYY-MM-DD HH:mm:ss')
      : date.format('YYYY-MM-DD');
  }
}

function buildSubTablePayload(): RunSubTablePayload | undefined {
  const payload: RunSubTablePayload = {};
  for (const sub of subTables.value) {
    const key = subPayloadKey(sub);
    if (!key) continue;
    // 编辑态只下发成功加载过的从表，避免加载失败时把旧从表行误清空；新建态全部下发。
    if (editPk.value && !subLoaded.value[sub.edgeId]) continue;
    const rows = (subRowsMap.value[sub.edgeId] ?? []).map((row) => {
      const clean = { ...row };
      Reflect.deleteProperty(clean, '_labels');
      Reflect.deleteProperty(clean, '_rid');
      // 详情回显的从表日期为 ISO 时间串，提交前按列类型转成 YYYY-MM-DD，避免数据库拒绝。
      normalizePickerDates(clean, sub.columns ?? []);
      normalizeIsoDateValues(clean);
      return clean;
    });
    payload[key] = rows;
  }
  return Object.keys(payload).length > 0 ? payload : undefined;
}

async function onSaveEdit() {
  if (!render.value) return;
  const valid = await editFormRef.value?.validate().catch(() => false);
  if (valid === false) return;
  // beforeSave 事件：脚本可改值；返回 false 阻止保存
  const beforeResult = fireEvent(
    render.value?.design?.formEventList,
    'beforeSave',
    editScope(),
  );
  if (beforeResult === false) {
    ElMessage.warning('保存被表单脚本阻止');
    return;
  }
  // beforeCommitFormData：数据组装提交前触发，脚本可补全/整理字段（不阻断保存）。
  fireEvent(
    render.value?.design?.formEventList,
    'beforeCommitFormData',
    editScope(),
  );
  try {
    const isCreate = !editPk.value;
    const data: Record<string, unknown> = { ...editData.value };
    // 详情回显的内部字段不随主表提交
    delete data._subTables;
    delete data._labels;
    const subTables = buildSubTablePayload();
    const returnedPk = await runSave({
      formId: render.value.formId,
      data,
      pkValue: editPk.value,
      ...(subTables ? { subTables } : {}),
    } as Parameters<typeof runSave>[0]);
    fireEvent(render.value?.design?.formEventList, 'afterSave', editScope());
    // 新建：主表与从表已在同一请求内落库，保存后切到编辑态并回读服务端数据回显。
    if (
      isCreate &&
      returnedPk !== undefined &&
      returnedPk !== null &&
      returnedPk !== ''
    ) {
      editPk.value = returnedPk;
      await router.replace({
        query: { ...route.query, pk: String(returnedPk) },
      });
    }
    ElMessage.success('保存成功');
    await loadForEdit();
  } catch (error: any) {
    ElMessage.error(error?.message ?? '保存失败');
  }
}

/** 打开提交弹窗：实时拉可发起流程，避免展示已挂起/未发布的流程。 */
async function openSubmitDialog() {
  if (!render.value) return;
  const valid = await editFormRef.value?.validate().catch(() => false);
  if (valid === false) return;
  try {
    startableFlows.value = await getStartableFlowList();
  } catch (error: any) {
    ElMessage.error(error?.message ?? '加载可发起流程失败');
    return;
  }
  if (startableFlows.value.length === 0) {
    ElMessage.warning('暂无可发起的流程，请先在流程管理中发布流程');
    return;
  }
  submitEntryId.value = startableFlows.value[0]?.entryId ?? '';
  submitTitle.value = `${render.value.formName}-${new Date().toISOString().slice(0, 10)}`;
  submitVisible.value = true;
}

/** 提交表单：后端同事务落业务数据、工单编号、流程实例并回写状态。 */
async function onSubmitFlow() {
  if (!render.value || !submitEntryId.value) return;
  submitting.value = true;
  try {
    const data: Record<string, unknown> = { ...editData.value };
    delete data._subTables;
    delete data._labels;
    const subTables = buildSubTablePayload();
    const vo = await submitOnlineForm({
      formId: render.value.formId,
      entryId: submitEntryId.value,
      title: submitTitle.value || undefined,
      data,
      ...(subTables ? { subTables } : {}),
      pkValue:
        editPk.value === null || editPk.value === undefined
          ? undefined
          : String(editPk.value),
    });
    submitVisible.value = false;
    ElMessage.success(`已提交，工单号：${vo.orderCode}`);
  } catch (error: any) {
    ElMessage.error(error?.message ?? '提交流程失败');
  } finally {
    submitting.value = false;
  }
}

function onCancel() {
  const currentId = effectiveFormId.value;
  const cached = render.value
    ? sessionStorage.getItem(`backForm_${render.value.formId}`)
    : null;
  // 同页面兄弟查询表单：pageRole=query 或 viewType=1；排除自身避免死循环。
  const queryForm = (render.value?.forms ?? []).find(
    (f) =>
      f.formId &&
      f.formId !== currentId &&
      (f.pageRole === 'query' || f.viewType === 1),
  );
  const targetId = cached || queryForm?.formId;
  if (targetId && targetId !== currentId) {
    void router.push({
      name: 'OnlineFormRun',
      query: {
        formId: targetId,
        ...(queryForm?.pageRole ? { pageRole: queryForm.pageRole } : {}),
      },
    });
    return;
  }
  // 找不到可返回的查询表单时回退历史记录；无历史时停留当前页。
  if (window.history.length > 1) router.back();
}

watch([() => effectiveFormId.value, () => pageCode.value], () => void load());
const isMobile = ref(false);
let mobileMediaQuery: MediaQueryList | null = null;
function onMobileMediaChange(event: MediaQueryListEvent) {
  isMobile.value = event.matches;
}
onMounted(() => {
  if (typeof window !== 'undefined') {
    mobileMediaQuery = window.matchMedia('(max-width: 768px)');
    isMobile.value = mobileMediaQuery.matches;
    mobileMediaQuery.addEventListener('change', onMobileMediaChange);
  }
  load();
});
// 页签缓存（KeepAlive）重新激活时同步当前视口状态，避免沿用离开前的窄屏判断。
onActivated(() => {
  if (typeof window !== 'undefined') {
    isMobile.value = window.matchMedia('(max-width: 768px)').matches;
  }
});
onBeforeUnmount(() => {
  mobileMediaQuery?.removeEventListener('change', onMobileMediaChange);
});
</script>

<template>
  <Page v-if="!embedded">
    <div v-loading="loading" class="form-run">
      <template v-if="render">
        <div class="fr-head">
          <h2>{{ render.formName }}</h2>
          <ElTag size="small" type="info">
            {{
              render.formType === 1
                ? '查询页面'
                : render.formType === 5
                  ? '编辑页面'
                  : '表单'
            }}
          </ElTag>
        </div>

        <!-- 查询页面（v5 查询协议：左树 + 条件区 + 分页表格 + 条件事件） -->
        <QueryPage
          v-if="isQuery"
          ref="queryPageRef"
          :render="render"
          @batch-delete="onBatchDelete"
          @operation="onOperation"
        />

        <!-- 编辑页面（主子表：主表区 + 从表 Tabs） -->
        <template v-else-if="isEdit">
          <ElForm
            ref="editFormRef"
            :label-position="(render.design.labelPosition as any) || 'right'"
            :label-width="render.design.labelWidth || '110px'"
            :model="editData"
            :style="styleToObject(render.design.formStyle)"
            v-loading="detailLoading"
          >
            <FormRuntimeNode
              v-for="f in rootWidgets"
              :key="f.fieldKey ?? f.key"
              :exclude-id="editPk"
              :field="f"
              :form-id="render?.formId"
              :helpers="helpers"
              mode="edit"
              @change="onEditFieldChange"
              @click="(f) => onEditFieldEvent(f, 'click')"
              @blur="(f) => onEditFieldEvent(f, 'blur')"
              @focus="(f) => onEditFieldEvent(f, 'focus')"
              @open-pick="(_f, rs) => openPickDialog(rs)"
              @clear-ref="(_f, rs) => clearRef(rs)"
            />
          </ElForm>
          <div class="fr-edit-actions">
            <ElButton v-if="canSave" type="primary" @click="onSaveEdit">
              保存
            </ElButton>
            <ElButton
              v-if="!embedded"
              type="warning"
              :loading="submitting"
              @click="openSubmitDialog"
            >
              提交流程
            </ElButton>
            <ElButton @click="onCancel">取消</ElButton>
          </div>

          <!-- 从表 Tabs（主子表编辑，零配置由关系推导；已绑定业务表格的子表按画布位置渲染，不在此重复） -->
          <div v-if="unboundSubTables.length" class="fr-subtables">
            <ElTabs>
              <ElTabPane
                v-for="sub in unboundSubTables"
                :key="sub.edgeId"
                :label="sub.title"
              >
                <div class="fr-sub-toolbar">
                  <ElButton
                    v-if="canSubEdit"
                    size="small"
                    type="primary"
                    @click="openSubDialog(sub)"
                  >
                    新增
                  </ElButton>
                </div>
                <table class="fr-table">
                  <thead>
                    <tr>
                      <th
                        v-for="f in subListFields(sub)"
                        :key="f.fieldKey ?? ''"
                      >
                        {{ f.label }}
                      </th>
                      <th class="fr-op-col">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr
                      v-for="(srow, si) in subRowsMap[sub.edgeId] ?? []"
                      :key="String(subRowIdentity(srow) ?? si)"
                    >
                      <td
                        v-for="f in subListFields(sub)"
                        :key="f.fieldKey ?? ''"
                      >
                        {{ labelOf(srow, f) }}
                      </td>
                      <td class="fr-op-col">
                        <ElButton
                          v-if="canSubEdit"
                          link
                          size="small"
                          type="primary"
                          @click="openSubDialog(sub, srow)"
                        >
                          编辑
                        </ElButton>
                        <ElButton
                          v-if="canSubDelete"
                          link
                          size="small"
                          type="danger"
                          @click="deleteSubRow(sub, srow)"
                        >
                          删除
                        </ElButton>
                      </td>
                    </tr>
                    <tr v-if="!(subRowsMap[sub.edgeId] ?? []).length">
                      <td
                        :colspan="subListFields(sub).length + 1"
                        class="fr-empty"
                      >
                        暂无数据
                      </td>
                    </tr>
                  </tbody>
                </table>
              </ElTabPane>
            </ElTabs>
          </div>
        </template>

        <!-- 详情页面（只读展示 + 从表只读 Tabs） -->
        <template v-else-if="isDetail">
          <div v-loading="detailLoading" class="fr-detail">
            <div
              class="fr-detail-grid"
              :class="{ 'is-recursive': hasRootContainers }"
            >
              <FormRuntimeNode
                v-for="f in rootWidgets"
                :key="f.fieldKey ?? f.key"
                :field="f"
                :helpers="helpers"
                mode="detail"
              />
              <div v-if="!formFields.length" class="fr-empty">
                详情表单未配置字段
              </div>
            </div>
            <div v-if="unboundSubTables.length" class="fr-subtables">
              <ElTabs>
                <ElTabPane
                  v-for="sub in unboundSubTables"
                  :key="sub.edgeId"
                  :label="sub.title"
                >
                  <table class="fr-table">
                    <thead>
                      <tr>
                        <th
                          v-for="f in subListFields(sub)"
                          :key="f.fieldKey ?? ''"
                        >
                          {{ f.label }}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="(srow, si) in subRowsMap[sub.edgeId] ?? []"
                        :key="String(subRowIdentity(srow) ?? si)"
                      >
                        <td
                          v-for="f in subListFields(sub)"
                          :key="f.fieldKey ?? ''"
                        >
                          {{ labelOf(srow, f) }}
                        </td>
                      </tr>
                      <tr v-if="!(subRowsMap[sub.edgeId] ?? []).length">
                        <td
                          :colspan="subListFields(sub).length"
                          class="fr-empty"
                        >
                          暂无数据
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </ElTabPane>
              </ElTabs>
            </div>
          </div>
        </template>

        <!-- 统计页（维度+指标聚合图表） -->
        <template v-else-if="isChart">
          <div v-if="charts.length" class="fr-chart-grid">
            <OnlineChart v-for="(c, i) in charts" :key="i" :chart="c" />
          </div>
          <div v-else class="fr-empty">该统计表单没有可用图表配置</div>
        </template>

        <!-- 左分组右列表（简化左树右表：左栏关联维度分组，点击过滤右侧表格） -->
        <template v-else-if="isGroupQuery">
          <div class="fr-group-layout">
            <div class="fr-group-side">
              <div class="fr-group-title">
                {{ refSelects[0]?.refTitle ?? '全部分组' }}
              </div>
              <div
                class="fr-group-item"
                :class="{ active: noActiveGroup }"
                @click="onGroupSelect(null)"
              >
                全部
              </div>
              <div
                v-for="(row, i) in groupValues"
                :key="i"
                class="fr-group-item"
                :class="{
                  active:
                    !noActiveGroup &&
                    String(activeGroup) === String(row.id ?? ''),
                }"
                @click="onGroupSelect(row.id)"
              >
                {{ groupLabel(row) }}
              </div>
            </div>
            <div class="fr-group-main">
              <div class="fr-filter" style="padding: 12px">
                <ElInput
                  v-for="f in filterFields.filter((f) =>
                    ['input'].includes(f.widgetType ?? ''),
                  )"
                  :key="f.fieldKey ?? ''"
                  v-model="filters[f.fieldKey ?? '']"
                  :placeholder="f.label"
                  clearable
                  style="width: 180px"
                  @keyup.enter="onSearch"
                />
                <ElButton type="primary" size="small" @click="onSearch">
                  查询
                </ElButton>
                <ElButton size="small" @click="onReset">重置</ElButton>
              </div>
              <div class="fr-table-wrap">
                <table class="fr-table">
                  <thead>
                    <tr>
                      <th v-for="f in listFields" :key="f.fieldKey ?? ''">
                        {{ f.label }}
                      </th>
                      <th class="fr-op-col">操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr v-for="(row, idx) in rows" :key="idx">
                      <td v-for="f in listFields" :key="f.fieldKey ?? ''">
                        {{ labelOf(row, f) }}
                      </td>
                      <td class="fr-op-col">
                        <ElButton
                          v-for="op in rowOperations"
                          :key="op.name"
                          link
                          size="small"
                          :type="op.type === 2 ? 'danger' : 'primary'"
                          @click="onOperation(op, row)"
                        >
                          {{ op.name }}
                        </ElButton>
                      </td>
                    </tr>
                    <tr v-if="!rows.length">
                      <td :colspan="listFields.length + 1" class="fr-empty">
                        暂无数据
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div class="fr-pager">
                <ElButton
                  size="small"
                  :disabled="pageNum <= 1"
                  @click="
                    pageNum--;
                    doQuery();
                  "
                >
                  上一页
                </ElButton>
                <span>第 {{ pageNum }} /
                  {{ Math.max(1, Math.ceil(total / pageSize)) }} 页</span>
                <ElButton
                  size="small"
                  :disabled="pageNum >= Math.ceil(total / pageSize)"
                  @click="
                    pageNum++;
                    doQuery();
                  "
                >
                  下一页
                </ElButton>
              </div>
            </div>
          </div>
        </template>

        <div v-else class="fr-empty">
          暂不支持的表单类型：{{ render.formType }}
        </div>
      </template>
      <div v-else class="fr-empty">请从菜单进入，或在设计器中预览表单</div>
    </div>

    <!-- 从表行编辑弹窗 -->
    <ElDialog
      v-model="dlgVisible"
      :title="`${dlgPk ? '编辑' : '新增'}${dlgSub?.title ?? ''}`"
      width="560px"
      destroy-on-close
    >
      <ElForm v-if="dlgSub" :model="dlgData" label-width="110px">
        <ElFormItem
          v-for="f in subFormFields(dlgSub)"
          :key="f.fieldKey ?? ''"
          :label="f.label"
          :required="f.required"
        >
          <!-- 外键列只读展示（由主表带入） -->
          <span v-if="f.fieldKey === dlgSub?.fkColumn" class="fr-fk-static">{{
            dlgData[f.fieldKey] || (!editPk ? '保存时自动关联' : '')
          }}</span>
          <!-- 子表行内控件统一复用 RunWidget（字典/引用/人员/日期/数字等） -->
          <RunWidget
            v-else
            v-model="dlgData[fieldCol(f)]"
            :options="optionsOf(f)"
            :widget="f"
            :meta="subMetaOf(f)"
            :form-id="render?.formId"
            :display-label="dlgLabelMap[fieldCol(f)]"
            @change="
              (value: any, extra?: any) => onSubFieldChange(f, value, extra)
            "
          />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="dlgVisible = false">取消</ElButton>
        <ElButton type="primary" :loading="dlgSaving" @click="saveSubDialog">
          保存
        </ElButton>
      </template>
    </ElDialog>

    <!-- 关联选择弹窗（一对一/多对一，过滤+表格单选回填） -->
    <ElDialog
      v-model="pickVisible"
      :title="`选择${pickRef?.refTitle ?? '关联数据'}`"
      width="720px"
      destroy-on-close
    >
      <div class="fr-pick-filter">
        <ElInput
          v-for="c in (pickRef?.displayColumns ?? [])
            .filter(
              (c) =>
                ['input', 'textarea'].includes(c.widgetType ?? '') && c.isList,
            )
            .slice(0, 2)"
          :key="c.fieldKey ?? ''"
          v-model="pickFilters[c.fieldKey ?? '']"
          :placeholder="`按${c.label}过滤`"
          clearable
          style="width: 200px"
          @keyup.enter="
            pickPageNum = 1;
            doPickQuery();
          "
        />
        <ElButton
          type="primary"
          size="small"
          @click="
            pickPageNum = 1;
            doPickQuery();
          "
        >
          查询
        </ElButton>
      </div>
      <div v-loading="pickLoading" class="fr-pick-table">
        <table class="fr-table">
          <thead>
            <tr>
              <th class="fr-pick-radio">选</th>
              <th
                v-for="c in pickDisplayColumns(pickRef!)"
                :key="c.fieldKey ?? ''"
              >
                {{ c.label }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, i) in pickRows"
              :key="i"
              class="fr-pick-row"
              @click="confirmPick(row)"
            >
              <td class="fr-pick-radio">
                <ElTag size="small" type="info">单选</ElTag>
              </td>
              <td
                v-for="c in pickDisplayColumns(pickRef!)"
                :key="c.fieldKey ?? ''"
              >
                {{ labelOf(row, c) }}
              </td>
            </tr>
            <tr v-if="!pickRows.length">
              <td
                :colspan="
                  (pickRef ? pickDisplayColumns(pickRef).length : 0) + 1
                "
                class="fr-empty"
              >
                暂无数据
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="fr-pager">
        <ElButton
          size="small"
          :disabled="pickPageNum <= 1"
          @click="
            pickPageNum--;
            doPickQuery();
          "
        >
          上一页
        </ElButton>
        <span>第 {{ pickPageNum }} /
          {{ Math.max(1, Math.ceil(pickTotal / 10)) }} 页</span>
        <ElButton
          size="small"
          :disabled="pickPageNum >= Math.ceil(pickTotal / 10)"
          @click="
            pickPageNum++;
            doPickQuery();
          "
        >
          下一页
        </ElButton>
      </div>
    </ElDialog>

    <!-- 提交并发起流程 -->
    <ElDialog
      v-model="submitVisible"
      title="提交并发起流程"
      width="480px"
      append-to-body
    >
      <ElForm label-width="90px">
        <ElFormItem label="发起流程">
          <ElSelect v-model="submitEntryId" placeholder="请选择流程">
            <ElOption
              v-for="flow in startableFlows"
              :key="flow.entryId"
              :label="flow.processDefinitionName"
              :value="flow.entryId"
            />
          </ElSelect>
        </ElFormItem>
        <ElFormItem label="工单标题">
          <ElInput v-model="submitTitle" placeholder="可选，默认使用表单名" />
        </ElFormItem>
      </ElForm>
      <template #footer>
        <ElButton @click="submitVisible = false">取消</ElButton>
        <ElButton
          type="primary"
          :loading="submitting"
          :disabled="!submitEntryId"
          @click="onSubmitFlow"
        >
          确认提交
        </ElButton>
      </template>
    </ElDialog>
  </Page>

  <!-- 内嵌预览模式（设计器用） -->
  <div v-else v-loading="loading" class="form-run embedded">
    <template v-if="render && isQuery">
      <div class="fr-filter-preview">
        <span
          v-for="f in filterFields"
          :key="f.fieldKey ?? ''"
          class="fr-chip"
          >{{ f.label }}</span>
      </div>
      <div class="fr-table-preview">
        <div class="fr-row" v-for="f in listFields" :key="f.fieldKey ?? ''">
          {{ f.label }}
        </div>
      </div>
    </template>
    <ElForm v-else-if="render && isEdit" :model="editData" label-width="110px">
      <ElFormItem
        v-for="f in formFields"
        :key="f.fieldKey ?? ''"
        :label="f.label"
      >
        <ElInput :placeholder="f.label" />
      </ElFormItem>
    </ElForm>
    <div v-else class="fr-empty">设计预览</div>
  </div>
</template>

<style scoped>
.form-run {
  --el-bg-color: #fff;
  --el-bg-color-overlay: #fff;
  --el-fill-color: #f5f7fa;
  --el-fill-color-light: #f5f7fa;
  --el-fill-color-lighter: #fafafa;
  --el-fill-color-blank: #fff;
  --el-border-color: #dcdfe6;
  --el-border-color-light: #e4e7ed;
  --el-border-color-lighter: #ebeef5;
  --el-text-color-primary: #303133;
  --el-text-color-regular: #606266;
  --el-text-color-secondary: #909399;
  --el-text-color-placeholder: #a8abb2;

  padding: 16px;
  color: #303133;
  color-scheme: light;
  background: #fff;
  border-radius: 8px;
}

.fr-head {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 16px;
}

.fr-head h2 {
  margin: 0;
  font-size: 18px;
}

.fr-filter {
  padding: 14px;
  margin-bottom: 14px;
  background: var(--el-fill-color-blank);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.fr-toolbar {
  display: flex;
  gap: 8px;
  align-items: center;
  margin-bottom: 10px;
}

.fr-total {
  margin-left: auto;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.fr-table-wrap {
  overflow: auto;
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
}

.fr-table {
  width: 100%;
  font-size: 13px;
  border-collapse: collapse;
}

.fr-table th,
.fr-table td {
  padding: 8px 10px;
  text-align: left;
  white-space: nowrap;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.fr-table th {
  font-weight: 600;
  background: var(--el-fill-color-light);
}

.fr-op-col {
  text-align: center;
}

.fr-empty {
  padding: 40px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.fr-pager {
  display: flex;
  gap: 10px;
  align-items: center;
  justify-content: flex-end;
  margin-top: 14px;
}

.fr-edit-actions {
  display: flex;
  gap: 10px;
  margin-top: 20px;
}

.fr-subtables {
  margin-top: 24px;
}

.fr-sub-toolbar {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  margin: 4px 0 8px;
}

.fr-fk-static {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.fr-ref-select {
  display: flex;
  gap: 8px;
  width: 100%;
}

.fr-ref-select .el-input {
  flex: 1;
}

.fr-pick-filter {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.fr-pick-table {
  max-height: 320px;
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.fr-pick-row {
  cursor: pointer;
}

.fr-pick-row:hover {
  background: var(--el-color-primary-light-9);
}

.fr-pick-radio {
  width: 46px;
  text-align: center;
}

.fr-chart-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(380px, 1fr));
  gap: 14px;
}

.fr-group-layout {
  display: flex;
  gap: 14px;
  align-items: flex-start;
}

.fr-group-side {
  flex-shrink: 0;
  width: 200px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.fr-group-title {
  padding: 10px 12px;
  font-size: 13px;
  font-weight: 600;
  background: var(--el-fill-color-light);
}

.fr-group-item {
  padding: 9px 14px;
  font-size: 13px;
  cursor: pointer;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.fr-group-item:hover {
  background: var(--el-fill-color-light);
}

.fr-group-item.active {
  font-weight: 600;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
}

.fr-group-main {
  flex: 1;
  min-width: 0;
}

.fr-detail-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 12px;
  padding: 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

/* 根层含递归容器：改为块级纵向堆叠，容器自身再内部排布，避免被网格并排挤压。 */
.fr-detail-grid.is-recursive {
  display: block;
}

.fr-detail-grid.is-recursive > .rt-container {
  margin-bottom: 16px;
}

.fr-detail-item {
  display: flex;
  flex-direction: row;
  gap: 8px;
  align-items: baseline;
}

.fr-di-label {
  flex: none;
  min-width: 90px;
  font-size: 12px;
  color: #909399;
}

.fr-di-value {
  flex: 1;
  font-size: 14px;
  color: #303133;
  word-break: break-all;
}

.fr-chip {
  display: inline-block;
  padding: 4px 10px;
  margin: 0 6px 6px 0;
  font-size: 12px;
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.fr-row {
  padding: 8px;
  font-size: 13px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}
</style>
