import express from 'express';
import { readJSON, writeJSON } from '../services/fileService.js';

const router = express.Router();

// Get messages for a conversation
router.get('/:conversationId', async (req, res) => {
  try {
    const { conversationId } = req.params;
    const messages = await readJSON('messages.json');
    
    const conversationMessages = messages[conversationId] || [];
    res.json({ success: true, messages: conversationMessages });
  } catch (error) {
    console.error('Get messages error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// Send a message (primarily handled via sockets, but keeping REST endpoint)
router.post('/send', async (req, res) => {
  try {
    const { conversationId, senderId, content } = req.body;
    
    if (!conversationId || !senderId || !content) {
      return res.status(400).json({ 
        success: false, 
        message: 'Missing required fields' 
      });
    }

    const messages = await readJSON('messages.json');
    const message = {
      id: Date.now().toString(),
      conversationId,
      senderId,
      content,
      timestamp: new Date().toISOString(),
      status: 'sent'
    };

    if (!messages[conversationId]) {
      messages[conversationId] = [];
    }
    
    messages[conversationId].push(message);
    await writeJSON('messages.json', messages);

    res.json({ success: true, message });
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

export default router;