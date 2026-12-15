import React from 'react';
import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import authReducer from '../redux/slices/authSlice';
import uiReducer from '../redux/slices/uiSlice';
import teamReducer from '../redux/slices/teamSlice';
import projectReducer from '../redux/slices/projectSlice';
import taskReducer from '../redux/slices/taskSlice';
import notificationReducer from '../redux/slices/notificationSlice';
import App from '../App';

const renderApp = (initialRoute = '/login') => {
  const store = configureStore({
    reducer: {
      auth: authReducer,
      ui: uiReducer,
      teams: teamReducer,
      projects: projectReducer,
      tasks: taskReducer,
      notifications: notificationReducer,
    },
  });

  return render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <App />
      </MemoryRouter>
    </Provider>
  );
};

describe('TeamSpace Frontend App', () => {
  it('renders login page for unauthenticated users', () => {
    renderApp('/login');
    expect(screen.getByText(/Sign in to your account/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
  });

  it('renders registration form with validation fields', () => {
    renderApp('/register');
    expect(screen.getByText(/Create your workspace account/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Account/i })).toBeInTheDocument();
  });

  it('redirects protected routes to login when unauthenticated', () => {
    renderApp('/tasks');
    expect(screen.getByText(/Sign in to your account/i)).toBeInTheDocument();
  });
});
