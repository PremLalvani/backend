import { Router } from 'express';
import { supabase } from '../db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.post('/', authenticate, async (req, res) => {
  try {
    const { projectId, revieweeId, rating, comment } = req.body;

    const { data: project } = await supabase
      .from('projects')
      .select('status, client_id')
      .eq('id', projectId)
      .single();

    if (!project || project.status !== 'completed') {
      return res.status(400).json({ error: 'Can only review completed projects' });
    }

    const { data, error } = await supabase
      .from('reviews')
      .insert({
        project_id: projectId,
        reviewer_id: req.user.id,
        reviewee_id: revieweeId,
        rating,
        comment,
      })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });

    // Update reviewee rating
    const { data: reviews } = await supabase
      .from('reviews')
      .select('rating')
      .eq('reviewee_id', revieweeId);

    const avgRating = reviews?.length
      ? reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length
      : 0;

    await supabase
      .from('profiles')
      .update({
        rating: parseFloat(avgRating.toFixed(2)),
        review_count: reviews?.length || 0,
      })
      .eq('id', revieweeId);

    res.json({ success: true, review: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/user/:userId', async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('reviews')
      .select('*, profiles!reviews_reviewer_id_fkey(full_name, avatar_url)')
      .eq('reviewee_id', req.params.userId)
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    res.json({ reviews: data || [] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
