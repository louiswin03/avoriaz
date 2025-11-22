import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.tsx';
// !!! C'EST L'IMPORTATION CRUCIALE QUI MANQUE SOUVENT !!!
import './index.css'; 

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);