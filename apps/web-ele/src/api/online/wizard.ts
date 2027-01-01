/**
 * 运行时渲染兼容层：旧调用名保留，实际走表单中心端点。
 * 新代码请直接用 `renderForm` / `aggregateForm`（api/online/formCenter.ts）。
 *
 * 渲染入参支持 formId（入口视图 id）；缺省 formId 时可只传 pageCode（v6 页面编码），
 * 后端按页面默认入口视图解析，供运行时直链/刷新入口复用。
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
