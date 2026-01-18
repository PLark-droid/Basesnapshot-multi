/**
 * Multi-tenant Auth Service
 *
 * @description OAuth2 authentication for multi-tenant setup
 */

import { tenantService } from './tenantService.js';

const LARK_OAUTH_URL = 'https://open.larksuite.com/open-apis/authen/v1';
const LARK_AUTH_URL = 'https://open.larksuite.com/open-apis/auth/v3';

export interface OAuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  userId: string;
  userName: string;
  tenantId: string;
}

export class AuthService {
  /**
   * Get OAuth2 authorization URL for a specific tenant
   */
  async getAuthorizationUrl(tenantId: string, state: string): Promise<string> {
    const tenant = await tenantService.getTenant(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }

    const params = new URLSearchParams({
      app_id: tenant.appId,
      redirect_uri: tenant.redirectUri,
      state,
      scope: 'bitable:app wiki:wiki:readonly',
    });

    return `${LARK_OAUTH_URL}/authorize?${params.toString()}`;
  }

  /**
   * Exchange authorization code for tokens
   */
  async exchangeCodeForTokens(tenantId: string, code: string): Promise<OAuthTokens> {
    const tenant = await tenantService.getTenantWithSecret(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }

    // First, get app access token
    const appTokenRes = await fetch(
      `${LARK_AUTH_URL}/app_access_token/internal`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: tenant.appId,
          app_secret: tenant.appSecret,
        }),
      }
    );

    interface AppTokenResponse {
      code: number;
      msg: string;
      tenant_access_token?: string;
    }

    const appTokenData = (await appTokenRes.json()) as AppTokenResponse;
    if (appTokenData.code !== 0 || !appTokenData.tenant_access_token) {
      throw new Error(`Failed to get app token: ${appTokenData.msg}`);
    }

    // Then, exchange code for user access token
    const userTokenRes = await fetch(
      `${LARK_OAUTH_URL}/access_token`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${appTokenData.tenant_access_token}`,
        },
        body: JSON.stringify({
          grant_type: 'authorization_code',
          code,
        }),
      }
    );

    interface UserTokenResponse {
      code: number;
      msg: string;
      data?: {
        access_token: string;
        refresh_token: string;
        expires_in: number;
        user_id: string;
        open_id: string;
        name: string;
        en_name: string;
      };
    }

    const userTokenData = (await userTokenRes.json()) as UserTokenResponse;
    if (userTokenData.code !== 0 || !userTokenData.data) {
      throw new Error(`Failed to get user token: ${userTokenData.msg}`);
    }

    return {
      accessToken: userTokenData.data.access_token,
      refreshToken: userTokenData.data.refresh_token,
      expiresAt: Date.now() + userTokenData.data.expires_in * 1000,
      userId: userTokenData.data.user_id || userTokenData.data.open_id,
      userName: userTokenData.data.name || userTokenData.data.en_name,
      tenantId,
    };
  }

  /**
   * Refresh access token
   */
  async refreshAccessToken(tenantId: string, refreshToken: string): Promise<OAuthTokens> {
    const tenant = await tenantService.getTenantWithSecret(tenantId);
    if (!tenant) {
      throw new Error(`Tenant ${tenantId} not found`);
    }

    // Get app access token first
    const appTokenRes = await fetch(
      `${LARK_AUTH_URL}/app_access_token/internal`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: tenant.appId,
          app_secret: tenant.appSecret,
        }),
      }
    );

    interface AppTokenResponse {
      code: number;
      msg: string;
      tenant_access_token?: string;
    }

    const appTokenData = (await appTokenRes.json()) as AppTokenResponse;
    if (appTokenData.code !== 0 || !appTokenData.tenant_access_token) {
      throw new Error(`Failed to get app token: ${appTokenData.msg}`);
    }

    // Refresh user token
    const refreshRes = await fetch(
      `${LARK_OAUTH_URL}/refresh_access_token`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${appTokenData.tenant_access_token}`,
        },
        body: JSON.stringify({
          grant_type: 'refresh_token',
          refresh_token: refreshToken,
        }),
      }
    );

    interface RefreshResponse {
      code: number;
      msg: string;
      data?: {
        access_token: string;
        refresh_token: string;
        expires_in: number;
      };
    }

    const refreshData = (await refreshRes.json()) as RefreshResponse;
    if (refreshData.code !== 0 || !refreshData.data) {
      throw new Error(`Failed to refresh token: ${refreshData.msg}`);
    }

    return {
      accessToken: refreshData.data.access_token,
      refreshToken: refreshData.data.refresh_token,
      expiresAt: Date.now() + refreshData.data.expires_in * 1000,
      userId: '',
      userName: '',
      tenantId,
    };
  }
}

export const authService = new AuthService();
