/**
 * 在线表单预置组件（对照橙单组件体系分阶段补齐）。
 * - 输入类：在编辑/查询中作为字段控件参与取值、校验与提交；
 * - 展示类：不绑定字段，仅作展示与排版（NON_FIELD_KINDS）；
 * - 折叠面板：容器，children 为面板节点。
 * 渲染统一由 PresetWidget 承载，属性面板由 PresetPropsEditor 按 schema 生成。
 */

export type PresetInputKind =
  | 'calendar'
  | 'cascader'
  | 'colorPicker'
  | 'inputSelect'
  | 'radioButtonGroup'
  | 'rate'
  | 'richEditor'
  | 'signature'
  | 'slider'
  | 'stepper'
  | 'timePicker'
  | 'timeSelect'
  | 'transfer'
  | 'tree'
  | 'upload';

export type PresetDisplayKind =
  | 'badge'
  | 'barcode'
  | 'carousel'
  | 'commonList'
  | 'dataCard'
  | 'dataProgressCard'
  | 'dataViewTable'
  | 'iframe'
  | 'imageCard'
  | 'link'
  | 'map'
  | 'pivotTable'
  | 'progressBar'
  | 'progressCircle'
  | 'qrcode'
  | 'richText'
  | 'statistic'
  | 'steps'
  | 'tag'
  | 'timeline'
  | 'video';

export type PresetContainerKind = 'collapse';

export type PresetKind =
  | PresetContainerKind
  | PresetDisplayKind
  | PresetInputKind;

export const PRESET_INPUT_KINDS: PresetInputKind[] = [
  'cascader',
  'tree',
  'inputSelect',
  'slider',
  'colorPicker',
  'radioButtonGroup',
  'rate',
  'stepper',
  'timePicker',
  'timeSelect',
  'calendar',
  'transfer',
  'upload',
  'richEditor',
  'signature',
];

export const PRESET_DISPLAY_KINDS: PresetDisplayKind[] = [
  'tag',
  'badge',
  'statistic',
  'progressBar',
  'progressCircle',
  'link',
  'timeline',
  'steps',
  'imageCard',
  'carousel',
  'video',
  'iframe',
  'richText',
  'qrcode',
  'barcode',
  'dataCard',
  'dataProgressCard',
  'commonList',
  'dataViewTable',
  'pivotTable',
  'map',
];

export const PRESET_CONTAINER_KINDS: PresetContainerKind[] = ['collapse'];

const PRESET_KIND_SET = new Set<string>([
  ...PRESET_INPUT_KINDS,
  ...PRESET_DISPLAY_KINDS,
  ...PRESET_CONTAINER_KINDS,
]);

const PRESET_DISPLAY_SET = new Set<string>(PRESET_DISPLAY_KINDS);

export function isPresetKind(kind?: string): kind is PresetKind {
  return !!kind && PRESET_KIND_SET.has(kind);
}

export function isPresetDisplayKind(kind?: string): boolean {
  return !!kind && PRESET_DISPLAY_SET.has(kind);
}

export type PresetFieldType =
  | 'color'
  | 'json'
  | 'number'
  | 'select'
  | 'switch'
  | 'text'
  | 'textarea';

export interface PresetFieldDef {
  choices?: Array<{ label: string; value: any }>;
  key: string;
  label: string;
  max?: number;
  min?: number;
  placeholder?: string;
  rows?: number;
  step?: number;
  tip?: string;
  type: PresetFieldType;
}

export interface PresetDefinition {
  category: 'container' | 'display' | 'input';
  defaults: () => Record<string, any>;
  fields: PresetFieldDef[];
  span: number;
}

const COLOR_TYPE_CHOICES = [
  { label: '主要', value: 'primary' },
  { label: '成功', value: 'success' },
  { label: '信息', value: 'info' },
  { label: '警告', value: 'warning' },
  { label: '危险', value: 'danger' },
];

const COLOR_TYPE_WITH_DEFAULT = [
  { label: '默认', value: 'default' },
  ...COLOR_TYPE_CHOICES,
];

const SIZE_CHOICES = [
  { label: '小', value: 'small' },
  { label: '默认', value: 'default' },
  { label: '大', value: 'large' },
];

