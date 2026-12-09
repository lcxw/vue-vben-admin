import type { RouteRecordRaw } from 'vue-router';

/**
 * AI 应用内置路由（mixed 模式）。
 * 后端菜单种子：backend/.../system-server/src/main/resources/sql/V29__ai_application_menu.sql
 * 菜单 name 必须与这里的 name 一致，component 形如 '/ai/xxx/index.vue'。
 */
const routes: RouteRecordRaw[] = [
  {
    meta: {
      icon: 'lucide:sparkles',
      order: 47,
      title: 'AI 应用',
    },
    name: 'AI',
    path: '/ai',
    children: [
      {
        meta: { icon: 'lucide:message-circle', title: 'AI 聊天' },
        name: 'AiChat',
        path: 'chat',
        component: () => import('#/views/ai/chat/index.vue'),
      },
      {
        meta: { icon: 'lucide:folder-open', title: '工作区' },
        name: 'AiWorkspace',
        path: 'workspace',
        component: () => import('#/views/ai/workspace/index.vue'),
      },
      {
        meta: { icon: 'lucide:activity', title: 'Agent Trace' },
        name: 'AiTrace',
        path: 'trace',
        component: () => import('#/views/ai/trace/index.vue'),
      },
      {
        meta: { icon: 'lucide:brain', title: '模型配置' },
        name: 'AiModel',
        path: 'model',
        component: () => import('#/views/ai/model/index.vue'),
      },
      {
        meta: { icon: 'lucide:plug', title: 'MCP 配置' },
        name: 'AiMcp',
        path: 'mcp',
        component: () => import('#/views/ai/mcp/index.vue'),
      },
      {
        meta: { icon: 'lucide:book-open', title: '技能配置' },
        name: 'AiSkill',
        path: 'skill',
        component: () => import('#/views/ai/skill/index.vue'),
      },
      {
        meta: { icon: 'lucide:file-text', title: '提示词管理' },
        name: 'AiPrompt',
        path: 'prompt',
        component: () => import('#/views/ai/prompt/index.vue'),
      },
      {
        meta: { icon: 'lucide:user-cog', title: 'Agent 管理' },
        name: 'AiExpert',
        path: 'expert',
        component: () => import('#/views/ai/expert/index.vue'),
      },
      {
        meta: {
          activePath: '/ai/expert',
          hideInMenu: true,
          title: 'Agent 配置',
        },
        name: 'AiExpertConfig',
        path: 'expert/config/:id?',
        component: () => import('#/views/ai/expert/detail.vue'),
      },
      {
        meta: { icon: 'lucide:database', title: '知识库' },
        name: 'AiKnowledge',
        path: 'knowledge',
        component: () => import('#/views/ai/knowledge/index.vue'),
      },
    ],
  },
];

export default routes;
