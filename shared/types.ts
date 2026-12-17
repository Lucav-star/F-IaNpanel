export type UserRole = 'owner' | 'admin' | 'user';

export type ProjectType = 'telegram_bot' | 'api_service';

export type RuntimeType = 'nodejs' | 'python';

export type ApiFramework = 'express' | 'fastify' | 'flask' | 'fastapi' | 'custom';

export type ProjectStatus = 'running' | 'stopped' | 'starting' | 'stopping' | 'crashed' | 'error';

export type RestartPolicy = 'always' | 'on-failure' | 'never';

export interface UserDTO {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  displayName: string;
  isActive: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

export interface ProjectDTO {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  type: ProjectType;
  runtime: RuntimeType;
  framework: ApiFramework | null;
  status: ProjectStatus;
  startCommand: string;
  installCommand: string;
  restartPolicy: RestartPolicy;
  port: number | null;
  publicUrl: string | null;
  healthCheckPath: string;
  healthStatus: 'healthy' | 'unhealthy' | 'unknown';
  pid: number | null;
  cpuPercent: number;
  memoryMb: number;
  uptimeSeconds: number;
  restartCount: number;
  lastExitCode: number | null;
  createdAt: string;
  updatedAt: string;
  envCount: number;
}

export interface EnvVarDTO {
  id: string;
  projectId: string;
  key: string;
  valuePreview: string;
  isSecret: boolean;
  updatedAt: string;
}

export interface FileEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  size: number;
  modifiedAt: string;
  extension: string;
}

export interface SystemMetricsSnapshot {
  timestamp: string;
  cpuPercent: number;
  ramUsedMb: number;
  ramTotalMb: number;
  ramPercent: number;
  diskUsedGb: number;
  diskTotalGb: number;
  diskPercent: number;
  netRxBytesPerSec: number;
  netTxBytesPerSec: number;
  loadAvg: [number, number, number];
  uptimeSeconds: number;
  processCount: number;
}

export interface ApiRequestLogDTO {
  id: string;
  projectId: string;
  method: string;
  path: string;
  statusCode: number;
  responseTimeMs: number;
  ipAddress: string;
  createdAt: string;
}

export interface AuditLogDTO {
  id: string;
  userId: string | null;
  username: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  details: string;
  ipAddress: string;
  createdAt: string;
}

export interface ConsoleLogMessage {
  projectId: string;
  stream: 'stdout' | 'stderr' | 'system';
  line: string;
  timestamp: string;
}
