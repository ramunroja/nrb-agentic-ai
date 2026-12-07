
import { Router, Request, Response } from 'express';
import { db } from '../config/database.js';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

const router = Router();

interface UserRow {
  id: number;
  full_name: string;
  username: string;
  email: string;
  password_hash: string;
  profile_image: string | null;
  account_status: 'active' | 'inactive' | 'blocked';
  last_seen: Date | null;
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }

  return secret;
}

function createToken(userId: number): string {
  return jwt.sign({ userId }, getJwtSecret(), { expiresIn: '7d' });
}

function publicUser(user: UserRow) {
  return {
    id: Number(user.id),
    fullName: user.full_name,
    username: user.username,
    email: user.email,
    profileImage: user.profile_image,
    accountStatus: user.account_status,
    lastSeen: user.last_seen
  };
}

// REGISTER
router.post('/register', async (req: Request, res: Response) => {
  try {
    const fullName = String(req.body.fullName ?? '').trim();
    const username = String(req.body.username ?? '').trim().toLowerCase();
    const email = String(req.body.email ?? '').trim().toLowerCase();
    const password = String(req.body.password ?? '');

    if (!fullName || !username || !email || !password) {
      res.status(400).json({
        success: false,
        message: 'Full name, username, email and password are required.'
      });
      return;
    }

    if (fullName.length > 150) {
      res.status(400).json({ success: false, message: 'Full name is too long.' });
      return;
    }

    if (!/^[a-z0-9_.]{3,60}$/.test(username)) {
      res.status(400).json({
        success: false,
        message: 'Username must be 3–60 characters and use letters, numbers, underscores or dots.'
      });
      return;
    }

    if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ success: false, message: 'Enter a valid email address.' });
      return;
    }

    if (password.length < 10) {
      res.status(400).json({
        success: false,
        message: 'Password must contain at least 10 characters.'
      });
      return;
    }

    const [existingRows]: any = await db.query(
      `SELECT id FROM users WHERE username = ? OR email = ? LIMIT 1`,
      [username, email]
    );

    if (existingRows.length > 0) {
      res.status(409).json({
        success: false,
        message: 'Username or email is already registered.'
      });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [insertResult]: any = await db.query(
      `INSERT INTO users
        (full_name, username, email, password_hash, account_status)
       VALUES (?, ?, ?, ?, 'active')`,
      [fullName, username, email, passwordHash]
    );

    const userId = Number(insertResult.insertId);
    const token = createToken(userId);

    const [userRows]: any = await db.query(
      `SELECT id, full_name, username, email, profile_image,
              account_status, last_seen
       FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );

    res.status(201).json({
      success: true,
      message: 'Registration successful.',
      token,
      user: publicUser(userRows[0])
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({
      success: false,
      message: 'Registration failed. Check the backend logs.'
    });
  }
});

// LOGIN
router.post('/login', async (req: Request, res: Response) => {
  try {
    const identifier = String(req.body.identifier ?? '').trim().toLowerCase();
    const password = String(req.body.password ?? '');

    if (!identifier || !password) {
      res.status(400).json({
        success: false,
        message: 'Username/email and password are required.'
      });
      return;
    }

    const [rows]: any = await db.query(
      `SELECT id, full_name, username, email, password_hash,
              profile_image, account_status, last_seen
       FROM users
       WHERE username = ? OR email = ?
       LIMIT 1`,
      [identifier, identifier]
    );

    if (rows.length === 0) {
      res.status(401).json({
        success: false,
        message: 'Invalid username/email or password.'
      });
      return;
    }

    const user = rows[0] as UserRow;

    if (user.account_status !== 'active') {
      res.status(403).json({
        success: false,
        message: 'This account is not active.'
      });
      return;
    }

    const passwordMatches = await bcrypt.compare(password, user.password_hash);

    if (!passwordMatches) {
      res.status(401).json({
        success: false,
        message: 'Invalid username/email or password.'
      });
      return;
    }

    await db.query(
      'UPDATE users SET last_seen = NOW() WHERE id = ?',
      [user.id]
    );

    const token = createToken(Number(user.id));

    res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: publicUser(user)
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({
      success: false,
      message: 'Login failed. Check the backend logs.'
    });
  }
});

// GET CURRENT USER
router.get('/me', async (req: Request, res: Response) => {
  try {
    const authorization = req.headers.authorization;

    if (!authorization?.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        message: 'Authentication token is required.'
      });
      return;
    }

    const token = authorization.substring(7);
    const decoded = jwt.verify(token, getJwtSecret()) as jwt.JwtPayload;
    const userId = Number(decoded.userId);

    if (!Number.isInteger(userId) || userId <= 0) {
      res.status(401).json({
        success: false,
        message: 'Invalid authentication token.'
      });
      return;
    }

    const [rows]: any = await db.query(
      `SELECT id, full_name, username, email, profile_image,
              account_status, last_seen
       FROM users WHERE id = ? LIMIT 1`,
      [userId]
    );

    if (rows.length === 0 || rows[0].account_status !== 'active') {
      res.status(401).json({
        success: false,
        message: 'User account not found or inactive.'
      });
      return;
    }

    res.json({
      success: true,
      user: publicUser(rows[0])
    });
  } catch (error) {
    console.error('Current user error:', error);
    res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.'
    });
  }
});

export default router;
