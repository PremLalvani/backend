import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { supabase } from '../db.js';
import { generateToken, verifyToken } from '../middleware/auth.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../utils/email.js';

const router = Router();

function createTokenHash() {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let token = '';
  for (let i = 0; i < 48; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

// Register
router.post('/register', async (req, res) => {
  try {
    const { email, password, fullName, role } = req.body;

    if (!email || !password || !fullName) {
      return res.status(400).json({ error: 'Email, password, and full name are required' });
    }

    // Check if email already exists
    const { data: existing } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email)
      .single();

    if (existing) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = uuidv4();
    const verifyToken = createTokenHash();
    const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(); // 24h

    const { data: profile, error: insertError } = await supabase
      .from('profiles')
      .insert({
        user_id: userId,
        email,
        password_hash: passwordHash,
        full_name: fullName,
        role: role || 'client',
        title: role === 'freelancer' ? 'Freelancer' : 'Client',
        is_verified: false,
        is_active: true,
        verification_token: verifyToken,
        verification_token_expires: verifyExpires,
      })
      .select()
      .single();

    if (insertError) {
      console.error('Insert error:', insertError);
      return res.status(500).json({ error: 'Failed to create account' });
    }

    // Send verification email
    await sendVerificationEmail(email, fullName, verifyToken);

    res.json({
      success: true,
      message: 'Account created. Please check your email to verify your account.',
      user: {
        id: profile.id,
        userId: profile.user_id,
        email: profile.email,
        fullName: profile.full_name,
        role: profile.role,
        isVerified: profile.is_verified,
      },
    });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', email)
      .single();

    if (!profile || !profile.password_hash) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    if (!profile.is_active) {
      return res.status(403).json({ error: 'Account is deactivated' });
    }

    const valid = await bcrypt.compare(password, profile.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Update last login
    await supabase
      .from('profiles')
      .update({ last_login: new Date().toISOString() })
      .eq('id', profile.id);

    const token = generateToken(profile.user_id);

    res.json({
      success: true,
      token,
      user: {
        id: profile.id,
        userId: profile.user_id,
        email: profile.email,
        fullName: profile.full_name,
        role: profile.role,
        isVerified: profile.is_verified,
        avatarUrl: profile.avatar_url,
        bio: profile.bio,
        title: profile.title,
        location: profile.location,
        hourlyRate: profile.hourly_rate,
        skills: profile.skills,
        portfolioLinks: profile.portfolio_links,
        totalEarnings: profile.total_earnings,
        totalSpent: profile.total_spent,
        rating: profile.rating,
        reviewCount: profile.review_count,
      },
    });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Verify email
router.get('/verify-email', async (req, res) => {
  try {
    const { token } = req.query;

    if (!token) {
      return res.status(400).json({ error: 'Verification token is required' });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('verification_token', token)
      .single();

    if (!profile) {
      return res.status(400).json({ error: 'Invalid or expired verification token' });
    }

    if (profile.is_verified) {
      return res.json({ success: true, message: 'Email already verified' });
    }

    if (new Date(profile.verification_token_expires) < new Date()) {
      return res.status(400).json({ error: 'Verification token has expired' });
    }

    await supabase
      .from('profiles')
      .update({
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
      })
      .eq('id', profile.id);

    res.json({ success: true, message: 'Email verified successfully! You can now log in.' });
  } catch (err) {
    console.error('Verify error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Resend verification email
router.post('/resend-verification', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', email)
      .single();

    if (!profile) {
      return res.status(404).json({ error: 'Account not found' });
    }

    if (profile.is_verified) {
      return res.json({ success: true, message: 'Email already verified' });
    }

    const verifyToken = createTokenHash();
    const verifyExpires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    await supabase
      .from('profiles')
      .update({
        verification_token: verifyToken,
        verification_token_expires: verifyExpires,
      })
      .eq('id', profile.id);

    await sendVerificationEmail(email, profile.full_name, verifyToken);

    res.json({ success: true, message: 'Verification email sent. Please check your inbox.' });
  } catch (err) {
    console.error('Resend error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Forgot password
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ error: 'Email is required' });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('email', email)
      .single();

    if (!profile) {
      return res.json({ success: true, message: 'If the email exists, a reset link was sent.' });
    }

    const resetToken = createTokenHash();
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1h

    await supabase
      .from('profiles')
      .update({
        reset_token: resetToken,
        reset_token_expires: resetExpires,
      })
      .eq('id', profile.id);

    await sendPasswordResetEmail(email, profile.full_name, resetToken);

    res.json({ success: true, message: 'If the email exists, a reset link was sent.' });
  } catch (err) {
    console.error('Forgot password error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Reset password
router.post('/reset-password', async (req, res) => {
  try {
    const { token, password } = req.body;

    if (!token || !password) {
      return res.status(400).json({ error: 'Token and new password are required' });
    }

    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('reset_token', token)
      .single();

    if (!profile) {
      return res.status(400).json({ error: 'Invalid reset token' });
    }

    if (new Date(profile.reset_token_expires) < new Date()) {
      return res.status(400).json({ error: 'Reset token has expired' });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    await supabase
      .from('profiles')
      .update({
        password_hash: passwordHash,
        reset_token: null,
        reset_token_expires: null,
      })
      .eq('id', profile.id);

    res.json({ success: true, message: 'Password reset successfully. You can now log in.' });
  } catch (err) {
    console.error('Reset password error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Change password
router.post('/change-password', async (req, res) => {
  try {
    const { token, currentPassword, newPassword } = req.body;

    if (!token || !currentPassword || !newPassword) {
      return res.status(400).json({ error: 'All fields are required' });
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
      return res.status(404).json({ error: 'User not found' });
    }

    const valid = await bcrypt.compare(currentPassword, profile.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Current password is incorrect' });
    }

    const newHash = await bcrypt.hash(newPassword, 12);

    await supabase
      .from('profiles')
      .update({ password_hash: newHash })
      .eq('id', profile.id);

    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    console.error('Change password error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get current user
router.get('/me', async (req, res) => {
  try {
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

    res.json({
      id: profile.id,
      userId: profile.user_id,
      email: profile.email,
      fullName: profile.full_name,
      role: profile.role,
      isVerified: profile.is_verified,
      avatarUrl: profile.avatar_url,
      bio: profile.bio,
      title: profile.title,
      location: profile.location,
      hourlyRate: profile.hourly_rate,
      skills: profile.skills,
      portfolioLinks: profile.portfolio_links,
      totalEarnings: profile.total_earnings,
      totalSpent: profile.total_spent,
      rating: profile.rating,
      reviewCount: profile.review_count,
    });
  } catch (err) {
    console.error('Me error:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
