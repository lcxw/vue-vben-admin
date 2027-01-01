import { MENU_TYPE_ONLINE_FORM } from '#/api/system/permission';

import {
  MENU_TYPE_LABEL as SHARED_MENU_TYPE_LABEL,
  MENU_TYPE_OPTIONS as SHARED_MENU_TYPE_OPTIONS,
} from '../shared/constants';

export { MENU_TYPE_ONLINE_FORM };

/**
 * 菜单类型选项（系统管理 → 菜单管理）。
 *
 * 在共享字典（目录/菜单/内嵌页/外链/按钮）基础上追加「在线表单」；
 * 共享常量被其他模块复用，这里只做菜单页局部扩展，不改 shared 文件。
 */
export const MENU_TYPE_OPTIONS = [
  ...SHARED_MENU_TYPE_OPTIONS,
  { label: '在线表单', value: MENU_TYPE_ONLINE_FORM },
];

export const MENU_TYPE_LABEL: Record<string, string> = {
  ...SHARED_MENU_TYPE_LABEL,
  [MENU_TYPE_ONLINE_FORM]: '在线表单',
};
