/**
 * 在线表单运行时按钮级权限判断（v6）。
 *
 * 权限模型：
 * - 后端 render 下发 `permCodes: Record<action, 权限码>`，action ∈ view/add/edit/delete/export/import；
 * - 前端只负责按钮显隐，安全边界仍在后端运行时鉴权（/online/run/** 按
 *   `online:form:<pageCode>:<action>` 校验），前端判断不承担安全责任；
 * - 旧后端/旧协议不下发 `permCodes` 时整体放行，保持 v5 兼容行为；
 * - 后端 `actions` 为非空数组时，未出现在 actions 中的动作视为能力未开放，直接隐藏。
 *
 * 超管判定依据（见 apps/web-ele/src/api/core/user.ts 的 toUserInfo 与种子 SQL
 * oidc-demo.sql / V6__missing_system_tables_and_user_columns.sql）：
 * - 后端 `user_info.user_type=0` 表示管理员，但该字段未透传到前端 UserInfo，前端拿不到；
 * - 种子管理员 `userId=1`、`username=admin`；角色码种子里管理员绑定的是 basic/test/devloper，
 *   并未绑定 root/admin 角色，因此不能只靠角色码判定；
 * - 故 root 判定：userId=1 或 username=admin/root 优先，角色码含 root/superadmin/admin 兜底。
 */
import type { FormOperation, FormRenderVo } from '#/api/online';

import { useAccessStore, useUserStore } from '@vben/stores';

/** 运行时动作码（与后端 permCodes 的 key 对齐） */
export type RuntimeAction =
  | 'add'
  | 'delete'
  | 'edit'
  | 'export'
  | 'import'
  | 'view';

const ROOT_USER_IDS = new Set(['1']);
const ROOT_USERNAMES = new Set(['admin', 'root']);
const ROOT_ROLE_CODES = new Set(['admin', 'root', 'superadmin']);

/**
 * 橙单 operation.type → 运行时 action。
 * 0新建 1编辑 2删除 10批量删除 3导出 4导入 20详情 30保存 31取消
 */
export function actionOfOp(type: number): RuntimeAction {
  switch (type) {
    case 0: {
      return 'add';
    }
    case 1:
    case 30:
    case 31: {
      return 'edit';
    }
    case 2:
    case 10: {
      return 'delete';
    }
    case 3: {
      return 'export';
    }
    case 4: {
      return 'import';
    }
    case 20: {
      return 'view';
    }
    default: {
      return 'view';
    }
  }
}

/** 当前用户是否为超级管理员（前端兜底判定，详见文件头注释）。 */
function isSuperAdmin(): boolean {
  const userStore = useUserStore();
  const user = userStore.userInfo;
  if (!user) return false;
  if (ROOT_USER_IDS.has(String(user.userId))) return true;
  if (ROOT_USERNAMES.has(String(user.username))) return true;
  const roles = ((user as { roles?: unknown[] }).roles ?? []).map((r) =>
    String(r).toLowerCase(),
  );
  return roles.some((r) => ROOT_ROLE_CODES.has(r));
}

/**
 * 判断当前用户是否允许执行某动作。
 *
 * @param render 运行时渲染报文（FormRenderVo）
 * @param action 运行时动作码
 *
 * 判定顺序：
 * 1. render 为空 → 放行（兼容无报文场景）；
 * 2. `render.actions` 非空且不含该动作 → 隐藏（后端未开放此能力）；
 * 3. `render.permCodes` 未命中该动作（旧协议/缺省）→ 放行；
 * 4. 命中权限码 → 超管放行，否则需 accessStore.accessCodes 包含该码。
 */
export function canAction(
  render: FormRenderVo | null | undefined,
  action: RuntimeAction,
): boolean {
  if (!render) return true;
  if (
    Array.isArray(render.actions) &&
    render.actions.length > 0 &&
    !render.actions.includes(action)
  ) {
    return false;
  }
  const code = render.permCodes?.[action];
  if (!code) return true;
  if (isSuperAdmin()) return true;
  const accessStore = useAccessStore();
  return (accessStore.accessCodes ?? []).includes(code);
}

/**
 * 按权限过滤操作列表（`enabled=false` 的一并剔除），用于查询页工具栏与行操作。
 */
export function filterOperations<T extends FormOperation>(
  render: FormRenderVo | null | undefined,
  ops: Array<T> | null | undefined,
): T[] {
  return (ops ?? []).filter(
    (op) => op.enabled !== false && canAction(render, actionOfOp(op.type)),
  );
}
