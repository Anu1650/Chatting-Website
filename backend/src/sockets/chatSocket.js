import { readJSON, writeJSON } from '../services/fileService.js';

export const initializeChatSocket = (io) => {
  io.on('connection', (socket) => {
    console.log('User connected:', socket.id);

    // Join conversation room
    socket.on('join_conversation', (conversationId) => {
      socket.join(conversationId);
      console.log(`User ${socket.id} joined conversation ${conversationId}`);
    });

    // Leave conversation room
    socket.on('leave_conversation', (conversationId) => {
      socket.leave(conversationId);
      console.log(`User ${socket.id} left conversation ${conversationId}`);
    });

    // Send message
    socket.on('send_message', async (data) => {
      try {
        const { conversationId, senderId, content } = data;
        
        const messages = await readJSON('messages.json');
        const message = {
          id: Date.now().toString(),
          conversationId,
          senderId,
          content,
          timestamp: new Date().toISOString(),
          status: 'delivered'
        };

        if (!messages[conversationId]) {
          messages[conversationId] = [];
        }
        
        messages[conversationId].push(message);
        await writeJSON('messages.json', messages);

        // Broadcast to all users in the conversation
        io.to(conversationId).emit('new_message', message);
        
      } catch (error) {
        console.error('Socket send message error:', error);
        socket.emit('message_error', { error: 'Failed to send message' });
      }
    });

    // Typing indicators
    socket.on('typing_start', (data) => {
      socket.to(data.conversationId).emit('user_typing', {
        userId: data.userId,
        userName: data.userName
      });
    });

    socket.on('typing_stop', (data) => {
      socket.to(data.conversationId).emit('user_stop_typing', {
        userId: data.userId
      });
    });

    socket.on('disconnect', () => {
      console.log('User disconnected:', socket.id);
    });
  });
};