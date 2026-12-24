import React from 'react';
import ReactDOM from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import App from './App';
import ErrorBoundary from './components/ui/ErrorBoundary';
import RouteErrorBoundary from './components/ui/RouteErrorBoundary';
import './index.css';
import './styles/seasonal-theme.css';
import './styles/appearance.css';
import './styles/storefront-dark.css';
import './styles/account-appearance.css';

const router = createBrowserRouter([{ path: '*', element: <App />, errorElement: <RouteErrorBoundary /> }]);

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <RouterProvider router={router} />
    </ErrorBoundary>
  </React.StrictMode>
);
