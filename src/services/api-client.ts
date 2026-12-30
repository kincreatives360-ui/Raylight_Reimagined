/**
 * Clean-room REST API client mirroring Raylight's observed api.raylight.app surface.
 * Falls back gracefully when running offline / local-only.
 */

export interface ProjectSummaryDTO {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  posterUrl?: string | null;
  overviewUrl?: string | null;
  workspaceId: string;
  folderId: string | null;
  starred: boolean;
  isStill: boolean;
}

export interface IrisTouchResponse {
  model: string;
  alwaysOn: boolean;
  since: string;
}

export class RaylightApiClient {
  private readonly baseUrl: string;

  constructor(baseUrl = '') {
    this.baseUrl = baseUrl;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T | null> {
    if (!this.baseUrl) return null;
    try {
      const res = await fetch(`${this.baseUrl}${path}`, {
        headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
        ...init,
      });
      if (!res.ok) return null;
      if (res.status === 204) return null;
      return (await res.json()) as T;
    } catch {
      return null;
    }
  }

  async listProjects(): Promise<ProjectSummaryDTO[]> {
    const res = await this.request<{ projects: ProjectSummaryDTO[] }>('/projects');
    return res?.projects ?? [];
  }

  async touchIris(): Promise<IrisTouchResponse | null> {
    return this.request<IrisTouchResponse>('/iris/touch', { method: 'POST' });
  }

  async sendUxEvent(events: Array<{ name: string; payload?: Record<string, unknown> }>): Promise<void> {
    await this.request('/ux/events', { method: 'POST', body: JSON.stringify({ events }) });
  }
}

export const apiClient = new RaylightApiClient();
