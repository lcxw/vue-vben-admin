import type { PresetDisplayKind, PresetInputKind } from './presets';

import type {
  FormDesignTableWidget,
  FormFieldModel,
  FormFilterConfig,
  FormLeftTreeConfig,
  FormOperation,
  FormWidgetEvent,
  FormWidgetStyle,
} from '#/api/online/types';

import { isPresetKind, withPresetDefaults } from './presets';

export type WidgetKind =
  | 'block'
  | 'button'
  | 'card'
  | 'checkbox'
  | 'collapse'
  | 'dataTable'
  | 'date'
  | 'dateRange'
  | 'datetime'
  | 'deptSelect'
  | 'dictSelect'
  | 'divider'
  | 'image'
  | 'input'
  | 'number'
  | 'numberRange'
  | 'radio'
  | 'refMulti'
  | 'refSelect'
  | 'refTree'
  | 'select'
  | 'switch'
  | 'tableContainer'
  | 'tabs'
  | 'text'
  | 'textarea'
  | 'title'
  | 'tree'
  | 'userSelect'
  | PresetDisplayKind
  | PresetInputKind;

/** 布局容器 / 展示组件类型（可递归承载子控件） */
export const CONTAINER_KINDS: WidgetKind[] = [
  'block',
  'card',
  'collapse',
  'tableContainer',
  'tabs',
  'title',
];

/** 纯展示/动作类控件：不绑定数据字段，不进入回填/校验/保存载荷。 */
export const NON_FIELD_KINDS: WidgetKind[] = [
  'badge',
  'barcode',
  'button',
  'carousel',
  'commonList',
  'dataCard',
  'dataProgressCard',
  'dataTable',
  'dataViewTable',
  'divider',
  'iframe',
  'image',
  'imageCard',
  'link',
  'map',
  'pivotTable',
  'progressBar',
  'progressCircle',
  'qrcode',
  'richText',
  'statistic',
  'steps',
  'tag',
  'text',
  'timeline',
  'video',
];

export function isContainerKind(kind?: string): boolean {
  return CONTAINER_KINDS.includes(kind as WidgetKind);
}

/** 纯展示/动作类控件（不绑定数据字段）。 */
export function isNonFieldKind(kind?: string): boolean {
  return NON_FIELD_KINDS.includes(kind as WidgetKind);
}

/** 业务表格（dataTable）单列自定义配置，挂在 widget.props.columns。 */
export interface DataTableColumnConfig {
  /** 对应子表列 fieldKey（或 key），必填 */
  fieldKey: string;
  /** 覆盖子表列标题 */
  label?: string;
  /** 列宽；空/0 表示不指定 */
  width?: number;
  /** 列宽单位：px（缺省）/ %；旧数据无此字段视为 px */
  widthUnit?: '%' | 'px';
  align?: '' | 'center' | 'left' | 'right';
  /** false 时运行期隐藏该列；缺省视为可见 */
  visible?: boolean;
  /** 自定义列：字段 key 不要求存在于绑定子表列中 */
  custom?: boolean;
  /** 运行期编辑页允许行内编辑 */
  editable?: boolean;
}

/** 运行时/设计态统一解析后的业务表格列。 */
export interface DataTableResolvedColumn {
  fieldKey: string;
  label: string;
  width?: number;
  widthUnit: '%' | 'px';
  align: '' | 'center' | 'left' | 'right';
  /** 自定义列：字段 key 不要求存在于绑定子表列中 */
  custom: boolean;
  /** 运行期编辑页允许行内编辑 */
  editable: boolean;
}

/** 列宽单位归一：仅 px / % 两种，缺省视为 px。 */
function normalizeWidthUnit(unit: unknown): '%' | 'px' {
  return unit === '%' ? '%' : 'px';
}

/** 把列宽数值与单位格式化为 CSS 宽度（如 `120px` / `50%`）；无有效宽度返回 undefined。 */
export function formatDataTableWidth(
  width?: number,
  unit?: '%' | 'px',
): string | undefined {
  if (typeof width !== 'number' || !Number.isFinite(width) || width <= 0)
    return undefined;
  return `${width}${normalizeWidthUnit(unit)}`;
}

/**
 * 解析业务表格最终列：
 * - `props.columns` 存在或 `columnsComplete=true` 时，先按配置顺序输出有效项；
 *   自定义列（`custom:true`）允许字段不在子表列中；显式 `visible:false` 不渲染但记入 seen 避免补齐重新出现；
 *   非 complete 时再按子表列顺序把未出现在配置中的列作为默认可见列追加到末尾；complete=true 时即使为空也返回空数组；
 * - 否则兼容旧数据：`props.columnKeys` 非空时只显示选中列；
 * - 都未配置时展示子表全部列。
 */
export function resolveDataTableColumns(
  subColumns: FormFieldModel[] | undefined,
  props: Record<string, any> | undefined,
): DataTableResolvedColumn[] {
  const all = subColumns ?? [];
  const byKey = new Map(all.map((c) => [c.fieldKey || c.key || '', c]));
  const cfgList: DataTableColumnConfig[] = Array.isArray(props?.columns)
    ? (props.columns as DataTableColumnConfig[])
    : [];
  const complete = props?.columnsComplete === true;

  if (cfgList.length > 0 || complete) {
    const resolved: DataTableResolvedColumn[] = [];
    const seen = new Set<string>();
    for (const cfg of cfgList) {
      if (!cfg) continue;
      const fieldKey = cfg.fieldKey;
      if (!fieldKey || seen.has(fieldKey)) continue;
      const col = byKey.get(fieldKey);
      if (!col && !cfg.custom) continue;
      seen.add(fieldKey);
      if (cfg.visible === false) continue;
      const width =
        typeof cfg.width === 'number' && cfg.width > 0 ? cfg.width : undefined;
      resolved.push({
        fieldKey,
        label: cfg.label || col?.label || fieldKey,
        width,
        widthUnit: width ? normalizeWidthUnit(cfg.widthUnit) : 'px',
        align: cfg.align || '',
        custom: Boolean(cfg.custom),
        editable: Boolean(cfg.editable),
      });
    }
    if (!complete) {
      // 子表中未出现在配置里的列，按子表顺序补齐为默认可见。
      for (const col of all) {
        const fieldKey = col.fieldKey || col.key || '';
        if (seen.has(fieldKey)) continue;
        seen.add(fieldKey);
        resolved.push({
          fieldKey,
          label: col.label || '',
          widthUnit: 'px',
          align: '',
          custom: false,
          editable: false,
        });
      }
    }
    return resolved;
  }

  const keys = props?.columnKeys;
  if (Array.isArray(keys) && keys.length > 0) {
    const picked = new Set(keys.map(String));
    const filtered = all.filter((c) => picked.has(String(c.fieldKey || c.key)));
    const base = filtered.length > 0 ? filtered : all;
    return base.map((c) => ({
      fieldKey: c.fieldKey || c.key || '',
      label: c.label || '',
      widthUnit: 'px',
      align: '',
      custom: false,
      editable: false,
    }));
  }

  return all.map((c) => ({
    fieldKey: c.fieldKey || c.key || '',
    label: c.label || '',
    widthUnit: 'px',
    align: '',
    custom: false,
    editable: false,
  }));
}

