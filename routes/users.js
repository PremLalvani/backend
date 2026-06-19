import { Router } from 'express';
import { supabase } from '../db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/freelancers', async (req, res) => {
  try {
    const { skill, search } = req.query;

    let query = supabase
      .from('profiles')
      .select('*')
      .eq('role', 'freelancer')
      .eq('is_active', true);

    if (skill) {
      query = query.contains('skills', [skill]);
    }
    if (search) {
      query = query.ilike('full_name', `%${search}%`);
    }

    const { data, error } = await query.order('rating', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ freelancers: data || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { data } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', req.params.id)
      .single();

    if (!data) return res.status(404).json({ error: 'User not found' });
    res.json({ user: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/profile', authenticate, async (req, res) => {
  try {
    const { fullName, title, location, bio, hourlyRate, skills, portfolioLinks } = req.body;
    const userId = req.user.id;

    const updates = {
      updated_at: new Date().toISOString(),
    };
    if (fullName !== undefined) updates.full_name = fullName;
    if (title !== undefined) updates.title = title;
    if (location !== undefined) updates.location = location;
    if (bio !== undefined) updates.bio = bio;
    if (hourlyRate !== undefined) updates.hourly_rate = parseFloat(hourlyRate) || null;
    if (skills !== undefined) updates.skills = Array.isArray(skills) ? skills : skills.split(',').map(s => s.trim()).filter(Boolean);
    if (portfolioLinks !== undefined) updates.portfolio_links = Array.isArray(portfolioLinks) ? portfolioLinks : portfolioLinks.split(',').map(s => s.trim()).filter(Boolean);

    const { data, error } = await supabase
      .from('profiles')
      .update(updates)
      .eq('id', userId)
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true, user: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/admin/all', authenticate, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { role, search } = req.query;

    let query = supabase.from('profiles').select('*').order('created_at', { ascending: false });
    if (role) query = query.eq('role', role);

    const { data, error } = await query;

    if (error) return res.status(500).json({ error: error.message });

    let users = data || [];
    if (search) {
      const s = search.toLowerCase();
      users = users.filter(u => u.full_name.toLowerCase().includes(s) || u.email.toLowerCase().includes(s));
    }

    res.json({ users });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/admin/toggle/:id', authenticate, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { data: user } = await supabase
      .from('profiles')
      .select('is_active')
      .eq('id', req.params.id)
      .single();

    if (!user) return res.status(404).json({ error: 'User not found' });

    const { data, error } = await supabase
      .from('profiles')
      .update({ is_active: !user.is_active })
      .eq('id', req.params.id)
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true, user: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
