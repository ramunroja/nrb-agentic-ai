
import { Router, Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { db } from '../config/database.js';

const router = Router();

interface AuthRequest extends Request {
  userId?: number;
}

function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction
): void {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        message: 'Authentication token is required.'
      });
      return;
    }

    const secret = process.env.JWT_SECRET;

    if (!secret || secret.length < 32) {
      res.status(500).json({
        success: false,
        message: 'JWT authentication is not configured.'
      });
      return;
    }

    const token = authorization.substring(7);
    const decoded = jwt.verify(token, secret) as jwt.JwtPayload;
    const userId = Number(decoded.userId);

    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(401).json({
        success: false,
        message: 'Invalid authentication token.'
      });
      return;
    }

    req.userId = userId;
    next();
  } catch {
    res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.'
    });
  }
}

// GET /api/users/me
router.get('/me', authenticate, async (req: AuthRequest, res: Response) => {
   // Always validate the token using a fresh request.
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  try {
    const [rows]: any = await db.query(
      `SELECT id, full_name, username, email, profile_image,
              account_status, last_seen, created_at
       FROM users
       WHERE id = ? AND account_status = 'active'
       LIMIT 1`,
      [req.userId]
    );

    if (rows.length === 0) {
      res.status(404).json({
        success: false,
        message: 'User not found.'
      });
      return;
    }

    res.json({
      success: true,
      user: {
        id: Number(rows[0].id),
        fullName: rows[0].full_name,
        username: rows[0].username,
        email: rows[0].email,
        profileImage: rows[0].profile_image,
        accountStatus: rows[0].account_status,
        lastSeen: rows[0].last_seen,
        createdAt: rows[0].created_at
      }
    });
  } catch (error) {
    console.error('Get current user error:', error);
    res.status(500).json({
      success: false,
      message: 'Could not load user profile.'
    });
  }
});

// GET /api/users?search=ram
router.get('/', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const search = String(req.query.search ?? '').trim();
    const limit = 50;

    if (search.length > 100) {
      res.status(400).json({
        success: false,
        message: 'Search text must not exceed 100 characters.'
      });
      return;
    }

    const searchPattern = `%${search}%`;

    const [rows]: any = await db.query(
      `SELECT id, full_name, username, email, profile_image,
              last_seen, created_at
       FROM users
       WHERE account_status = 'active'
         AND id <> ?
         AND (
           ? = ''
           OR full_name LIKE ?
           OR username LIKE ?
           OR email LIKE ?
         )
       ORDER BY full_name ASC
       LIMIT ?`,
      [
        req.userId,
        search,
        searchPattern,
        searchPattern,
        searchPattern,
        limit
      ]
    );

    res.json({
      success: true,
      count: rows.length,
      users: rows.map((user: any) => ({
        id: Number(user.id),
        fullName: user.full_name,
        username: user.username,
        email: user.email,
        profileImage: user.profile_image,
        lastSeen: user.last_seen,
        createdAt: user.created_at
      }))
    });
  } catch (error) {
    console.error('User search error:', error);
    res.status(500).json({
      success: false,
      message: 'Could not search users.'
    });
  }
});

export default router;