/**
 * 收集设计树中业务表格（dataTable）已绑定的子表 key（edgeId 或表名）。
 * 设计器与运行期共用：已绑定的子表按画布位置渲染，不再在页面底部重复渲染自动 Tabs。
 */
export function collectDataTableSubKeys(
  widgetList: Array<Record<string, any>> | undefined,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const walk = (nodes: Array<Record<string, any>> | undefined) => {
    for (const node of nodes ?? []) {
      if (!node) continue;
      if (node.widgetType === 'dataTable') {
        const key = node.props?.subTableKey;
        if (key && !seen.has(String(key))) {
          seen.add(String(key));
          out.push(String(key));
        }
      }
      const kids = node.childWidgetList ?? node.children;
      if (Array.isArray(kids) && kids.length > 0) walk(kids);
    }
  };
  walk(widgetList);
  return out;
}

/** 表格容器（tableContainer）网格配置，挂在 widget.props。 */
export interface TableContainerProps {
  /** 行数，1-12，缺省 2 */
  tableRows?: number;
  /** 列数，1-8，缺省 2 */
  tableCols?: number;
  /** 单元格间距 px，0-32，缺省 8 */
  cellGap?: number;
}

/** 单个子项在表格容器中的单元格定位（1 起始）。 */
export interface TableCellPlacement {
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
}

/** 解析后的表格容器布局：cells 顺序与 children 顺序一致。 */
export interface TableContainerLayout {
  rows: number;
  cols: number;
  gap: number;
  cells: Array<{
    key: string;
    row: number;
    col: number;
    rowSpan: number;
    colSpan: number;
  }>;
}

const TABLE_ROW_RANGE: [number, number] = [1, 12];
const TABLE_COL_RANGE: [number, number] = [1, 8];
const TABLE_GAP_RANGE: [number, number] = [0, 32];

/** 数值取整并夹紧到 [min, max]；非法值回退 fallback。 */
function clampInt(
  value: unknown,
  min: number,
  max: number,
  fallback: number,
): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function cellKey(row: number, col: number): string {
  return `${row}-${col}`;
}

/**
 * 解析表格容器网格布局：
 * - 行数缺省 2（1-12）、列数缺省 2（1-8）、间距缺省 8（0-32），非法值回退默认；
 * - 子项 `props.cell` 可显式指定 {row,col,rowSpan,colSpan}（1 起始），越界夹紧、span 不超过边界；
 * - 显式定位与已占用格子冲突时视为无效，回退自动布局；
 * - 自动布局按行优先扫描第一个可容纳该子项 span 的空闲位置；网格放不下时扩展 rows 直至全部放置。
 */
export function resolveTableContainerLayout(
  children: Array<{
    key?: string;
    fieldKey?: string;
    props?: Record<string, any>;
  }>,
  props: Record<string, any> | undefined,
): TableContainerLayout {
  const base = props ?? {};
  let rows = clampInt(base.tableRows, ...TABLE_ROW_RANGE, 2);
  const cols = clampInt(base.tableCols, ...TABLE_COL_RANGE, 2);
  const gap = clampInt(base.cellGap, ...TABLE_GAP_RANGE, 8);
  const occupied = new Set<string>();
  const cells: TableContainerLayout['cells'] = [];

  const fits = (
    row: number,
    col: number,
    rowSpan: number,
    colSpan: number,
    rowLimit: number,
  ): boolean => {
    if (row + rowSpan - 1 > rowLimit || col + colSpan - 1 > cols) return false;
    for (let r = row; r < row + rowSpan; r += 1) {
      for (let c = col; c < col + colSpan; c += 1) {
        if (occupied.has(cellKey(r, c))) return false;
      }
    }
    return true;
  };

  const occupy = (
    row: number,
    col: number,
    rowSpan: number,
    colSpan: number,
  ): void => {
    for (let r = row; r < row + rowSpan; r += 1) {
      for (let c = col; c < col + colSpan; c += 1) {
        occupied.add(cellKey(r, c));
      }
    }
  };

  for (const child of children) {
    const rawCell = child.props?.cell as
      | Partial<TableCellPlacement>
      | undefined;
    const rawRowSpan = Number(rawCell?.rowSpan);
    const rawColSpan = Number(rawCell?.colSpan);
    let rowSpan =
      Number.isFinite(rawRowSpan) && rawRowSpan > 0 ? rawRowSpan : 1;
    let colSpan =
      Number.isFinite(rawColSpan) && rawColSpan > 0 ? rawColSpan : 1;
    let placement: TableCellPlacement | undefined;

    if (rawCell && rawCell.row !== undefined && rawCell.col !== undefined) {
      const row = clampInt(rawCell.row, 1, rows, 1);
      const col = clampInt(rawCell.col, 1, cols, 1);
      rowSpan = Math.max(1, Math.min(rowSpan, rows - row + 1, 12));
      colSpan = Math.max(1, Math.min(colSpan, cols - col + 1, 8));
      if (fits(row, col, rowSpan, colSpan, rows)) {
        placement = { row, col, rowSpan, colSpan };
      }
    }

    if (!placement) {
      // 自动布局：行优先扫描；当前网格放不下则扩展 rows，保证不丢子项。
      rowSpan = Math.min(Math.max(1, rowSpan), rows);
      colSpan = Math.min(Math.max(1, colSpan), cols);
      let row = 1;
      let col = 1;
      let found = false;
      while (!found) {
        for (let r = 1; r <= rows && !found; r += 1) {
          for (let c = 1; c <= cols; c += 1) {
            if (fits(r, c, rowSpan, colSpan, rows)) {
              row = r;
              col = c;
              found = true;
              break;
            }
          }
        }
        if (!found) rows += 1;
      }
      placement = { row, col, rowSpan, colSpan };
    }

    occupy(placement.row, placement.col, placement.rowSpan, placement.colSpan);
    cells.push({
      key: child.key || child.fieldKey || '',
      row: placement.row,
      col: placement.col,
      rowSpan: placement.rowSpan,
      colSpan: placement.colSpan,
    });
  }

  return { rows, cols, gap, cells };
}

/** 引用类控件配置（refSelect/refMulti/refTree），挂在 widget.props.refConfig */
export interface RefConfig {
  /** 目标表模型 Id */
  refTableId?: string;
  /** 目标表名 */
  refTableName?: string;
  /** 目标主键列 */
  refPkColumn?: string;
  /** 标签列（显示文本列） */
  labelColumn?: string;
  /** 树形父级列（refTree 用，默认 parent_id） */
  parentColumn?: string;
  /** 额外过滤条件 */
  filters?: Record<string, unknown>;
}

export type SelectionKind =
  | 'column'
  | 'condition'
  | 'form'
  | 'leftTree'
  | 'table';

export interface DesignerSelection {
  kind: SelectionKind;
  key?: string;
}

