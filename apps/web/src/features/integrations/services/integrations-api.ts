import { apiClient } from '@/lib/api';
import axios from 'axios';
import {
  ApiKeyItem,
  CreateApiKeyPayload,
  CreateApiKeyResult,
  PublicApiScopeDefinition,
} from '@dispenco/types';

/**
 * Resolve the external Public REST API base URL for documentation snippets and copy-URL actions.
 * Falls back cleanly from NEXT_PUBLIC_API_URL to the production API origin (never hardcoding localhost in prod).
 */
export function getPublicApiBaseUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (configured) {
    return `${configured.replace(/\/$/, '')}/public/v1`;
  }
  if (process.env.NODE_ENV === 'development') {
    return 'http://localhost:4000/api/v1/public/v1';
  }
  return 'https://api.dispenco.com/api/v1/public/v1';
}

export const integrationsApi = {
  /**
   * List all API keys configured for the current tenant
   */
  async listKeys(): Promise<ApiKeyItem[]> {
    const res = await apiClient.get<ApiKeyItem[]>('/integrations/api-keys');
    return res.data;
  },

  /**
   * Create a new integration API key and retrieve the one-time raw secret
   */
  async createKey(payload: CreateApiKeyPayload): Promise<CreateApiKeyResult> {
    const res = await apiClient.post<CreateApiKeyResult>(
      '/integrations/api-keys',
      payload
    );
    return res.data;
  },

  /**
   * Toggle an API key active / suspended
   */
  async toggleKey(id: string): Promise<ApiKeyItem> {
    const res = await apiClient.patch<ApiKeyItem>(
      `/integrations/api-keys/${id}/toggle`
    );
    return res.data;
  },

  /**
   * Revoke an API key permanently
   */
  async deleteKey(id: string): Promise<{ success: boolean; message: string }> {
    const res = await apiClient.delete<{ success: boolean; message: string }>(
      `/integrations/api-keys/${id}`
    );
    return res.data;
  },

  /**
   * Retrieve all supported public API scopes with explanations
   */
  async getScopes(): Promise<PublicApiScopeDefinition[]> {
    const res = await apiClient.get<PublicApiScopeDefinition[]>(
      '/integrations/scopes'
    );
    return res.data;
  },

  /**
   * Retrieve complete OpenAPI 3.0 specification JSON
   */
  async getOpenApiSpec(): Promise<Record<string, unknown>> {
    const res = await apiClient.get<Record<string, unknown>>(
      '/integrations/spec'
    );
    return res.data;
  },

  /**
   * Test a public API endpoint using the provided API key via the same-origin proxy
   * (avoids browser CORS issues and never touches user session tokens on 401 key errors).
   */
  async testPublicEndpoint(
    endpoint: string,
    apiKey: string,
    params?: Record<string, string | number | boolean>
  ): Promise<{
    status: number;
    statusText: string;
    durationMs: number;
    headers: Record<string, string>;
    data: unknown;
  }> {
    const startTime = performance.now();
    try {
      const normalizedPath = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
      const response = await axios.get(`/api/backend/public/v1${normalizedPath}`, {
        withCredentials: true,
        headers: {
          'x-api-key': apiKey.trim(),
        },
        params,
        validateStatus: () => true,
      });

      const durationMs = Math.round(performance.now() - startTime);

      return {
        status: response.status,
        statusText: response.statusText,
        durationMs,
        headers: {
          'x-ratelimit-limit': response.headers['x-ratelimit-limit'] || '--',
          'x-ratelimit-remaining': response.headers['x-ratelimit-remaining'] || '--',
          'x-ratelimit-reset': response.headers['x-ratelimit-reset'] || '--',
        },
        data: response.data,
      };
    } catch (err: any) {
      const durationMs = Math.round(performance.now() - startTime);
      return {
        status: err.response?.status || 500,
        statusText: err.response?.statusText || 'Network Error',
        durationMs,
        headers: {},
        data: err.response?.data || { error: err.message },
      };
    }
  },
};
