<script lang="ts" setup>
/**
 * 在线表单预置组件统一渲染器。
 * 设计态预览（preview）、运行态编辑/查询、详情只读均复用本组件，避免多套模板漂移。
 */
import { computed, nextTick, ref, watch } from 'vue';

import {
  ElBadge,
  ElButton,
  ElCalendar,
  ElCarousel,
  ElCarouselItem,
  ElCascader,
  ElColorPicker,
  ElImage,
  ElInput,
  ElInputNumber,
  ElLink,
  ElOption,
  ElProgress,
  ElRadioButton,
  ElRadioGroup,
  ElRate,
  ElSelect,
  ElSlider,
  ElStep,
  ElSteps,
  ElTag,
  ElTimeline,
  ElTimelineItem,
  ElTimePicker,
  ElTimeSelect,
  ElTransfer,
  ElTreeSelect,
  ElUpload,
} from 'element-plus';
import JsBarcode from 'jsbarcode';
import QRCode from 'qrcode';

import PresetRichEditor from './PresetRichEditor.vue';
import { buildTreeOptions, sanitizeRichHtml } from './presets';
import PresetSignature from './PresetSignature.vue';

interface PresetOption {
  children?: PresetOption[];
  label: string;
  parentValue?: any;
  value: any;
}

const props = withDefaults(
  defineProps<{
    disabled?: boolean;
    modelValue?: any;
    options?: PresetOption[];
    preview?: boolean;
    widget: any;
  }>(),
  {
    disabled: false,
    modelValue: undefined,
    options: () => [],
    preview: false,
  },
);

const emit = defineEmits<{ 'update:modelValue': [value: any] }>();

const kind = computed(() => String(props.widget?.widgetType || ''));
const cfg = computed<Record<string, any>>(() => props.widget?.props || {});
const locked = computed(() => Boolean(props.disabled || props.preview));
const rawOptions = computed<PresetOption[]>(
  () => (props.options?.length ? props.options : props.widget?.options) || [],
);

const placeholder = computed(() => {
  const custom = props.widget?.placeholder || cfg.value.placeholder || '';
  if (custom) return custom;
  if (
    [
      'calendar',
      'cascader',
      'colorPicker',
      'inputSelect',
      'radioButtonGroup',
      'rate',
      'timePicker',
      'timeSelect',
      'transfer',
      'tree',
    ].includes(kind.value)
  ) {
    return '请选择';
  }
  return '请输入';
});

