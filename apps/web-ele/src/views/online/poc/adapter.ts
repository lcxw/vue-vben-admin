 
/* oxlint-disable typescript/no-implied-eval */
/**
 * PoC 专用：lunar 字段模型 → form-create 规则适配器（窄口径）。
 *
 * 范围：仅覆盖「编辑表单 / 详情 / 行编辑弹窗」的字段录入区渲染。
 * 设计器、查询条件区、左树、vxe 表格、图表不在本适配器范围内。
 *
 * 输入：现有 `render.design.widgetList`（FormFieldModel[]）或设计器 `widgetJson.pc.widgetList`。
 * 输出：form-create 3.3.8 的 Rule[]，可直接喂给 `<form-create :rule="rules" />`。
 *
 * 注意：本文件为 PoC 演示实现，未进入生产链路；事件/联动仍沿用 lunar 现有
 * 「脚本字符串 + new Function(ctx)」模型，不在规则里落不可序列化的函数对象。
 */

import type { FormFieldModel } from '#/api/online/types';

/** PoC 演示模式：edit=编辑，detail=详情只读，dialog=行编辑弹窗（同编辑，预留） */
export type PocMode = 'detail' | 'dialog' | 'edit';

export interface PocDictOption {
  label: string;
  value: number | string;
}

export type PocDictMap = Record<string, PocDictOption[]>;

export interface AdapterCtx {
  /** 后端一次装配好的字典：dictCode → 选项 */
  dicts: PocDictMap;
  mode: PocMode;
  /** 额外注入事件脚本作用域的变量（如 setValue/reload/message） */
  extraScope?: Record<string, any>;
}

/** form-create 规则（宽松类型，与 @form-create/core 的 Rule 对齐） */
export interface FcRule {
  type: string;
  field: string;
  title?: string;
  value?: any;
  props?: Record<string, any>;
  options?: PocDictOption[];
  validate?: Array<Record<string, any>>;
  col?: Record<string, any>;
  hidden?: boolean;
  disabled?: boolean;
  /** 事件回调（运行期由脚本字符串包装，不入库） */
  on?: Record<string, (value: any, ...args: any[]) => void>;
  /** 联动显隐（PoC 未展开，见评估报告） */
  control?: any[];
  [key: string]: any;
}

/**
 * lunar widgetType → form-create rule.type 对照表。
 * 左列为现有 RunWidget 实际支持的控件；右侧 rate/slider 为 form-create 原生支持、
 * 但 lunar 设计器目录尚未收录的控件，一并映射以评估覆盖度。
 */
const TYPE_MAP: Record<string, string> = {
  input: 'input',
  text: 'input',
  textarea: 'textarea',
  number: 'inputNumber',
  select: 'select',
  dictSelect: 'select',
  tree: 'treeSelect',
  radio: 'radio',
  checkbox: 'checkbox',
  switch: 'switch',
  date: 'date',
  datetime: 'datetime',
  dateRange: 'date',
  numberRange: 'inputNumber',
  // 业务自定义控件：form-create 无原生对应，PoC 先降级为文本输入，正式接入时
  // 通过 formCreate.component() 注册自研人员/部门选择组件后再替换 type。
  userSelect: 'input',
  deptSelect: 'input',
  // 以下为 form-create 原生支持、lunar 目录暂未收录的控件
  rate: 'rate',
  slider: 'slider',
};

/** 区间类控件在 props 上需要的日期/滑块类型 */
function rangeProps(widget: FormFieldModel): Record<string, any> {
  const type = widget.widgetType;
  if (type === 'dateRange') {
    return {
      type: 'daterange',
      rangeSeparator: '~',
      startPlaceholder: '开始日期',
      endPlaceholder: '结束日期',
    };
  }
  if (type === 'numberRange') {
    // form-create 无原生双数字区间控件，PoC 先按单值数字输入降级；正式方案可拆两字段或用 sliderRange。
    return {};
  }
  return {};
}

