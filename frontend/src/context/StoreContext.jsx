import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../services/api';

const StoreContext = createContext(null);

export function StoreProvider({ children }) {
  const [homeData, setHomeData] = useState(() => {
    try {
      const cached = localStorage.getItem('edgware_home_cache');
      return cached ? JSON.parse(cached) : null;
    } catch {
      return null;
    }
  });
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('edgware_cart') || '[]');
    } catch {
      return [];
    }
  });
  const [user, setUser] = useState(null);
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [storeError, setStoreError] = useState('');

  useEffect(() => {
    localStorage.setItem('edgware_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    // index.html may already have asked for this while the script was downloading.
    const early = window.__homeP;
    window.__homeP = null;
    const loadHome = () => api.get('/store/home').then((res) => res.data);
    (early ? early.then((data) => (data?.success ? data : loadHome())) : loadHome())
      .then((data) => {
        if (data?.success) {
          setHomeData(data);
          try {
            localStorage.setItem('edgware_home_cache', JSON.stringify(data));
          } catch {}
        }
      })
      .catch(() => {
        setStoreError((prev) => prev || 'Some shop information could not be loaded. Please refresh the page.');
      });

    const token = localStorage.getItem('edgware_token');
    if (token) {
      api.get('/auth/me')
        .then((res) => {
          if (res.data?.success) setUser(res.data.user);
        })
        .catch(() => localStorage.removeItem('edgware_token'));
    }
  }, []);

  const addToCart = (product, quantity = 1) => {
    const unitPrice = product.salePrice > 0 && product.salePrice < product.price ? product.salePrice : product.price;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product._id);
      if (idx > -1) {
        const updated = [...prev];
        updated[idx] = { ...updated[idx], quantity: updated[idx].quantity + quantity };
        return updated;
      }
      return [
        ...prev,
        {
          productId: product._id,
          name: product.name,
          productCode: product.productCode || '',
          price: Number(unitPrice || 0),
          image: product.image || '',
          quantity
        }
      ];
    });
  };

  const updateCartQty = (productId, quantity) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
    } else {
      setCart((prev) => prev.map((i) => (i.productId === productId ? { ...i, quantity } : i)));
    }
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const clearCart = () => setCart([]);

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotal = cart.reduce((sum, i) => sum + i.price * i.quantity, 0);

  const loginUser = (token, userData) => {
    localStorage.setItem('edgware_token', token);
    setUser(userData);
  };

  const logoutUser = () => {
    localStorage.removeItem('edgware_token');
    setUser(null);
  };

  const updateUser = (userData) => setUser(userData);

  return (
    <StoreContext.Provider
      value={{
        homeData,
        cart,
        cartCount,
        cartTotal,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        user,
        loginUser,
        logoutUser,
        updateUser,
        serviceModalOpen,
        setServiceModalOpen,
        storeError
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export const useStore = () => useContext(StoreContext);
