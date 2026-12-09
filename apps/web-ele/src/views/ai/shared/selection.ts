import type { ResourceSelection } from '#/api/ai';

/**
 * 三态资源选择列（`"all"` / 数组 / NULL）的读写。
 *
 * NULL 的语义按列不同：MCP 历史留空表示「全部」，技能/知识库留空表示「不绑定」，
 * 所以读取时必须显式传 fallback，不能统一当成空数组。
 */
export function readSelection(
  json: null | string | undefined,
  fallback: ResourceSelection,
): ResourceSelection {
  if (!json) {
    return fallback;
  }
  try {
    const parsed = JSON.parse(json);
    if (parsed === 'all') {
      return 'all';
    }
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
  } catch {
    // 脏数据按 fallback 处理，保存时会被 writeSelection 归一化覆盖。
  }
  return fallback;
}

export function writeSelection(selection: ResourceSelection): string {
  return selection === 'all' ? '"all"' : JSON.stringify(selection);
}

export function isAllSelection(selection: ResourceSelection): boolean {
  return selection === 'all';
}

/** JSON 字符串数组列（标签、示例问题、共享部门）→ 数组。 */
export function readStringList(json: null | string | undefined): string[] {
  if (!json) {
    return [];
  }
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string')
      : [];
  } catch {
    return [];
  }
}

/** 空数组写 undefined，避免后端把「没填」当成一次无意义的清空。 */
export function writeStringList(list: string[]): string | undefined {
  return list.length === 0 ? undefined : JSON.stringify(list);
}

/** 0/1 整数列 ↔ 开关。 */
export function toFlag(value: boolean): number {
  return value ? 1 : 0;
}