/** 解析控件选项：内联 options 优先，其次 dicts[dictCode]。 */
export function resolveOptions(
  widget: FormFieldModel,
  dicts: PocDictMap,
): PocDictOption[] {
  if (Array.isArray(widget.options) && widget.options.length > 0) {
    return widget.options;
  }
  const dictCode =
    widget.dictCode ||
    ((widget.props as any)?.dictInfo?.dictCode as string | undefined);
  if (dictCode && dicts[dictCode]) return dicts[dictCode];
  return [];
}

/** 最小脚本执行器：与现有 designer/script.ts 同模型（new Function + with(ctx)）。 */
function runScript(
  script: string | undefined,
  scope: Record<string, any>,
): any {
  if (!script || !script.trim()) return undefined;
  try {
    const fn = new Function('ctx', `with (ctx) {\n${script}\n}`);
    return fn(scope);
  } catch (error) {
    console.warn('[poc-form-create] 事件脚本执行失败:', error, script);
    return undefined;
  }
}

/**
 * 取控件上指定类型的已启用事件脚本。
 * 现有事件码：visible / disabled / change / cellClick / afterCreate / beforeQuery ...
 */
function findScript(
  events: FormFieldModel['events'],
  eventType: string,
): string | undefined {
  return events?.find((e) => e.eventType === eventType && e.enabled !== false)
    ?.script;
}

/**
 * 把一个 lunar 字段模型转成 form-create 规则。
 * 说明：visible / disabled 脚本在本 PoC 仅做桥接预留，默认走运行期求值；
 * 联动显隐正式落地时用 form-create 的 `control` / `computed` / `update`。
 */
export function toFcRule(field: FormFieldModel, ctx: AdapterCtx): FcRule {
  const dicts = ctx.dicts ?? {};
  const disabled = ctx.mode === 'detail';
  const fieldKey = field.fieldKey || field.column || '';
  const widgetType = field.widgetType || 'input';
  const fcType = TYPE_MAP[widgetType] ?? 'input';

  const props: Record<string, any> = {
    placeholder: field.placeholder || undefined,
    ...field.props,
    ...rangeProps(field),
  };
  if (disabled) props.disabled = true;

  // 多选：字典多选 / 复选框 / 多选下拉
  const multiple = (field.props as any)?.multiple ?? widgetType === 'checkbox';
  if (fcType === 'select' && multiple) props.multiple = true;

  const rule: FcRule = {
    type: fcType,
    field: fieldKey,
    title: field.label,
    value: field.defaultValue,
    props,
    options: resolveOptions(field, dicts),
    disabled,
    col: { span: field.width ?? 12 },
  };

  // 必填 → validate
  if (field.required) {
    rule.validate = [
      { required: true, message: `请输入${field.label}`, trigger: 'change' },
    ];
  }

  // change 事件脚本桥接：把脚本字符串包装成 on.change 回调
  const changeScript = findScript(field.events, 'change');
  if (changeScript) {
    rule.on = {
      change: (value: any) => {
        const scope = {
          form: {},
          value,
          field: fieldKey,
          ...ctx.extraScope,
        };
        runScript(changeScript, scope);
      },
    };
  }

  // 布局/样式透传（styleConfig 字段在 PoC 不展开，保留透传位）
  if (field.styleConfig) {
    rule.style = field.styleConfig;
  }

  return rule;
}

/** 字段模型数组 → form-create 规则数组。 */
export function toFormCreateRules(
  fields: FormFieldModel[],
  ctx: AdapterCtx,
): FcRule[] {
  return (fields ?? [])
    .filter((f) => f.visible !== false)
    .map((f) => toFcRule(f, ctx));
}

/**
 * 构造 form-create 全局 option（表单级配置）。
 * detail 模式下整体禁用并隐藏提交/重置按钮；dialog/edit 保留默认按钮，可在业务层覆盖。
 */
export function buildOption(ctx: AdapterCtx): Record<string, any> {
  const detail = ctx.mode === 'detail';
  return {
    form: {
      disabled: detail,
      labelPosition: 'right',
      labelWidth: '110px',
    },
    submitBtn: detail ? false : { show: true, innerText: '保存' },
    resetBtn: detail ? false : { show: true, innerText: '重置' },
    // PoC 不使用内置提交按钮，数据由业务层通过 getValue() 取回
  };
}