export const PRESET_DEFINITIONS: Record<PresetKind, PresetDefinition> = {
  // ---------------- 输入类 ----------------
  cascader: {
    category: 'input',
    span: 12,
    defaults: () => ({
      multiple: false,
      checkStrictly: true,
      filterable: true,
      separator: ' / ',
    }),
    fields: [
      { key: 'multiple', label: '允许多选', type: 'switch' },
      { key: 'checkStrictly', label: '可选择任意层级', type: 'switch' },
      { key: 'filterable', label: '可搜索', type: 'switch' },
      { key: 'separator', label: '路径分隔符', type: 'text' },
    ],
  },
  tree: {
    category: 'input',
    span: 12,
    defaults: () => ({
      multiple: false,
      checkStrictly: true,
      filterable: true,
    }),
    fields: [
      { key: 'multiple', label: '允许多选', type: 'switch' },
      { key: 'checkStrictly', label: '可选择父节点', type: 'switch' },
      { key: 'filterable', label: '可搜索', type: 'switch' },
    ],
  },
  inputSelect: {
    category: 'input',
    span: 12,
    defaults: () => ({ multiple: false }),
    fields: [{ key: 'multiple', label: '允许多选', type: 'switch' }],
  },
  slider: {
    category: 'input',
    span: 12,
    defaults: () => ({
      min: 0,
      max: 100,
      step: 1,
      showInput: false,
      showStops: false,
    }),
    fields: [
      { key: 'min', label: '最小值', type: 'number', step: 1 },
      { key: 'max', label: '最大值', type: 'number', step: 1 },
      { key: 'step', label: '步长', type: 'number', min: 1, step: 1 },
      { key: 'showInput', label: '显示输入框', type: 'switch' },
      { key: 'showStops', label: '显示间断点', type: 'switch' },
    ],
  },
  colorPicker: {
    category: 'input',
    span: 8,
    defaults: () => ({ showAlpha: true, colorFormat: 'hex' }),
    fields: [
      { key: 'showAlpha', label: '支持透明度', type: 'switch' },
      {
        key: 'colorFormat',
        label: '输出格式',
        type: 'select',
        choices: [
          { label: 'HEX', value: 'hex' },
          { label: 'RGB', value: 'rgb' },
          { label: 'HSL', value: 'hsl' },
        ],
      },
    ],
  },
  radioButtonGroup: {
    category: 'input',
    span: 12,
    defaults: () => ({ size: 'default' }),
    fields: [
      { key: 'size', label: '按钮尺寸', type: 'select', choices: SIZE_CHOICES },
    ],
  },
  rate: {
    category: 'input',
    span: 12,
    defaults: () => ({
      count: 5,
      allowHalf: false,
      showScore: false,
      showText: false,
    }),
    fields: [
      {
        key: 'count',
        label: '星星数量',
        type: 'number',
        min: 1,
        max: 10,
        step: 1,
      },
      { key: 'allowHalf', label: '允许半星', type: 'switch' },
      { key: 'showScore', label: '显示分值', type: 'switch' },
      { key: 'showText', label: '显示辅助文字', type: 'switch' },
    ],
  },
  stepper: {
    category: 'input',
    span: 8,
    defaults: () => ({
      min: 0,
      max: 9999,
      step: 1,
      controls: true,
      stepStrictly: false,
    }),
    fields: [
      { key: 'min', label: '最小值', type: 'number', step: 1 },
      { key: 'max', label: '最大值', type: 'number', step: 1 },
      { key: 'step', label: '步长', type: 'number', min: 1, step: 1 },
      { key: 'controls', label: '显示加减按钮', type: 'switch' },
      { key: 'stepStrictly', label: '只能输入步长倍数', type: 'switch' },
    ],
  },
  timePicker: {
    category: 'input',
    span: 8,
    defaults: () => ({
      format: 'HH:mm:ss',
      valueFormat: 'HH:mm:ss',
      clearable: true,
    }),
    fields: [
      {
        key: 'format',
        label: '展示格式',
        type: 'text',
        placeholder: 'HH:mm:ss',
      },
      {
        key: 'valueFormat',
        label: '取值格式',
        type: 'text',
        placeholder: 'HH:mm:ss',
      },
      { key: 'clearable', label: '可清空', type: 'switch' },
    ],
  },
  timeSelect: {
    category: 'input',
    span: 8,
    defaults: () => ({
      start: '09:00',
      end: '18:00',
      step: '00:30',
      clearable: true,
    }),
    fields: [
      { key: 'start', label: '开始时间', type: 'text', placeholder: '09:00' },
      { key: 'end', label: '结束时间', type: 'text', placeholder: '18:00' },
      { key: 'step', label: '间隔步长', type: 'text', placeholder: '00:30' },
      { key: 'clearable', label: '可清空', type: 'switch' },
    ],
  },
  calendar: {
    category: 'input',
    span: 12,
    defaults: () => ({}),
    fields: [],
  },
  transfer: {
    category: 'input',
    span: 24,
    defaults: () => ({ filterable: false }),
    fields: [{ key: 'filterable', label: '可搜索', type: 'switch' }],
  },
  upload: {
    category: 'input',
    span: 12,
    defaults: () => ({
      action: '',
      accept: '',
      limit: 5,
      listType: 'text',
    }),
    fields: [
      {
        key: 'action',
        label: '上传接口地址',
        type: 'text',
        placeholder: '留空仅本地选择文件',
        tip: '配置地址后自动上传，返回结果取 url/data 字段；留空时记录文件名。',
      },
      {
        key: 'accept',
        label: '允许类型',
        type: 'text',
        placeholder: '.pdf,.docx,image/*',
      },
      {
        key: 'limit',
        label: '最多文件数',
        type: 'number',
        min: 0,
        max: 50,
        step: 1,
      },
      {
        key: 'listType',
        label: '列表样式',
        type: 'select',
        choices: [
          { label: '文本列表', value: 'text' },
          { label: '图片列表', value: 'picture' },
          { label: '图片卡片', value: 'picture-card' },
        ],
      },
    ],
  },
  richEditor: {
    category: 'input',
    span: 24,
    defaults: () => ({ height: 180, placeholder: '请输入内容' }),
    fields: [
      {
        key: 'height',
        label: '编辑区高度（px）',
        type: 'number',
        min: 80,
        max: 800,
        step: 10,
      },
      { key: 'placeholder', label: '占位提示', type: 'text' },
    ],
  },
  signature: {
    category: 'input',
    span: 12,
    defaults: () => ({
      height: 140,
      penColor: '#303133',
      backgroundColor: '#ffffff',
    }),
    fields: [
      {
        key: 'height',
        label: '画布高度（px）',
        type: 'number',
        min: 80,
        max: 400,
        step: 10,
      },
      { key: 'penColor', label: '画笔颜色', type: 'color' },
      { key: 'backgroundColor', label: '背景色', type: 'color' },
    ],
  },
  // ---------------- 容器类 ----------------
  collapse: {
    category: 'container',
    span: 24,
    defaults: () => ({ accordion: false }),
    fields: [{ key: 'accordion', label: '手风琴模式', type: 'switch' }],
  },
  // ---------------- 展示类 ----------------
  tag: {
    category: 'display',
    span: 8,
    defaults: () => ({
      text: '标签',
      type: 'primary',
      effect: 'light',
      round: true,
      size: 'default',
    }),
    fields: [
      { key: 'text', label: '标签文案', type: 'text' },
      {
        key: 'type',
        label: '颜色类型',
        type: 'select',
        choices: COLOR_TYPE_CHOICES,
      },
      {
        key: 'effect',
        label: '主题',
        type: 'select',
        choices: [
          { label: '浅色', value: 'light' },
          { label: '深色', value: 'dark' },
          { label: '朴素', value: 'plain' },
        ],
      },
      { key: 'size', label: '尺寸', type: 'select', choices: SIZE_CHOICES },
      { key: 'round', label: '圆角', type: 'switch' },
    ],
  },
  badge: {
    category: 'display',
    span: 8,
    defaults: () => ({
      text: '消息',
      value: '12',
      max: 99,
      type: 'danger',
      isDot: false,
      hidden: false,
    }),
    fields: [
      { key: 'text', label: '锚点文案', type: 'text' },
      { key: 'value', label: '徽标值', type: 'text' },
      { key: 'max', label: '最大值', type: 'number', min: 1, step: 1 },
      {
        key: 'type',
        label: '颜色类型',
        type: 'select',
        choices: COLOR_TYPE_CHOICES,
      },
      { key: 'isDot', label: '小红点模式', type: 'switch' },
      { key: 'hidden', label: '隐藏徽标', type: 'switch' },
    ],
  },
  statistic: {
    category: 'display',
    span: 8,
    defaults: () => ({
      title: '统计数值',
      value: '1280',
      prefix: '',
      suffix: '',
      precision: 0,
      separator: true,
    }),
    fields: [
      { key: 'title', label: '标题', type: 'text' },
      { key: 'value', label: '数值', type: 'text' },
      { key: 'prefix', label: '前缀', type: 'text', placeholder: '¥' },
      { key: 'suffix', label: '后缀', type: 'text', placeholder: '件' },
      {
        key: 'precision',
        label: '小数位数',
        type: 'number',
        min: 0,
        max: 6,
        step: 1,
      },
      { key: 'separator', label: '千分位分隔', type: 'switch' },
    ],
  },
  progressBar: {
    category: 'display',
    span: 12,
    defaults: () => ({
      percent: 60,
      color: '#409eff',
      strokeWidth: 10,
      showText: true,
    }),
    fields: [
      {
        key: 'percent',
        label: '进度（%）',
        type: 'number',
        min: 0,
        max: 100,
        step: 1,
      },
      { key: 'color', label: '进度条颜色', type: 'color' },
      {
        key: 'strokeWidth',
        label: '线宽（px）',
        type: 'number',
        min: 2,
        max: 30,
        step: 1,
      },
      { key: 'showText', label: '显示百分比文字', type: 'switch' },
    ],
  },
  progressCircle: {
    category: 'display',
    span: 8,
    defaults: () => ({
      percent: 60,
      color: '#409eff',
      width: 110,
      strokeWidth: 8,
      showText: true,
    }),
    fields: [
      {
        key: 'percent',
        label: '进度（%）',
        type: 'number',
        min: 0,
        max: 100,
        step: 1,
      },
      { key: 'color', label: '进度颜色', type: 'color' },
      {
        key: 'width',
        label: '尺寸（px）',
        type: 'number',
        min: 60,
        max: 240,
        step: 10,
      },
      {
        key: 'strokeWidth',
        label: '线宽（px）',
        type: 'number',
        min: 2,
        max: 30,
        step: 1,
      },
      { key: 'showText', label: '显示百分比文字', type: 'switch' },
    ],
  },
  link: {
    category: 'display',
    span: 8,
    defaults: () => ({
      text: '超链接',
      href: '',
      type: 'primary',
      underline: true,
    }),
    fields: [
      { key: 'text', label: '链接文字', type: 'text' },
      {
        key: 'href',
        label: '跳转地址',
        type: 'text',
        placeholder: 'https://...',
      },
      {
        key: 'type',
        label: '链接类型',
        type: 'select',
        choices: COLOR_TYPE_WITH_DEFAULT,
      },
      { key: 'underline', label: '显示下划线', type: 'switch' },
    ],
  },
  timeline: {
    category: 'display',
    span: 24,
    defaults: () => ({
      items: [
        { content: '提交申请', timestamp: '2026-01-01 09:00' },
        { content: '部门审核', timestamp: '2026-01-01 14:30', type: 'primary' },
        { content: '流程完成', timestamp: '2026-01-02 10:00', type: 'success' },
      ],
    }),
    fields: [
      {
        key: 'items',
        label: '时间线节点（JSON 数组）',
        type: 'json',
        rows: 6,
        placeholder:
          '[{"content":"提交申请","timestamp":"2026-01-01 09:00","type":"primary"}]',
        tip: '每个节点支持 content、timestamp、type（primary/success/warning/danger/info）、hollow。',
      },
    ],
  },
  steps: {
    category: 'display',
    span: 24,
    defaults: () => ({
      active: 1,
      direction: 'horizontal',
      alignCenter: true,
      items: [
        { title: '步骤一', description: '填写信息' },
        { title: '步骤二', description: '审核确认' },
        { title: '步骤三', description: '完成' },
      ],
    }),
    fields: [
      {
        key: 'active',
        label: '当前步骤（从 0 开始）',
        type: 'number',
        min: 0,
        max: 20,
        step: 1,
      },
      {
        key: 'direction',
        label: '排列方向',
        type: 'select',
        choices: [
          { label: '水平', value: 'horizontal' },
          { label: '垂直', value: 'vertical' },
        ],
      },
      { key: 'alignCenter', label: '标题居中', type: 'switch' },
      {
        key: 'items',
        label: '步骤项（JSON 数组）',
        type: 'json',
        rows: 6,
        placeholder: '[{"title":"步骤一","description":"填写信息"}]',
      },
    ],
  },
  imageCard: {
    category: 'display',
    span: 8,
    defaults: () => ({
      url: '',
      title: '图片卡片',
      description: '在这里填写图片说明',
      width: '100%',
      round: 8,
    }),
    fields: [
      {
        key: 'url',
        label: '图片地址',
        type: 'text',
        placeholder: 'https://...',
      },
      { key: 'title', label: '卡片标题', type: 'text' },
      { key: 'description', label: '卡片描述', type: 'textarea', rows: 2 },
      {
        key: 'width',
        label: '图片宽度',
        type: 'text',
        placeholder: '100% / 240px',
      },
      {
        key: 'round',
        label: '图片圆角（px）',
        type: 'number',
        min: 0,
        max: 48,
        step: 2,
      },
    ],
  },
  carousel: {
    category: 'display',
    span: 24,
    defaults: () => ({
      height: 200,
      interval: 3000,
      autoplay: true,
      items: [
        { url: '', title: '轮播图 1' },
        { url: '', title: '轮播图 2' },
        { url: '', title: '轮播图 3' },
      ],
    }),
    fields: [
      {
        key: 'height',
        label: '轮播高度（px）',
        type: 'number',
        min: 80,
        max: 800,
        step: 10,
      },
      {
        key: 'interval',
        label: '自动切换间隔（ms）',
        type: 'number',
        min: 500,
        max: 20_000,
        step: 500,
      },
      { key: 'autoplay', label: '自动播放', type: 'switch' },
      {
        key: 'items',
        label: '轮播项（JSON 数组）',
        type: 'json',
        rows: 5,
        placeholder: '[{"url":"https://...","title":"轮播图 1"}]',
      },
    ],
  },
  video: {
    category: 'display',
    span: 24,
    defaults: () => ({
      url: '',
      poster: '',
      height: 220,
      controls: true,
      autoplay: false,
      loop: false,
      muted: false,
    }),
    fields: [
      {
        key: 'url',
        label: '视频地址',
        type: 'text',
        placeholder: 'https://.../demo.mp4',
      },
      {
        key: 'poster',
        label: '封面图地址',
        type: 'text',
        placeholder: 'https://...',
      },
      {
        key: 'height',
        label: '高度（px）',
        type: 'number',
        min: 120,
        max: 800,
        step: 10,
      },
      { key: 'controls', label: '显示控制条', type: 'switch' },
      { key: 'autoplay', label: '自动播放', type: 'switch' },
      { key: 'loop', label: '循环播放', type: 'switch' },
      { key: 'muted', label: '静音播放', type: 'switch' },
    ],
  },
  iframe: {
    category: 'display',
    span: 24,
    defaults: () => ({ src: '', height: 320 }),
    fields: [
      {
        key: 'src',
        label: '嵌入地址',
        type: 'text',
        placeholder: 'https://...',
      },
      {
        key: 'height',
        label: '高度（px）',
        type: 'number',
        min: 100,
        max: 1200,
        step: 20,
      },
    ],
  },
  richText: {
    category: 'display',
    span: 24,
    defaults: () => ({ html: '<p>富文本内容展示</p>' }),
    fields: [
      {
        key: 'html',
        label: '富文本内容（HTML）',
        type: 'textarea',
        rows: 5,
        placeholder: '<p>请输入富文本内容</p>',
      },
    ],
  },
  qrcode: {
    category: 'display',
    span: 8,
    defaults: () => ({
      text: 'https://vben.pro',
      width: 140,
      margin: 1,
      dark: '#000000',
      light: '#ffffff',
    }),
    fields: [
      { key: 'text', label: '二维码内容', type: 'text' },
      {
        key: 'width',
        label: '尺寸（px）',
        type: 'number',
        min: 40,
        max: 400,
        step: 10,
      },
      {
        key: 'margin',
        label: '白边（模块数）',
        type: 'number',
        min: 0,
        max: 8,
        step: 1,
      },
      { key: 'dark', label: '前景色', type: 'color' },
      { key: 'light', label: '背景色', type: 'color' },
    ],
  },
  barcode: {
    category: 'display',
    span: 12,
    defaults: () => ({
      text: '6901234567892',
      format: 'CODE128',
      width: 2,
      height: 60,
      displayValue: true,
    }),
    fields: [
      { key: 'text', label: '条码内容', type: 'text' },
      {
        key: 'format',
        label: '条码格式',
        type: 'select',
        choices: [
          { label: 'CODE128', value: 'CODE128' },
          { label: 'EAN13', value: 'EAN13' },
          { label: 'EAN8', value: 'EAN8' },
          { label: 'CODE39', value: 'CODE39' },
          { label: 'UPC', value: 'UPC' },
          { label: 'ITF14', value: 'ITF14' },
        ],
      },
      { key: 'width', label: '条宽', type: 'number', min: 1, max: 6, step: 1 },
      {
        key: 'height',
        label: '条高（px）',
        type: 'number',
        min: 20,
        max: 200,
        step: 10,
      },
      { key: 'displayValue', label: '显示条码文字', type: 'switch' },
    ],
  },
  dataCard: {
    category: 'display',
    span: 8,
    defaults: () => ({
      title: '累计销售额',
      value: '128,000',
      prefix: '¥',
      suffix: '',
      desc: '较上月增长 12%',
      trend: 'up',
      icon: '📊',
      color: '#409eff',
    }),
    fields: [
      { key: 'title', label: '卡片标题', type: 'text' },
      { key: 'value', label: '指标数值', type: 'text' },
      { key: 'prefix', label: '前缀', type: 'text', placeholder: '¥' },
      { key: 'suffix', label: '后缀', type: 'text', placeholder: '元' },
      { key: 'desc', label: '说明文字', type: 'text' },
      {
        key: 'trend',
        label: '趋势标记',
        type: 'select',
        choices: [
          { label: '不显示', value: 'none' },
          { label: '上升', value: 'up' },
          { label: '下降', value: 'down' },
          { label: '持平', value: 'flat' },
        ],
      },
      { key: 'icon', label: '图标（emoji/字符）', type: 'text' },
      { key: 'color', label: '主题色', type: 'color' },
    ],
  },
  dataProgressCard: {
    category: 'display',
    span: 8,
    defaults: () => ({
      title: '目标完成率',
      value: '680 / 1000',
      percent: 68,
      desc: '剩余 320 未完成',
      color: '#409eff',
    }),
    fields: [
      { key: 'title', label: '卡片标题', type: 'text' },
      { key: 'value', label: '指标数值', type: 'text' },
      {
        key: 'percent',
        label: '进度（%）',
        type: 'number',
        min: 0,
        max: 100,
        step: 1,
      },
      { key: 'desc', label: '说明文字', type: 'text' },
      { key: 'color', label: '进度颜色', type: 'color' },
    ],
  },
  commonList: {
    category: 'display',
    span: 12,
    defaults: () => ({
      title: '通用列表',
      height: 280,
      showIndex: true,
      items: [
        {
          title: '待办事项一',
          text: '请在本周内完成合同用印审批',
          time: '2026-01-02 09:00',
        },
        {
          title: '待办事项二',
          text: '客户回访记录已更新，请及时查看',
          time: '2026-01-01 15:30',
        },
        {
          title: '系统通知',
          text: '表单模板已发布新版本',
          time: '2025-12-30 10:20',
        },
      ],
    }),
    fields: [
      { key: 'title', label: '列表标题', type: 'text' },
      {
        key: 'height',
        label: '列表高度（px）',
        type: 'number',
        min: 120,
        max: 800,
        step: 10,
      },
      { key: 'showIndex', label: '显示序号', type: 'switch' },
      {
        key: 'items',
        label: '列表项（JSON 数组）',
        type: 'json',
        rows: 6,
        placeholder:
          '[{"title":"标题","text":"内容","time":"2026-01-01 09:00"}]',
        tip: '每项支持 title、text、time 字段。',
      },
    ],
  },
  dataViewTable: {
    category: 'display',
    span: 24,
    defaults: () => ({
      title: '数据明细',
      maxHeight: 260,
      bordered: true,
      striped: true,
      showHeader: true,
      showIndex: true,
      columns: [
        { prop: 'name', label: '名称' },
        { prop: 'type', label: '类型' },
        { prop: 'status', label: '状态' },
        { prop: 'amount', label: '金额' },
      ],
      rows: [
        { name: '项目 A', type: '合同', status: '已完成', amount: 120_000 },
        { name: '项目 B', type: '采购', status: '进行中', amount: 86_000 },
        { name: '项目 C', type: '服务', status: '待审核', amount: 45_000 },
      ],
    }),
    fields: [
      { key: 'title', label: '表格标题', type: 'text' },
      {
        key: 'maxHeight',
        label: '最大高度（px）',
        type: 'number',
        min: 120,
        max: 1000,
        step: 20,
      },
      { key: 'bordered', label: '显示边框', type: 'switch' },
      { key: 'striped', label: '斑马纹', type: 'switch' },
      { key: 'showHeader', label: '显示表头', type: 'switch' },
      { key: 'showIndex', label: '显示序号列', type: 'switch' },
      {
        key: 'columns',
        label: '列定义（JSON 数组）',
        type: 'json',
        rows: 5,
        placeholder: '[{"prop":"name","label":"名称"}]',
        tip: '每项支持 prop（字段名）与 label（表头）；留空时按首行数据自动生成列。',
      },
      {
        key: 'rows',
        label: '数据行（JSON 数组）',
        type: 'json',
        rows: 6,
        placeholder: '[{"name":"项目 A","amount":120000}]',
        tip: '每行一条对象记录，键名与列 prop 对应。',
      },
    ],
  },
  pivotTable: {
    category: 'display',
    span: 24,
    defaults: () => ({
      title: '透视表',
      rowField: 'region',
      columnField: 'product',
      valueField: 'amount',
      agg: 'sum',
      showTotal: true,
      rows: [
        { region: '华东', product: '手机', amount: 120 },
        { region: '华东', product: '平板', amount: 80 },
        { region: '华北', product: '手机', amount: 95 },
        { region: '华北', product: '平板', amount: 60 },
        { region: '华南', product: '手机', amount: 110 },
        { region: '华南', product: '平板', amount: 70 },
      ],
    }),
    fields: [
      { key: 'title', label: '报表标题', type: 'text' },
      {
        key: 'rowField',
        label: '行维度字段',
        type: 'text',
        placeholder: 'region',
      },
      {
        key: 'columnField',
        label: '列维度字段',
        type: 'text',
        placeholder: 'product',
      },
      {
        key: 'valueField',
        label: '指标字段',
        type: 'text',
        placeholder: 'amount',
      },
      {
        key: 'agg',
        label: '聚合方式',
        type: 'select',
        choices: [
          { label: '求和', value: 'sum' },
          { label: '平均', value: 'avg' },
          { label: '计数', value: 'count' },
        ],
      },
      { key: 'showTotal', label: '显示合计行/列', type: 'switch' },
      {
        key: 'rows',
        label: '明细数据（JSON 数组）',
        type: 'json',
        rows: 6,
        placeholder: '[{"region":"华东","product":"手机","amount":120}]',
        tip: '每行一条明细记录，按行维度、列维度交叉聚合指标字段。',
      },
    ],
  },
  map: {
    category: 'display',
    span: 12,
    defaults: () => ({
      title: '位置信息',
      address: '重庆市渝中区解放碑',
      longitude: 106.5836,
      latitude: 29.5581,
      zoom: 15,
      height: 220,
      embedUrl: '',
    }),
    fields: [
      { key: 'title', label: '标题', type: 'text' },
      { key: 'address', label: '地址说明', type: 'text' },
      { key: 'longitude', label: '经度', type: 'number', step: 0.0001 },
      { key: 'latitude', label: '纬度', type: 'number', step: 0.0001 },
      {
        key: 'zoom',
        label: '缩放级别（3-19）',
        type: 'number',
        min: 3,
        max: 19,
        step: 1,
      },
      {
        key: 'height',
        label: '地图高度（px）',
        type: 'number',
        min: 120,
        max: 800,
        step: 10,
      },
      {
        key: 'embedUrl',
        label: '自定义地图嵌入地址',
        type: 'text',
        placeholder: '留空使用 OpenStreetMap 嵌入',
        tip: '可填写自有地图服务嵌入地址；留空时按经纬度生成 OpenStreetMap 预览。',
      },
    ],
  },
};

