import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api, getErrorMessage, tokenStorage } from '../../services/api';
import { disconnectSocket } from '../../services/socket';

export const fetchMe = createAsyncThunk('auth/fetchMe', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/auth/me');
    return res.data.data.user;
  } catch (err) {
    return rejectWithValue(getErrorMessage(err, 'Session expired'));
  }
});

export const loginUser = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/login', credentials);
    const { user, accessToken, refreshToken } = res.data.data;
    tokenStorage.setTokens(accessToken, refreshToken);
    return { user, accessToken };
  } catch (err) {
    return rejectWithValue(getErrorMessage(err, 'Invalid email or password'));
  }
});

export const registerUser = createAsyncThunk('auth/register', async (payload, { rejectWithValue }) => {
  try {
    const res = await api.post('/auth/register', payload);
    const { user, accessToken, refreshToken } = res.data.data;
    tokenStorage.setTokens(accessToken, refreshToken);
    return { user, accessToken };
  } catch (err) {
    return rejectWithValue(getErrorMessage(err, 'Registration failed'));
  }
});

export const updateProfile = createAsyncThunk('auth/updateProfile', async (payload, { rejectWithValue }) => {
  try {
    const res = await api.patch('/auth/profile', payload);
    return res.data.data.user;
  } catch (err) {
    return rejectWithValue(getErrorMessage(err, 'Failed to update profile'));
  }
});

export const uploadUserAvatar = createAsyncThunk('auth/uploadAvatar', async (file, { rejectWithValue }) => {
  try {
    const formData = new FormData();
    formData.append('avatar', file);
    const res = await api.post('/auth/avatar', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return res.data.data.user;
  } catch (err) {
    return rejectWithValue(getErrorMessage(err, 'Failed to upload avatar'));
  }
});

export const logoutUser = createAsyncThunk('auth/logout', async () => {
  try {
    await api.post('/auth/logout', { refreshToken: tokenStorage.getRefreshToken() });
  } catch {
    // Ignore logout error on expired token
  } finally {
    tokenStorage.clear();
    disconnectSocket();
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    accessToken: tokenStorage.getAccessToken(),
    initialized: !tokenStorage.getAccessToken(),
    loading: false,
    error: null,
  },
  reducers: {
    clearAuthError: (state) => {
      state.error = null;
    },
    setUserLocal: (state, action) => {
      state.user = action.payload;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMe.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchMe.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.user = action.payload;
        state.accessToken = tokenStorage.getAccessToken();
      })
      .addCase(fetchMe.rejected, (state) => {
        state.loading = false;
        state.initialized = true;
        state.user = null;
        state.accessToken = null;
        tokenStorage.clear();
      })
      .addCase(loginUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginUser.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.user = action.payload.user;
        state.accessToken = action.payload.accessToken;
      })
      .addCase(loginUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(registerUser.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(registerUser.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.user = action.payload.user;
        state.accessToken = action.payload.accessToken;
      })
      .addCase(registerUser.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(updateProfile.fulfilled, (state, action) => {
        state.user = action.payload;
      })
      .addCase(uploadUserAvatar.fulfilled, (state, action) => {
        state.user = action.payload;
      })
      .addCase(logoutUser.fulfilled, (state) => {
        state.user = null;
        state.accessToken = null;
        state.initialized = true;
      });
  },
});

export const { clearAuthError, setUserLocal } = authSlice.actions;
export default authSlice.reducer;
