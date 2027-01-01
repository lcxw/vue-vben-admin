/**
 * 在线表单运行时查询接口（R4 / R5 / 追加接口）。
 *
 * 类型与请求函数集中在本文件，供 FE-2（运行时视图）复用；设计器侧不直接调用。
 * 后端按 formId 做 view 权限校验，标签列约定见规格 R4。
 */
import { requestClient } from '#/api/request';

// ---------------- lookup（单/多引用弹窗选择） ----------------

export interface LookupReq {
  formId: string;
  /** 二选一：表模型 Id 或表名 */
  tableModelId?: string;
  tableName?: string;
  keyword?: string;
  filters?: Record<string, unknown>;
  pageNum?: number;
  pageSize?: number;
  /** 非空时按 id 集合返回（多选回显） */
  ids?: Array<string | number>;
}

export interface LookupRow extends Record<string, unknown> {
  id: string | number;
  /** 显示文本（标签列翻译结果） */
  _label: string;
}

export interface LookupColumnMeta {
  columnName: string;
  columnComment?: string;
}

export interface LookupResult {
  rows: LookupRow[];
  total: number;
  pkColumn?: string;
  labelColumn?: string;
  columns: LookupColumnMeta[];
}

export interface TreeReq {
  formId: string;
  tableModelId?: string;
  tableName?: string;
  /** 父级列，如 parent_id */
  parentColumn: string;
  labelColumn?: string;
  /** 排除自身（编辑上级时避免选到自己/子级） */
  excludeId?: string | number;
}

export interface TreeRow {
  id: string | number;
  parentId: string | number | null;
  label: string;
}

export interface TreeResult {
  rows: TreeRow[];
  parentColumn?: string;
  pkColumn?: string;
}

export interface UserLookupReq {
  formId: string;
  keyword?: string;
  limit?: number;
}

export interface UserLookupRow {
  userId: string;
  username: string;
  realName?: string;
  departmentId?: string;
  departmentName?: string;
}

export interface CurrentUserVO {
  userId: string;
  username: string;
  realName?: string;
  departmentId?: string;
  departmentName?: string;
}

/** 已发布表单下拉（菜单管理选择用，R7） */
export interface PublishedOption {
  pageId: string;
  pageCode: string;
  pageName: string;
  queryViewId?: string;
  categoryName?: string;
}

/** POST /online/run/lookup */
export function runLookup(data: LookupReq): Promise<LookupResult> {
  return requestClient.post<LookupResult>('/online/run/lookup', data);
}

/** POST /online/run/tree（平铺返回，前端建树） */
export function runTree(data: TreeReq): Promise<TreeResult> {
  return requestClient.post<TreeResult>('/online/run/tree', data);
}

/** POST /online/run/userLookup */
export function runUserLookup(data: UserLookupReq): Promise<UserLookupRow[]> {
  return requestClient.post<UserLookupRow[]>('/online/run/userLookup', data);
}

/** POST /online/run/currentUser：当前登录用户摘要（预填创建人/申请人等） */
export function getCurrentUser(formId: string): Promise<CurrentUserVO> {
  return requestClient.post<CurrentUserVO>('/online/run/currentUser', { formId });
}

/** GET/POST /online/form/publishedOptions：已发布表单下拉（未加权限注解，登录即可） */
export function listPublishedOptions(): Promise<PublishedOption[]> {
  return requestClient.post<PublishedOption[]>('/online/form/publishedOptions', {});
}
