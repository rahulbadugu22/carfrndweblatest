/**
 * CarFrnd Website API Configuration
 * Connects to the CarFrnd Express Backend (Port 5100 by default)
 */

export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5100').replace(/\/+$/, '');

export const CUSTOMER_API = {
  sendOtp: `${API_BASE_URL}/api/customer/auth/send-otp`,
  verifyOtp: `${API_BASE_URL}/api/customer/auth/verify-otp`,
  registerProfile: `${API_BASE_URL}/api/customer/auth/register-profile`,
  resendOtp: `${API_BASE_URL}/api/customer/auth/resend-otp`,
  me: `${API_BASE_URL}/api/customer/auth/me`,
  preferences: `${API_BASE_URL}/api/customer/auth/preferences`,
  tagPreferences: (tagId) => `${API_BASE_URL}/api/customer/tags/${encodeURIComponent(tagId)}/preferences`,
  deleteAccount: `${API_BASE_URL}/api/customer/auth/delete-account`,
  activateTag: `${API_BASE_URL}/api/customer/qr/activate`,
  myOrders: `${API_BASE_URL}/api/customer/orders/my`
};

export const PUBLIC_API = {
  scanTag: (token) => `${API_BASE_URL}/api/public/qr/${encodeURIComponent(token)}`,
  verifyPlate: (token) => `${API_BASE_URL}/api/public/qr/${encodeURIComponent(token)}/verify-plate`,
  callSticker: (token) => `${API_BASE_URL}/api/public/qr/${encodeURIComponent(token)}/call`,
  apartments: `${API_BASE_URL}/api/public/apartments`,
  sectors: `${API_BASE_URL}/api/public/sectors`,
  calculatePricing: `${API_BASE_URL}/api/public/pricing/calculate`,
  sendRegistrationOtp: (token) => `${API_BASE_URL}/api/public/qr/${encodeURIComponent(token)}/send-otp`,
  verifyRegistrationOtp: (token) => `${API_BASE_URL}/api/public/qr/${encodeURIComponent(token)}/verify-otp`,
  parkingReasons: `${API_BASE_URL}/api/settings/parking-reasons`,
  createAlert: `${API_BASE_URL}/api/public/alerts`,
  connectMaskedCall: `${API_BASE_URL}/api/public/calls/masked-connect`,
  callStatus: (callSid) => `${API_BASE_URL}/api/public/calls/${callSid}/status`,
  notify: `${API_BASE_URL}/api/public/notify`,
  pricing: `${API_BASE_URL}/api/settings/pricing`,
  websiteOrdersSettings: `${API_BASE_URL}/api/settings/website-orders`
};

export const PAYMENT_API = {
  getKey: `${API_BASE_URL}/api/payments/key`,
  createOrder: `${API_BASE_URL}/api/payments/create-order`,
  verify: `${API_BASE_URL}/api/payments/verify`,
  trackOrder: (query) => `${API_BASE_URL}/api/customer/orders/track/${encodeURIComponent(query)}`
};

export const RAZORPAY_KEY_ID = import.meta.env.VITE_RAZORPAY_KEY_ID || 'rzp_test_U84mk0LZSxL22Q';