export interface DesignWidget {
  key: string;
  field: string;
  column?: string;
  label: string;
  widgetType: WidgetKind;
  /** 1等于 2模糊 3范围 4IN 5大于 6小于 */
  filterType: number;
  visible: boolean;
  advanced: boolean;
  /** 栅格宽度 1-24（编辑表单） */
  span: number;
  /** 查询项固定宽度；0=跟随全局 */
  itemWidth: number;
  defaultValue?: any;
  placeholder: string;
  required: boolean;
  dictCode?: string;
  dictMultiple: boolean;
  props: Record<string, any>;
  events: FormWidgetEvent[];
  styleConfig: FormWidgetStyle;
  options?: Array<{ label: string; value: any }>;
  /** 自动填充枚举（CREATE_BY/CREATE_DEPT/APPLICANT/APPLICANT_DEPT/AUTO_CODE/CURRENT_TIME） */
  autoFill?: string;
  /** 自动编码规则 JSON 字符串（AUTO_CODE） */
  autoFillJson?: string;
  /** 容器递归子控件（内部使用 children；持久化时映射为 childWidgetList） */
  children?: DesignWidget[];
  /** 节点变量名（可选，便于脚本引用） */
  variableName?: string;
}

export interface TableColumnDesign {
  key: string;
  field: string;
  label: string;
  widgetType: string;
  dictCode?: string;
  width: number;
  minWidth: number;
  align: 'center' | 'left' | 'right';
  fixed: '' | 'left' | 'right';
  sortable: boolean;
  show: boolean;
  className: string;
  styleConfig: FormWidgetStyle;
  events: FormWidgetEvent[];
  autoFill?: string;
  autoFillJson?: string;
  /** 表尾统计方式：'' 不统计 / sum 求和 / avg 平均 / count 计数 / max 最大 / min 最小 */
  statType?: '' | 'avg' | 'count' | 'max' | 'min' | 'sum';
  /** 列分组标题：相邻且分组标题相同的列在运行时表头合并为多级表头 */
  groupTitle?: string;
  /** 相同值合并：运行时对相邻且展示值相同的行纵向合并单元格 */
  merge?: boolean;
}

export interface TableDesign {
  tableId?: string;
  datasourceId?: string;
  paged: boolean;
  pageSize: number;
  pageSizes: number[];
  showIndex: boolean;
  border: boolean;
  stripe: boolean;
  height?: number;
  maxHeight?: number;
  orderColumn?: string;
  orderAsc: boolean;
  likeQueryColumn: string[];
  /** 平铺数据按父级列转树展示 */
  tree: boolean;
  /** 父级字段，如 parent_id/grade_id */
  pidColumn: string;
  /** 树形默认展开全部 */
  treeExpandAll: boolean;
  columns: TableColumnDesign[];
  operationList: FormOperation[];
  styleConfig: FormWidgetStyle;
}

export interface FormDesignDoc {
  viewId: string;
  viewType: number;
  formKey: string;
  layout: 'flat' | 'tree';
  labelWidth: number;
  labelPosition: 'left' | 'right' | 'top';
  size: string;
  filter: FormFilterConfig;
  leftTree: FormLeftTreeConfig;
  table: TableDesign;
  widgetList: DesignWidget[];
  formEventList: FormWidgetEvent[];
  formStyle: FormWidgetStyle;
  operationList: FormOperation[];
  charts: Array<Record<string, any>>;
  /** 手机端配置原样保留，避免保存时丢数据 */
  mobile?: any;
  raw?: Record<string, any>;
}

export const FILTER_TYPE_OPTIONS = [
  { label: '等于', value: 1, desc: '精确匹配，适合编码/状态/字典' },
  { label: '模糊匹配', value: 2, desc: 'LIKE，适合名称/备注/单号' },
  { label: '区间', value: 3, desc: '起止范围，适合日期/金额/数量' },
  { label: '多选 IN', value: 4, desc: '一次匹配多个值' },
  { label: '大于', value: 5, desc: '大于某个值' },
  { label: '小于', value: 6, desc: '小于某个值' },
] as const;

