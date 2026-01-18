/**
 * Tenant Management Routes
 *
 * @description API endpoints for tenant registration and management
 */

import { Router } from 'express';
import { tenantService } from '../../services/tenantService.js';
import { nanoid } from 'nanoid';

const router = Router();

// Admin secret for protected endpoints
const ADMIN_SECRET = process.env.ADMIN_SECRET;

// Middleware to check admin authorization
function requireAdmin(req: any, res: any, next: any) {
  const authHeader = req.headers.authorization;
  if (!ADMIN_SECRET || !authHeader || authHeader !== `Bearer ${ADMIN_SECRET}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

/**
 * GET /api/tenant
 * List all tenants (public info only)
 */
router.get('/', async (_req, res) => {
  try {
    const tenants = await tenantService.listTenants();
    res.json({ tenants });
  } catch (error) {
    console.error('List tenants error:', error);
    res.status(500).json({ error: 'Failed to list tenants' });
  }
});

/**
 * GET /api/tenant/:id
 * Get tenant public info
 */
router.get('/:id', async (req, res) => {
  try {
    const tenant = await tenantService.getTenantPublicInfo(req.params.id);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }
    res.json({ tenant });
  } catch (error) {
    console.error('Get tenant error:', error);
    res.status(500).json({ error: 'Failed to get tenant' });
  }
});

/**
 * POST /api/tenant
 * Register a new tenant
 */
router.post('/', async (req, res) => {
  try {
    const { name, appId, appSecret } = req.body;

    if (!name || !appId || !appSecret) {
      return res.status(400).json({
        error: 'Missing required fields: name, appId, appSecret',
      });
    }

    // Validate credentials with Lark API
    const isValid = await tenantService.validateCredentials(appId, appSecret);
    if (!isValid) {
      return res.status(400).json({
        error: 'Invalid Lark credentials. Please check your App ID and App Secret.',
      });
    }

    // Generate tenant ID
    const tenantId = nanoid(10);

    // Construct redirect URI
    const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const redirectUri = `${baseUrl.replace(/\/$/, '')}/api/auth/callback`;

    // Create tenant
    const tenant = await tenantService.createTenant(
      tenantId,
      name,
      appId,
      appSecret,
      redirectUri
    );

    res.status(201).json({
      success: true,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        appId: tenant.appId,
        redirectUri: tenant.redirectUri,
      },
      message: `Tenant registered successfully. Please add the following Redirect URI to your Lark app: ${redirectUri}`,
    });
  } catch (error) {
    console.error('Create tenant error:', error);
    res.status(500).json({
      error: 'Failed to register tenant',
      message: (error as Error).message,
    });
  }
});

/**
 * PUT /api/tenant/:id
 * Update tenant (admin only)
 */
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const { name, appId, appSecret } = req.body;

    // If updating credentials, validate them
    if (appId && appSecret) {
      const isValid = await tenantService.validateCredentials(appId, appSecret);
      if (!isValid) {
        return res.status(400).json({
          error: 'Invalid Lark credentials',
        });
      }
    }

    const tenant = await tenantService.updateTenant(req.params.id, {
      name,
      appId,
      appSecret,
    });

    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    res.json({
      success: true,
      tenant: {
        id: tenant.id,
        name: tenant.name,
        appId: tenant.appId,
      },
    });
  } catch (error) {
    console.error('Update tenant error:', error);
    res.status(500).json({ error: 'Failed to update tenant' });
  }
});

/**
 * DELETE /api/tenant/:id
 * Delete tenant (admin only)
 */
router.delete('/:id', requireAdmin, async (req, res) => {
  try {
    const deleted = await tenantService.deleteTenant(req.params.id);
    if (!deleted) {
      return res.status(404).json({ error: 'Tenant not found' });
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Delete tenant error:', error);
    res.status(500).json({ error: 'Failed to delete tenant' });
  }
});

export { router as tenantRouter };
