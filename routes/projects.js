import { Router } from 'express';
import { supabase } from '../db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/categories', async (req, res) => {
  try {
    const { data } = await supabase.from('categories').select('*');
    res.json({ categories: data || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/', async (req, res) => {
  try {
    const { category, budgetMin, budgetMax, search, sort } = req.query;

    let query = supabase.from('projects').select('*, profiles!projects_client_id_fkey(full_name), categories(name)').eq('status', 'open');

    if (category) {
      const { data: cat } = await supabase.from('categories').select('id').eq('slug', category).single();
      if (cat) query = query.eq('category_id', cat.id);
    }
    if (budgetMin) query = query.gte('budget_min', budgetMin);
    if (budgetMax) query = query.lte('budget_max', budgetMax);
    if (search) query = query.ilike('title', `%${search}%`);

    if (sort === 'budget-high') query = query.order('budget_max', { ascending: false });
    else if (sort === 'budget-low') query = query.order('budget_min', { ascending: true });
    else if (sort === 'most-bids') query = query.order('bid_count', { ascending: false });
    else query = query.order('created_at', { ascending: false });

    const { data, error } = await query;

    if (error) return res.status(500).json({ error: error.message });

    const projects = (data || []).map(p => ({
      ...p,
      category_name: p.categories?.name,
      client_name: p.profiles?.full_name,
    }));

    res.json({ projects });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { data: project } = await supabase
      .from('projects')
      .select('*, categories(name), profiles!projects_client_id_fkey(full_name, bio, avatar_url, created_at)')
      .eq('id', req.params.id)
      .single();

    if (!project) return res.status(404).json({ error: 'Project not found' });

    const { data: bids } = await supabase
      .from('bids')
      .select('*, profiles!bids_freelancer_id_fkey(full_name, title, rating, review_count, avatar_url)')
      .eq('project_id', req.params.id)
      .order('created_at', { ascending: false });

    res.json({
      project: {
        ...project,
        category_name: project.categories?.name,
      },
      bids: bids || [],
    });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const { title, description, categoryId, budgetMin, budgetMax, deadline, skills } = req.body;
    const clientId = req.user.id;

    if (budgetMin > budgetMax) {
      return res.status(400).json({ error: 'Minimum budget cannot exceed maximum budget' });
    }

    const { data, error } = await supabase
      .from('projects')
      .insert({
        client_id: clientId,
        category_id: categoryId || null,
        title,
        description,
        budget_min: budgetMin,
        budget_max: budgetMax,
        deadline: deadline || null,
        skills_required: skills || [],
      })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true, project: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.put('/:id', authenticate, async (req, res) => {
  try {
    const { data: project } = await supabase
      .from('projects')
      .select('client_id')
      .eq('id', req.params.id)
      .single();

    if (!project || project.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const { status } = req.body;
    const { data, error } = await supabase
      .from('projects')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', req.params.id)
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });
    res.json({ success: true, project: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/my/all', authenticate, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('projects')
      .select('*')
      .eq('client_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ projects: data || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/admin/all', authenticate, async (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { data, error } = await supabase
      .from('projects')
      .select('*, profiles!projects_client_id_fkey(full_name)')
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ projects: data || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
