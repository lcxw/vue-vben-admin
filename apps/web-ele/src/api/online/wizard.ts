/**
 * 运行时渲染兼容层：旧调用名保留，实际走表单中心端点。
 * 新代码请直接用 `renderForm` / `aggregateForm`（api/online/formCenter.ts）。
 *
 * 渲染入参以 formId（入口视图 id）为准；pageCode 为 v6 页面编码，后端暂未消费时
 * 多余字段被忽略，契约支持后可用于按页面编码解析入口视图。
 */
import type { AggregateChart, FormRenderVo } from './types';

import { requestClient } from '#/api/request';

export function renderFormRuntime(
  formId: string,
  pageCode?: string,
): Promise<FormRenderVo> {
  return requestClient.post<FormRenderVo>('/online/form/render', {
    formId,
    ...(pageCode ? { pageCode } : {}),
  });
}

export function aggregateOnlineForm(formId: string): Promise<AggregateChart[]> {
  return requestClient.post<AggregateChart[]>('/online/form/aggregate', {
    formId,
  });
}
