/**
 * 数据建模工作台（v6）专用 API 与类型补充。
 *
 * 既有模型 CRUD 已在 api/online/modeler.ts（类型偏窄），本文件不改动既有 api 文件；
 * 以后端实体（ModelDatasource / ModelTable / ModelColumn / ModelEdge）为准补齐扩展字段，
 * 新增的类型与请求统一复用 requestClient，端点沿用 /online/modeler/**。
 */
import { requestClient } from '#/api/request';

const BASE = '/online/modeler';

/** 数据源（zz_online_ds） */
export interface ModelDatasourceV6 {
  dsId?: string;
  code: string;
  name: string;
  dblinkCode?: string;
  remark?: string;
  enabled?: number;
  createTime?: string;
}

/** 表模型（zz_online_ds_table） */
export interface ModelTableV6 {
  tableModelId?: string;
  dsId: string;
  tableName: string;
  tableComment?: string;
  primaryKey?: string;
  logicDeleteCol?: string;
  sortCol?: string;
  idStrategy?: string;
  remark?: string;
  enabled?: number;
}

/** 字段模型（zz_online_ds_column） */
export interface ModelColumnV6 {
  columnModelId?: string;
  tableModelId: string;
  columnName: string;
  columnComment?: string;
  dataType?: string;
  widgetType?: string;
  dictCode?: string;
  isPk?: number;
  isNullable?: number;
  isVirtual?: number;
  /** 字段语义：normal/dict/user/dept/createTime/updateTime... */
  fieldKind?: string;
  /** 是否查询条件 */
  isQuery?: number;
  /** 是否列表展示 */
  isList?: number;
  /** 是否表单展示 */
  isForm?: number;
  /** 查询方式：1等于 2模糊 3范围 4IN 5大于 6小于 */
  filterType?: number;
  validationJson?: string;
  defaultValue?: string;
  showOrder?: number;
  remark?: string;
  enabled?: number;
  /** 自动填充枚举：CREATE_BY/CREATE_DEPT/APPLICANT/APPLICANT_DEPT/AUTO_CODE/CURRENT_TIME */
  autoFill?: string;
  /** 自动编码规则 JSON 字符串（AUTO_CODE） */
  autoFillJson?: string;
}

/** 关系边（zz_online_ds_edge） */
export interface ModelEdgeV6 {
  edgeId?: string;
  edgeName?: string;
  fromTableId: string;
  fromColumn: string;
  toTableId: string;
  toColumn: string;
  /** ONE_TO_ONE / ONE_TO_MANY / MANY_TO_ONE / MANY_TO_MANY */
  cardinality?: string;
  /** INNER / LEFT */
  joinType?: string;
  /** DIRECTED / UNDIRECTED */
  direction?: string;
  /** M:N 桥接表 Id */
  bridgeTableId?: string;
  /** 桥接表中引用起点表的列 */
  bridgeFromCol?: string;
  /** 桥接表中引用终点表的列 */
  bridgeToCol?: string;
  alias?: string;
  showOrder?: number;
  enabled?: number;
}

// ---------------- 数据源 ----------------

export async function listDatasources(): Promise<ModelDatasourceV6[]> {
  return requestClient.post<ModelDatasourceV6[]>(`${BASE}/ds/list`, {});
}

export async function saveDatasource(
  data: ModelDatasourceV6,
): Promise<ModelDatasourceV6> {
  return requestClient.post<ModelDatasourceV6>(`${BASE}/ds/save`, data);
}

// ---------------- 表模型 ----------------

export async function listTables(dsId: string): Promise<ModelTableV6[]> {
  return requestClient.post<ModelTableV6[]>(`${BASE}/table/list`, { dsId });
}

export async function saveTable(data: ModelTableV6): Promise<ModelTableV6> {
  return requestClient.post<ModelTableV6>(`${BASE}/table/save`, data);
}

export async function deleteTable(tableModelId: string): Promise<void> {
  await requestClient.post(`${BASE}/table/delete`, { tableModelId });
}

// ---------------- 字段模型 ----------------

export async function listColumns(
  tableModelId: string,
): Promise<ModelColumnV6[]> {
  return requestClient.post<ModelColumnV6[]>(`${BASE}/column/list`, {
    tableModelId,
  });
}

export async function saveColumn(data: ModelColumnV6): Promise<ModelColumnV6> {
  return requestClient.post<ModelColumnV6>(`${BASE}/column/save`, data);
}

// ---------------- 关系边 ----------------

export async function listEdges(dsId: string): Promise<ModelEdgeV6[]> {
  return requestClient.post<ModelEdgeV6[]>(`${BASE}/edge/list`, { dsId });
}

export async function saveEdge(data: ModelEdgeV6): Promise<ModelEdgeV6> {
  return requestClient.post<ModelEdgeV6>(`${BASE}/edge/save`, data);
}

export async function deleteEdge(edgeId: string): Promise<void> {
  await requestClient.post(`${BASE}/edge/delete`, { edgeId });
}
