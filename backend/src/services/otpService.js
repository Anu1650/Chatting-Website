const OTP_STORE = new Map();
const OTP_EXPIRY = 5 * 60 * 1000; // 5 minutes

export const generateOTP = () => {
  return Math.floor(100000 + Math.random() * 900000).toString();
};

export const storeOTP = (email, otp) => {
  OTP_STORE.set(email, {
    otp,
    expiresAt: Date.now() + OTP_EXPIRY
  });
};

export const verifyOTP = (email, otp) => {
  const stored = OTP_STORE.get(email);
  
  if (!stored) {
    return { success: false, message: 'OTP not found' };
  }
  
  if (Date.now() > stored.expiresAt) {
    OTP_STORE.delete(email);
    return { success: false, message: 'OTP expired' };
  }
  
  if (stored.otp !== otp) {
    return { success: false, message: 'Invalid OTP' };
  }
  
  OTP_STORE.delete(email);
  return { success: true, message: 'OTP verified successfully' };
};

export const cleanupExpiredOTPs = () => {
  for (const [email, data] of OTP_STORE.entries()) {
    if (Date.now() > data.expiresAt) {
      OTP_STORE.delete(email);
    }
  }
};

// Clean up every minute
setInterval(cleanupExpiredOTPs, 60000);