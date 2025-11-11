import React, { useState, useContext } from 'react';
import { useSocket } from '../../context/SocketContext.jsx';
import { AuthContext } from '../../context/AuthContext.jsx';

const MessageInput = ({ conversation }) => {
  const [message, setMessage] = useState('');
  const socket = useSocket();
  const { user } = useContext(AuthContext);

  const sendMessage = () => {
    if (!message.trim() || !socket) return;

    socket.emit('send_message', {
      conversationId: conversation.id,
      senderId: user.id,
      content: message.trim()
    });

    setMessage('');
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  return (
    <div className="bg-white border-t border-gray-200 p-4">
      <div className="flex space-x-4">
        <div className="flex-1">
          <input
            type="text"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Type a message..."
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
        <button
          onClick={sendMessage}
          disabled={!message.trim()}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200 disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
        >
          Send
        </button>
      </div>
    </div>
  );
};

export default MessageInput;