export const WIDGET_CATALOG: Array<{
  desc: string;
  filterDefault?: number;
  group: string;
  icon: string;
  kind: WidgetKind;
  label: string;
  /** 布局容器/展示组件：查询视图不展示 */
  layout?: boolean;
  queryOnly?: boolean;
}> = [
  {
    kind: 'input',
    label: '单行文本',
    icon: 'A',
    group: '查询条件',
    filterDefault: 2,
    desc: '名称、编号、备注的模糊查询',
  },
  {
    kind: 'select',
    label: '下拉选择',
    icon: '⌄',
    group: '查询条件',
    filterDefault: 1,
    desc: '状态、类型等枚举值',
  },
  {
    kind: 'dictSelect',
    label: '字典选择',
    icon: '▦',
    group: '查询条件',
    filterDefault: 1,
    desc: '绑定在线字典，自动加载选项',
  },
  {
    kind: 'date',
    label: '日期',
    icon: '◷',
    group: '查询条件',
    filterDefault: 1,
    desc: '单个日期，等于/区间均可',
  },
  {
    kind: 'dateRange',
    label: '日期区间',
    icon: '◫',
    group: '查询条件',
    filterDefault: 3,
    desc: '开始日期 ~ 结束日期',
  },
  {
    kind: 'number',
    label: '数字',
    icon: '#',
    group: '查询条件',
    filterDefault: 1,
    desc: '金额、数量等数值',
  },
  {
    kind: 'numberRange',
    label: '数字区间',
    icon: '⇔',
    group: '查询条件',
    filterDefault: 3,
    desc: '最小 ~ 最大',
  },
  {
    kind: 'userSelect',
    label: '人员选择',
    icon: '☺',
    group: '查询条件',
    filterDefault: 1,
    desc: '人员/负责人字段',
  },
  {
    kind: 'deptSelect',
    label: '部门选择',
    icon: '⌂',
    group: '查询条件',
    filterDefault: 1,
    desc: '部门/组织字段',
  },
  {
    kind: 'switch',
    label: '开关',
    icon: '⏻',
    group: '查询条件',
    filterDefault: 1,
    desc: '是/否、启用/停用',
  },
  {
    kind: 'inputSelect',
    label: '输入下拉',
    icon: '⇩',
    group: '查询条件',
    filterDefault: 2,
    desc: '可输入过滤或直接创建选项',
  },
  {
    kind: 'cascader',
    label: '级联选择',
    icon: '≣',
    group: '查询条件',
    filterDefault: 1,
    desc: '省市区、分类等层级枚举',
  },
  {
    kind: 'tree',
    label: '树形选择',
    icon: '🌲',
    group: '查询条件',
    filterDefault: 1,
    desc: '字典树/层级数据下拉选择',
  },
  {
    kind: 'timePicker',
    label: '时间选择',
    icon: '◔',
    group: '查询条件',
    filterDefault: 1,
    desc: '固定时间点（HH:mm:ss）',
  },
  {
    kind: 'textarea',
    label: '多行文本',
    icon: '¶',
    group: '编辑控件',
    filterDefault: 2,
    desc: '长文本，编辑表单使用',
  },
  {
    kind: 'number',
    label: '数字输入',
    icon: '#',
    group: '编辑控件',
    desc: '编辑表单数值输入',
  },
  {
    kind: 'radio',
    label: '单选组',
    icon: '◉',
    group: '编辑控件',
    desc: '横向单选项',
  },
  {
    kind: 'checkbox',
    label: '多选组',
    icon: '☑',
    group: '编辑控件',
    desc: '横向多选项',
  },
  {
    kind: 'datetime',
    label: '日期时间',
    icon: '◷',
    group: '编辑控件',
    desc: '精确到时分秒',
  },
  {
    kind: 'switch',
    label: '开关',
    icon: '⏻',
    group: '编辑控件',
    desc: '布尔值',
  },
  {
    kind: 'refSelect',
    label: '单引用弹窗选择',
    icon: '⌖',
    group: '编辑控件',
    desc: '弹窗选择一条关联记录',
  },
  {
    kind: 'refMulti',
    label: '多引用多选弹窗',
    icon: '☰',
    group: '编辑控件',
    desc: '弹窗多选多条关联记录，逗号分隔存储',
  },
  {
    kind: 'refTree',
    label: '树形选择',
    icon: '🌲',
    group: '编辑控件',
    desc: '自关联上级，树形弹窗选择',
  },
  {
    kind: 'slider',
    label: '滑块',
    icon: '━',
    group: '编辑控件',
    desc: '滑动选择数值',
  },
  {
    kind: 'colorPicker',
    label: '颜色选择',
    icon: '🎨',
    group: '编辑控件',
    desc: '选择颜色，输出 HEX/RGB/HSL',
  },
  {
    kind: 'radioButtonGroup',
    label: '按钮单选',
    icon: '▣',
    group: '编辑控件',
    desc: '按钮样式单选组',
  },
  {
    kind: 'rate',
    label: '评分',
    icon: '★',
    group: '编辑控件',
    desc: '星级评分，支持半星与文案',
  },
  {
    kind: 'stepper',
    label: '步进器',
    icon: '⇅',
    group: '编辑控件',
    desc: '带加减按钮的数字输入',
  },
  {
    kind: 'inputSelect',
    label: '输入下拉',
    icon: '⇩',
    group: '编辑控件',
    desc: '可输入过滤或创建选项的下拉',
  },
  {
    kind: 'cascader',
    label: '级联选择',
    icon: '≣',
    group: '编辑控件',
    desc: '层级数据逐级选择',
  },
  {
    kind: 'tree',
    label: '树形选择',
    icon: '🌲',
    group: '编辑控件',
    desc: '树形结构下拉选择',
  },
  {
    kind: 'timePicker',
    label: '时间选择',
    icon: '◔',
    group: '编辑控件',
    desc: '时分秒时间选择器',
  },
  {
    kind: 'timeSelect',
    label: '时间下拉',
    icon: '⌚',
    group: '编辑控件',
    desc: '按步长选择时间点',
  },
  {
    kind: 'calendar',
    label: '日历选择',
    icon: '📅',
    group: '编辑控件',
    desc: '月历视图点选日期',
  },
  {
    kind: 'transfer',
    label: '穿梭框',
    icon: '⇄',
    group: '编辑控件',
    desc: '左右穿梭多选',
  },
  {
    kind: 'upload',
    label: '文件上传',
    icon: '⇪',
    group: '编辑控件',
    desc: '选择/上传附件，逗号分隔存储',
  },
  {
    kind: 'richEditor',
    label: '富文本编辑',
    icon: '✎',
    group: '编辑控件',
    desc: '带工具栏的富文本录入',
  },
  {
    kind: 'signature',
    label: '签名板',
    icon: '✍',
    group: '编辑控件',
    desc: '画布手写签名，输出图片数据',
  },
  {
    kind: 'block',
    label: '基础块',
    icon: '□',
    group: '布局容器',
    layout: true,
    desc: '虚线分组块，内部可继续放置字段与容器',
  },
  {
    kind: 'card',
    label: '卡片',
    icon: '▢',
    group: '布局容器',
    layout: true,
    desc: '带标题的卡片容器，内部可递归放置控件',
  },
  {
    kind: 'tabs',
    label: '标签页',
    icon: '▤',
    group: '布局容器',
    layout: true,
    desc: '多面板标签页，每个面板为一个分组块',
  },
  {
    kind: 'collapse',
    label: '折叠面板',
    icon: '≡',
    group: '布局容器',
    layout: true,
    desc: '手风琴/多面板折叠容器，内部可放字段',
  },
  {
    kind: 'tableContainer',
    label: '表格容器',
    icon: '⊞',
    group: '布局容器',
    layout: true,
    desc: '静态行列布局网格，内部可继续放置字段与容器',
  },
  {
    kind: 'title',
    label: '标题栏',
    icon: '▮',
    group: '展示组件',
    layout: true,
    desc: '分组标题栏，支持背景色/字号/侧边色条',
  },
  {
    kind: 'image',
    label: '图像',
    icon: '🖼',
    group: '展示组件',
    layout: true,
    desc: '展示图片，可配置宽高与圆角',
  },
  {
    kind: 'button',
    label: '按钮',
    icon: '🔘',
    group: '展示组件',
    layout: true,
    desc: '操作按钮，点击可触发已配置事件脚本',
  },
  {
    kind: 'link',
    label: '超链接',
    icon: '🔗',
    group: '展示组件',
    layout: true,
    desc: '文字链接，运行期点击跳转',
  },
  {
    kind: 'tag',
    label: '标签',
    icon: '🏷',
    group: '展示组件',
    layout: true,
    desc: '状态/分类标签，支持多种主题色',
  },
  {
    kind: 'badge',
    label: '徽标',
    icon: '●',
    group: '展示组件',
    layout: true,
    desc: '消息数字或小红点徽标',
  },
  {
    kind: 'statistic',
    label: '统计数值',
    icon: 'Σ',
    group: '展示组件',
    layout: true,
    desc: '标题 + 数值展示，支持千分位与前后缀',
  },
  {
    kind: 'progressBar',
    label: '进度条',
    icon: '▬',
    group: '展示组件',
    layout: true,
    desc: '线性进度展示',
  },
  {
    kind: 'progressCircle',
    label: '环形进度',
    icon: '◯',
    group: '展示组件',
    layout: true,
    desc: '环形进度展示',
  },
  {
    kind: 'timeline',
    label: '时间线',
    icon: '☰',
    group: '展示组件',
    layout: true,
    desc: '纵向时间节点列表',
  },
  {
    kind: 'steps',
    label: '步骤条',
    icon: '⇉',
    group: '展示组件',
    layout: true,
    desc: '展示流程步骤与当前进度',
  },
  {
    kind: 'imageCard',
    label: '图片卡片',
    icon: '🖼',
    group: '展示组件',
    layout: true,
    desc: '图片 + 标题 + 描述卡片',
  },
  {
    kind: 'carousel',
    label: '轮播图',
    icon: '🎠',
    group: '展示组件',
    layout: true,
    desc: '多图轮播展示',
  },
  {
    kind: 'video',
    label: '视频',
    icon: '▶',
    group: '展示组件',
    layout: true,
    desc: '视频播放器',
  },
  {
    kind: 'iframe',
    label: '内嵌页面',
    icon: '🌐',
    group: '展示组件',
    layout: true,
    desc: 'iframe 嵌入外部页面',
  },
  {
    kind: 'richText',
    label: '富文本展示',
    icon: '¶',
    group: '展示组件',
    layout: true,
    desc: '展示富文本 HTML 内容',
  },
  {
    kind: 'qrcode',
    label: '二维码',
    icon: '▩',
    group: '展示组件',
    layout: true,
    desc: '按文本生成二维码',
  },
  {
    kind: 'barcode',
    label: '条形码',
    icon: '|||',
    group: '展示组件',
    layout: true,
    desc: '按文本生成 CODE128/EAN13 等条形码',
  },
  {
    kind: 'dataCard',
    label: '数据卡片',
    icon: '▣',
    group: '展示组件',
    layout: true,
    desc: 'KPI 指标卡片，支持前缀后缀、趋势与说明',
  },
  {
    kind: 'dataProgressCard',
    label: '进度卡片',
    icon: '◪',
    group: '展示组件',
    layout: true,
    desc: '带进度条的指标卡片',
  },
  {
    kind: 'commonList',
    label: '通用列表',
    icon: '≔',
    group: '展示组件',
    layout: true,
    desc: '标题 + 列表项（标题/内容/时间）',
  },
  {
    kind: 'dataViewTable',
    label: '数据视图表',
    icon: '▤',
    group: '展示组件',
    layout: true,
    desc: '按 JSON 列定义与数据行渲染静态表格',
  },
  {
    kind: 'pivotTable',
    label: '透视表',
    icon: '▥',
    group: '展示组件',
    layout: true,
    desc: '按行/列维度交叉聚合计数值并显示合计',
  },
  {
    kind: 'map',
    label: '地图',
    icon: '🗺',
    group: '展示组件',
    layout: true,
    desc: '按经纬度嵌入地图预览并展示地址',
  },
  {
    kind: 'dataTable',
    label: '业务表格',
    icon: '▦',
    group: '展示组件',
    layout: true,
    desc: '绑定已有子表的只读数据表格',
  },
  {
    kind: 'divider',
    label: '分组标题',
    icon: '—',
    group: '布局',
    desc: '表单分组分割线',
  },
  {
    kind: 'text',
    label: '说明文字',
    icon: 'ⓘ',
    group: '布局',
    desc: '表单提示文字',
  },
];

