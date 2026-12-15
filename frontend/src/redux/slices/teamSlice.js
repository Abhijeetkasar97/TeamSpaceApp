import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { api, getErrorMessage } from '../../services/api';

export const fetchTeams = createAsyncThunk('teams/fetchAll', async (search = '', { rejectWithValue }) => {
  try {
    const res = await api.get('/teams', { params: search ? { search } : {} });
    return res.data.data;
  } catch (err) {
    return rejectWithValue(getErrorMessage(err));
  }
});

export const createTeam = createAsyncThunk('teams/create', async (payload, { rejectWithValue }) => {
  try {
    const res = await api.post('/teams', payload);
    return res.data.data;
  } catch (err) {
    return rejectWithValue(getErrorMessage(err));
  }
});

export const fetchInvitations = createAsyncThunk('teams/fetchInvitations', async (_, { rejectWithValue }) => {
  try {
    const res = await api.get('/invitations');
    return res.data.data;
  } catch (err) {
    return rejectWithValue(getErrorMessage(err));
  }
});

export const respondInvitation = createAsyncThunk(
  'teams/respondInvitation',
  async ({ id, action }, { rejectWithValue }) => {
    try {
      await api.post(`/invitations/${id}/${action}`);
      return { id, action };
    } catch (err) {
      return rejectWithValue(getErrorMessage(err));
    }
  }
);

const teamSlice = createSlice({
  name: 'teams',
  initialState: {
    items: [],
    invitations: [],
    loading: false,
    error: null,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchTeams.pending, (state) => {
        state.loading = true;
      })
      .addCase(fetchTeams.fulfilled, (state, action) => {
        state.loading = false;
        state.items = action.payload;
      })
      .addCase(fetchTeams.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(createTeam.fulfilled, (state, action) => {
        state.items.unshift(action.payload);
      })
      .addCase(fetchInvitations.fulfilled, (state, action) => {
        state.invitations = action.payload;
      })
      .addCase(respondInvitation.fulfilled, (state, action) => {
        state.invitations = state.invitations.filter((inv) => inv._id !== action.payload.id);
      });
  },
});

export default teamSlice.reducer;
