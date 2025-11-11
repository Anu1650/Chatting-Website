import express from 'express';
import { readJSON, writeJSON } from '../services/fileService.js';

const router = express.Router();

// Get user profile
router.get('/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const users = await readJSON('users.json');
    const user = users.find(u => u.id === userId);
    
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Remove sensitive data
    const { email, ...userData } = user;
    res.json({ success: true, user: userData });
  } catch (error) {
    console.error('Get user error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// Get all users for conversation list
router.get('/', async (req, res) => {
  try {
    const users = await readJSON('users.json');
    const userList = users.map(user => ({
      id: user.id,
      name: user.name,
      avatar: user.avatar,
      lastSeen: user.lastSeen || null
    }));

    res.json({ success: true, users: userList });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

export default router;