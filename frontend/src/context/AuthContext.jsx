import React, { createContext, useState, useEffect } from 'react';

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [authStep, setAuthStep] = useState('login');
  const [loading, setLoading] = useState(false);
  const [tempEmail, setTempEmail] = useState('');

  useEffect(() => {
    const token = localStorage.getItem('chat_token');
    const userData = localStorage.getItem('chat_user');
    
    if (token && userData) {
      setUser(JSON.parse(userData));
    }
  }, []);

  const login = async (email) => {
    setLoading(true);
    try {
      const response = await fetch('/api/auth/request-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email }),
      });

      const data = await response.json();
      
      if (data.success) {
        setTempEmail(email);
        setAuthStep('otp');
      } else {
        throw new Error(data.message);
      }
    } catch (error) {
      console.error('Login error:', error);
      alert('Login failed: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const verifyOTP = async (otp) => {
    setLoading(true);
    try {
      const response = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: tempEmail, otp }),
      });

      const data = await response.json();
      
      if (data.success) {
        localStorage.setItem('chat_token', data.token);
        localStorage.setItem('chat_user', JSON.stringify(data.user));
        setUser(data.user);
        setAuthStep('login');
      } else {
        throw new Error(data.message);
      }
    } catch (error) {
      console.error('OTP verification error:', error);
      alert('OTP verification failed: ' + error.message);
    } finally {
      setLoading(false);
    }
  };

  const logout = () => {
    localStorage.removeItem('chat_token');
    localStorage.removeItem('chat_user');
    setUser(null);
    setAuthStep('login');
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        authStep,
        loading,
        tempEmail,
        login,
        verifyOTP,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};