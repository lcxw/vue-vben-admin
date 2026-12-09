import { requestClient } from '#/api/request';

export interface AiModelConfig {
  id?: string;
  code: string;
  name: string;
  provider?: string;
  modelName: string;
  baseUrl?: string;
  apiKeyCipher?: string;
  paramsJson?: string;
  endpointPath?: string;
  timeoutMs?: number;
  vectorDimensions?: number;
  enabled?: number;
  isDefault?: number;
}

export interface McpToolInfo {
  name: string;
  qualifiedName: string;
  title?: string;
  description?: string;
  inputSchema?: Record<string, unknown>;
}

/** MCP 连通性检测结果，后端同时写回 last_check_* 列留痕。 */
export interface McpCheckResult {
  code: string;
  success: boolean;
  toolCount: number;
  elapsedMs: number;
  error?: string;
  tools: McpToolInfo[];
}

/** 'all' = 全部启用工具；数组 = 白名单；null 等同 'all'。 */
export type ResourceSelection = 'all' | string[];

export interface AiMcpServer {
  id?: string;
  code: string;
  name: string;
  description?: string;
  icon?: string;
  category?: string;
  ownerUserId?: string;
  ownerName?: string;
  sortOrder?: number;
  remark?: string;
  transport?: 'SSE' | 'STDIO' | 'STREAMABLE_HTTP';
  commandLine?: string;
  argsJson?: string;
  url?: string;
  /** 只写不读：详情接口永远返回 null，凭据通过 headerKeys 展示。 */
  headersJson?: string;
  timeoutMs?: number;
  toolAllowlistJson?: string;
  toolCount?: number;
  lastCheckAt?: string;
  lastCheckStatus?: 'FAILED' | 'SUCCESS' | 'UNKNOWN';
  lastCheckError?: string;
  lastCheckMs?: number;
  enabled?: number;
  createTime?: string;
  updateTime?: string;
  headerKeys?: string[];
  referencedByExperts?: string[];
  canManage?: boolean;
  /** 提交 true 时后端清空 headersJson。 */
  clearHeaders?: boolean;
}

export interface AiSkill {
  id?: string;
  code: string;
  name: string;
  description?: string;
  contentMd?: string;
  scope?: string;
  version?: string;
  icon?: string;
  category?: string;
  tagsJson?: string;
  ownerName?: string;
  sortOrder?: number;
  remark?: string;
  enabled?: number;
  packagePath?: string;
  packageSha256?: string;
  packageSize?: number;
  unpackedDir?: string;
  publishScope?: 'PUBLIC' | 'DEPARTMENT' | 'PRIVATE';
  allowedDeptsJson?: string;
  ownerUserId?: string;
  referencedByExperts?: string[];
  canManage?: boolean;
}

/** 技能正文体检：frontmatter 解析结果 + 被引用智能体。 */
export interface SkillInspection {
  hasFrontmatter: boolean;
  values: Record<string, string>;
  errors: string[];
  warnings: string[];
  referencedByExperts: string[];
}

export interface AiSkillVersion {
  id?: string;
  skillCode: string;
  version: string;
  packagePath?: string;
  unpackedDir?: string;
  sha256?: string;
  packageSize?: number;
  changelog?: string;
  published?: number;
  createTime?: string;
}

export interface AiPrompt {
  id?: string;
  code: string;
  title: string;
  content?: string;
  variablesJson?: string;
  version: string;
  status?: string;
}

/** 当前登录用户对某个智能体的操作能力，由后端按 owner + 可见范围计算。 */
export interface ExpertCapabilities {
  canManage: boolean;
  canRun: boolean;
  canTransfer: boolean;
  builtin: boolean;
}

export interface AiExpert {
  id?: string;
  code: string;
  name: string;
  avatar?: string;
  description?: string;
  modelCode: string;
  promptCode?: string;
  promptVersion?: string;
  skillCodesJson?: string;
  mcpCodesJson?: string;
  kbCodesJson?: string;
  sandboxType?: 'LOCAL' | 'REMOTE';
  maxIters?: number;
  enabled?: number;
  createTime?: string;
  updateTime?: string;
  // ---- 基本信息 ----
  icon?: string;
  category?: string;
  tagsJson?: string;
  welcomeText?: string;
  exampleQuestionsJson?: string;
  remark?: string;
  sortOrder?: number;
  ownerUserId?: string;
  ownerName?: string;
  visibility?: 'PUBLIC' | 'DEPARTMENT' | 'PRIVATE';
  sharedDeptIdsJson?: string;
  // ---- 模型与提示词 ----
  systemPromptOverride?: string;
  modelRetryTimes?: number;
  fallbackModelCode?: string;
  modelParamsOverrideJson?: string;
  modelTimeoutMs?: number;
  // ---- 能力绑定 ----
  preloadSkillCodesJson?: string;
  builtinToolsJson?: string;
  enableWebTools?: number;
  enablePlanMode?: number;
  enableSkillManageTool?: number;
  toolTimeoutMs?: number;
  // ---- 上下文控制 ----
  maxContextTokens?: number;
  compactionEnabled?: number;
  compactionTriggerTokens?: number;
  compactionTriggerMessages?: number;
  compactionKeepMessages?: number;
  compactionSummaryPrompt?: string;
  toolResultEvictionEnabled?: number;
  toolResultMaxChars?: number;
  toolResultPreviewChars?: number;
  // ---- 派生字段 ----
  capabilities?: ExpertCapabilities;
}

