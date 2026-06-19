import { Router } from 'express';
import { supabase } from '../db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.post('/', authenticate, async (req, res) => {
  try {
    if (req.user.role !== 'freelancer') {
      return res.status(403).json({ error: 'Only freelancers can submit bids' });
    }

    const { projectId, amount, deliveryDays, coverLetter } = req.body;

    const { data: project } = await supabase
      .from('projects')
      .select('status, client_id')
      .eq('id', projectId)
      .single();

    if (!project || project.status !== 'open') {
      return res.status(400).json({ error: 'Project is not open for bids' });
    }

    if (project.client_id === req.user.id) {
      return res.status(403).json({ error: 'Cannot bid on your own project' });
    }

    const { data: existing } = await supabase
      .from('bids')
      .select('id')
      .eq('project_id', projectId)
      .eq('freelancer_id', req.user.id)
      .single();

    if (existing) {
      return res.status(409).json({ error: 'You already submitted a bid on this project' });
    }

    const { data: bid, error } = await supabase
      .from('bids')
      .insert({
        project_id: projectId,
        freelancer_id: req.user.id,
        amount,
        delivery_days: deliveryDays,
        cover_letter: coverLetter,
      })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });

    // Update bid count
    await supabase.rpc('increment_bid_count', { project_id_input: projectId });

    res.json({ success: true, bid });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/my', authenticate, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('bids')
      .select('*, projects!bids_project_id_fkey(id, title, status, budget_min, budget_max)')
      .eq('freelancer_id', req.user.id)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ bids: data || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/accept', authenticate, async (req, res) => {
  try {
    const { bidId } = req.body;

    const { data: bid } = await supabase
      .from('bids')
      .select('*, projects!bids_project_id_fkey(id, client_id)')
      .eq('id', bidId)
      .single();

    if (!bid) return res.status(404).json({ error: 'Bid not found' });
    if (bid.projects.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    await supabase.from('bids').update({ status: 'accepted' }).eq('id', bidId);
    await supabase.from('bids').update({ status: 'rejected' }).neq('id', bidId).eq('project_id', bid.project_id);
    await supabase.from('projects').update({ status: 'in_progress' }).eq('id', bid.project_id);

    res.json({ success: true, message: 'Bid accepted' });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
