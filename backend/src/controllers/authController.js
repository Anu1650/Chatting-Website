import express from 'express';
import jwt from 'jsonwebtoken';
import { generateOTP, storeOTP, verifyOTP } from '../services/otpService.js';
import { sendOTPEmail } from '../services/emailService.js';
import { readJSON, writeJSON } from '../services/fileService.js';

const router = express.Router();

// Request OTP
router.post('/request-otp', async (req, res) => {
  try {
    const { email } = req.body;
    
    if (!email) {
      return res.status(400).json({ success: false, message: 'Email is required' });
    }

    // Check if user exists or create new
    const users = await readJSON('users.json');
    let user = users.find(u => u.email === email);
    
    if (!user) {
      user = {
        id: Date.now().toString(),
        email,
        name: email.split('@')[0],
        avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(email.split('@')[0])}&background=random`,
        createdAt: new Date().toISOString()
      };
      users.push(user);
      await writeJSON('users.json', users);
    }

    // Generate and send OTP
    const otp = generateOTP();
    storeOTP(email, otp);
    
    const emailResult = await sendOTPEmail(email, otp);
    
    if (!emailResult.success) {
      return res.status(500).json({ 
        success: false, 
        message: 'Failed to send OTP email' 
      });
    }

    res.json({ 
      success: true, 
      message: 'OTP sent successfully',
      userId: user.id 
    });
  } catch (error) {
    console.error('OTP request error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Internal server error' 
    });
  }
});

// Verify OTP and login
router.post('/verify-otp', async (req, res) => {
  try {
    const { email, otp } = req.body;
    
    if (!email || !otp) {
      return res.status(400).json({ 
        success: false, 
        message: 'Email and OTP are required' 
      });
    }

    const verification = verifyOTP(email, otp);
    
    if (!verification.success) {
      return res.status(400).json(verification);
    }

    // Get user data
    const users = await readJSON('users.json');
    const user = users.find(u => u.email === email);
    
    if (!user) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }

    // Generate JWT token
    const token = jwt.sign(
      { userId: user.id, email: user.email },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      success: true,
      message: 'Login successful',
      token,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        avatar: user.avatar
      }
    });
  } catch (error) {
    console.error('OTP verification error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Internal server error' 
    });
  }
});

export default router;