export interface ExpertValidationResult {
  valid: boolean;
  modelName?: string;
  skillCount: number;
  mcpCount: number;
  knowledgeBaseCount: number;
  errors: string[];
  warnings: string[];
}

export interface ExpertFormOption {
  value: string;
  label: string;
  disabled: boolean;
  description?: string;
}

export interface ExpertFormOptions {
  models: ExpertFormOption[];
  prompts: ExpertFormOption[];
  skills: ExpertFormOption[];
  mcpServers: ExpertFormOption[];
  knowledgeBases: ExpertFormOption[];
  builtinTools: ExpertFormOption[];
}

export interface AiConversation {
  id: string;
  userId?: string;
  expertCode: string;
  workspaceId?: string;
  title?: string;
  updatedAt?: string;
}

export interface AiWorkspace {
  id: string;
  userId?: string;
  name: string;
  sandboxType: 'LOCAL' | 'REMOTE';
  sandboxId?: string;
  localRootPath?: string;
  image?: string;
  status?: string;
  sandboxCreateMs?: number;
  skillsProvisionedAt?: string;
  skillsManifestJson?: string;
  lastUsedAt?: string;
  createdAt?: string;
}

export interface AiWorkspaceFile {
  path: string;
  directory: boolean;
  size: number;
  modifiedAt?: string;
}

export interface AiWorkspaceAttachment {
  id: string;
  conversationId: string;
  fileName: string;
  contentType: string;
  fileSize: number;
  parsed: boolean;
  createTime?: string;
}

export interface AiMessage {
  id: string;
  clientMessageId?: string;
  conversationId: string;
  role: string;
  runId?: string;
  contentJson: string;
  createdAt?: string;
}

export interface AiAgentTrace {
  id: string;
  runId: string;
  conversationId: string;
  userId?: string;
  expertCode?: string;
  agentName?: string;
  modelName?: string;
  status: string;
  startedAt?: string;
  endedAt?: string;
  durationMs?: number;
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  inputJson?: string;
  outputJson?: string;
  errorMessage?: string;
}

export interface AiAgentTraceSpan {
  id: string;
  traceId: string;
  spanType: 'MODEL' | 'SANDBOX' | 'SANDBOX_CREATE' | 'TOOL';
  name?: string;
  externalId?: string;
  status: string;
  startedAt?: string;
  endedAt?: string;
  durationMs?: number;
  inputJson?: string;
  outputJson?: string;
  tokenUsageJson?: string;
  errorMessage?: string;
}

export interface AiAgentTraceDetail {
  trace: AiAgentTrace;
  spans: AiAgentTraceSpan[];
}

export interface AiTraceQuery {
  pageNum?: number;
  pageSize?: number;
  keyword?: string;
  status?: string;
  expertCode?: string;
  startTime?: string;
  endTime?: string;
}

export interface AiTracePage {
  list: AiAgentTrace[];
  total: number;
}

export interface AiTraceSummary {
  total: number;
  running: number;
  success: number;
  error: number;
  cancelled: number;
  totalTokens: number;
  avgDurationMs: number;
}

export interface AiAgentState {
  persisted: boolean;
  contextSize: number;
}

function crud<T>(base: string) {
  return {
    list: () => requestClient.post<T[]>(`${base}/list`, {}),
    add: (entity: T) => requestClient.post<T>(`${base}/add`, entity),
    update: (entity: T) => requestClient.post<T>(`${base}/update`, entity),
    remove: async (id: string) => {
      await requestClient.post<unknown>(`${base}/delete`, { id });
    },
    toggle: async (id: string, enabled: number) => {
      await requestClient.post<unknown>(`${base}/toggle`, { id, enabled });
    },
  };
}

export const aiModelApi = {
  ...crud<AiModelConfig>('/ai/model'),
  options: () => requestClient.post<AiModelConfig[]>('/ai/model/options', {}),
  copy: (id: string) =>
    requestClient.post<AiModelConfig>('/ai/model/copy', { id }),
  test: (id: string) => requestClient.post<string>('/ai/model/test', { id }),
};