export const EVENT_CATALOG: Record<
  string,
  Array<{ code: string; desc: string; example: string; label: string }>
> = {
  condition: [
    {
      code: 'visible',
      label: '是否可见',
      desc: '返回 false 时该查询条件隐藏，可做条件联动。',
      example: `// 例：类型选择「合同」时才显示金额条件\nreturn form.type === 'contract';`,
    },
    {
      code: 'disabled',
      label: '是否禁用',
      desc: '返回 true 时控件置灰不可编辑。',
      example: `// 例：锁定状态下不允许修改日期\nreturn form.status === 'locked';`,
    },
    {
      code: 'change',
      label: '值改变',
      desc: '值变化后执行，可联动其它条件或立即查询。',
      example: `// 例：选择部门后自动刷新\nif (value) reload();`,
    },
    {
      code: 'click',
      label: '点击',
      desc: '点击控件时执行。',
      example: `// 例：点击时记录日志\nconsole.log('click', value);`,
    },
    {
      code: 'blur',
      label: '失去焦点',
      desc: '控件失去焦点时执行。',
      example: `// 例：离开时校验格式\nif (value && !/^\\d+$/.test(value)) message('请输入数字');`,
    },
    {
      code: 'focus',
      label: '获得焦点',
      desc: '控件获得焦点时执行。',
      example: `// 例：聚焦时清空占位\nconsole.log('focus');`,
    },
  ],
  column: [
    {
      code: 'cellClick',
      label: '单元格点击',
      desc: '点击该列单元格时执行，row 为当前行数据。',
      example: `// 例：点击单号列打开详情\nif (row.id) openForm('detail', row.id);`,
    },
    {
      code: 'visible',
      label: '是否显示列',
      desc: '返回 false 时该列在运行期隐藏。',
      example: `// 例：没有权限时隐藏金额列\nreturn form.showAmount !== false;`,
    },
  ],
  form: [
    {
      code: 'afterCreate',
      label: '表单创建后',
      desc: '表单实例创建完成后执行一次（编辑页加载完成后触发）。',
      example: `// 例：默认只查本月\nform.createTime = [startOfMonth(), now()];`,
    },
    {
      code: 'formCreated',
      label: '表单初始化完成',
      desc: '表单结构与控件挂载完成后执行，可初始化默认值。',
      example: `// 例：初始化默认负责人\nif (!form.ownerId) setValue('ownerId', user.userId);`,
    },
    {
      code: 'beforeLoadFormData',
      label: '加载表单数据前',
      desc: '编辑页拉取回显数据前执行，可改写查询条件。',
      example: `// 例：加载前记录时间\nconsole.log('beforeLoadFormData');`,
    },
    {
      code: 'afterLoadFormData',
      label: '加载表单数据后',
      desc: '回显数据加载完成后执行，可做数据联动。',
      example: `// 例：回显后联动部门\nif (form.deptId) message('已载入');`,
    },
    {
      code: 'beforeCommitFormData',
      label: '提交数据前',
      desc: '表单数据组装提交前执行，可补全/校验字段。',
      example: `// 例：提交前补全备注\nform.remark = form.remark || '无';`,
    },
    {
      code: 'beforeSave',
      label: '保存前',
      desc: '点击保存、提交前执行，返回 false 可阻断保存。',
      example: `// 例：必填校验\nif (!form.projectName) { message('请填写项目名称'); return false; }`,
    },
    {
      code: 'afterSave',
      label: '保存后',
      desc: '保存成功后执行，可提示或刷新。',
      example: `// 例：保存后刷新列表\nmessage('保存成功'); reload();`,
    },
    {
      code: 'beforeQuery',
      label: '查询前',
      desc: '点击查询、翻页前执行，可改写 form 中的条件。',
      example: `// 例：自动去掉首尾空格\nform.keyword = (form.keyword || '').trim();`,
    },
    {
      code: 'afterQuery',
      label: '查询后',
      desc: '拿到 rows/total 后执行。',
      example: `// 例：空结果提示\nif (!total) message('没有匹配的数据');`,
    },
  ],
  leftTree: [
    {
      code: 'leftTreeChange',
      label: '树节点切换',
      desc: '点击左侧树节点后执行，value 为节点值。',
      example: `// 例：选中分类后清空关键字\nform.keyword = '';`,
    },
  ],
  widget: [
    {
      code: 'visible',
      label: '是否可见',
      desc: '返回 false 时该字段隐藏。',
      example: `return form.type !== 'simple';`,
    },
    {
      code: 'disabled',
      label: '是否禁用',
      desc: '返回 true 时只读。',
      example: `return form.status === 'locked';`,
    },
    {
      code: 'change',
      label: '值改变',
      desc: '字段值变化后执行。',
      example: `if (value === 'other') setValue('remark', '');`,
    },
    {
      code: 'click',
      label: '点击',
      desc: '点击字段控件时执行。',
      example: `console.log('click', value);`,
    },
    {
      code: 'blur',
      label: '失去焦点',
      desc: '字段失去焦点时执行。',
      example: `console.log('blur');`,
    },
    {
      code: 'focus',
      label: '获得焦点',
      desc: '字段获得焦点时执行。',
      example: `console.log('focus');`,
    },
  ],
};

