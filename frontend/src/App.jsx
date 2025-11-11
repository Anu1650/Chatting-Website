import React, { useState, useEffect } from 'react';
import { io } from 'socket.io-client';

function App() {
  const [user, setUser] = useState(null);
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [otp, setOtp] = useState('');
  const [authStep, setAuthStep] = useState('login');
  const [users, setUsers] = useState([]);
  const [selectedUser, setSelectedUser] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [socket, setSocket] = useState(null);
  const [loading, setLoading] = useState(false);
  const [tempEmail, setTempEmail] = useState('');
  const [notification, setNotification] = useState('');
  const [highlightedMessage, setHighlightedMessage] = useState(null);
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);
  const [showSidebar, setShowSidebar] = useState(true);

  // Check screen size
  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (!mobile) {
        setShowSidebar(true);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Auto-hide sidebar on mobile when user is selected
  useEffect(() => {
    if (isMobile && selectedUser) {
      setShowSidebar(false);
    }
  }, [selectedUser, isMobile]);

  // Show notification
  const showNotification = (message) => {
    setNotification(message);
    setTimeout(() => setNotification(''), 5000);
  };

  // Highlight message temporarily
  const highlightMessage = (messageId) => {
    setHighlightedMessage(messageId);
    setTimeout(() => setHighlightedMessage(null), 2000);
  };

  useEffect(() => {
    if (user) {
      const newSocket = io('http://localhost:4000');
      setSocket(newSocket);

      newSocket.emit('user_online', user);

      newSocket.on('new_message', (message) => {
        setMessages(prev => [...prev, message]);
        if (message.senderId !== user.id) {
          showNotification(`New message from ${message.senderName}`);
        }
      });

      newSocket.on('message_delivered', (data) => {
        showNotification('Message delivered ✓');
        highlightMessage(data.messageId);
      });

      newSocket.on('user_joined', (data) => {
        setUsers(prev => {
          const userExists = prev.some(u => u.id === data.user.id);
          if (!userExists) {
            showNotification(`${data.user.name} joined the chat`);
            return [...prev, { ...data.user, isOnline: true }];
          }
          return prev.map(u => 
            u.id === data.user.id ? { ...u, isOnline: true } : u
          );
        });
      });

      newSocket.on('user_left', (data) => {
        setUsers(prev => 
          prev.map(u => 
            u.id === data.user.id ? { ...u, isOnline: false } : u
          )
        );
        showNotification(`${data.user.name} left the chat`);
      });

      newSocket.on('current_online_users', (data) => {
        setUsers(prev => {
          const updatedUsers = [...prev];
          data.onlineUsers.forEach(onlineUser => {
            const existingIndex = updatedUsers.findIndex(u => u.id === onlineUser.id);
            if (existingIndex >= 0) {
              updatedUsers[existingIndex] = { ...updatedUsers[existingIndex], isOnline: true };
            } else {
              updatedUsers.push({ ...onlineUser, isOnline: true });
            }
          });
          return updatedUsers;
        });
      });

      newSocket.on('users_updated', (userList) => {
        setUsers(userList);
      });

      return () => newSocket.close();
    }
  }, [user]);

  const handleRequestOTP = async (e) => {
    e.preventDefault();
    if (!email || !name) return;

    setLoading(true);
    try {
      const response = await fetch('http://localhost:4000/api/auth/request-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, name })
      });
      
      const data = await response.json();
      if (data.success) {
        setTempEmail(email);
        setAuthStep('otp');
        if (data.demo) {
          showNotification(`Demo Mode: OTP is ${data.otp}`);
        } else {
          showNotification('OTP sent to your email!');
        }
      } else {
        showNotification(data.message);
      }
    } catch (error) {
      showNotification('Failed to send OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOTP = async (e) => {
    e.preventDefault();
    if (!otp) return;

    setLoading(true);
    try {
      const response = await fetch('http://localhost:4000/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: tempEmail, otp })
      });
      
      const data = await response.json();
      if (data.success) {
        setUser(data.user);
        setAuthStep('login');
        fetchUsers(data.user.id);
        showNotification(`Welcome ${data.user.name}!`);
      } else {
        showNotification(data.message);
      }
    } catch (error) {
      showNotification('OTP verification failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async (currentUserId) => {
    try {
      const response = await fetch(`http://localhost:4000/api/users?currentUserId=${currentUserId}`);
      const data = await response.json();
      if (data.success) {
        setUsers(data.users);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  const refreshUsers = () => {
    if (socket && user) {
      socket.emit('refresh_users', user.id);
      showNotification('Users list refreshed');
    }
  };

  const selectUser = (selectedUser) => {
    setSelectedUser(selectedUser);
    const conversationId = [user.id, selectedUser.id].sort().join('_');
    fetchMessages(conversationId);
    if (socket) {
      socket.emit('join_conversation', conversationId);
    }
    showNotification(`Started chatting with ${selectedUser.name}`);
  };

  const fetchMessages = async (conversationId) => {
    try {
      const response = await fetch('http://localhost:4000/api/messages/' + conversationId);
      const data = await response.json();
      if (data.success) {
        setMessages(data.messages);
      }
    } catch (error) {
      console.error('Error fetching messages:', error);
    }
  };

  const sendMessage = () => {
    if (!newMessage.trim() || !selectedUser || !socket) return;

    const conversationId = [user.id, selectedUser.id].sort().join('_');
    socket.emit('send_message', {
      conversationId,
      senderId: user.id,
      content: newMessage.trim()
    });
    setNewMessage('');
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') {
      sendMessage();
    }
  };

  const logout = () => {
    setUser(null);
    setAuthStep('login');
    setEmail('');
    setName('');
    setOtp('');
    setUsers([]);
    setSelectedUser(null);
    setMessages([]);
    if (socket) {
      socket.close();
    }
    showNotification('Logged out successfully');
  };

  const toggleSidebar = () => {
    setShowSidebar(!showSidebar);
  };

  const backToUsers = () => {
    setSelectedUser(null);
    if (isMobile) {
      setShowSidebar(true);
    }
  };

  // Notification Component
  const Notification = () => {
    if (!notification) return null;
    
    return (
      <div style={{
        position: 'fixed',
        top: '20px',
        right: '20px',
        left: isMobile ? '20px' : 'auto',
        background: '#10b981',
        color: 'white',
        padding: '12px 20px',
        borderRadius: '8px',
        boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
        zIndex: 1000,
        animation: 'slideIn 0.3s ease-out',
        fontSize: isMobile ? '14px' : '16px'
      }}>
        {notification}
        <style>
          {`
            @keyframes slideIn {
              from { transform: translateX(100%); opacity: 0; }
              to { transform: translateX(0); opacity: 1; }
            }
          `}
        </style>
      </div>
    );
  };

  // Mobile Header Component
  const MobileHeader = () => {
    if (!isMobile || !user) return null;

    return (
      <div style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        background: 'white',
        borderBottom: '1px solid #e5e7eb',
        padding: '12px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        zIndex: 100
      }}>
        {selectedUser ? (
          <>
            <button
              onClick={backToUsers}
              style={{
                background: 'none',
                border: 'none',
                fontSize: '20px',
                cursor: 'pointer'
              }}
            >
              ←
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <img 
                src={selectedUser.avatar} 
                alt={selectedUser.name}
                style={{ width: '32px', height: '32px', borderRadius: '50%' }}
              />
              <div>
                <div style={{ fontWeight: 'bold', fontSize: '16px' }}>{selectedUser.name}</div>
                <div style={{ fontSize: '12px', color: selectedUser.isOnline ? '#10b981' : '#9ca3af' }}>
                  {selectedUser.isOnline ? 'Online' : 'Offline'}
                </div>
              </div>
            </div>
            <button
              onClick={toggleSidebar}
              style={{
                background: 'none',
                border: 'none',
                fontSize: '20px',
                cursor: 'pointer'
              }}
            >
              ☰
            </button>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <img 
                src={user.avatar} 
                alt={user.name}
                style={{ width: '32px', height: '32px', borderRadius: '50%' }}
              />
              <div style={{ fontWeight: 'bold' }}>{user.name}</div>
            </div>
            <button
              onClick={logout}
              style={{
                background: '#ef4444',
                color: 'white',
                border: 'none',
                borderRadius: '6px',
                padding: '6px 12px',
                fontSize: '12px',
                cursor: 'pointer'
              }}
            >
              Logout
            </button>
          </>
        )}
      </div>
    );
  };

  // Login Form
  if (!user) {
    if (authStep === 'login') {
      return (
        <div style={{ 
          minHeight: '100vh', 
          background: 'linear-gradient(135deg, #667eea, #764ba2)', 
          display: 'flex', 
          alignItems: 'center', 
          justifyContent: 'center', 
          padding: '20px' 
        }}>
          <Notification />
          <div style={{ 
            background: 'white', 
            borderRadius: '10px', 
            padding: isMobile ? '20px' : '30px', 
            maxWidth: '400px', 
            width: '100%', 
            boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
            margin: isMobile ? '0' : 'auto'
          }}>
            <h1 style={{ 
              textAlign: 'center', 
              marginBottom: '10px', 
              color: '#333',
              fontSize: isMobile ? '24px' : '28px'
            }}>
              Welcome to ChatApp
            </h1>
            <p style={{ 
              textAlign: 'center', 
              color: '#666', 
              marginBottom: '20px',
              fontSize: isMobile ? '14px' : '16px'
            }}>
              Enter your details to receive OTP
            </p>
            
            <form onSubmit={handleRequestOTP}>
              <div style={{ marginBottom: '15px' }}>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your display name"
                  style={{
                    width: '100%',
                    padding: isMobile ? '10px' : '12px',
                    border: '1px solid #ddd',
                    borderRadius: '8px',
                    fontSize: isMobile ? '14px' : '16px'
                  }}
                  required
                />
              </div>
              <div style={{ marginBottom: '15px' }}>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Your email address"
                  style={{
                    width: '100%',
                    padding: isMobile ? '10px' : '12px',
                    border: '1px solid #ddd',
                    borderRadius: '8px',
                    fontSize: isMobile ? '14px' : '16px'
                  }}
                  required
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                style={{
                  width: '100%',
                  padding: isMobile ? '10px' : '12px',
                  background: '#2563eb',
                  color: 'white',
                  border: 'none',
                  borderRadius: '8px',
                  fontSize: isMobile ? '14px' : '16px',
                  cursor: 'pointer',
                  opacity: loading ? 0.7 : 1
                }}
              >
                {loading ? 'Sending OTP...' : 'Send OTP'}
              </button>
            </form>
            <div style={{ 
              marginTop: '15px', 
              textAlign: 'center', 
              fontSize: isMobile ? '12px' : '14px', 
              color: '#666' 
            }}>
              <p>🔒 Secure OTP verification</p>
              <p>👤 One login per user</p>
            </div>
          </div>
        </div>
      );
    }

    // OTP Verification Form
    return (
      <div style={{ 
        minHeight: '100vh', 
        background: 'linear-gradient(135deg, #667eea, #764ba2)', 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        padding: '20px' 
      }}>
        <Notification />
        <div style={{ 
          background: 'white', 
          borderRadius: '10px', 
          padding: isMobile ? '20px' : '30px', 
          maxWidth: '400px', 
          width: '100%', 
          boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
          margin: isMobile ? '0' : 'auto'
        }}>
          <h1 style={{ 
            textAlign: 'center', 
            marginBottom: '10px', 
            color: '#333',
            fontSize: isMobile ? '24px' : '28px'
          }}>
            Enter OTP
          </h1>
          <p style={{ 
            textAlign: 'center', 
            color: '#666', 
            marginBottom: '20px',
            fontSize: isMobile ? '14px' : '16px'
          }}>
            We sent a code to <strong>{tempEmail}</strong>
          </p>
          
          <form onSubmit={handleVerifyOTP}>
            <input
              type="text"
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Enter 6-digit OTP"
              style={{
                width: '100%',
                padding: isMobile ? '10px' : '12px',
                border: '1px solid #ddd',
                borderRadius: '8px',
                marginBottom: '15px',
                fontSize: isMobile ? '16px' : '18px',
                textAlign: 'center',
                letterSpacing: '8px'
              }}
              maxLength="6"
              required
            />
            <button
              type="submit"
              disabled={loading || otp.length !== 6}
              style={{
                width: '100%',
                padding: isMobile ? '10px' : '12px',
                background: '#2563eb',
                color: 'white',
                border: 'none',
                borderRadius: '8px',
                fontSize: isMobile ? '14px' : '16px',
                cursor: 'pointer',
                opacity: (loading || otp.length !== 6) ? 0.7 : 1
              }}
            >
              {loading ? 'Verifying...' : 'Verify OTP'}
            </button>
          </form>
          
          <button
            onClick={() => setAuthStep('login')}
            style={{
              width: '100%',
              padding: isMobile ? '8px' : '10px',
              background: 'transparent',
              color: '#666',
              border: '1px solid #ddd',
              borderRadius: '8px',
              fontSize: isMobile ? '12px' : '14px',
              cursor: 'pointer',
              marginTop: '10px'
            }}
          >
            ← Back to Login
          </button>
        </div>
      </div>
    );
  }

  const onlineUsersCount = users.filter(u => u.isOnline).length;

  return (
    <div style={{ 
      height: '100vh', 
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row'
    }}>
      <Notification />
      <MobileHeader />
      
      {/* Sidebar - Hidden on mobile when chat is open */}
      {(showSidebar || !isMobile) && (
        <div style={{ 
          width: isMobile ? '100%' : '300px',
          background: 'white', 
          borderRight: isMobile ? 'none' : '1px solid #e5e7eb',
          display: 'flex',
          flexDirection: 'column',
          position: isMobile ? 'fixed' : 'relative',
          top: isMobile ? '60px' : '0',
          left: isMobile ? (showSidebar ? '0' : '-100%') : '0',
          height: isMobile ? 'calc(100vh - 60px)' : '100vh',
          zIndex: 90,
          transition: 'left 0.3s ease'
        }}>
          {/* Current User Info */}
          <div style={{ 
            padding: isMobile ? '15px' : '20px', 
            borderBottom: '1px solid #e5e7eb' 
          }}>
            {isMobile && (
              <button
                onClick={() => setShowSidebar(false)}
                style={{
                  position: 'absolute',
                  top: '10px',
                  right: '15px',
                  background: 'none',
                  border: 'none',
                  fontSize: '20px',
                  cursor: 'pointer'
                }}
              >
                ✕
              </button>
            )}
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <img 
                src={user.avatar} 
                alt={user.name}
                style={{ 
                  width: isMobile ? '36px' : '40px', 
                  height: isMobile ? '36px' : '40px', 
                  borderRadius: '50%' 
                }}
              />
              <div>
                <div style={{ 
                  fontWeight: 'bold', 
                  color: '#333',
                  fontSize: isMobile ? '16px' : 'inherit'
                }}>
                  {user.name}
                </div>
                <div style={{ 
                  fontSize: isMobile ? '11px' : '12px', 
                  color: '#10b981', 
                  fontWeight: 'bold' 
                }}>
                  ● Online
                </div>
              </div>
            </div>
            <div style={{ 
              fontSize: isMobile ? '11px' : '12px', 
              color: '#666', 
              marginTop: '5px' 
            }}>
              {onlineUsersCount} user(s) online
            </div>
            <div style={{ 
              display: 'flex', 
              gap: '5px', 
              marginTop: '10px',
              flexWrap: isMobile ? 'wrap' : 'nowrap'
            }}>
              <button
                onClick={refreshUsers}
                style={{
                  padding: isMobile ? '4px 8px' : '5px 10px',
                  background: '#f3f4f6',
                  border: '1px solid #d1d5db',
                  borderRadius: '4px',
                  fontSize: isMobile ? '10px' : '12px',
                  cursor: 'pointer'
                }}
              >
                🔄 Refresh
              </button>
              {!isMobile && (
                <button
                  onClick={logout}
                  style={{
                    padding: '5px 10px',
                    background: '#ef4444',
                    color: 'white',
                    border: 'none',
                    borderRadius: '4px',
                    fontSize: '12px',
                    cursor: 'pointer'
                  }}
                >
                  Logout
                </button>
              )}
            </div>
          </div>

          {/* Users List */}
          <div style={{ 
            flex: 1, 
            overflowY: 'auto', 
            padding: isMobile ? '8px' : '10px' 
          }}>
            <h3 style={{ 
              fontSize: isMobile ? '12px' : '14px', 
              color: '#666', 
              marginBottom: '10px', 
              textTransform: 'uppercase' 
            }}>
              Available Users ({users.length})
            </h3>
            {users.length === 0 ? (
              <div style={{ 
                textAlign: 'center', 
                color: '#666', 
                padding: '20px',
                fontSize: isMobile ? '12px' : '14px'
              }}>
                <p>No other users online</p>
                <p style={{ marginTop: '5px' }}>Open another tab to chat</p>
              </div>
            ) : (
              users.map((userItem) => (
                <div
                  key={userItem.id}
                  onClick={() => selectUser(userItem)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: isMobile ? '10px' : '12px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    background: selectedUser?.id === userItem.id ? '#dbeafe' : 'transparent',
                    border: selectedUser?.id === userItem.id ? '1px solid #bfdbfe' : '1px solid transparent',
                    marginBottom: '5px',
                    position: 'relative',
                    transition: 'all 0.2s ease'
                  }}
                >
                  <div style={{ position: 'relative' }}>
                    <img 
                      src={userItem.avatar} 
                      alt={userItem.name}
                      style={{ 
                        width: isMobile ? '32px' : '40px', 
                        height: isMobile ? '32px' : '40px', 
                        borderRadius: '50%',
                        opacity: userItem.isOnline ? 1 : 0.7
                      }}
                    />
                    {userItem.isOnline && (
                      <div style={{
                        position: 'absolute',
                        bottom: '2px',
                        right: '2px',
                        width: '8px',
                        height: '8px',
                        background: '#10b981',
                        borderRadius: '50%',
                        border: '2px solid white'
                      }}></div>
                    )}
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ 
                      fontWeight: '500', 
                      color: userItem.isOnline ? '#333' : '#9ca3af',
                      fontSize: isMobile ? '14px' : 'inherit'
                    }}>
                      {userItem.name}
                    </div>
                    <div style={{ 
                      fontSize: isMobile ? '10px' : '11px', 
                      color: userItem.isOnline ? '#10b981' : '#9ca3af'
                    }}>
                      {userItem.isOnline ? '● Online' : '○ Offline'}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Chat Area */}
      <div style={{ 
        flex: 1, 
        display: 'flex', 
        flexDirection: 'column',
        marginTop: isMobile ? '60px' : '0',
        height: isMobile ? 'calc(100vh - 60px)' : '100vh'
      }}>
        {selectedUser ? (
          <>
            {/* Desktop Chat Header */}
            {!isMobile && (
              <div style={{ 
                background: 'white', 
                borderBottom: '1px solid #e5e7eb', 
                padding: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px'
              }}>
                <div style={{ position: 'relative' }}>
                  <img 
                    src={selectedUser.avatar} 
                    alt={selectedUser.name}
                    style={{ 
                      width: '40px', 
                      height: '40px', 
                      borderRadius: '50%',
                      opacity: selectedUser.isOnline ? 1 : 0.7
                    }}
                  />
                  {selectedUser.isOnline && (
                    <div style={{
                      position: 'absolute',
                      bottom: '2px',
                      right: '2px',
                      width: '10px',
                      height: '10px',
                      background: '#10b981',
                      borderRadius: '50%',
                      border: '2px solid white'
                    }}></div>
                  )}
                </div>
                <div>
                  <div style={{ 
                    fontWeight: 'bold', 
                    color: '#333',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '5px'
                  }}>
                    {selectedUser.name}
                    {selectedUser.isOnline ? (
                      <span style={{ color: '#10b981', fontSize: '12px' }}>● Online</span>
                    ) : (
                      <span style={{ color: '#9ca3af', fontSize: '12px' }}>○ Offline</span>
                    )}
                  </div>
                  <div style={{ fontSize: '12px', color: '#666' }}>
                    {selectedUser.isOnline ? 'Active now' : 'Last seen recently'}
                  </div>
                </div>
              </div>
            )}

            {/* Messages */}
            <div style={{ 
              flex: 1, 
              overflowY: 'auto', 
              padding: isMobile ? '15px' : '20px', 
              background: '#f8fafc',
              paddingBottom: isMobile ? '80px' : '20px' // Extra space for mobile input
            }}>
              {messages.length === 0 ? (
                <div style={{ 
                  textAlign: 'center', 
                  color: '#666',
                  marginTop: '50px'
                }}>
                  <div style={{ 
                    fontSize: isMobile ? '36px' : '48px', 
                    marginBottom: '10px' 
                  }}>
                    💬
                  </div>
                  <p style={{ fontSize: isMobile ? '14px' : '16px' }}>
                    No messages yet. Start the conversation with {selectedUser.name}!
                  </p>
                  {!selectedUser.isOnline && (
                    <p style={{ 
                      fontSize: isMobile ? '12px' : '14px', 
                      color: '#ef4444', 
                      marginTop: '10px' 
                    }}>
                      This user is currently offline. They will see your messages when they come online.
                    </p>
                  )}
                </div>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    style={{
                      display: 'flex',
                      justifyContent: message.senderId === user.id ? 'flex-end' : 'flex-start',
                      marginBottom: '10px',
                      animation: highlightedMessage === message.id ? 'highlightPulse 2s ease-in-out' : 'none'
                    }}
                  >
                    <div
                      style={{
                        maxWidth: isMobile ? '85%' : '70%',
                        padding: isMobile ? '10px 14px' : '12px 16px',
                        borderRadius: '16px',
                        background: message.senderId === user.id ? '#2563eb' : '#e5e7eb',
                        color: message.senderId === user.id ? 'white' : '#333',
                        borderBottomRightRadius: message.senderId === user.id ? '4px' : '16px',
                        borderBottomLeftRadius: message.senderId === user.id ? '16px' : '4px',
                        boxShadow: highlightedMessage === message.id ? '0 0 20px rgba(37, 99, 235, 0.5)' : 'none',
                        transition: 'all 0.3s ease'
                      }}
                    >
                      {message.senderId !== user.id && (
                        <div style={{ 
                          fontSize: isMobile ? '11px' : '12px', 
                          fontWeight: 'bold',
                          marginBottom: '4px',
                          color: '#4b5563'
                        }}>
                          {message.senderName}
                        </div>
                      )}
                      <div style={{ fontSize: isMobile ? '14px' : '16px' }}>
                        {message.content}
                      </div>
                      <div style={{ 
                        fontSize: isMobile ? '10px' : '11px', 
                        opacity: 0.7,
                        marginTop: '4px',
                        textAlign: message.senderId === user.id ? 'right' : 'left'
                      }}>
                        {new Date(message.timestamp).toLocaleTimeString()}
                      </div>
                    </div>
                  </div>
                ))
              )}
              <style>
                {`
                  @keyframes highlightPulse {
                    0% { transform: scale(1); }
                    50% { transform: scale(1.02); }
                    100% { transform: scale(1); }
                  }
                `}
              </style>
            </div>

            {/* Message Input */}
            <div style={{ 
              background: 'white', 
              borderTop: '1px solid #e5e7eb', 
              padding: isMobile ? '15px' : '20px',
              position: isMobile ? 'fixed' : 'relative',
              bottom: isMobile ? '0' : 'auto',
              left: isMobile ? '0' : 'auto',
              right: isMobile ? '0' : 'auto',
              zIndex: isMobile ? 80 : 'auto'
            }}>
              <div style={{ 
                display: 'flex', 
                gap: isMobile ? '8px' : '10px',
                maxWidth: isMobile ? '100%' : 'none'
              }}>
                <input
                  type="text"
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder={`Message ${selectedUser.name}...`}
                  style={{
                    flex: 1,
                    padding: isMobile ? '12px' : '12px',
                    border: '1px solid #d1d5db',
                    borderRadius: '8px',
                    fontSize: isMobile ? '16px' : '16px'
                  }}
                />
                <button
                  onClick={sendMessage}
                  disabled={!newMessage.trim()}
                  style={{
                    padding: isMobile ? '12px 16px' : '12px 24px',
                    background: '#2563eb',
                    color: 'white',
                    border: 'none',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    opacity: newMessage.trim() ? 1 : 0.5,
                    fontSize: isMobile ? '14px' : '16px',
                    whiteSpace: 'nowrap'
                  }}
                >
                  Send
                </button>
              </div>
            </div>
          </>
        ) : (
          <div style={{ 
            flex: 1, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center',
            background: '#f8fafc',
            padding: isMobile ? '20px' : '0'
          }}>
            <div style={{ 
              textAlign: 'center', 
              color: '#666',
              padding: isMobile ? '0' : '20px'
            }}>
              <div style={{ 
                fontSize: isMobile ? '48px' : '64px', 
                marginBottom: '20px' 
              }}>
                💬
              </div>
              <h2 style={{ 
                marginBottom: '10px',
                fontSize: isMobile ? '20px' : '24px'
              }}>
                Welcome, {user.name}!
              </h2>
              <p style={{ fontSize: isMobile ? '14px' : '16px' }}>
                {isMobile ? 'Tap a user to start chatting' : 'Select a user from the sidebar to start chatting'}
              </p>
              <p style={{ 
                fontSize: isMobile ? '12px' : '14px', 
                marginTop: '10px' 
              }}>
                Available users: {users.length} | Online: {onlineUsersCount}
              </p>
              {isMobile && users.length === 0 && (
                <div style={{ 
                  marginTop: '20px', 
                  padding: '15px', 
                  background: '#fef3c7', 
                  borderRadius: '8px' 
                }}>
                  <p style={{ fontSize: '12px', color: '#92400e' }}>
                    💡 Open another browser tab with a different email to see users here!
                  </p>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;