export const aiMcpApi = {
  ...crud<AiMcpServer>('/ai/mcp'),
  detail: (id: string) =>
    requestClient.post<AiMcpServer>('/ai/mcp/detail', { id }),
  references: (id: string) =>
    requestClient.post<string[]>('/ai/mcp/references', { id }),
  tools: (code: string) =>
    requestClient.post<McpToolInfo[]>('/ai/mcp/tools', { code }),
  /** 连通性检测：后端把结果、耗时、错误写回库，列表页可留痕展示。 */
  check: (id: string) =>
    requestClient.post<McpCheckResult>('/ai/mcp/check', { id }),
  saveToolAllowlist: (id: string, allowlistJson: string) =>
    requestClient.post<AiMcpServer>('/ai/mcp/tool-allowlist', {
      id,
      allowlistJson,
    }),
  reload: async () => {
    await requestClient.post<unknown>('/ai/mcp/reload', {});
  },
};

export const aiSkillApi = {
  ...crud<AiSkill>('/ai/skill'),
  detail: (id: string) => requestClient.post<AiSkill>('/ai/skill/detail', { id }),
  references: (id: string) =>
    requestClient.post<string[]>('/ai/skill/references', { id }),
  /** 正文体检：frontmatter 校验 + 被引用反查，不阻断保存，供编辑器实时提示。 */
  check: (entity: AiSkill) =>
    requestClient.post<SkillInspection>('/ai/skill/check', entity),
  visible: () => requestClient.post<AiSkill[]>('/ai/skill/visible', {}),
  versions: (skillCode: string) =>
    requestClient.post<AiSkillVersion[]>('/ai/skill/version/list', { skillCode }),
  upload: (skillCode: string, version: string, changelog: string, file: File) => {
    const form = new FormData();
    form.append('skillCode', skillCode);
    form.append('version', version);
    form.append('changelog', changelog);
    form.append('file', file);
    return requestClient.post<AiSkillVersion>('/ai/skill/version/upload', form);
  },
  publish: (skillCode: string, version: string) =>
    requestClient.post<AiSkill>('/ai/skill/version/publish', { skillCode, version }),
  packageFiles: (skillCode: string, version: string) =>
    requestClient.post<string[]>('/ai/skill/package/files', { skillCode, version }),
  readFile: (skillCode: string, version: string, path: string) =>
    requestClient.post<{ content: string }>('/ai/skill/package/file/read', {
      skillCode,
      version,
      path,
    }),
  writeFile: async (skillCode: string, version: string, path: string, content: string) => {
    await requestClient.post<unknown>('/ai/skill/package/file/write', {
      skillCode,
      version,
      path,
      content,
    });
  },
};

export const aiPromptApi = {
  ...crud<AiPrompt>('/ai/prompt'),
  publish: (id: string) =>
    requestClient.post<AiPrompt>('/ai/prompt/publish', { id }),
};

export const aiExpertApi = {
  ...crud<AiExpert>('/ai/expert'),
  detail: (id: string) => requestClient.post<AiExpert>('/ai/expert/detail', { id }),
  options: () => requestClient.post<AiExpert[]>('/ai/expert/options', {}),
  formOptions: () =>
    requestClient.post<ExpertFormOptions>('/ai/expert/form-options', {}),
  validate: (entity: AiExpert) =>
    requestClient.post<ExpertValidationResult>('/ai/expert/validate', entity),
  copy: (id: string) => requestClient.post<AiExpert>('/ai/expert/copy', { id }),
  share: (id: string, visibility: string, deptIds: string[] = []) =>
    requestClient.post<AiExpert>('/ai/expert/share', { id, visibility, deptIds }),
  transfer: (id: string, ownerUserId: string, ownerName: string) =>
    requestClient.post<AiExpert>('/ai/expert/transfer', {
      id,
      ownerUserId,
      ownerName,
    }),
};

export interface AiKnowledgeBase {
  id?: string;
  code: string;
  name: string;
  description?: string;
  embeddingModelCode: string;
  chunkSize?: number;
  chunkOverlap?: number;
  topK?: number;
  scoreThreshold?: number;
  vectorDim?: number;
  enabled?: number;
}

export interface AiKnowledgeDoc {
  id?: string;
  kbCode: string;
  fileName: string;
  fileType?: string;
  fileSize?: number;
  chunkCount?: number;
  status?: string;
  errorMsg?: string;
  createTime?: string;
}

export interface AiKnowledgeHit {
  docId: string;
  fileName: string;
  content: string;
  score: number;
}

