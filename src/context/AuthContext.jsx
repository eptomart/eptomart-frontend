// ============================================
// AUTH CONTEXT — User Authentication State
// ============================================
import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import api from '../utils/api';
import toast from 'react-hot-toast';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user,               setUser]               = useState(null);
  const [loading,            setLoading]            = useState(true);
  const [isKoyambeduSeller,  setIsKoyambeduSeller]  = useState(false);
  const [isKoyambeduSA,      setIsKoyambeduSA]      = useState(false);

  // Load user on mount
  useEffect(() => {
    const token = localStorage.getItem('eptomart_token');
    if (token) {
      loadUser();
    } else {
      setLoading(false);
    }
  }, []);

  const checkKoyambeduRoles = async () => {
    try {
      const { data } = await api.get('/koyambedu/seller/profile');
      if (data.seller?.status === 'approved') setIsKoyambeduSeller(true);
    } catch { setIsKoyambeduSeller(false); }
    try {
      const { data } = await api.get('/koyambedu/seller-admin/profile');
      if (data.sellerAdmin?.status === 'approved') setIsKoyambeduSA(true);
    } catch { setIsKoyambeduSA(false); }
  };

  const loadUser = async () => {
    try {
      const { data } = await api.get('/auth/me');
      setUser(data.user);
      // Auto-refresh: server sends a new token when the current one is near expiry
      if (data.token && !sessionStorage.getItem('kbd_view_as')) {
        localStorage.setItem('eptomart_token', data.token);
      }
      checkKoyambeduRoles();
    } catch (err) {
      // While viewing as a customer a failed lookup must never log the admin out:
      // drop the view and return to the admin panel instead.
      if (sessionStorage.getItem('kbd_view_as')) {
        sessionStorage.removeItem('kbd_view_as');
        setLoading(false);
        window.location.replace('/admin/koyambedu');
        return;
      }
      localStorage.removeItem('eptomart_token');
      setUser(null);
      setIsKoyambeduSeller(false);
      setIsKoyambeduSA(false);
    } finally {
      setLoading(false);
    }
  };

  const sendOtp = async (contact, type = 'email') => {
    const { data } = await api.post('/auth/send-otp', { contact, type });
    return data;
  };

  const verifyOtp = async (contact, code, type = 'email', name = '') => {
    const { data } = await api.post('/auth/verify-otp', { contact, code, type, name });
    if (data.success) {
      localStorage.setItem('eptomart_token', data.token);
      setUser(data.user);
      // Only show toast for new users — returning users go silently to home
      if (data.isNewUser) toast.success(data.message);
    }
    return data;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch (_) {}
    localStorage.removeItem('eptomart_token');
    setUser(null);
    toast.success('Logged out');
  };

  const updateProfile = async (updates) => {
    const { data } = await api.put('/auth/update-profile', updates);
    if (data.success) {
      setUser(data.user);
      toast.success('Profile updated!');
    }
    return data;
  };

  const isSuperAdmin = user?.role === 'superAdmin';
  const isAdmin      = user?.role === 'admin' || isSuperAdmin;
  // Wholesale-market owner: a normal user linked to a market — gets the Koyambedu admin only.
  // (also true for an owner created by an older version as 'admin' with only the koyambedu permission)
  const perms = user?.permissions || [];
  const isMarketOwner = !isSuperAdmin && (user?.marketIds || []).length > 0 && (user?.role === 'user' || (perms.length > 0 && perms.every(p => p === 'koyambedu')));
  const isSeller     = user?.role === 'seller';
  const isLoggedIn   = !!user;

  return (
    <AuthContext.Provider value={{ user, loading, isLoggedIn, isAdmin, isMarketOwner, isSuperAdmin, isSeller, isKoyambeduSeller, isKoyambeduSA, sendOtp, verifyOtp, logout, updateProfile, loadUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
};
