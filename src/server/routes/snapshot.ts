/**
 * Multi-tenant Snapshot Routes
 *
 * @description API endpoints for creating snapshots
 */

import { Router } from 'express';
import { SnapshotService } from '../../services/snapshotService.js';
import { tenantService } from '../../services/tenantService.js';
import type { OAuthTokens } from '../../services/authService.js';
import type { SnapshotConfig } from '../../types/index.js';
import type { Request } from 'express';

const router = Router();

// Cookie name for auth tokens
const AUTH_COOKIE = 'lark_auth';

// Helper: Decode tokens from cookie
function decodeTokens(encoded: string): OAuthTokens | null {
  try {
    return JSON.parse(Buffer.from(encoded, 'base64').toString('utf-8'));
  } catch {
    return null;
  }
}

// Helper: Get tokens from request
function getTokensFromRequest(req: Request): OAuthTokens | null {
  const authCookie = req.cookies?.[AUTH_COOKIE];
  if (!authCookie) return null;
  return decodeTokens(authCookie);
}

/**
 * POST /api/snapshot
 * Create a new snapshot
 */
router.post('/', async (req, res) => {
  try {
    const tokens = getTokensFromRequest(req);

    if (!tokens) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    // Check if token is expired
    if (Date.now() >= tokens.expiresAt) {
      return res.status(401).json({ error: 'Token expired' });
    }

    // Get tenant credentials
    const tenant = await tenantService.getTenantWithSecret(tokens.tenantId);
    if (!tenant) {
      return res.status(401).json({ error: 'Tenant not found' });
    }

    const { sourceBaseUrl, targetBaseName, grantAdminPermission, preserveAttachments, selectedTableIds } = req.body;

    if (!sourceBaseUrl || !targetBaseName) {
      return res.status(400).json({
        error: 'Missing required fields: sourceBaseUrl, targetBaseName',
      });
    }

    // Create snapshot service with tenant credentials
    const snapshotService = new SnapshotService(
      { appId: tenant.appId, appSecret: tenant.appSecret },
      tokens.accessToken
    );

    const config: SnapshotConfig = {
      sourceBaseUrl,
      targetBaseName,
      grantAdminPermission: grantAdminPermission ?? true,
      preserveAttachments: preserveAttachments ?? false,
      selectedTableIds: selectedTableIds || undefined,
    };

    const result = await snapshotService.createSnapshot(config);

    res.json(result);
  } catch (error) {
    console.error('Snapshot error:', error);
    res.status(500).json({
      error: 'Failed to create snapshot',
      message: (error as Error).message,
    });
  }
});

/**
 * POST /api/snapshot/preview
 * Preview snapshot (get source base info without creating)
 */
router.post('/preview', async (req, res) => {
  try {
    const tokens = getTokensFromRequest(req);

    if (!tokens) {
      return res.status(401).json({ error: 'Not authenticated' });
    }

    // Check if token is expired
    if (Date.now() >= tokens.expiresAt) {
      return res.status(401).json({ error: 'Token expired' });
    }

    // Get tenant credentials
    const tenant = await tenantService.getTenantWithSecret(tokens.tenantId);
    if (!tenant) {
      return res.status(401).json({ error: 'Tenant not found' });
    }

    const { sourceBaseUrl } = req.body;

    if (!sourceBaseUrl) {
      return res.status(400).json({ error: 'Missing sourceBaseUrl' });
    }

    // Use LarkApiClient with user access token
    const { LarkApiClient } = await import('../../services/larkApiClient.js');
    const client = new LarkApiClient(
      { appId: tenant.appId, appSecret: tenant.appSecret },
      tokens.accessToken
    );

    // Resolve URL to get app_token
    const appToken = await client.resolveBaseAppToken(sourceBaseUrl);
    const tableIdFromUrl = client.parseTableIdFromUrl(sourceBaseUrl);

    const base = await client.getBase(appToken);

    // Get tables
    let tables = await client.listTablesWithFallback(appToken, tableIdFromUrl);

    // Filter out default tables
    const DEFAULT_TABLE_NAMES = ['Table', 'テーブル', '数据表'];
    tables = tables.filter((t) => !DEFAULT_TABLE_NAMES.includes(t.name));

    // Get field counts for each table
    const tableInfo = await Promise.all(
      tables.map(async (table) => {
        const fields = await client.listFieldsWithFallback(appToken, table.table_id);
        const dynamicFields = fields.filter((f) =>
          ['SingleLink', 'DuplexLink', 'Lookup', 'Formula', 'User'].includes(f.ui_type)
        );
        return {
          name: table.name,
          tableId: table.table_id,
          fieldCount: fields.length,
          dynamicFieldCount: dynamicFields.length,
        };
      })
    );

    res.json({
      base: {
        name: base.name,
        appToken: base.app_token,
      },
      tables: tableInfo,
      totalTables: tables.length,
      totalDynamicFields: tableInfo.reduce((sum, t) => sum + t.dynamicFieldCount, 0),
    });
  } catch (error) {
    console.error('Preview error:', error);
    res.status(500).json({
      error: 'Failed to preview source base',
      message: (error as Error).message,
    });
  }
});

export { router as snapshotRouter };
