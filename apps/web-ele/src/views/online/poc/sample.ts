/**
 * PoC 演示数据：一段贴近 lunar 现有 widgetJson 结构的样例。
 * 左侧文本域可直接编辑 JSON，中间由适配器转成 form-create 规则渲染。
 */
import type { FormFieldModel } from '#/api/online/types';

/** 演示字典：dictCode → 选项（对应后端 render.dicts） */
export const pocSampleDicts: Record<
  string,
  Array<{ label: string; value: number | string }>
> = {
  order_status: [
    { label: '待处理', value: 'PENDING' },
    { label: '处理中', value: 'DOING' },
    { label: '已完成', value: 'DONE' },
    { label: '已关闭', value: 'CLOSED' },
  ],
  priority: [
    { label: '普通', value: 1 },
    { label: '紧急', value: 2 },
    { label: '特急', value: 3 },
  ],
};

/** 样例控件清单：覆盖 input/textarea/number/select/dictSelect/radio/checkbox/switch/date/datetime/dateRange/rate/slider/分组标题/说明文字 */
export const pocSampleFields: FormFieldModel[] = [
  {
    fieldKey: 'title',
    column: 'title',
    label: '标题',
    widgetType: 'input',
    required: true,
    placeholder: '请输入标题',
    defaultValue: '',
    props: {},
    events: [],
  },
  {
    fieldKey: 'owner',
    column: 'owner',
    label: '负责人',
    widgetType: 'userSelect',
    placeholder: '人员选择（PoC 降级为输入框）',
    props: {},
    events: [],
  },
  {
    fieldKey: 'remark',
    column: 'remark',
    label: '备注',
    widgetType: 'textarea',
    placeholder: '请输入备注说明',
    props: { autosize: { minRows: 2, maxRows: 4 } },
    events: [],
  },
  {
    fieldKey: 'amount',
    column: 'amount',
    label: '金额',
    widgetType: 'number',
    required: true,
    placeholder: '请输入金额',
    props: { controls: false },
    events: [],
  },
  {
    fieldKey: 'status',
    column: 'status',
    label: '状态',
    widgetType: 'dictSelect',
    dictCode: 'order_status',
    placeholder: '请选择状态',
    events: [
      {
        eventType: 'change',
        enabled: true,
        // 示例：脚本字符串沿用现有事件模型，运行期在受控作用域执行
        script: `if (value === 'CLOSED') { message('已关闭不可再编辑'); }`,
      },
    ],
  },
  {
    fieldKey: 'priority',
    column: 'priority',
    label: '优先级',
    widgetType: 'radio',
    dictCode: 'priority',
    events: [],
  },
  {
    fieldKey: 'tags',
    column: 'tags',
    label: '标签',
    widgetType: 'checkbox',
    options: [
      { label: '售前', value: 'PRE' },
      { label: '售后', value: 'AFTER' },
      { label: '内部', value: 'INNER' },
    ],
    events: [],
  },
  {
    fieldKey: 'notify',
    column: 'notify',
    label: '是否通知',
    widgetType: 'switch',
    defaultValue: true,
    events: [],
  },
  {
    fieldKey: 'planDate',
    column: 'plan_date',
    label: '计划日期',
    widgetType: 'date',
    props: { valueFormat: 'YYYY-MM-DD' },
    events: [],
  },
  {
    fieldKey: 'planTime',
    column: 'plan_time',
    label: '计划时间',
    widgetType: 'datetime',
    props: { valueFormat: 'YYYY-MM-DD HH:mm:ss' },
    events: [],
  },
  {
    fieldKey: 'rangeDate',
    column: 'range_date',
    label: '日期区间',
    widgetType: 'dateRange',
    props: { rangeType: 'daterange' },
    events: [],
  },
  {
    fieldKey: 'score',
    column: 'score',
    label: '评分',
    widgetType: 'rate',
    props: { max: 5 },
    events: [],
  },
  {
    fieldKey: 'satisfaction',
    column: 'satisfaction',
    label: '满意度',
    widgetType: 'slider',
    props: { min: 0, max: 100 },
    events: [],
  },
];

/** 完整 widgetJson 形态（pc 段），供左侧文本域展示/编辑。 */
export const pocSampleWidgetJson = JSON.stringify(
  {
    pc: {
      formKey: 'poc-demo',
      labelWidth: '110px',
      labelPosition: 'right',
      widgetList: pocSampleFields,
    },
  },
  null,
  2,
);
