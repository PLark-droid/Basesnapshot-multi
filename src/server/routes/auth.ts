/**
 * Multi-tenant Authentication Routes
 *
 * @description OAuth2 authentication endpoints for multi-tenant setup
 */

import { Router } from 'express';
import { authService, type OAuthTokens } from '../../services/authService.js';
import { tenantService } from '../../services/tenantService.js';
import crypto from 'crypto';

const router = Router();

// Cookie names
const AUTH_COOKIE = 'lark_auth';
const STATE_COOKIE = 'oauth_state';

// Helper: Encode tokens for cookie storage
function encodeTokens(tokens: OAuthTokens): string {
  return Buffer.from(JSON.stringify(tokens)).toString('base64');
}

// Helper: Decode tokens from cookie
function decodeTokens(encoded: string): OAuthTokens | null {
  try {
    return JSON.parse(Buffer.from(encoded, 'base64').toString('utf-8'));
  } catch {
    return null;
  }
}

/**
 * GET /api/auth/login/:tenantId
 * Start OAuth login flow for a specific tenant
 */
router.get('/login/:tenantId', async (req, res) => {
  try {
    const { tenantId } = req.params;

    // Verify tenant exists
    const tenant = await tenantService.getTenantPublicInfo(tenantId);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    // Generate state
    const state = crypto.randomBytes(16).toString('hex');

    // Store state in cookie
    res.cookie(STATE_COOKIE, JSON.stringify({ state, tenantId, createdAt: Date.now() }), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 10 * 60 * 1000, // 10 minutes
    });

    const authUrl = await authService.getAuthorizationUrl(tenantId, state);
    res.redirect(authUrl);
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Failed to start login' });
  }
});

/**
 * GET /api/auth/callback
 * OAuth callback handler
 */
router.get('/callback', async (req, res) => {
  const clientUrl = process.env.CLIENT_URL || 'http://localhost:5173';

  try {
    const { code, state } = req.query;

    if (!code || !state || typeof code !== 'string' || typeof state !== 'string') {
      return res.redirect(`${clientUrl}?login=error&message=Missing code or state`);
    }

    // Validate state from cookie
    const stateCookie = req.cookies?.[STATE_COOKIE];
    if (!stateCookie) {
      return res.redirect(`${clientUrl}?login=error&message=Missing state cookie`);
    }

    let tenantId: string;
    try {
      const storedState = JSON.parse(stateCookie);
      if (storedState.state !== state) {
        return res.redirect(`${clientUrl}?login=error&message=Invalid state`);
      }
      if (Date.now() - storedState.createdAt > 10 * 60 * 1000) {
        return res.redirect(`${clientUrl}?login=error&message=State expired`);
      }
      tenantId = storedState.tenantId;
    } catch {
      return res.redirect(`${clientUrl}?login=error&message=Invalid state cookie`);
    }

    // Clear state cookie
    res.clearCookie(STATE_COOKIE);

    // Exchange code for tokens
    const tokens = await authService.exchangeCodeForTokens(tenantId, code);

    // Store tokens in cookie
    res.cookie(AUTH_COOKIE, encodeTokens(tokens), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 24 * 60 * 60 * 1000, // 24 hours
    });

    res.redirect(`${clientUrl}?login=success`);
  } catch (error) {
    console.error('Callback error:', error);
    res.redirect(`${clientUrl}?login=error&message=${encodeURIComponent((error as Error).message)}`);
  }
});

/**
 * GET /api/auth/status
 * Check authentication status
 */
router.get('/status', async (req, res) => {
  try {
    const authCookie = req.cookies?.[AUTH_COOKIE];
    if (!authCookie) {
      return res.json({ isAuthenticated: false });
    }

    const tokens = decodeTokens(authCookie);
    if (!tokens) {
      return res.json({ isAuthenticated: false });
    }

    // Check if token is expired
    if (Date.now() >= tokens.expiresAt) {
      return res.json({ isAuthenticated: false });
    }

    // Get tenant info
    const tenant = await tenantService.getTenantPublicInfo(tokens.tenantId);

    return res.json({
      isAuthenticated: true,
      user: {
        id: tokens.userId,
        name: tokens.userName,
      },
      tenant: tenant ? { id: tenant.id, name: tenant.name } : null,
      expiresAt: tokens.expiresAt,
    });
  } catch (error) {
    console.error('Status error:', error);
    res.json({ isAuthenticated: false });
  }
});

/**
 * POST /api/auth/logout
 * Logout and clear session
 */
router.post('/logout', (_req, res) => {
  try {
    res.clearCookie(AUTH_COOKIE);
    res.json({ success: true });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'Failed to logout' });
  }
});

export { router as authRouter };
