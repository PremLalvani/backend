import { Router } from 'express';
import { supabase } from '../db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.post('/', authenticate, async (req, res) => {
  try {
    const { projectId, freelancerId, amount } = req.body;

    const { data: project } = await supabase
      .from('projects')
      .select('client_id')
      .eq('id', projectId)
      .single();

    if (!project || project.client_id !== req.user.id) {
      return res.status(403).json({ error: 'Not authorized' });
    }

    const platformFee = (amount || 0) * 0.1;

    const { data, error } = await supabase
      .from('payments')
      .insert({
        project_id: projectId,
        client_id: req.user.id,
        freelancer_id: freelancerId,
        amount,
        platform_fee: platformFee,
        status: 'completed',
        transaction_id: 'TXN-' + Math.random().toString(36).substring(2, 10).toUpperCase(),
      })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });

    // Update project status
    await supabase.from('projects').update({ status: 'completed' }).eq('id', projectId);

    // Update freelancer earnings
    await supabase.rpc('increment_earnings', { freelancer_id_input: freelancerId, amount_input: amount - platformFee });

    // Update client spent
    await supabase.rpc('increment_spent', { client_id_input: req.user.id, amount_input: amount });

    res.json({ success: true, payment: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/my', authenticate, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('payments')
      .select('*')
      .or(`client_id.eq.${req.user.id},freelancer_id.eq.${req.user.id}`)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ payments: data || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