/** 富文本基础清洗：移除 script 标签、行内事件属性与 javascript: 协议。 */
export function sanitizeRichHtml(input: any): string {
  return String(input ?? '')
    .replaceAll(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replaceAll(/\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replaceAll(/javascript:/gi, '');
}

export const PRESET_TREE_OPTIONS = [
  {
    label: '华东',
    value: 'east',
    children: [
      { label: '上海', value: 'shanghai' },
      { label: '浙江', value: 'zhejiang' },
    ],
  },
  {
    label: '西南',
    value: 'west',
    children: [
      { label: '重庆', value: 'chongqing' },
      { label: '四川', value: 'sichuan' },
    ],
  },
];

export const PRESET_FLAT_OPTIONS = [
  { label: '选项一', value: 'option1' },
  { label: '选项二', value: 'option2' },
  { label: '选项三', value: 'option3' },
];

/** 需要选项数据的预置输入控件：从组件面板新增时带一份可操作的演示选项。 */
export function defaultPresetOptions(
  kind: string,
): Array<{ label: string; value: any; [key: string]: any }> {
  if (kind === 'cascader' || kind === 'tree') {
    return JSON.parse(JSON.stringify(PRESET_TREE_OPTIONS));
  }
  if (
    kind === 'inputSelect' ||
    kind === 'radioButtonGroup' ||
    kind === 'transfer'
  ) {
    return JSON.parse(JSON.stringify(PRESET_FLAT_OPTIONS));
  }
  return [];
}

/** 默认属性（深拷贝，避免多个控件共享同一数组/对象引用）。 */
export function defaultPresetProps(kind: PresetKind): Record<string, any> {
  const def = PRESET_DEFINITIONS[kind];
  return def ? JSON.parse(JSON.stringify(def.defaults())) : {};
}

/** 补齐预置组件缺省属性；已有属性优先保留。 */
export function withPresetDefaults(
  kind: string,
  raw?: Record<string, any>,
): Record<string, any> {
  if (!isPresetKind(kind)) return raw || {};
  return { ...defaultPresetProps(kind), ...raw };
}

export function presetDefaultSpan(kind: string): number {
  return isPresetKind(kind) ? PRESET_DEFINITIONS[kind].span : 12;
}

export function presetFields(kind?: string): PresetFieldDef[] {
  return kind && isPresetKind(kind) ? PRESET_DEFINITIONS[kind].fields : [];
}

export function hasPresetFields(kind?: string): boolean {
  return presetFields(kind).length > 0;
}

export interface TreeOption {
  [key: string]: any;
  children?: TreeOption[];
  disabled?: boolean;
  label: string;
  value: any;
}

/**
 * 选项转树：已带 children 的层级数据原样返回；扁平数据按 parentValue 组装（字典树）。
 */
export function buildTreeOptions(options?: any[]): TreeOption[] {
  const list = Array.isArray(options) ? options : [];
  if (list.length === 0) return [];
  if (
    list.some(
      (item) => Array.isArray(item?.children) && item.children.length > 0,
    )
  ) {
    return list.map((item) => ({
      label: String(item.label ?? item.value ?? ''),
      value: item.value,
      disabled: Boolean(item.disabled),
      ...(Array.isArray(item.children) && item.children.length > 0
        ? { children: buildTreeOptions(item.children) }
        : {}),
    }));
  }
  const nodes = new Map<
    string,
    TreeOption & { children: TreeOption[]; parentValue?: any }
  >();
  list.forEach((item) => {
    const key = String(item?.value);
    nodes.set(key, {
      label: String(item?.label ?? item?.value ?? ''),
      value: item?.value,
      disabled: Boolean(item?.disabled),
      parentValue: item?.parentValue,
      children: [],
    });
  });
  const roots: TreeOption[] = [];
  nodes.forEach((node) => {
    const parentKey =
      node.parentValue === undefined ||
      node.parentValue === null ||
      node.parentValue === '' ||
      node.parentValue === 0 ||
      node.parentValue === '0'
        ? ''
        : String(node.parentValue);
    const parent = parentKey ? nodes.get(parentKey) : undefined;
    if (parent && parent !== node) parent.children.push(node);
    else roots.push(node);
  });
  const normalize = (node: TreeOption & { parentValue?: any }): TreeOption => {
    const { parentValue: _parentValue, ...rest } = node;
    const children =
      Array.isArray(node.children) && node.children.length > 0
        ? node.children.map((child) => normalize(child as any))
        : undefined;
    return { ...rest, ...(children ? { children } : {}) };
  };
  return roots.map((root) => normalize(root as any));
}