export const STYLE_FIELDS: Array<{
  key: keyof FormWidgetStyle;
  label: string;
  placeholder: string;
  type: 'color' | 'text';
}> = [
  {
    key: 'width',
    label: '控件宽度',
    placeholder: '如 100% / 320px',
    type: 'text',
  },
  { key: 'labelWidth', label: '标签宽度', placeholder: '如 90', type: 'text' },
  { key: 'margin', label: '外边距', placeholder: '如 0 0 8px 0', type: 'text' },
  { key: 'padding', label: '内边距', placeholder: '如 6px 10px', type: 'text' },
  { key: 'background', label: '背景色', placeholder: '#ffffff', type: 'color' },
  { key: 'borderRadius', label: '圆角', placeholder: '如 6px', type: 'text' },
  {
    key: 'border',
    label: '边框',
    placeholder: '如 1px solid #dcdfe6',
    type: 'text',
  },
  { key: 'color', label: '文字颜色', placeholder: '#303133', type: 'color' },
  { key: 'fontSize', label: '字号', placeholder: '如 13', type: 'text' },
  {
    key: 'textAlign',
    label: '对齐',
    placeholder: 'left / center / right',
    type: 'text',
  },
];

export function uid(prefix = 'w'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

export function numberOr(value: any, fallback: number): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** 把后端 widgetJson 归一为设计器文档；同时兼容 v4 旧控件结构。 */
export function normalizeDoc(
  view: {
    formId?: string;
    formCode?: string;
    viewId?: string;
    viewType: number;
    widgetJson?: null | string;
  },
  fieldColumns: FormFieldModel[] = [],
): FormDesignDoc {
  let root: any;
  try {
    root = view.widgetJson ? JSON.parse(view.widgetJson) : {};
  } catch {
    root = {};
  }
  const pc = root.pc ?? root;
  const rawSize = pc.size;
  const formSize =
    rawSize === undefined || rawSize === null || rawSize === ''
      ? 'default'
      : rawSize;
  const isQuery = [1, 2].includes(view.viewType);
  const filterRaw = pc.filter ?? {};
  const leftRaw = pc.leftTree ?? {};
  const tableRaw: FormDesignTableWidget = pc.tableWidget ?? {
    tableColumnList: [],
    operationList: [],
  };
  const widgetsRaw: FormFieldModel[] = Array.isArray(pc.widgetList)
    ? pc.widgetList
    : [];
  const columnsRaw: FormFieldModel[] = Array.isArray(tableRaw.tableColumnList)
    ? tableRaw.tableColumnList
    : [];
  const fieldByKey = new Map<string, FormFieldModel>();
  fieldColumns.forEach((f) => {
    const key = f.fieldKey || f.column;
    if (key) fieldByKey.set(key, f);
  });

  const doc: FormDesignDoc = {
    viewId: view.formId || view.viewId || '',
    viewType: view.viewType,
    formKey: pc.formKey || root.formKey || view.formCode || '',
    layout: pc.layout === 'tree' ? 'tree' : 'flat',
    labelWidth: parsePx(pc.labelWidth, 110),
    labelPosition: ['left', 'right', 'top'].includes(pc.labelPosition)
      ? pc.labelPosition
      : 'right',
    size: formSize,
    filter: {
      itemWidth: numberOr(filterRaw.itemWidth, 260),
      gutter: numberOr(filterRaw.gutter, 16),
      columns: numberOr(filterRaw.columns, 3),
      labelWidth: numberOr(filterRaw.labelWidth, 90),
      labelPosition: ['left', 'right', 'top'].includes(filterRaw.labelPosition)
        ? filterRaw.labelPosition
        : 'right',
      collapsible: filterRaw.collapsible ?? true,
      defaultRows: numberOr(filterRaw.defaultRows, 1),
      showSearch: filterRaw.showSearch ?? true,
      showReset: filterRaw.showReset ?? true,
      searchText: filterRaw.searchText || '查询',
      resetText: filterRaw.resetText || '重置',
      hideLabel: filterRaw.hideLabel ?? false,
    },
    leftTree: {
      enabled: leftRaw.enabled ?? false,
      title: leftRaw.title || '分类',
      width: numberOr(leftRaw.width, 240),
      dictCode: leftRaw.dictCode || '',
      field: leftRaw.field || '',
      showSearch: leftRaw.showSearch ?? true,
      searchPlaceholder: leftRaw.searchPlaceholder || '输入关键字过滤',
      defaultExpandAll: leftRaw.defaultExpandAll ?? true,
      showAllNode: leftRaw.showAllNode ?? true,
      allLabel: leftRaw.allLabel || '全部',
      events: Array.isArray(leftRaw.events) ? leftRaw.events : [],
    },
    table: {
      tableId: tableRaw.tableId,
      datasourceId: tableRaw.datasourceId,
      paged: tableRaw.paged ?? true,
      pageSize: numberOr(tableRaw.pageSize, 20),
      pageSizes: tableRaw.pageSizes?.length
        ? tableRaw.pageSizes
        : [10, 20, 50, 100],
      showIndex: tableRaw.showIndex ?? true,
      border: tableRaw.border ?? true,
      stripe: tableRaw.stripe ?? false,
      height: tableRaw.height,
      maxHeight: tableRaw.maxHeight,
      orderColumn: tableRaw.orderColumn,
      orderAsc: tableRaw.orderAsc ?? true,
      likeQueryColumn: tableRaw.likeQueryColumn ?? [],
      tree: tableRaw.tree ?? false,
      pidColumn: tableRaw.pidColumn || '',
      treeExpandAll: tableRaw.treeExpandAll ?? true,
      columns: columnsRaw.map((c, i) => normalizeColumn(c, i)),
      operationList: tableRaw.operationList ?? pc.operationList ?? [],
      styleConfig: tableRaw.styleConfig ?? {},
    },
    widgetList: widgetsRaw.map((w, i) => normalizeWidget(w, i, fieldByKey)),
    formEventList: Array.isArray(pc.formEventList) ? pc.formEventList : [],
    formStyle: pc.formStyle ?? {},
    operationList: pc.operationList ?? [],
    charts: Array.isArray(pc.charts) ? pc.charts : [],
    mobile: root.mobile,
    raw: root,
  };
  // 查询视图如果条件为空，按字段模型的 isQuery 兜底生成，避免设计器空白
  if (isQuery && doc.widgetList.length === 0) {
    doc.widgetList = fieldColumns
      .filter((f) => f.isQuery)
      .map((f, i) => widgetFromColumn(f, i, fieldByKey));
  }
  if (isQuery && doc.table.columns.length === 0) {
    doc.table.columns = fieldColumns
      .filter((f) => f.isList)
      .map((f, i) => columnFromField(f, i));
  }
  return doc;
}

function normalizeWidget(
  w: FormFieldModel,
  index: number,
  fieldByKey: Map<string, FormFieldModel>,
): DesignWidget {
  const field = w.fieldKey || (w as any).field || w.column || '';
  const model = fieldByKey.get(field);
  const dictCode = w.dictCode || w.props?.dictInfo?.dictCode || model?.dictCode;
  const rawType = w.widgetType || 'input';
  // 绑了字典却仍是 input 的旧配置，自动按字典下拉渲染，避免“有字典却要手输编码”。
  const legacyType =
    dictCode && ['input', 'select'].includes(rawType) ? 'dictSelect' : rawType;
  const widgetType = (legacyType as WidgetKind) || 'input';
  let childRaw: FormFieldModel[] = [];
  if (Array.isArray(w.childWidgetList)) {
    childRaw = w.childWidgetList;
  } else if (Array.isArray((w as any).children)) {
    childRaw = (w as any).children as FormFieldModel[];
  }
  const widget: DesignWidget = {
    key: w.key || `${field}_${index}`,
    field,
    column: w.column || model?.column || field,
    label: w.label || model?.label || field,
    widgetType,
    filterType: numberOr(w.filterType ?? model?.filterType ?? 2, 2),
    visible: w.visible ?? true,
    advanced: w.advanced ?? false,
    span: numberOr((w as any).span ?? w.width, 12),
    itemWidth: numberOr(w.itemWidth, 0),
    defaultValue: w.defaultValue,
    placeholder:
      w.placeholder || w.props?.placeholder || model?.placeholder || '',
    required: w.required ?? model?.required ?? false,
    dictCode,
    dictMultiple: w.props?.multiple ?? false,
    props: { ...w.props },
    events: Array.isArray(w.events) ? w.events : [],
    styleConfig: w.styleConfig ?? {},
    options: w.options,
    autoFill: w.autoFill || model?.autoFill,
    autoFillJson: w.autoFillJson || model?.autoFillJson,
    variableName: w.variableName || undefined,
  };
  if (isPresetKind(widgetType)) {
    widget.props = withPresetDefaults(widgetType, widget.props);
  }
  if (isContainerKind(widgetType)) {
    widget.children = childRaw.map((c, i) => normalizeWidget(c, i, fieldByKey));
    applyContainerDefaults(widget);
  }
  return widget;
}

/** 容器/标题节点的缺省样式与标题兜底，避免运行时缺字段报错。 */
function applyContainerDefaults(widget: DesignWidget) {
  const props = widget.props ?? {};
  if (widget.widgetType === 'title') {
    props.bgColor ??= props.bgColor || '';
    props.textColor ??= props.textColor || '';
    props.fontSize ??= props.fontSize || 14;
    props.showBar ??= props.showBar !== false;
  }
  if (widget.widgetType === 'card') {
    props.bordered ??= props.bordered !== false;
    props.shadow ??= props.shadow || 'never';
  }
  if (widget.widgetType === 'tableContainer') {
    props.tableRows ??= 2;
    props.tableCols ??= 2;
    props.cellGap ??= 8;
  }
  if (widget.widgetType === 'collapse') {
    props.accordion ??= false;
  }
  widget.props = props;
  if (!widget.label && widget.widgetType === 'block') widget.label = '基础块';
  if (!widget.label && widget.widgetType === 'card') widget.label = '卡片';
  if (!widget.label && widget.widgetType === 'tabs') widget.label = '标签页';
  if (!widget.label && widget.widgetType === 'collapse')
    widget.label = '折叠面板';
  if (!widget.label && widget.widgetType === 'title') widget.label = '标题';
  if (!widget.label && widget.widgetType === 'tableContainer')
    widget.label = '表格容器';
}

function normalizeColumn(c: FormFieldModel, index: number): TableColumnDesign {
  // 兼容手工/导入的旧配置：只写了 key、没写 fieldKey/column 时，key 往往就是字段名。
  const field = c.fieldKey || c.column || c.key || '';
  return {
    key: c.key || `${field}_col_${index}`,
    field,
    label: c.label || field,
    widgetType: c.widgetType || 'input',
    dictCode: c.dictCode,
    width: numberOr(c.width, 0),
    minWidth: numberOr(c.minWidth, 90),
    align: (c.align as any) || 'left',
    fixed: (c.fixed as any) || '',
    sortable: c.sortable ?? false,
    show: c.show ?? true,
    className: c.className || '',
    styleConfig: c.styleConfig ?? {},
    events: Array.isArray(c.events) ? c.events : [],
    autoFill: c.autoFill,
    autoFillJson: c.autoFillJson,
    statType: (['sum', 'avg', 'count', 'max', 'min'] as const).includes(
      c.statType as any,
    )
      ? (c.statType as any as TableColumnDesign['statType'])
      : '',
    groupTitle: typeof c.groupTitle === 'string' ? c.groupTitle : '',
    merge: c.merge === true,
  };
}

export function widgetFromColumn(
  f: FormFieldModel,
  index: number,
  fieldByKey?: Map<string, FormFieldModel>,
): DesignWidget {
  return normalizeWidget(
    {
      ...f,
      key: `${f.fieldKey || f.column}_${index}`,
      widgetType: mapWidget(f),
      filterType: f.filterType ?? defaultFilterForWidget(mapWidget(f)),
    },
    index,
    fieldByKey ?? new Map(),
  );
}

export function columnFromField(
  f: FormFieldModel,
  index: number,
): TableColumnDesign {
  return {
    key: `${f.fieldKey || f.column}_col_${index}`,
    field: f.fieldKey || f.column || '',
    label: f.label || f.column || '',
    widgetType: f.widgetType || 'input',
    dictCode: f.dictCode,
    width: numberOr(f.width, 0),
    minWidth: numberOr(f.minWidth, 90),
    align: 'left',
    fixed: '',
    sortable: false,
    show: true,
    className: '',
    styleConfig: {},
    events: [],
    groupTitle: '',
    merge: false,
  };
}

export function mapWidget(f: FormFieldModel): WidgetKind {
  const type = f.widgetType || 'input';
  if (f.dictCode && (type === 'input' || type === 'select'))
    return 'dictSelect';
  if (type === 'datetime') return 'datetime';
  if (type === 'date') return 'date';
  if (type === 'daterange' || type === 'dateRange') return 'dateRange';
  if (type === 'number' || type === 'inputNumber') return 'number';
  if (type === 'textarea') return 'textarea';
  if (type === 'switch') return 'switch';
  if (type.includes('user')) return 'userSelect';
  if (type.includes('dept')) return 'deptSelect';
  if (type === 'select') return 'select';
  if (type === 'radio') return 'radio';
  if (type === 'checkbox') return 'checkbox';
  return (type as WidgetKind) || 'input';
}

export function defaultFilterForWidget(type: WidgetKind): number {
  if (type === 'dateRange' || type === 'numberRange') return 3;
  if (type === 'input' || type === 'textarea') return 2;
  return 1;
}

export function parsePx(value: any, fallback: number): number {
  if (typeof value === 'number') return value;
  const n = Number(String(value ?? '').replace('px', ''));
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** 把设计器文档写回 widgetJson（pc 段；mobile 原样保留）。 */
export function buildWidgetJson(doc: FormDesignDoc): string {
  const { columns, ...tableRest } = doc.table;
  const pc = {
    formKey: doc.formKey,
    labelWidth: `${doc.labelWidth}px`,
    labelPosition: doc.labelPosition,
    size: doc.size,
    layout: doc.layout,
    filter: doc.filter,
    leftTree: doc.leftTree,
    formEventList: doc.formEventList,
    formStyle: doc.formStyle,
    charts: doc.charts,
    operationList: doc.operationList,
    widgetList: doc.widgetList.map(widgetJson),
    tableWidget: {
      ...tableRest,
      tableColumnList: columns.map((column) => columnJson(column)),
    },
  };
  const root: Record<string, any> = {};
  // 顶层只保留移动端配置与未知扩展字段，避免把 pc 的旧同名结构再抄一遍。
  if (doc.mobile !== undefined) root.mobile = doc.mobile;
  const knownPcKeys = new Set([
    'charts',
    'filter',
    'formEventList',
    'formKey',
    'formStyle',
    'labelPosition',
    'labelWidth',
    'layout',
    'leftTree',
    'operationList',
    'size',
    'tableWidget',
    'widgetList',
  ]);
  Object.entries(doc.raw ?? {}).forEach(([key, value]) => {
    if (key !== 'mobile' && key !== 'pc' && !knownPcKeys.has(key))
      root[key] = value;
  });
  root.pc = pc;
  return JSON.stringify(root);
}

function widgetJson(w: DesignWidget) {
  const node: Record<string, any> = {
    key: w.key,
    field: w.field,
    fieldKey: w.field,
    column: w.column,
    label: w.label,
    title: w.label,
    widgetType: w.widgetType,
    type: w.widgetType,
    filterType: w.filterType,
    visible: w.visible,
    advanced: w.advanced,
    span: w.span,
    width: w.span,
    itemWidth: w.itemWidth || undefined,
    placeholder: w.placeholder,
    required: w.required,
    defaultValue: w.defaultValue,
    dictCode: w.dictCode || undefined,
    props: {
      ...w.props,
      placeholder: w.placeholder,
      multiple: w.dictMultiple,
    },
    events: w.events,
    styleConfig: w.styleConfig,
    isQuery: w.filterType > 0,
    isForm: true,
    showOrder: 0,
    options: w.options,
    autoFill: w.autoFill || undefined,
    autoFillJson: w.autoFillJson || undefined,
    variableName: w.variableName || undefined,
  };
  if (isContainerKind(w.widgetType)) {
    const children = (w.children ?? []).map((child) => widgetJson(child));
    if (children.length > 0) node.childWidgetList = children;
  }
  return node;
}

/** 递归查找节点（按 key）。 */
export function findWidgetRecursive(
  list: DesignWidget[],
  key?: string,
): DesignWidget | undefined {
  if (!key) return undefined;
  for (const w of list) {
    if (w.key === key) return w;
    if (w.children?.length) {
      const hit = findWidgetRecursive(w.children, key);
      if (hit) return hit;
    }
  }
  return undefined;
}

/** 递归查找节点的直接父节点（根层节点无父级，返回 undefined）。 */
export function findWidgetParent(
  list: DesignWidget[],
  key?: string,
): DesignWidget | undefined {
  if (!key) return undefined;
  for (const w of list) {
    if (w.children?.length) {
      if (w.children.some((c) => c.key === key)) return w;
      const hit = findWidgetParent(w.children, key);
      if (hit) return hit;
    }
  }
  return undefined;
}

/** 递归查找节点所在的直接父级数组与父节点。 */
export function findChildList(
  list: DesignWidget[],
  key: string,
  parent?: DesignWidget,
):
  | undefined
  | { child: DesignWidget; list: DesignWidget[]; parent?: DesignWidget } {
  for (const w of list) {
    if (w.key === key) return { child: w, list, parent };
    if (w.children?.length) {
      const hit = findChildList(w.children, key, w);
      if (hit) return hit;
    }
  }
  return undefined;
}

/** 递归删除节点，返回是否命中。 */
export function removeWidgetRecursive(
  list: DesignWidget[],
  key: string,
): boolean {
  const idx = list.findIndex((w) => w.key === key);
  if (idx !== -1) {
    list.splice(idx, 1);
    return true;
  }
  for (const w of list) {
    if (w.children?.length && removeWidgetRecursive(w.children, key))
      return true;
  }
  return false;
}

/** 递归收集可绑定字段（剔除容器节点、纯展示/动作控件与分割线）。 */
export function flattenFormWidgets(list: DesignWidget[]): DesignWidget[] {
  const out: DesignWidget[] = [];
  const walk = (nodes: DesignWidget[]) => {
    for (const w of nodes) {
      if (isContainerKind(w.widgetType)) {
        if (w.children?.length) walk(w.children);
      } else if (!isNonFieldKind(w.widgetType)) {
        out.push(w);
      }
    }
  };
  walk(list);
  return out;
}

/** 判断 ancestorKey 是否为 targetKey 的祖先（防止容器循环嵌套）。 */
export function isAncestorKey(
  list: DesignWidget[],
  ancestorKey: string,
  targetKey: string,
): boolean {
  const ancestor = findWidgetRecursive(list, ancestorKey);
  if (!ancestor?.children?.length) return false;
  return Boolean(findWidgetRecursive(ancestor.children, targetKey));
}

function columnJson(c: TableColumnDesign) {
  return {
    key: c.key,
    fieldKey: c.field,
    column: c.field,
    label: c.label,
    title: c.label,
    widgetType: c.widgetType,
    dictCode: c.dictCode || undefined,
    width: c.width,
    minWidth: c.minWidth,
    align: c.align,
    fixed: c.fixed,
    sortable: c.sortable,
    show: c.show,
    className: c.className,
    styleConfig: c.styleConfig,
    events: c.events,
    isList: true,
    showOrder: 0,
    statType: c.statType || undefined,
    groupTitle: c.groupTitle?.trim() || undefined,
    merge: c.merge === true || undefined,
    autoFill: c.autoFill || undefined,
    autoFillJson: c.autoFillJson || undefined,
  };
}
