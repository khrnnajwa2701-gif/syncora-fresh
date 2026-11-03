import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../services/api.js';
import { AuthContext } from './authContext.js';

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null });

  useEffect(() => {
    let active = true;
    api
      .get('/auth/me')
      .then((response) => {
        if (active) setState({ status: 'ready', user: response.data.user });
      })
      .catch(() => {
        if (active) setState({ status: 'ready', user: null });
      });
    return () => {
      active = false;
    };
  }, []);

  const login = useCallback(async (credentials) => {
    const response = await api.post('/auth/login', credentials);
    setState({ status: 'ready', user: response.data.user });
    return response.data.user;
  }, []);

  const register = useCallback(async (data) => {
    const response = await api.post('/auth/register', data);
    setState({ status: 'ready', user: response.data.user });
    return response.data.user;
  }, []);

  const logout = useCallback(async () => {
    await api.post('/auth/logout');
    setState({ status: 'ready', user: null });
  }, []);

  const value = useMemo(() => ({ ...state, login, register, logout }), [state, login, register, logout]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
