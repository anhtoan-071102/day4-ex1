import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

/**
 * Entry point for the React application.
 *
 * React 18 uses createRoot() instead of the older ReactDOM.render().
 * createRoot enables concurrent features and is the recommended API.
 *
 * The element with id="root" is defined in index.html — Vite serves
 * that file as the HTML shell that Forge wraps in an iframe.
 */
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);