/**
 * 运行时引用/人员字段的元数据解析与标签工具。
 *
 * v7 字段控件（refSelect / refMulti / refTree / userSelect）的目标表、主键列、
 * 显示列、过滤条件等，优先从字段 props 读取；旧协议 render.design.refSelects
 * （按外键列推导）作为兜底，保证 FE-1 中间态 / 旧报文也能渲染。
 */
import type { FormFieldModel, FormRefSelect } from '#/api/online/types';

/** 引用控件解析后的目标元数据 */
export interface RefMeta {
  tableName?: string;
  tableModelId?: string;
  pkColumn?: string;
  labelColumn?: string;
  /** 树形父级列（refTree 默认 parent_id） */
  parentColumn?: string;
  /** 字段配置的固定过滤条件 {col: val} */
  filters?: Record<string, any>;
  columns?: Array<{ columnName: string; columnComment?: string }>;
  title?: string;
}

/** 自动填充枚举（对齐规格 R2 / V30 auto_fill） */
export type AutoFillKind =
  | 'APPLICANT'
  | 'APPLICANT_DEPT'
  | 'AUTO_CODE'
  | 'CREATE_BY'
  | 'CREATE_DEPT'
  | 'CURRENT_TIME';

/** 读取字段上的 autoFill 配置（兼容顶层 autoFill/auto_fill 与 props 内嵌）。 */
export function autoFillOf(field: FormFieldModel): AutoFillKind | undefined {
  const anyField = field as any;
  const raw =
    anyField.autoFill ?? anyField.auto_fill ?? field.props?.autoFill ?? field.props?.auto_fill;
  return raw ? (String(raw).toUpperCase() as AutoFillKind) : undefined;
}

/** 读取自动编码规则 JSON（props.autoFillJson / 顶层 autoFillJson）。 */
export function autoFillJsonOf(field: FormFieldModel): Record<string, any> {
  const anyField = field as any;
  const raw = anyField.autoFillJson ?? anyField.auto_fill_json ?? field.props?.autoFillJson;
  if (!raw) return {};
  if (typeof raw === 'string') {
    try {
      return JSON.parse(raw) as Record<string, any>;
    } catch {
      return {};
    }
  }
  return raw && typeof raw === 'object' ? (raw as Record<string, any>) : {};
}

function pick<T extends Record<string, any>>(
  obj: T | undefined,
  keys: Array<keyof T | string>,
): any {
  if (!obj) return undefined;
  for (const key of keys) {
    const value = obj[key as keyof T];
    if (value !== undefined && value !== null && value !== '') return value;
  }
  return undefined;
}

/**
 * 解析字段对应的引用目标元数据。
 * @param field 字段模型
 * @param refSelects 旧协议 render.design.refSelects（按 fkColumn 兜底匹配）
 */
export function resolveRefMeta(
  field: FormFieldModel,
  refSelects: FormRefSelect[] = [],
): RefMeta {
  const props = (field.props ?? {}) as Record<string, any>;
  const legacy = refSelects.find((r) => r.fkColumn === field.fieldKey);

  const tableName =
    pick(props, ['tableName', 'table', 'refTableName']) ?? legacy?.refTableName;
  const tableModelId =
    pick(props, ['tableModelId', 'modelId', 'tableId']) ?? legacy?.refTableId;
  const pkColumn =
    pick(props, ['pkColumn', 'pkField', 'refPkColumn']) ?? legacy?.refPkColumn;
  const labelColumn = pick(props, ['labelColumn', 'labelField', 'labelKey']);
  const parentColumn = pick(props, ['parentColumn', 'parentField']) ?? 'parent_id';
  const filters = (props.filters ?? props.filter ?? undefined) as
    | Record<string, any>
    | undefined;
  const title = pick(props, ['title', 'refTitle']) ?? legacy?.refTitle;

  const columns = legacy?.displayColumns?.map((c) => ({
    columnName: c.fieldKey,
    columnComment: c.label,
  }));

  return {
    tableName,
    tableModelId,
    pkColumn,
    labelColumn,
    parentColumn,
    filters: filters && typeof filters === 'object' ? filters : undefined,
    columns,
    title,
  };
}

/** 把 CSV（逗号/顿号分隔）拆成 id 数组，过滤空值。 */
export function splitCsv(value: any): string[] {
  if (value === undefined || value === null) return [];
  if (Array.isArray(value)) return value.map((v) => String(v)).filter(Boolean);
  return String(value)
    .split(/[,，、]/)
    .map((v) => v.trim())
    .filter(Boolean);
}

/** id 数组 → CSV 字符串（提交给后端的存储格式）。 */
export function joinCsv(ids: Array<string | number>): string {
  return ids.map((v) => String(v)).filter(Boolean).join(',');
}

/** 把后端返回的标签串（逗号/顿号混合）统一成顿号拼接展示。 */
export function joinLabels(labels: Array<string | undefined>): string {
  return labels.filter((v): v is string => Boolean(v && v.trim())).join('、');
}

/** 从 lookup 行取显示文本：_label > labelColumn > 首列原值。 */
export function labelOfRow(
  row: Record<string, any>,
  labelColumn?: string,
): string {
  if (row._label !== undefined && row._label !== null && row._label !== '') {
    return String(row._label);
  }
  if (labelColumn && row[labelColumn] !== undefined && row[labelColumn] !== null) {
    return String(row[labelColumn]);
  }
  const first = Object.values(row).find((v) => v !== undefined && v !== null && v !== '');
  return first === undefined ? '' : String(first);
}
