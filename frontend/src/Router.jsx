import React, { useContext } from 'react';
import { AuthContext } from './context/AuthContext.jsx';
import LoginPage from './pages/LoginPage.jsx';
import OTPPage from './pages/OTPPage.jsx';
import MainLayout from './components/Layout/MainLayout.jsx';

const AppRouter = () => {
  const { user, authStep } = useContext(AuthContext);

  if (user) {
    return <MainLayout />;
  }

  switch (authStep) {
    case 'login':
      return <LoginPage />;
    case 'otp':
      return <OTPPage />;
    default:
      return <LoginPage />;
  }
};

export default AppRouter;