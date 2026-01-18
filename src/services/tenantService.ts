/**
 * Tenant Service
 *
 * @description Manages multi-tenant configuration using Vercel KV
 */

import { kv } from '@vercel/kv';
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

export interface TenantConfig {
  id: string;
  name: string;
  appId: string;
  appSecret: string; // Encrypted
  redirectUri: string;
  createdAt: number;
  updatedAt: number;
}

export interface TenantPublicInfo {
  id: string;
  name: string;
  appId: string;
}

const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
const TENANT_PREFIX = 'tenant:';

// Get encryption key from environment
function getEncryptionKey(): Buffer {
  const key = process.env.ENCRYPTION_KEY;
  if (!key || key.length !== 32) {
    throw new Error('ENCRYPTION_KEY must be 32 characters');
  }
  return Buffer.from(key, 'utf-8');
}

// Encrypt sensitive data
function encrypt(text: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(16);
  const cipher = createCipheriv(ENCRYPTION_ALGORITHM, key, iv);

  let encrypted = cipher.update(text, 'utf-8', 'hex');
  encrypted += cipher.final('hex');

  const authTag = cipher.getAuthTag();

  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted}`;
}

// Decrypt sensitive data
function decrypt(encryptedText: string): string {
  const key = getEncryptionKey();
  const [ivHex, authTagHex, encrypted] = encryptedText.split(':');

  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = createDecipheriv(ENCRYPTION_ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  let decrypted = decipher.update(encrypted, 'hex', 'utf-8');
  decrypted += decipher.final('utf-8');

  return decrypted;
}

export class TenantService {
  /**
   * Create a new tenant
   */
  async createTenant(
    id: string,
    name: string,
    appId: string,
    appSecret: string,
    redirectUri: string
  ): Promise<TenantConfig> {
    const existing = await this.getTenant(id);
    if (existing) {
      throw new Error(`Tenant ${id} already exists`);
    }

    const tenant: TenantConfig = {
      id,
      name,
      appId,
      appSecret: encrypt(appSecret),
      redirectUri,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };

    await kv.set(`${TENANT_PREFIX}${id}`, tenant);

    return tenant;
  }

  /**
   * Get tenant by ID
   */
  async getTenant(id: string): Promise<TenantConfig | null> {
    const tenant = await kv.get<TenantConfig>(`${TENANT_PREFIX}${id}`);
    return tenant;
  }

  /**
   * Get tenant with decrypted secret
   */
  async getTenantWithSecret(id: string): Promise<(Omit<TenantConfig, 'appSecret'> & { appSecret: string }) | null> {
    const tenant = await this.getTenant(id);
    if (!tenant) return null;

    return {
      ...tenant,
      appSecret: decrypt(tenant.appSecret),
    };
  }

  /**
   * Get public tenant info (without secret)
   */
  async getTenantPublicInfo(id: string): Promise<TenantPublicInfo | null> {
    const tenant = await this.getTenant(id);
    if (!tenant) return null;

    return {
      id: tenant.id,
      name: tenant.name,
      appId: tenant.appId,
    };
  }

  /**
   * Update tenant
   */
  async updateTenant(
    id: string,
    updates: Partial<Pick<TenantConfig, 'name' | 'appId' | 'appSecret' | 'redirectUri'>>
  ): Promise<TenantConfig | null> {
    const existing = await this.getTenant(id);
    if (!existing) return null;

    const updated: TenantConfig = {
      ...existing,
      ...updates,
      appSecret: updates.appSecret ? encrypt(updates.appSecret) : existing.appSecret,
      updatedAt: Date.now(),
    };

    await kv.set(`${TENANT_PREFIX}${id}`, updated);

    return updated;
  }

  /**
   * Delete tenant
   */
  async deleteTenant(id: string): Promise<boolean> {
    const result = await kv.del(`${TENANT_PREFIX}${id}`);
    return result > 0;
  }

  /**
   * List all tenants (public info only)
   */
  async listTenants(): Promise<TenantPublicInfo[]> {
    const keys = await kv.keys(`${TENANT_PREFIX}*`);
    const tenants: TenantPublicInfo[] = [];

    for (const key of keys) {
      const tenant = await kv.get<TenantConfig>(key);
      if (tenant) {
        tenants.push({
          id: tenant.id,
          name: tenant.name,
          appId: tenant.appId,
        });
      }
    }

    return tenants;
  }

  /**
   * Validate tenant credentials by attempting to get app access token
   */
  async validateCredentials(appId: string, appSecret: string): Promise<boolean> {
    try {
      const response = await fetch(
        'https://open.larksuite.com/open-apis/auth/v3/app_access_token/internal',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
        }
      );

      const data = await response.json() as { code: number };
      return data.code === 0;
    } catch {
      return false;
    }
  }
}

export const tenantService = new TenantService();
