import express from 'express';
import http from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173",
    methods: ["GET", "POST"]
  }
});

// In-memory storage
let users = [];
let messages = {};
let onlineUsers = new Map(); // socketId -> user
let userSessions = new Map(); // userId -> socketIds (multiple devices)
let otpStore = new Map();

// Email transporter setup
const createTransporter = () => {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_PASS
    },
    tls: {
      rejectUnauthorized: false
    }
  });
};

let transporter = createTransporter();

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.get('/', (req, res) => {
  res.json({ 
    message: 'Chat App Backend is running!',
    totalUsers: users.length,
    onlineUsers: Array.from(onlineUsers.values()).map(u => u.name),
    emailConfigured: !!(process.env.GMAIL_USER && process.env.GMAIL_PASS)
  });
});

// Generate random OTP
const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

// Send OTP email
const sendOTPEmail = async (email, otp) => {
  try {
    if (!transporter) {
      transporter = createTransporter();
    }

    const mailOptions = {
      from: {
        name: 'Chat App',
        address: process.env.GMAIL_USER
      },
      to: email,
      subject: 'Your Chat App OTP Code',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <div style="text-align: center; background: linear-gradient(135deg, #667eea, #764ba2); padding: 20px; border-radius: 10px; color: white;">
            <h1 style="margin: 0;">Chat App Verification</h1>
          </div>
          <div style="padding: 30px 20px; text-align: center;">
            <h2 style="color: #333;">Your Verification Code</h2>
            <div style="background: #f8fafc; padding: 25px; border-radius: 10px; font-size: 36px; letter-spacing: 15px; margin: 25px 0; font-weight: bold; color: #2563eb;">
              ${otp}
            </div>
            <p style="color: #666;">This OTP is valid for 10 minutes</p>
          </div>
        </div>
      `
    };

    await transporter.sendMail(mailOptions);
    return { success: true };
  } catch (error) {
    console.error('Email sending failed:', error);
    return { success: false, error: error.message };
  }
};

// Check if user is already logged in
const isUserAlreadyLoggedIn = (email) => {
  const existingUser = users.find(u => u.email === email);
  if (!existingUser) return false;
  
  // Check if user has active sessions
  const userSocketIds = userSessions.get(existingUser.id) || [];
  return userSocketIds.length > 0;
};

// Request OTP endpoint
app.post('/api/auth/request-otp', async (req, res) => {
  const { email, name } = req.body;
  
  if (!email) {
    return res.status(400).json({ success: false, message: 'Email is required' });
  }

  // Check if user is already logged in
  if (isUserAlreadyLoggedIn(email)) {
    return res.status(400).json({ 
      success: false, 
      message: 'This user is already logged in on another device/tab. Please logout first or use a different email.' 
    });
  }

  try {
    // Generate OTP
    const otp = generateOTP();
    
    // Store OTP with expiration (10 minutes)
    otpStore.set(email, {
      otp,
      name: name || email.split('@')[0], // Store the provided name
      expiresAt: Date.now() + 10 * 60 * 1000
    });

    console.log(`📧 OTP for ${email}: ${otp}`);

    // Send OTP via email
    const emailResult = await sendOTPEmail(email, otp);
    
    if (!emailResult.success) {
      return res.json({ 
        success: true, 
        message: 'OTP generated (check console for verification code)',
        demo: true,
        otp: otp
      });
    }

    res.json({ 
      success: true, 
      message: 'OTP sent successfully to your email address'
    });

  } catch (error) {
    console.error('OTP request error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to process OTP request'
    });
  }
});

// Verify OTP endpoint
app.post('/api/auth/verify-otp', (req, res) => {
  const { email, otp } = req.body;
  
  if (!email || !otp) {
    return res.status(400).json({ 
      success: false, 
      message: 'Email and OTP are required' 
    });
  }

  const storedOTP = otpStore.get(email);
  
  if (!storedOTP) {
    return res.status(400).json({ 
      success: false, 
      message: 'OTP not found. Please request a new OTP.' 
    });
  }

  if (Date.now() > storedOTP.expiresAt) {
    otpStore.delete(email);
    return res.status(400).json({ 
      success: false, 
      message: 'OTP has expired. Please request a new OTP.' 
    });
  }

  if (storedOTP.otp !== otp) {
    return res.status(400).json({ 
      success: false, 
      message: 'Invalid OTP. Please check the code and try again.' 
    });
  }

  // Check again if user is already logged in (prevent race condition)
  if (isUserAlreadyLoggedIn(email)) {
    return res.status(400).json({ 
      success: false, 
      message: 'This user is already logged in on another device. Please logout first.' 
    });
  }

  // OTP is valid - create/login user
  let user = users.find(u => u.email === email);
  if (!user) {
    user = {
      id: Date.now().toString(),
      email,
      name: storedOTP.name, // Use the name from OTP request
      avatar: `https://ui-avatars.com/api/?name=${encodeURIComponent(storedOTP.name)}&background=random`,
      createdAt: new Date().toISOString()
    };
    users.push(user);
    console.log('🆕 New user created:', user.name);
  }

  // Clear OTP after successful verification
  otpStore.delete(email);

  console.log(`✅ OTP verified successfully for: ${user.name}`);

  res.json({
    success: true,
    message: 'Login successful!',
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatar: user.avatar
    }
  });
});

