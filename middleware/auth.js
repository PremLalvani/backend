import jwt from 'jsonwebtoken';
import { supabase } from '../db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'workbridge-secret-key-change-this';

export function generateToken(userId) {
  return jwt.sign({ userId }, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export async function authenticate(req, res, next) {
  const authHeader = req.headers.authorization;
  const token = authHeader?.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'Invalid token' });
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('*')
    .eq('user_id', decoded.userId)
    .single();

  if (!profile) {
    return res.status(401).json({ error: 'User not found' });
  }

  req.user = profile;
  req.userId = decoded.userId;
  next();
}

export async function requireAuth(req, res, next) {
  return authenticate(req, res, next);
}