function num(value: any, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function arrayValue(value: any): any[] {
  return Array.isArray(value) ? value : [];
}

const model = computed<any>({
  get: () => props.modelValue,
  set: (v) => emit('update:modelValue', v),
});

// ---- 输入类：滑块 / 颜色 / 级联 / 树 / 单选按钮组 / 评分 ----
const sliderValue = computed<number>({
  get: () =>
    Number.isFinite(Number(model.value))
      ? Number(model.value)
      : num(cfg.value.min, 0),
  set: (v) => {
    model.value = v;
  },
});

const colorValue = computed<any>({
  get: () => (typeof model.value === 'string' ? model.value : undefined),
  set: (v) => {
    model.value = v ?? '';
  },
});

const cascaderOptions = computed(() => buildTreeOptions(rawOptions.value));
const cascaderProps = computed(() => ({
  value: 'value',
  label: 'label',
  children: 'children',
  emitPath: false,
  checkStrictly: cfg.value.checkStrictly !== false,
  multiple: Boolean(cfg.value.multiple),
}));
const cascaderValue = computed<any>({
  get: () => (cfg.value.multiple ? arrayValue(model.value) : model.value),
  set: (v) => {
    model.value = v ?? '';
  },
});

const treeData = computed(() => buildTreeOptions(rawOptions.value));
const treeMultiple = computed(() =>
  Boolean(cfg.value.multiple || props.widget?.dictMultiple),
);
const treeValue = computed<any>({
  get: () => (treeMultiple.value ? arrayValue(model.value) : model.value),
  set: (v) => {
    model.value = Array.isArray(v) && v.length === 0 ? undefined : v;
  },
});

const inputSelectValue = computed<any>({
  get: () => (cfg.value.multiple ? arrayValue(model.value) : model.value),
  set: (v) => {
    model.value = v;
  },
});

const radioButtonValue = computed<any>({
  get: () => model.value,
  set: (v) => {
    model.value = v;
  },
});

const rateValue = computed<number>({
  get: () => (Number.isFinite(Number(model.value)) ? Number(model.value) : 0),
  set: (v) => {
    model.value = v;
  },
});

// ---- 日历 ----
function parseDay(value: any): Date | null {
  if (!value) return null;
  const date = new Date(`${String(value).slice(0, 10)}T00:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}
const calDate = ref<Date>(new Date());
watch(
  () => model.value,
  (v) => {
    const date = parseDay(v);
    if (date) calDate.value = date;
  },
  { immediate: true },
);
function pickDay(data: any) {
  if (locked.value) return;
  const day = String(data?.day || '');
  if (!day) return;
  model.value = day;
}

// ---- 穿梭框 ----
const transferData = computed(() =>
  rawOptions.value.map((item) => ({
    key: String(item.value),
    label: String(item.label ?? item.value ?? ''),
  })),
);
const transferValue = computed<string[]>({
  get: () => {
    const v = model.value;
    if (Array.isArray(v)) return v.map(String);
    if (v === undefined || v === null || v === '') return [];
    return [String(v)];
  },
  set: (keys) => {
    model.value = keys.map((key) => {
      const hit = rawOptions.value.find((o) => String(o.value) === key);
      return hit ? hit.value : key;
    });
  },
});

// ---- 文件上传 ----
function extractUploadUrl(res: any): string {
  if (!res) return '';
  if (typeof res === 'string') return res;
  if (typeof res.url === 'string') return res.url;
  if (typeof res.data === 'string') return res.data;
  if (res.data && typeof res.data.url === 'string') return res.data.url;
  return '';
}
function uploadValues(files: any[]): string {
  return files
    .map(
      (file) =>
        file?.url || extractUploadUrl(file?.response) || file?.name || '',
    )
    .filter(Boolean)
    .join(',');
}
function uploadFilesFromModel(): any[] {
  return String(model.value ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean)
    .map((name, index) => ({
      name,
      status: 'success',
      uid: -(index + 1),
    }));
}
const uploadFiles = ref<any[]>(uploadFilesFromModel());
watch(
  () => props.modelValue,
  (v) => {
    if (String(v ?? '') !== uploadValues(uploadFiles.value)) {
      uploadFiles.value = uploadFilesFromModel();
    }
  },
);
function onUploadChange(_file: any, files: any[]) {
  uploadFiles.value = files;
  model.value = uploadValues(files);
}
function onUploadSuccess(res: any, file: any, files: any[]) {
  const url = extractUploadUrl(res);
  if (url) file.url = url;
  uploadFiles.value = files;
  model.value = uploadValues(files);
}
function onUploadRemove(_file: any, files: any[]) {
  uploadFiles.value = files;
  model.value = uploadValues(files);
}

// ---- 展示类：统计数值 / 进度 / 富文本 / 时间线 / 步骤 ----
const statisticText = computed(() => {
  const raw =
    cfg.value.value !== undefined && cfg.value.value !== ''
      ? cfg.value.value
      : (props.widget?.defaultValue ?? 0);
  const n = Number(String(raw).replaceAll(',', ''));
  if (!Number.isFinite(n)) return String(raw);
  const precision = Math.max(
    0,
    Math.min(6, Math.round(num(cfg.value.precision, 0))),
  );
  const fixed = n.toFixed(precision);
  if (cfg.value.separator === false) return fixed;
  const [intPart, decPart] = fixed.split('.');
  const grouped = (intPart || '0').replaceAll(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decPart ? `${grouped}.${decPart}` : grouped;
});

const percent = computed(() => {
  const value = Number(cfg.value.percent);
  return Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
});

const richTextHtml = computed(() => sanitizeRichHtml(cfg.value.html ?? ''));

const listItems = computed<any[]>(() =>
  Array.isArray(cfg.value.items) ? cfg.value.items : [],
);

// ---- 数据卡片 / 进度卡片 / 通用列表 / 数据视图表 / 透视表 / 地图 ----
const trendMeta = computed(() => {
  const dict: Record<string, { color: string; symbol: string }> = {
    down: { color: '#f56c6c', symbol: '▼' },
    flat: { color: '#909399', symbol: '■' },
    up: { color: '#67c23a', symbol: '▲' },
  };
  return dict[String(cfg.value.trend || 'none')];
});

const viewRows = computed<any[]>(() =>
  Array.isArray(cfg.value.rows) ? cfg.value.rows : [],
);

interface ViewColumn {
  label: string;
  prop: string;
}

const viewColumns = computed<ViewColumn[]>(() => {
  const raw = Array.isArray(cfg.value.columns) ? cfg.value.columns : [];
  const cols: ViewColumn[] = raw
    .map((col: any) => {
      if (typeof col === 'string') return { label: col, prop: col };
      if (col && typeof col === 'object') {
        const prop = String(col.prop ?? col.field ?? col.key ?? '');
        return { label: String(col.label ?? col.name ?? prop), prop };
      }
      return { label: '', prop: '' };
    })
    .filter((col: ViewColumn) => col.prop);
  if (cols.length > 0) return cols;
  const first = viewRows.value.find(
    (row: any) => row && typeof row === 'object' && !Array.isArray(row),
  );
  return first
    ? Object.keys(first).map((key) => ({ label: key, prop: key }))
    : [];
});

function viewCell(row: any, col: ViewColumn, colIndex: number): string {
  let value: any;
  if (Array.isArray(row)) {
    const index = Number(col.prop);
    value = row[Number.isInteger(index) ? index : colIndex];
  } else {
    value = row?.[col.prop];
  }
  if (value === undefined || value === null || value === '') return '-';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

interface PivotData {
  cells: Map<string, null | number>;
  columnKeys: string[];
  columnTotals: Map<string, null | number>;
  rowKeys: string[];
  rowTotals: Map<string, null | number>;
  total: null | number;
}

const pivotData = computed<PivotData>(() => {
  const rows = Array.isArray(cfg.value.rows) ? cfg.value.rows : [];
  const rowField = String(cfg.value.rowField || '');
  const columnField = String(cfg.value.columnField || '');
  const valueField = String(cfg.value.valueField || '');
  const agg = String(cfg.value.agg || 'sum');
  const rowKeys: string[] = [];
  const columnKeys: string[] = [];
  const buckets = new Map<string, number[]>();
  const rowBuckets = new Map<string, number[]>();
  const columnBuckets = new Map<string, number[]>();
  const allBuckets: number[] = [];

  const push = (map: Map<string, number[]>, key: string, value: number) => {
    const bucket = map.get(key);
    if (bucket) bucket.push(value);
    else map.set(key, [value]);
  };

  if (rowField) {
    rows.forEach((row: any) => {
      const rowKey = String(row?.[rowField] ?? '');
      const columnKey = columnField ? String(row?.[columnField] ?? '') : '指标';
      if (!rowKeys.includes(rowKey)) rowKeys.push(rowKey);
      if (!columnKeys.includes(columnKey)) columnKeys.push(columnKey);
      const raw = valueField ? Number(row?.[valueField]) : 1;
      const value = Number.isFinite(raw) ? raw : 0;
      push(buckets, `${rowKey}\u0001${columnKey}`, value);
      push(rowBuckets, rowKey, value);
      push(columnBuckets, columnKey, value);
      allBuckets.push(value);
    });
  }

  const aggregate = (values?: number[]): null | number => {
    if (!values || values.length === 0) return null;
    if (agg === 'count') return values.length;
    const sum = values.reduce((acc, item) => acc + item, 0);
    return agg === 'avg' ? sum / values.length : sum;
  };

  const cells = new Map<string, null | number>();
  buckets.forEach((values, key) => cells.set(key, aggregate(values)));
  const rowTotals = new Map<string, null | number>();
  rowBuckets.forEach((values, key) => rowTotals.set(key, aggregate(values)));
  const columnTotals = new Map<string, null | number>();
  columnBuckets.forEach((values, key) =>
    columnTotals.set(key, aggregate(values)),
  );

  return {
    cells,
    columnKeys,
    columnTotals,
    rowKeys,
    rowTotals,
    total: aggregate(allBuckets),
  };
});

function pivotValueText(value: null | number | undefined): string {
  if (value === null || value === undefined) return '-';
  const rounded = Math.round(value * 100) / 100;
  return rounded.toLocaleString('zh-CN', { maximumFractionDigits: 2 });
}
function pivotCell(rowKey: string, columnKey: string): string {
  return pivotValueText(
    pivotData.value.cells.get(`${rowKey}\u0001${columnKey}`),
  );
}
function pivotRowTotal(rowKey: string): string {
  return pivotValueText(pivotData.value.rowTotals.get(rowKey));
}
function pivotColumnTotal(columnKey: string): string {
  return pivotValueText(pivotData.value.columnTotals.get(columnKey));
}
function pivotGrandTotal(): string {
  return pivotValueText(pivotData.value.total);
}

function safeUrl(input: any): string {
  const url = String(input ?? '').trim();
  return /^(https?:\/\/|\/)/i.test(url) ? url : '';
}

const mapMeta = computed(() => {
  const lng = Number(cfg.value.longitude);
  const lat = Number(cfg.value.latitude);
  const valid =
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    Math.abs(lng) <= 180 &&
    Math.abs(lat) <= 90;
  return { lat, lng, valid };
});

const mapEmbedUrl = computed(() => {
  const custom = safeUrl(cfg.value.embedUrl);
  if (custom) return custom;
  if (!mapMeta.value.valid) return '';
  const zoom = Math.max(3, Math.min(19, Math.round(num(cfg.value.zoom, 15))));
  const lonSpan = 0.02 * 2 ** (15 - zoom);
  const latSpan = lonSpan * 0.65;
  const bbox = [
    mapMeta.value.lng - lonSpan,
    mapMeta.value.lat - latSpan,
    mapMeta.value.lng + lonSpan,
    mapMeta.value.lat + latSpan,
  ]
    .map((item) => item.toFixed(6))
    .join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${encodeURIComponent(bbox)}&layer=mapnik&marker=${encodeURIComponent(`${mapMeta.value.lat},${mapMeta.value.lng}`)}`;
});

const mapOpenUrl = computed(() => {
  if (!mapMeta.value.valid) return '';
  const name = encodeURIComponent(
    String(cfg.value.address || cfg.value.title || '位置'),
  );
  return `https://uri.amap.com/marker?position=${mapMeta.value.lng},${mapMeta.value.lat}&name=${name}`;
});

function onLinkClick(event: MouseEvent) {
  if (props.preview || !cfg.value.href) event.preventDefault();
}

// ---- 二维码 ----
const qrDataUrl = ref('');
const qrError = ref('');
let qrSeq = 0;
watch(
  () => [
    kind.value,
    cfg.value.text,
    cfg.value.width,
    cfg.value.margin,
    cfg.value.dark,
    cfg.value.light,
  ],
  async () => {
    const seq = ++qrSeq;
    const text = String(cfg.value.text ?? '').trim();
    if (!text) {
      qrDataUrl.value = '';
      qrError.value = '未配置二维码内容';
      return;
    }
    try {
      const url = await QRCode.toDataURL(text, {
        width: Math.max(40, Math.round(num(cfg.value.width, 140))),
        margin: Math.max(0, Math.round(num(cfg.value.margin, 1))),
        color: {
          dark: cfg.value.dark || '#000000',
          light: cfg.value.light || '#ffffff',
        },
        errorCorrectionLevel: 'M',
      });
      if (seq === qrSeq) {
        qrDataUrl.value = url;
        qrError.value = '';
      }
    } catch {
      if (seq === qrSeq) {
        qrDataUrl.value = '';
        qrError.value = '二维码生成失败';
      }
    }
  },
  { immediate: true },
);

// ---- 条形码 ----
const barcodeRef = ref<SVGSVGElement>();
const barcodeError = ref('');
watch(
  () => [
    kind.value,
    cfg.value.text,
    cfg.value.format,
    cfg.value.width,
    cfg.value.height,
    cfg.value.displayValue,
  ],
  async () => {
    await nextTick();
    const el = barcodeRef.value;
    if (!el) return;
    const text = String(cfg.value.text ?? '').trim();
    if (!text) {
      el.innerHTML = '';
      barcodeError.value = '未配置条码内容';
      return;
    }
    try {
      JsBarcode(el, text, {
        format: cfg.value.format || 'CODE128',
        width: Math.max(1, num(cfg.value.width, 2)),
        height: Math.max(20, num(cfg.value.height, 60)),
        displayValue: cfg.value.displayValue !== false,
        margin: 4,
        background: '#ffffff',
      });
      barcodeError.value = '';
    } catch {
      el.innerHTML = '';
      barcodeError.value = '内容不符合所选条码格式';
    }
  },
  { immediate: true },
);
</script>

<template>
  <div
    class="preset-widget"
    :class="[`preset-${kind}`, { 'is-locked': locked }]"
  >
    <!-- 滑块 -->
    <ElSlider
      v-if="kind === 'slider'"
      v-model="sliderValue"
      :disabled="locked"
      :max="num(cfg.max, 100)"
      :min="num(cfg.min, 0)"
      :show-input="Boolean(cfg.showInput)"
      :show-stops="Boolean(cfg.showStops)"
      :step="Math.max(1, num(cfg.step, 1))"
    />

    <!-- 颜色选择 -->
    <div v-else-if="kind === 'colorPicker'" class="preset-color">
      <ElColorPicker
        v-model="colorValue"
        :color-format="cfg.colorFormat || 'hex'"
        :disabled="locked"
        :show-alpha="cfg.showAlpha !== false"
      />
      <span class="preset-color__text">{{ colorValue || '未选择颜色' }}</span>
    </div>

    <!-- 输入下拉（可输入过滤或创建选项） -->
    <ElSelect
      v-else-if="kind === 'inputSelect'"
      v-model="inputSelectValue"
      :disabled="locked"
      :multiple="Boolean(cfg.multiple)"
      :placeholder="placeholder"
      allow-create
      class="w-full"
      clearable
      default-first-option
      filterable
    >
      <ElOption
        v-for="opt in rawOptions"
        :key="String(opt.value)"
        :label="opt.label"
        :value="opt.value"
      />
    </ElSelect>

    <!-- 级联选择 -->
    <ElCascader
      v-else-if="kind === 'cascader'"
      v-model="cascaderValue"
      :disabled="locked"
      :filterable="cfg.filterable !== false"
      :options="cascaderOptions"
      :placeholder="placeholder"
      :props="cascaderProps"
      :separator="cfg.separator || ' / '"
      class="w-full"
      clearable
    />

    <!-- 树形下拉 -->
    <ElTreeSelect
      v-else-if="kind === 'tree'"
      v-model="treeValue"
      :check-strictly="cfg.checkStrictly !== false || !treeMultiple"
      :data="treeData"
      :disabled="locked"
      :filterable="cfg.filterable !== false"
      :multiple="treeMultiple"
      :placeholder="placeholder"
      :props="{ label: 'label', children: 'children' }"
      :render-after-expand="false"
      class="w-full"
      clearable
      node-key="value"
    />

    <!-- 按钮式单选 -->
    <ElRadioGroup
      v-else-if="kind === 'radioButtonGroup'"
      v-model="radioButtonValue"
      :disabled="locked"
      :size="cfg.size || 'default'"
    >
      <ElRadioButton
        v-for="opt in rawOptions"
        :key="String(opt.value)"
        :value="opt.value"
      >
        {{ opt.label }}
      </ElRadioButton>
    </ElRadioGroup>

    <!-- 评分 -->
    <ElRate
      v-else-if="kind === 'rate'"
      v-model="rateValue"
      :allow-half="Boolean(cfg.allowHalf)"
      :disabled="locked"
      :max="Math.max(1, num(cfg.count, 5))"
      :show-score="Boolean(cfg.showScore)"
      :show-text="Boolean(cfg.showText)"
      :texts="['极差', '失望', '一般', '满意', '惊喜']"
    />

    <!-- 步进器 -->
    <ElInputNumber
      v-else-if="kind === 'stepper'"
      v-model="model"
      :controls="cfg.controls !== false"
      :disabled="locked"
      :max="num(cfg.max, 9999)"
      :min="num(cfg.min, 0)"
      :placeholder="placeholder"
      :step="Math.max(1, num(cfg.step, 1))"
      :step-strictly="Boolean(cfg.stepStrictly)"
      class="w-full"
      controls-position="right"
    />

    <!-- 时间选择 -->
    <ElTimePicker
      v-else-if="kind === 'timePicker'"
      v-model="model"
      :clearable="cfg.clearable !== false"
      :disabled="locked"
      :format="cfg.format || 'HH:mm:ss'"
      :placeholder="placeholder"
      :value-format="cfg.valueFormat || 'HH:mm:ss'"
      style="width: 100%"
    />

    <!-- 时间下拉 -->
    <ElTimeSelect
      v-else-if="kind === 'timeSelect'"
      v-model="model"
      :clearable="cfg.clearable !== false"
      :disabled="locked"
      :end="cfg.end || '18:00'"
      :placeholder="placeholder"
      :start="cfg.start || '09:00'"
      :step="cfg.step || '00:30'"
      style="width: 100%"
    />

    <!-- 日历选择 -->
    <div v-else-if="kind === 'calendar'" class="preset-calendar">
      <ElCalendar v-model="calDate">
        <template #date-cell="{ data }">
          <div
            class="preset-cal-day"
            :class="{
              'is-active': data.day === model,
              'is-locked': locked,
            }"
            @click="pickDay(data)"
          >
            {{ String(data.day).split('-')[2] }}
          </div>
        </template>
      </ElCalendar>
    </div>

    <!-- 穿梭框 -->
    <ElTransfer
      v-else-if="kind === 'transfer'"
      v-model="transferValue"
      :data="transferData"
      :disabled="locked"
      :filterable="Boolean(cfg.filterable)"
      class="preset-transfer"
    />

    <!-- 文件上传 -->
    <div v-else-if="kind === 'upload'" class="preset-upload">
      <template v-if="!locked">
        <ElUpload
          :accept="cfg.accept || ''"
          :action="cfg.action || '#'"
          :auto-upload="Boolean(cfg.action)"
          :file-list="uploadFiles"
          :limit="num(cfg.limit, 5)"
          :list-type="cfg.listType || 'text'"
          :on-change="onUploadChange"
          :on-remove="onUploadRemove"
          :on-success="onUploadSuccess"
        >
          <ElButton size="small" type="primary" plain>选择文件</ElButton>
        </ElUpload>
        <div v-if="model" class="preset-upload__value">{{ model }}</div>
      </template>
      <div v-else class="preset-upload__readonly">
        {{ model || '未上传文件' }}
      </div>
    </div>

    <!-- 富文本编辑 -->
    <PresetRichEditor
      v-else-if="kind === 'richEditor'"
      :disabled="locked"
      :height="num(cfg.height, 180)"
      :model-value="typeof model === 'string' ? model : ''"
      :placeholder="cfg.placeholder || '请输入内容'"
      @update:model-value="(v: string) => (model = v)"
    />

    <!-- 签名板 -->
    <PresetSignature
      v-else-if="kind === 'signature'"
      :background-color="cfg.backgroundColor || '#ffffff'"
      :disabled="locked"
      :height="num(cfg.height, 140)"
      :model-value="typeof model === 'string' ? model : ''"
      :pen-color="cfg.penColor || '#303133'"
      @update:model-value="(v: string) => (model = v)"
    />

    <!-- 标签 -->
    <ElTag
      v-else-if="kind === 'tag'"
      :effect="cfg.effect || 'light'"
      :round="cfg.round !== false"
      :size="cfg.size || 'default'"
      :type="cfg.type || 'primary'"
    >
      {{ cfg.text || widget.label || '标签' }}
    </ElTag>

    <!-- 徽标 -->
    <ElBadge
      v-else-if="kind === 'badge'"
      :hidden="Boolean(cfg.hidden)"
      :is-dot="Boolean(cfg.isDot)"
      :max="num(cfg.max, 99)"
      :type="cfg.type || 'danger'"
      :value="cfg.value"
    >
      <span class="preset-badge-text">{{
        cfg.text || widget.label || '消息'
      }}</span>
    </ElBadge>

    <!-- 统计数值 -->
    <div v-else-if="kind === 'statistic'" class="preset-statistic">
      <div class="preset-statistic__title">{{ cfg.title || widget.label }}</div>
      <div class="preset-statistic__value">
        <span v-if="cfg.prefix" class="preset-statistic__affix">{{
          cfg.prefix
        }}</span>
        <span class="preset-statistic__num">{{ statisticText }}</span>
        <span v-if="cfg.suffix" class="preset-statistic__affix">{{
          cfg.suffix
        }}</span>
      </div>
    </div>

    <!-- 进度条 -->
    <ElProgress
      v-else-if="kind === 'progressBar'"
      :color="cfg.color || '#409eff'"
      :percentage="percent"
      :show-text="cfg.showText !== false"
      :stroke-width="num(cfg.strokeWidth, 10)"
    />

    <!-- 环形进度 -->
    <div v-else-if="kind === 'progressCircle'" class="preset-progress-circle">
      <ElProgress
        :color="cfg.color || '#409eff'"
        :percentage="percent"
        :show-text="cfg.showText !== false"
        :stroke-width="num(cfg.strokeWidth, 8)"
        :width="num(cfg.width, 110)"
        type="circle"
      />
    </div>

    <!-- 超链接 -->
    <ElLink
      v-else-if="kind === 'link'"
      :href="cfg.href || undefined"
      :type="cfg.type || 'primary'"
      :underline="cfg.underline !== false"
      rel="noopener noreferrer"
      target="_blank"
      @click="onLinkClick"
    >
      {{ cfg.text || widget.label || '超链接' }}
    </ElLink>

    <!-- 时间线 -->
    <div v-else-if="kind === 'timeline'" class="preset-timeline">
      <ElTimeline v-if="listItems.length">
        <ElTimelineItem
          v-for="(item, index) in listItems"
          :key="index"
          :hollow="Boolean(item.hollow)"
          :timestamp="item.timestamp"
          :type="item.type || undefined"
        >
          {{ item.content ?? item.text ?? '' }}
        </ElTimelineItem>
      </ElTimeline>
      <div v-else class="preset-empty">未配置时间线节点</div>
    </div>

    <!-- 步骤条 -->
    <div v-else-if="kind === 'steps'" class="preset-steps">
      <ElSteps
        v-if="listItems.length"
        :active="Math.max(0, num(cfg.active, 0))"
        :align-center="cfg.alignCenter !== false"
        :direction="cfg.direction || 'horizontal'"
      >
        <ElStep
          v-for="(item, index) in listItems"
          :key="index"
          :description="item.description"
          :title="item.title || `步骤${index + 1}`"
        />
      </ElSteps>
      <div v-else class="preset-empty">未配置步骤项</div>
    </div>

    <!-- 图片卡片 -->
    <div v-else-if="kind === 'imageCard'" class="preset-image-card">
      <ElImage
        v-if="cfg.url"
        :src="cfg.url"
        :style="{
          width: cfg.width || '100%',
          height: '140px',
          borderRadius: `${num(cfg.round, 8)}px`,
        }"
        fit="cover"
      >
        <template #error>
          <div class="preset-image-card__empty">图片加载失败</div>
        </template>
      </ElImage>
      <div
        v-else
        class="preset-image-card__empty"
        :style="{ borderRadius: `${num(cfg.round, 8)}px` }"
      >
        未配置图片地址
      </div>
      <div class="preset-image-card__body">
        <div class="preset-image-card__title">
          {{ cfg.title || widget.label }}
        </div>
        <div v-if="cfg.description" class="preset-image-card__desc">
          {{ cfg.description }}
        </div>
      </div>
    </div>

    <!-- 轮播图 -->
    <div v-else-if="kind === 'carousel'" class="preset-carousel">
      <ElCarousel
        v-if="listItems.length"
        :autoplay="preview ? false : cfg.autoplay !== false"
        :height="`${num(cfg.height, 200)}px`"
        :interval="num(cfg.interval, 3000)"
      >
        <ElCarouselItem v-for="(item, index) in listItems" :key="index">
          <ElImage
            v-if="item.url"
            :src="item.url"
            class="preset-carousel__img"
            fit="cover"
          />
          <div v-else class="preset-carousel__placeholder">
            {{ item.title || `轮播图 ${index + 1}` }}
          </div>
          <div v-if="item.title && item.url" class="preset-carousel__caption">
            {{ item.title }}
          </div>
        </ElCarouselItem>
      </ElCarousel>
      <div v-else class="preset-empty">未配置轮播项</div>
    </div>

    <!-- 视频 -->
    <div v-else-if="kind === 'video'" class="preset-video">
      <video
        v-if="cfg.url"
        :autoplay="!preview && Boolean(cfg.autoplay)"
        :controls="!preview && cfg.controls !== false"
        :height="num(cfg.height, 220)"
        :loop="Boolean(cfg.loop)"
        :muted="Boolean(cfg.muted)"
        :poster="cfg.poster || undefined"
        :src="cfg.url"
        class="preset-video__player"
      ></video>
      <div
        v-else
        class="preset-video__empty"
        :style="{ height: `${num(cfg.height, 220)}px` }"
      >
        未配置视频地址
      </div>
    </div>

    <!-- 内嵌页面 -->
    <div v-else-if="kind === 'iframe'" class="preset-iframe">
      <iframe
        v-if="cfg.src"
        :src="cfg.src"
        :style="{ height: `${num(cfg.height, 320)}px` }"
        allowfullscreen
        class="preset-iframe__frame"
        :class="{ 'is-preview': preview }"
      ></iframe>
      <div
        v-else
        class="preset-iframe__empty"
        :style="{ height: `${num(cfg.height, 320)}px` }"
      >
        未配置嵌入地址
      </div>
    </div>

    <!-- 富文本展示 -->
    <!-- eslint-disable vue/no-v-html -- 来源为设计者配置的富文本内容，已做基础脚本清洗 -->
    <div
      v-else-if="kind === 'richText'"
      class="preset-rich-text"
      v-html="richTextHtml"
    ></div>
    <!-- eslint-enable vue/no-v-html -->

    <!-- 二维码 -->
    <div v-else-if="kind === 'qrcode'" class="preset-qrcode">
      <img
        v-if="qrDataUrl"
        :src="qrDataUrl"
        :style="{ width: `${num(cfg.width, 140)}px` }"
        alt="二维码"
        class="preset-qrcode__img"
      />
      <div v-else class="preset-empty">{{ qrError || '未配置二维码内容' }}</div>
    </div>

    <!-- 条形码 -->
    <div v-else-if="kind === 'barcode'" class="preset-barcode">
      <svg
        v-show="!barcodeError"
        ref="barcodeRef"
        class="preset-barcode__svg"
      />
      <div v-if="barcodeError" class="preset-empty">{{ barcodeError }}</div>
    </div>

    <!-- 数据卡片 -->
    <div
      v-else-if="kind === 'dataCard'"
      class="preset-data-card"
      :style="{ borderLeftColor: cfg.color || '#409eff' }"
    >
      <div
        class="preset-data-card__icon"
        :style="{ color: cfg.color || '#409eff' }"
      >
        {{ cfg.icon || '📊' }}
      </div>
      <div class="preset-data-card__body">
        <div class="preset-data-card__title">
          {{ cfg.title || widget.label || '数据卡片' }}
        </div>
        <div class="preset-data-card__value">
          <span v-if="cfg.prefix" class="preset-data-card__affix">
            {{ cfg.prefix }}
          </span>
          <span class="preset-data-card__num">{{ cfg.value }}</span>
          <span v-if="cfg.suffix" class="preset-data-card__affix">
            {{ cfg.suffix }}
          </span>
        </div>
        <div v-if="cfg.desc || trendMeta" class="preset-data-card__foot">
          <span v-if="cfg.desc" class="preset-data-card__desc">
            {{ cfg.desc }}
          </span>
          <span
            v-if="trendMeta"
            class="preset-data-card__trend"
            :style="{ color: trendMeta.color }"
          >
            {{ trendMeta.symbol }}
          </span>
        </div>
      </div>
    </div>

    <!-- 进度卡片 -->
    <div
      v-else-if="kind === 'dataProgressCard'"
      class="preset-data-progress-card"
    >
      <div class="preset-data-progress-card__head">
        <span class="preset-data-progress-card__title">
          {{ cfg.title || widget.label || '进度卡片' }}
        </span>
        <span class="preset-data-progress-card__value">{{ cfg.value }}</span>
      </div>
      <ElProgress
        :color="cfg.color || '#409eff'"
        :percentage="percent"
        :show-text="false"
        :stroke-width="8"
      />
      <div class="preset-data-progress-card__foot">
        <span v-if="cfg.desc" class="preset-data-progress-card__desc">
          {{ cfg.desc }}
        </span>
        <span
          class="preset-data-progress-card__percent"
          :style="{ color: cfg.color || '#409eff' }"
        >
          {{ percent }}%
        </span>
      </div>
    </div>

    <!-- 通用列表 -->
    <div v-else-if="kind === 'commonList'" class="preset-common-list">
      <div class="preset-common-list__head">
        <span class="preset-common-list__title">
          {{ cfg.title || widget.label || '通用列表' }}
        </span>
        <span class="preset-common-list__count">
          {{ listItems.length }} 条
        </span>
      </div>
      <div
        v-if="listItems.length"
        class="preset-common-list__body"
        :style="{ maxHeight: `${num(cfg.height, 280)}px` }"
      >
        <div
          v-for="(item, index) in listItems"
          :key="index"
          class="preset-common-list__item"
        >
          <span
            v-if="cfg.showIndex !== false"
            class="preset-common-list__index"
          >
            {{ index + 1 }}
          </span>
          <div class="preset-common-list__main">
            <div class="preset-common-list__item-title">
              {{ item.title ?? item.label ?? item.text ?? '列表项' }}
            </div>
            <div
              v-if="item.text ?? item.desc ?? item.description"
              class="preset-common-list__text"
            >
              {{ item.text ?? item.desc ?? item.description }}
            </div>
          </div>
          <span v-if="item.time" class="preset-common-list__time">
            {{ item.time }}
          </span>
        </div>
      </div>
      <div v-else class="preset-empty">未配置列表数据</div>
    </div>

    <!-- 数据视图表 -->
    <div v-else-if="kind === 'dataViewTable'" class="preset-data-view-table">
      <div v-if="cfg.title" class="preset-data-view-table__title">
        {{ cfg.title }}
      </div>
      <div
        v-if="viewColumns.length > 0"
        class="preset-data-view-table__scroll"
        :style="{ maxHeight: `${num(cfg.maxHeight, 260)}px` }"
      >
        <table
          class="preset-data-view-table__table"
          :class="{
            'is-bordered': cfg.bordered !== false,
            'is-striped': cfg.striped !== false,
          }"
        >
          <thead v-if="cfg.showHeader !== false">
            <tr>
              <th v-if="cfg.showIndex !== false" class="is-index">#</th>
              <th v-for="col in viewColumns" :key="col.prop">
                {{ col.label }}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(row, rowIndex) in viewRows" :key="rowIndex">
              <td v-if="cfg.showIndex !== false" class="is-index">
                {{ rowIndex + 1 }}
              </td>
              <td v-for="(col, colIndex) in viewColumns" :key="col.prop">
                {{ viewCell(row, col, colIndex) }}
              </td>
            </tr>
            <tr v-if="viewRows.length === 0">
              <td
                :colspan="
                  viewColumns.length + (cfg.showIndex !== false ? 1 : 0)
                "
                class="preset-data-view-table__empty"
              >
                暂无数据
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="preset-empty">未配置列定义与数据</div>
    </div>

    <!-- 透视表 -->
    <div v-else-if="kind === 'pivotTable'" class="preset-pivot-table">
      <div class="preset-pivot-table__title">
        {{ cfg.title || widget.label || '透视表' }}
      </div>
      <div
        v-if="pivotData.rowKeys.length > 0 && pivotData.columnKeys.length > 0"
        class="preset-pivot-table__scroll"
      >
        <table class="preset-pivot-table__table">
          <thead>
            <tr>
              <th>
                {{ cfg.rowField || '行' }} \ {{ cfg.columnField || '列' }}
              </th>
              <th v-for="col in pivotData.columnKeys" :key="col">
                {{ col }}
              </th>
              <th v-if="cfg.showTotal !== false" class="is-total">合计</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in pivotData.rowKeys" :key="row">
              <th>{{ row }}</th>
              <td v-for="col in pivotData.columnKeys" :key="col">
                {{ pivotCell(row, col) }}
              </td>
              <td v-if="cfg.showTotal !== false" class="is-total">
                {{ pivotRowTotal(row) }}
              </td>
            </tr>
          </tbody>
          <tfoot v-if="cfg.showTotal !== false">
            <tr>
              <th>合计</th>
              <td v-for="col in pivotData.columnKeys" :key="col">
                {{ pivotColumnTotal(col) }}
              </td>
              <td class="is-total">{{ pivotGrandTotal() }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <div v-else class="preset-empty">未配置可透视的数据</div>
    </div>

    <!-- 地图 -->
    <div v-else-if="kind === 'map'" class="preset-map">
      <div class="preset-map__head">
        <div class="preset-map__title">
          {{ cfg.title || widget.label || '位置信息' }}
        </div>
        <div v-if="cfg.address" class="preset-map__address">
          {{ cfg.address }}
        </div>
      </div>
      <div
        class="preset-map__body"
        :style="{ height: `${num(cfg.height, 220)}px` }"
      >
        <iframe
          v-if="mapEmbedUrl"
          :src="mapEmbedUrl"
          :title="cfg.title || '地图'"
          allowfullscreen
          class="preset-map__frame"
          :class="{ 'is-preview': preview }"
          loading="lazy"
        ></iframe>
        <div v-else class="preset-empty preset-map__empty">
          未配置有效的经纬度
        </div>
      </div>
      <div class="preset-map__foot">
        <span v-if="mapMeta.valid">
          经度 {{ mapMeta.lng }} · 纬度 {{ mapMeta.lat }}
        </span>
        <ElLink
          v-if="mapOpenUrl && !preview"
          :href="mapOpenUrl"
          :underline="false"
          rel="noopener noreferrer"
          target="_blank"
          type="primary"
        >
          在地图中打开
        </ElLink>
      </div>
    </div>

    <!-- 兜底：未知类型按文本展示 -->
    <ElInput
      v-else
      :model-value="model"
      :disabled="locked"
      :placeholder="placeholder"
      @update:model-value="(v: any) => (model = v)"
    />
  </div>
</template>

<style scoped>
.preset-widget {
  width: 100%;
}

.w-full {
  width: 100%;
}

.preset-color {
  display: flex;
  gap: 8px;
  align-items: center;
}

.preset-color__text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.preset-calendar {
  overflow: auto;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.preset-calendar :deep(.el-calendar__header) {
  padding: 8px 12px;
}

.preset-calendar :deep(.el-calendar__body) {
  padding: 0 8px 8px;
}

.preset-cal-day {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
  font-size: 13px;
  cursor: pointer;
  border-radius: 4px;
}

.preset-cal-day:hover {
  background: var(--el-fill-color-light);
}

.preset-cal-day.is-active {
  font-weight: 600;
  color: #fff;
  background: var(--el-color-primary);
}

.preset-cal-day.is-locked {
  cursor: default;
}

.preset-transfer {
  width: 100%;
}

.preset-transfer :deep(.el-transfer-panel) {
  flex: 1;
  min-width: 0;
}

.preset-transfer :deep(.el-transfer__buttons) {
  padding: 0 8px;
}

.preset-upload {
  width: 100%;
}

.preset-upload__value {
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  word-break: break-all;
}

.preset-upload__readonly {
  padding: 6px 10px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
}

.preset-badge-text {
  display: inline-block;
  padding: 2px 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
  background: var(--el-fill-color-light);
  border-radius: 4px;
}

.preset-statistic {
  padding: 8px 12px;
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}

.preset-statistic__title {
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.preset-statistic__value {
  display: flex;
  gap: 2px;
  align-items: baseline;
  font-variant-numeric: tabular-nums;
}

.preset-statistic__num {
  font-size: 24px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--el-text-color-primary);
}

.preset-statistic__affix {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.preset-progress-circle {
  display: flex;
  justify-content: center;
}

.preset-timeline {
  padding: 4px 8px;
}

.preset-steps {
  padding: 8px 4px;
  overflow-x: auto;
}

.preset-image-card {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.preset-image-card__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 140px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  background: var(--el-fill-color-light);
}

.preset-image-card__body {
  padding: 8px 10px 10px;
}

.preset-image-card__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.preset-image-card__desc {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.preset-carousel {
  overflow: hidden;
  border-radius: 6px;
}

.preset-carousel__img {
  width: 100%;
  height: 100%;
}

.preset-carousel__placeholder {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
}

.preset-carousel__caption {
  position: absolute;
  right: 0;
  bottom: 0;
  left: 0;
  padding: 4px 10px;
  font-size: 12px;
  color: #fff;
  text-align: center;
  background: rgb(0 0 0 / 45%);
}

.preset-video__player {
  display: block;
  width: 100%;
  background: #000;
  border-radius: 6px;
}

.preset-video__empty,
.preset-iframe__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  background: var(--el-fill-color-light);
  border: 1px dashed var(--el-border-color);
  border-radius: 6px;
}

.preset-iframe__frame {
  display: block;
  width: 100%;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.preset-iframe__frame.is-preview {
  pointer-events: none;
}

.preset-rich-text {
  font-size: 13px;
  line-height: 1.7;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.preset-rich-text :deep(img) {
  max-width: 100%;
}

.preset-qrcode {
  display: flex;
  justify-content: flex-start;
}

.preset-qrcode__img {
  display: block;
  background: #fff;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 4px;
}

.preset-barcode__svg {
  display: block;
  max-width: 100%;
}

.preset-data-card {
  display: flex;
  gap: 12px;
  align-items: center;
  padding: 12px 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-left: 4px solid var(--el-color-primary);
  border-radius: 6px;
}

.preset-data-card__icon {
  display: flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 42px;
  font-size: 20px;
  background: var(--el-fill-color-light);
  border-radius: 50%;
}

.preset-data-card__body {
  flex: 1;
  min-width: 0;
}

.preset-data-card__title {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.preset-data-card__value {
  display: flex;
  gap: 2px;
  align-items: baseline;
  margin-top: 2px;
  font-variant-numeric: tabular-nums;
}

.preset-data-card__num {
  font-size: 22px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--el-text-color-primary);
}

.preset-data-card__affix {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.preset-data-card__foot {
  display: flex;
  gap: 6px;
  align-items: center;
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.preset-data-card__desc {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.preset-data-card__trend {
  flex: none;
  font-size: 11px;
}

.preset-data-progress-card {
  padding: 12px 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.preset-data-progress-card__head {
  display: flex;
  gap: 8px;
  align-items: baseline;
  justify-content: space-between;
  margin-bottom: 10px;
}

.preset-data-progress-card__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.preset-data-progress-card__value {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.preset-data-progress-card__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.preset-data-progress-card__percent {
  font-weight: 600;
}

.preset-common-list {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.preset-common-list__head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.preset-common-list__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.preset-common-list__count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.preset-common-list__body {
  padding: 4px 12px;
  overflow-y: auto;
}

.preset-common-list__item {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 8px 0;
  border-bottom: 1px dashed var(--el-border-color-lighter);
}

.preset-common-list__item:last-child {
  border-bottom: none;
}

.preset-common-list__index {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  margin-top: 1px;
  font-size: 11px;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-radius: 50%;
}

.preset-common-list__main {
  flex: 1;
  min-width: 0;
}

.preset-common-list__item-title {
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
  white-space: nowrap;
}

.preset-common-list__text {
  margin-top: 3px;
  overflow: hidden;
  text-overflow: ellipsis;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.preset-common-list__time {
  flex: none;
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  white-space: nowrap;
}

.preset-data-view-table {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.preset-data-view-table__title,
.preset-pivot-table__title {
  padding: 10px 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.preset-data-view-table__scroll,
.preset-pivot-table__scroll {
  overflow: auto;
}

.preset-data-view-table__table,
.preset-pivot-table__table {
  width: 100%;
  font-size: 12px;
  color: var(--el-text-color-regular);
  border-collapse: collapse;
}

.preset-data-view-table__table th,
.preset-data-view-table__table td,
.preset-pivot-table__table th,
.preset-pivot-table__table td {
  padding: 7px 10px;
  text-align: left;
  white-space: nowrap;
}

.preset-data-view-table__table thead th,
.preset-pivot-table__table thead th {
  font-weight: 600;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-light);
}

.preset-data-view-table__table.is-bordered th,
.preset-data-view-table__table.is-bordered td {
  border: 1px solid var(--el-border-color-lighter);
}

.preset-data-view-table__table.is-striped tbody tr:nth-child(even) {
  background: var(--el-fill-color-lighter);
}

.preset-data-view-table__table .is-index,
.preset-pivot-table__table .is-total {
  text-align: center;
}

.preset-data-view-table__table .is-index {
  width: 40px;
  color: var(--el-text-color-secondary);
}

.preset-data-view-table__empty {
  padding: 18px 10px;
  color: var(--el-text-color-placeholder);
  text-align: center;
}

.preset-pivot-table {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.preset-pivot-table__table th,
.preset-pivot-table__table td {
  border: 1px solid var(--el-border-color-lighter);
}

.preset-pivot-table__table tbody th {
  font-weight: 500;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-lighter);
}

.preset-pivot-table__table .is-total {
  font-weight: 600;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-lighter);
}

.preset-pivot-table__table tfoot th,
.preset-pivot-table__table tfoot td {
  font-weight: 600;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-light);
}

.preset-map {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.preset-map__head {
  padding: 10px 12px 8px;
}

.preset-map__title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.preset-map__address {
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.preset-map__body {
  position: relative;
  background: var(--el-fill-color-light);
  border-top: 1px solid var(--el-border-color-lighter);
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.preset-map__frame {
  display: block;
  width: 100%;
  height: 100%;
  border: 0;
}

.preset-map__frame.is-preview {
  pointer-events: none;
}

.preset-map__empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  border: none;
  border-radius: 0;
}

.preset-map__foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.preset-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 8px;
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  background: var(--el-fill-color-lighter);
  border-radius: 4px;
}
</style>