// Users routes - Return only names, not emails
app.get('/api/users', (req, res) => {
  const currentUserId = req.query.currentUserId;
  
  const userList = users
    .filter(user => user.id !== currentUserId)
    .map(user => ({
      id: user.id,
      name: user.name,
      avatar: user.avatar,
      isOnline: Array.from(onlineUsers.values()).some(onlineUser => onlineUser.id === user.id)
    }));

  res.json({ 
    success: true, 
    users: userList,
    total: userList.length
  });
});

// Messages routes
app.get('/api/messages/:conversationId', (req, res) => {
  const { conversationId } = req.params;
  const conversationMessages = messages[conversationId] || [];
  res.json({ success: true, messages: conversationMessages });
});

// Socket.io with enhanced user management
io.on('connection', (socket) => {
  console.log('🔗 User connected:', socket.id);

  socket.on('user_online', (userData) => {
    console.log('👤 User online:', userData.name);
    
    // Store user in online users
    onlineUsers.set(socket.id, userData);
    
    // Track user sessions (multiple devices/tabs)
    if (!userSessions.has(userData.id)) {
      userSessions.set(userData.id, []);
    }
    userSessions.get(userData.id).push(socket.id);

    // Notify others about new user
    socket.broadcast.emit('user_joined', {
      user: userData,
      onlineUsers: Array.from(onlineUsers.values())
    });

    // Send current online users to the newly connected user
    socket.emit('current_online_users', {
      onlineUsers: Array.from(onlineUsers.values()).filter(u => u.id !== userData.id)
    });

    console.log(`🌐 Online users: ${Array.from(onlineUsers.values()).map(u => u.name).join(', ')}`);
  });

  socket.on('refresh_users', (currentUserId) => {
    const userList = users
      .filter(user => user.id !== currentUserId)
      .map(user => ({
        id: user.id,
        name: user.name,
        avatar: user.avatar,
        isOnline: Array.from(onlineUsers.values()).some(onlineUser => onlineUser.id === user.id)
      }));
    
    socket.emit('users_updated', userList);
  });

  socket.on('join_conversation', (conversationId) => {
    socket.join(conversationId);
    console.log(`➡️ ${onlineUsers.get(socket.id)?.name} joined conversation ${conversationId}`);
  });

  socket.on('send_message', (data) => {
    const { conversationId, senderId, content } = data;
    const sender = onlineUsers.get(socket.id);
    
    const message = {
      id: Date.now().toString(),
      conversationId,
      senderId,
      senderName: sender?.name || 'Unknown',
      content,
      timestamp: new Date().toISOString()
    };

    if (!messages[conversationId]) {
      messages[conversationId] = [];
    }
    
    messages[conversationId].push(message);

    // Emit message with sender info
    io.to(conversationId).emit('new_message', message);
    
    // Send delivery notification to sender only
    socket.emit('message_delivered', {
      messageId: message.id,
      conversationId,
      timestamp: new Date().toISOString()
    });

    console.log(`💬 ${sender?.name} sent message in conversation ${conversationId}`);
  });

  socket.on('disconnect', () => {
    const disconnectedUser = onlineUsers.get(socket.id);
    if (disconnectedUser) {
      console.log('🔴 User disconnected:', disconnectedUser.name);
      
      // Remove from online users
      onlineUsers.delete(socket.id);
      
      // Remove from user sessions
      const userSessionsList = userSessions.get(disconnectedUser.id);
      if (userSessionsList) {
        const index = userSessionsList.indexOf(socket.id);
        if (index > -1) {
          userSessionsList.splice(index, 1);
        }
        // If no more sessions, remove the user entry
        if (userSessionsList.length === 0) {
          userSessions.delete(disconnectedUser.id);
        }
      }
      
      // Notify others
      socket.broadcast.emit('user_left', {
        user: disconnectedUser,
        onlineUsers: Array.from(onlineUsers.values())
      });
    }
  });
});

// Clean up expired OTPs every minute
setInterval(() => {
  const now = Date.now();
  for (const [email, otpData] of otpStore.entries()) {
    if (now > otpData.expiresAt) {
      otpStore.delete(email);
    }
  }
}, 60000);

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`✅ Server running on port ${PORT}`);
});