import { Router } from 'express';
import { supabase } from '../db.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

router.get('/conversations', authenticate, async (req, res) => {
  try {
    const { data: participations } = await supabase
      .from('conversation_participants')
      .select('conversation_id')
      .eq('participant_id', req.user.id);

    if (!participations?.length) {
      return res.json({ conversations: [] });
    }

    const convIds = participations.map(p => p.conversation_id);

    const { data: conversations } = await supabase
      .from('conversations')
      .select('*')
      .in('id', convIds)
      .order('updated_at', { ascending: false });

    const result = [];
    for (const conv of conversations || []) {
      const { data: others } = await supabase
        .from('conversation_participants')
        .select('participant_id, profiles!conversation_participants_participant_id_fkey(full_name, title)')
        .eq('conversation_id', conv.id)
        .neq('participant_id', req.user.id);

      const { data: lastMsg } = await supabase
        .from('messages')
        .select('content, created_at')
        .eq('conversation_id', conv.id)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      result.push({
        ...conv,
        otherParticipants: others || [],
        lastMessage: lastMsg || null,
      });
    }

    res.json({ conversations: result });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.get('/:conversationId', authenticate, async (req, res) => {
  try {
    const { data: participants } = await supabase
      .from('conversation_participants')
      .select('participant_id')
      .eq('conversation_id', req.params.conversationId);

    const participantIds = participants?.map(p => p.participant_id) || [];
    if (!participantIds.includes(req.user.id)) {
      return res.status(403).json({ error: 'Not a participant' });
    }

    const { data: messages } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', req.params.conversationId)
      .order('created_at', { ascending: true });

    const { data: others } = await supabase
      .from('conversation_participants')
      .select('participant_id, profiles!conversation_participants_participant_id_fkey(full_name, title)')
      .eq('conversation_id', req.params.conversationId)
      .neq('participant_id', req.user.id);

    res.json({
      messages: messages || [],
      otherParticipants: others || [],
    });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/', authenticate, async (req, res) => {
  try {
    const { conversationId, content } = req.body;

    const { data: participants } = await supabase
      .from('conversation_participants')
      .select('participant_id')
      .eq('conversation_id', conversationId);

    const participantIds = participants?.map(p => p.participant_id) || [];
    if (!participantIds.includes(req.user.id)) {
      return res.status(403).json({ error: 'Not a participant' });
    }

    const { data, error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: req.user.id,
        content,
      })
      .select()
      .single();

    if (error) return res.status(500).json({ error: error.message });

    await supabase
      .from('conversations')
      .update({ updated_at: new Date().toISOString() })
      .eq('id', conversationId);

    res.json({ success: true, message: data });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/conversations', authenticate, async (req, res) => {
  try {
    const { participantId } = req.body;

    const { data: conv } = await supabase
      .from('conversations')
      .insert({})
      .select()
      .single();

    if (!conv) return res.status(500).json({ error: 'Failed to create conversation' });

    await supabase.from('conversation_participants').insert([
      { conversation_id: conv.id, participant_id: req.user.id },
      { conversation_id: conv.id, participant_id: participantId },
    ]);

    res.json({ success: true, conversation: conv });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

export default router;
