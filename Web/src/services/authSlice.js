import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { axiosClient } from './axiosClient';

export const restoreCurrentUser = createAsyncThunk(
  'auth/restoreCurrentUser',
  async (_, { rejectWithValue }) => {
    try {
      const response = await axiosClient.get('/auth/current-user');
      return response.data.data;
    } catch (error) {
      return rejectWithValue({
        status: error.response?.status,
        message:
          error.response?.data?.message ||
          'Unable to restore the current user.',
      });
    }
  },
  {
    condition: (_, { getState }) => getState().auth.status === 'idle',
  },
);

const authSlice = createSlice({
  name: 'auth',
  initialState: {
    user: null,
    status: 'idle',
    error: null,
  },
  reducers: {
    setCurrentUser(state, action) {
      state.user = action.payload;
      state.status = 'authenticated';
      state.error = null;
    },
    clearCurrentUser(state) {
      state.user = null;
      state.status = 'unauthenticated';
      state.error = null;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(restoreCurrentUser.pending, (state) => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(restoreCurrentUser.fulfilled, (state, action) => {
        state.user = action.payload;
        state.status = 'authenticated';
      })
      .addCase(restoreCurrentUser.rejected, (state, action) => {
        const status = action.payload?.status;
        state.user = null;
        state.status =
          status === 401 || status === 403 ? 'unauthenticated' : 'error';
        state.error =
          state.status === 'error' ? action.payload?.message : null;
      });
  },
});

export const { setCurrentUser, clearCurrentUser } = authSlice.actions;
export default authSlice.reducer;
