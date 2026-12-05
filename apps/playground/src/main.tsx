import { createRoot } from 'react-dom/client';
import { App } from './App';
import './styles.css';
import { registerGeist } from './fonts';
void registerGeist();

// No StrictMode: document instances own resources (destroyed on unmount) and must not be double-mounted in dev.
createRoot(document.getElementById('root')!).render(<App />);