export const aiKnowledgeApi = {
  list: () => requestClient.post<AiKnowledgeBase[]>('/ai/kb/list', {}),
  add: (entity: AiKnowledgeBase) =>
    requestClient.post<AiKnowledgeBase>('/ai/kb/add', entity),
  update: (entity: AiKnowledgeBase) =>
    requestClient.post<AiKnowledgeBase>('/ai/kb/update', entity),
  remove: async (code: string) => {
    await requestClient.post<unknown>('/ai/kb/delete', { code });
  },
  toggle: async (code: string, enabled: number) => {
    await requestClient.post<unknown>('/ai/kb/toggle', { code, enabled });
  },
  docs: (kbCode: string) =>
    requestClient.post<AiKnowledgeDoc[]>('/ai/kb/doc/list', { kbCode }),
  upload: (kbCode: string, file: File) => {
    const form = new FormData();
    form.append('kbCode', kbCode);
    form.append('file', file);
    return requestClient.post<AiKnowledgeDoc>('/ai/kb/doc/upload', form);
  },
  removeDoc: async (id: string) => {
    await requestClient.post<unknown>('/ai/kb/doc/delete', { id });
  },
  reindex: (code: string) =>
    requestClient.post<number>('/ai/kb/reindex', { code }),
  search: (kbCode: string, query: string, topK?: number) =>
    requestClient.post<AiKnowledgeHit[]>('/ai/kb/search', {
      kbCode,
      query,
      topK,
    }),
};

export const aiWorkspaceApi = {
  list: () => requestClient.post<AiWorkspace[]>('/ai/workspace/list', {}),
  detail: (workspaceId: string) =>
    requestClient.post<AiWorkspace>('/ai/workspace/detail', { workspaceId }),
  activate: (workspaceId: string) =>
    requestClient.post<AiWorkspace>('/ai/workspace/activate', { workspaceId }),
  create: (payload: { name?: string; sandboxType?: 'LOCAL' | 'REMOTE'; id?: string }) =>
    requestClient.post<AiWorkspace>('/ai/workspace/create', payload),
  remove: async (workspaceId: string) => {
    await requestClient.post<unknown>('/ai/workspace/delete', { workspaceId });
  },
  conversations: (workspaceId: string) =>
    requestClient.post<AiConversation[]>('/ai/workspace/conversation/list', { workspaceId }),
  createConversation: (workspaceId: string, expertCode: string, title?: string) =>
    requestClient.post<AiConversation>('/ai/workspace/conversation/create', {
      workspaceId,
      expertCode,
      title,
    }),
  files: (workspaceId: string, path = '') =>
    requestClient.post<AiWorkspaceFile[]>('/ai/workspace/file/list', {
      workspaceId,
      path,
    }),
  readFile: (workspaceId: string, path: string) =>
    requestClient.post<{ content: string }>('/ai/workspace/file/read', {
      workspaceId,
      path,
    }),
  writeFile: async (workspaceId: string, path: string, content: string) => {
    await requestClient.post<unknown>('/ai/workspace/file/write', {
      workspaceId,
      path,
      content,
    });
  },
  download: async (
    workspaceId: string,
    path: string,
    token?: null | string,
  ) => {
    const response = await fetch('/api/ai/workspace/file/download', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ workspaceId, path }),
    });
    if (!response.ok) {
      throw new Error(`下载失败（HTTP ${response.status}）`);
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = path.split('/').pop() || 'download.bin';
    anchor.click();
    URL.revokeObjectURL(url);
  },
};

export const aiConversationApi = {
  list: () => requestClient.post<AiConversation[]>('/ai/conversation/list', {}),
  messages: (conversationId: string) =>
    requestClient.post<AiMessage[]>('/ai/conversation/messages', {
      conversationId,
    }),
  sync: async (payload: {
    conversationId: string;
    expertCode: string;
    title?: string;
    messages: { role: string; content: string }[];
  }) => {
    await requestClient.post<unknown>('/ai/conversation/sync', payload);
  },
  remove: async (id: string) => {
    await requestClient.post<unknown>('/ai/conversation/delete', { id });
  },
  state: (conversationId: string) =>
    requestClient.post<AiAgentState>('/ai/conversation/state', {
      conversationId,
    }),
};

export const aiWorkspaceAttachmentApi = {
  upload: (conversationId: string, expertCode: string, file: File) =>
    requestClient.upload<AiWorkspaceAttachment>(
      '/ai/workspace/attachment/upload',
      { conversationId, expertCode, file },
    ),
};

export const aiTraceApi = {
  list: (query: AiTraceQuery = {}) =>
    requestClient.post<AiTracePage>('/ai/trace/list', query),
  summary: (query: Omit<AiTraceQuery, 'pageNum' | 'pageSize'> = {}) =>
    requestClient.post<AiTraceSummary>('/ai/trace/summary', query),
  detail: (id: string) =>
    requestClient.post<AiAgentTraceDetail>('/ai/trace/detail', { id }),
};

/** AG-UI 端点：由 @ag-ui/client 的 HttpAgent 直连，不走 requestClient。 */
export const AI_AGUI_RUN_URL = '/api/ai/agui/run';
